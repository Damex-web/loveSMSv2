const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { createClient } = require("@supabase/supabase-js");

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
    },
    body: JSON.stringify(data),
  };
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return sendResponse(405, {
      success: false,
      message: "Method not allowed.",
    });
  }

  try {
    var authorization =
      event.headers.authorization || event.headers.Authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
      return sendResponse(401, {
        success: false,
        message: "Authentication required.",
      });
    }

    getFirebaseApp();

    var idToken = authorization.substring(7);
    var decodedToken = await getAuth().verifyIdToken(idToken);
    var userUid = decodedToken.uid;

    var body = JSON.parse(event.body || "{}");

    var creationId = body.creationId;
    var filePath = body.filePath;

    if (
      typeof creationId !== "string" ||
      !/^[A-Za-z0-9_-]{1,150}$/.test(creationId)
    ) {
      return sendResponse(400, {
        success: false,
        message: "Invalid creation ID.",
      });
    }

    if (
      typeof filePath !== "string" ||
      !filePath.startsWith(userUid + "/" + creationId + "/")
    ) {
      return sendResponse(403, {
        success: false,
        message: "Invalid media path.",
      });
    }

    var db = getFirestore();

    var creationSnapshot = await db
      .collection("creations")
      .doc(creationId)
      .get();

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
        message: "You do not own this creation.",
      });
    }

    var allowedPaths = [creation.imagePath, creation.audioPath];

    if (!allowedPaths.includes(filePath)) {
      return sendResponse(403, {
        success: false,
        message: "This file is not attached to the creation.",
      });
    }

    var supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SECRET_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );

    var result = await supabase.storage
      .from(BUCKET_NAME)
      .createSignedUrl(filePath, 3600);

    if (result.error) {
      throw result.error;
    }

    return sendResponse(200, {
      success: true,
      url: result.data.signedUrl,
    });
  } catch (error) {
    console.error("Media URL error:", error);

    return sendResponse(500, {
      success: false,
      message: "Unable to retrieve media.",
    });
  }
};
