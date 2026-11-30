const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

const BUCKET_NAME = "love-sms-drafts";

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
    var fileName = body.fileName;
    var contentType = body.contentType;
    var fileSize = Number(body.fileSize);
    var mediaType = body.mediaType;

    if (
      typeof creationId !== "string" ||
      !/^[A-Za-z0-9_-]{1,150}$/.test(creationId)
    ) {
      return sendResponse(400, {
        success: false,
        message: "Invalid creation ID.",
      });
    }

    var mimeTypes = {
      image: {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
      },
      audio: {
        "audio/mpeg": "mp3",
        "audio/mp3": "mp3",
        "audio/mp4": "m4a",
        "audio/x-m4a": "m4a",
        "audio/wav": "wav",
        "audio/x-wav": "wav",
        "audio/ogg": "ogg",
        "audio/aac": "aac",
        "audio/webm": "webm",
      },
    };

    if (!mimeTypes[mediaType] || !mimeTypes[mediaType][contentType]) {
      return sendResponse(400, {
        success: false,
        message: "Unsupported media type.",
      });
    }

    var maxSize = mediaType === "image" ? 5 * 1024 * 1024 : 10 * 1024 * 1024;

    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > maxSize) {
      return sendResponse(400, {
        success: false,
        message: "File size is invalid or exceeds the limit.",
      });
    }

    var db = getFirestore();

    var creationRef = db.collection("creations").doc(creationId);
    var creationSnapshot = await creationRef.get();

    if (!creationSnapshot.exists) {
      return sendResponse(404, {
        success: false,
        message: "Creation not found.",
      });
    }

    var creation = creationSnapshot.data();

    if (creation.ownerUid !== userUid) {
      return sendResponse(403, {
        success: false,
        message: "You cannot upload media to this creation.",
      });
    }

    var supabase = createClient(supabaseUrl, supabaseSecret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    var extension = mimeTypes[mediaType][contentType];

    var filePath =
      userUid + "/" + creationId + "/" + crypto.randomUUID() + "." + extension;

    var result = await supabase.storage
      .from(BUCKET_NAME)
      .createSignedUploadUrl(filePath);

    if (result.error) {
      throw result.error;
    }

    return sendResponse(200, {
      success: true,
      path: filePath,
      token: result.data.token,
      bucket: BUCKET_NAME,
    });
  } catch (error) {
    console.error("Upload permission error:", error);

    return sendResponse(500, {
      success: false,
      message: "Unable to prepare media upload.",
    });
  }
};
