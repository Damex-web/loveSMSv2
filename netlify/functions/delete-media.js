const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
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
      return sendResponse(400, {
        success: false,
        message: "Invalid media path.",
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
        message: "You do not own this creation.",
      });
    }

    // Only delete media currently attached to this draft
    if (creation.imagePath !== filePath && creation.audioPath !== filePath) {
      return sendResponse(403, {
        success: false,
        message: "This file is not attached to this creation.",
      });
    }

    var supabaseUrl = process.env.SUPABASE_URL;
    var supabaseSecret = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !supabaseSecret) {
      throw new Error("Supabase server credentials are missing.");
    }

    var supabase = createClient(supabaseUrl, supabaseSecret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    var result = await supabase.storage.from(BUCKET_NAME).remove([filePath]);

    if (result.error) {
      throw result.error;
    }

    // Remove the corresponding path from Firestore
    var updateData = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (creation.imagePath === filePath) {
      updateData.imagePath = FieldValue.delete();
    }

    if (creation.audioPath === filePath) {
      updateData.audioPath = FieldValue.delete();
    }

    await creationRef.update(updateData);

    return sendResponse(200, {
      success: true,
      message: "Media deleted successfully.",
    });
  } catch (error) {
    console.error("Delete media error:", error);

    return sendResponse(500, {
      success: false,
      message: "Unable to delete media.",
    });
  }
};
