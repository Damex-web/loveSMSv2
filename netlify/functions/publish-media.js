const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

const { createClient } = require("@supabase/supabase-js");

const DRAFT_BUCKET = "love-sms-drafts";
const PUBLISHED_BUCKET = "love-sms-published";

function getFirebaseApp() {
  if (getApps().length === 0) {
    var encodedKey = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;

    if (!encodedKey) {
      throw new Error("Firebase service account is missing.");
    }

    var serviceAccount = JSON.parse(
      Buffer.from(encodedKey, "base64").toString("utf8"),
    );

    initializeApp({
      credential: cert(serviceAccount),
    });
  }

  return getApps()[0];
}

function sendResponse(statusCode, data) {
  return {
    statusCode: statusCode,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    },
    body: JSON.stringify(data),
  };
}

function getSafeExtension(filePath, mediaType) {
  var parts = filePath.split(".");
  var extension = parts[parts.length - 1].toLowerCase();

  var allowed =
    mediaType === "image"
      ? ["jpg", "jpeg", "png", "webp", "gif"]
      : ["mp3", "m4a", "wav", "ogg", "aac", "webm"];

  if (!allowed.includes(extension)) {
    throw new Error("Unsupported media file extension.");
  }

  return extension;
}

async function copyMedia(
  supabase,
  userUid,
  creationId,
  shareId,
  filePath,
  mediaType,
) {
  if (!filePath) {
    return null;
  }

  var expectedPrefix = userUid + "/" + creationId + "/";

  if (
    typeof filePath !== "string" ||
    !filePath.startsWith(expectedPrefix) ||
    filePath.length > 500
  ) {
    throw new Error("Invalid draft media path.");
  }

  var extension = getSafeExtension(filePath, mediaType);

  var publicPath = userUid + "/" + shareId + "/" + mediaType + "." + extension;

  var copyResult = await supabase.storage
    .from(DRAFT_BUCKET)
    .copy(filePath, publicPath, {
      destinationBucket: PUBLISHED_BUCKET,
    });

  if (copyResult.error) {
    throw copyResult.error;
  }

  return publicPath;
}

exports.handler = async function (event) {
  if (event.httpMethod === "OPTIONS") {
    return sendResponse(200, { success: true });
  }

  if (event.httpMethod !== "POST") {
    return sendResponse(405, {
      success: false,
      message: "Method not allowed.",
    });
  }

  var supabase = null;
  var uploadedPaths = [];

  try {
    var supabaseUrl = process.env.SUPABASE_URL;
    var supabaseSecret = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !supabaseSecret) {
      throw new Error("Supabase server credentials are missing.");
    }

    getFirebaseApp();

    var authorization =
      event.headers.authorization || event.headers.Authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
      return sendResponse(401, {
        success: false,
        message: "Authentication required.",
      });
    }

    var idToken = authorization.substring(7);
    var decodedToken = await getAuth().verifyIdToken(idToken);
    var userUid = decodedToken.uid;

    var body = JSON.parse(event.body || "{}");

    var creationId = body.creationId;
    var shareId = body.shareId;

    var validId = /^[A-Za-z0-9_-]{1,150}$/;

    if (
      typeof creationId !== "string" ||
      !validId.test(creationId) ||
      typeof shareId !== "string" ||
      !validId.test(shareId)
    ) {
      return sendResponse(400, {
        success: false,
        message: "Invalid creation or share ID.",
      });
    }

    var db = getFirestore();

    var creationRef = db.collection("creations").doc(creationId);
    var publishedRef = db.collection("published").doc(shareId);

    var creationSnapshot = await creationRef.get();
    var publishedSnapshot = await publishedRef.get();

    if (!creationSnapshot.exists || !publishedSnapshot.exists) {
      return sendResponse(404, {
        success: false,
        message: "Draft or published message not found.",
      });
    }

    var creation = creationSnapshot.data();
    var published = publishedSnapshot.data();

    if (creation.ownerUid !== userUid || published.ownerUid !== userUid) {
      return sendResponse(403, {
        success: false,
        message: "You cannot publish media for this message.",
      });
    }

    supabase = createClient(supabaseUrl, supabaseSecret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    var imagePath = null;
    var audioPath = null;

    if (creation.imagePath) {
      imagePath = await copyMedia(
        supabase,
        userUid,
        creationId,
        shareId,
        creation.imagePath,
        "image",
      );

      uploadedPaths.push(imagePath);
    }

    if (creation.audioPath) {
      audioPath = await copyMedia(
        supabase,
        userUid,
        creationId,
        shareId,
        creation.audioPath,
        "audio",
      );

      uploadedPaths.push(audioPath);
    }

    var updateData = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (imagePath) {
      updateData.imagePath = imagePath;
    }

    if (audioPath) {
      updateData.audioPath = audioPath;
    }

    if (imagePath || audioPath) {
      await publishedRef.update(updateData);
    }

    return sendResponse(200, {
      success: true,
      imagePath: imagePath,
      audioPath: audioPath,
      message: "Published media copied successfully.",
    });
  } catch (error) {
    console.error("Publish media error:", error);

    if (supabase && uploadedPaths.length > 0) {
      try {
        await supabase.storage.from(PUBLISHED_BUCKET).remove(uploadedPaths);
      } catch (cleanupError) {
        console.error("Media cleanup error:", cleanupError);
      }
    }

    return sendResponse(500, {
      success: false,
      message: "Unable to publish media. Please try again.",
    });
  }
};
