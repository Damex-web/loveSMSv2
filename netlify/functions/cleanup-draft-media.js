const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { createClient } = require("@supabase/supabase-js");

const DRAFT_BUCKET = "love-sms-drafts";
const PAGE_SIZE = 1000;
const DELETE_BATCH_SIZE = 100;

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

    var headers = event.headers || {};
    var authorization = headers.authorization || headers.Authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
      return sendResponse(401, {
        success: false,
        message: "Authentication required.",
      });
    }

    var decodedToken = await getAuth().verifyIdToken(
      authorization.substring(7),
    );
    var userUid = decodedToken.uid;
    var body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch (error) {
      return sendResponse(400, {
        success: false,
        message: "Invalid request.",
      });
    }

    var creationId = body.creationId;

    if (
      typeof creationId !== "string" ||
      !/^[A-Za-z0-9_-]{1,150}$/.test(creationId)
    ) {
      return sendResponse(400, {
        success: false,
        message: "Invalid creation ID.",
      });
    }

    var creationSnapshot = await getFirestore()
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
        message: "You cannot clean up media for this creation.",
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

    var prefix = userUid + "/" + creationId;
    var referencedPaths = [creation.imagePath, creation.audioPath].filter(
      function (path) {
        return typeof path === "string" && path.startsWith(prefix + "/");
      },
    );
    var stalePaths = [];
    var offset = 0;

    while (true) {
      var listResult = await supabase.storage.from(DRAFT_BUCKET).list(prefix, {
        limit: PAGE_SIZE,
        offset: offset,
      });

      if (listResult.error) {
        throw listResult.error;
      }

      var files = listResult.data || [];

      files.forEach(function (file) {
        if (
          !file.id ||
          typeof file.name !== "string" ||
          file.name.includes("/")
        ) {
          return;
        }

        var path = prefix + "/" + file.name;

        if (!referencedPaths.includes(path)) {
          stalePaths.push(path);
        }
      });

      if (files.length < PAGE_SIZE) {
        break;
      }

      offset += files.length;
    }

    for (var index = 0; index < stalePaths.length; index += DELETE_BATCH_SIZE) {
      var batch = stalePaths.slice(index, index + DELETE_BATCH_SIZE);
      var removalResult = await supabase.storage
        .from(DRAFT_BUCKET)
        .remove(batch);

      if (removalResult.error) {
        throw removalResult.error;
      }
    }

    return sendResponse(200, {
      success: true,
      message: "Unreferenced draft media removed.",
    });
  } catch (error) {
    console.error("Draft media cleanup error:", error);

    return sendResponse(500, {
      success: false,
      message: "Unable to remove replaced media.",
    });
  }
};
