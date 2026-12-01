const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { createClient } = require("@supabase/supabase-js");
const { randomUUID } = require("crypto");

const DRAFT_BUCKET = "love-sms-drafts";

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

async function restoreMedia(supabase, mediaBackups) {
  var restorationErrors = [];

  for (var i = 0; i < mediaBackups.length; i += 1) {
    var backup = mediaBackups[i];
    try {
      var result = await supabase.storage
        .from(DRAFT_BUCKET)
        .move(backup.backupPath, backup.path);

      if (result.error) {
        restorationErrors.push(result.error);
      }
    } catch (error) {
      restorationErrors.push(error);
    }
  }

  return restorationErrors;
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

    var creationRef = getFirestore().collection("creations").doc(creationId);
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
        message: "You cannot delete this creation.",
      });
    }

    var referencedPaths = [creation.imagePath, creation.audioPath].filter(
      function (path, index, paths) {
        return path && paths.indexOf(path) === index;
      },
    );
    var expectedPrefix = userUid + "/" + creationId + "/";

    if (
      referencedPaths.some(function (path) {
        return (
          typeof path !== "string" ||
          !path.startsWith(expectedPrefix) ||
          path.length > 500
        );
      })
    ) {
      throw new Error("Creation contains an invalid media path.");
    }

    var supabase = null;
    var mediaBackups = [];
    var creationDeleted = false;

    try {
      var supabaseUrl = process.env.SUPABASE_URL;
      var supabaseSecret = process.env.SUPABASE_SECRET_KEY;

      if (!supabaseUrl || !supabaseSecret) {
        throw new Error("Supabase server credentials are missing.");
      }

      supabase = createClient(supabaseUrl, supabaseSecret, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

      var mediaPaths = [];
      var mediaPrefix = userUid + "/" + creationId;
      var offset = 0;
      var pageSize = 1000;

      while (true) {
        var listResult = await supabase.storage
          .from(DRAFT_BUCKET)
          .list(mediaPrefix, {
            limit: pageSize,
            offset: offset,
          });

        if (listResult.error) {
          throw listResult.error;
        }

        var listedFiles = listResult.data || [];
        listedFiles.forEach(function (file) {
          if (
            file.id &&
            typeof file.name === "string" &&
            !file.name.includes("/")
          ) {
            mediaPaths.push(mediaPrefix + "/" + file.name);
          }
        });

        if (listedFiles.length < pageSize) {
          break;
        }

        offset += listedFiles.length;
      }

      var backupRoot =
        userUid + "/.delete-backups/" + creationId + "/" + randomUUID();
      var moveResults = await Promise.all(
        mediaPaths.map(async function (path, index) {
          var fileName = path.substring(path.lastIndexOf("/") + 1);
          var backupPath = backupRoot + "/" + index + "-" + fileName;

          try {
            var result = await supabase.storage
              .from(DRAFT_BUCKET)
              .move(path, backupPath);

            return {
              path: path,
              backupPath: backupPath,
              error: result.error,
            };
          } catch (error) {
            return {
              path: path,
              backupPath: backupPath,
              error: error,
            };
          }
        }),
      );

      mediaBackups = moveResults.filter(function (result) {
        return !result.error;
      });

      var moveError = moveResults.find(function (result) {
        return result.error;
      });

      if (moveError) {
        throw moveError.error;
      }

      try {
        await creationRef.delete();
        creationDeleted = true;
      } catch (deleteError) {
        var deletionCheck = await creationRef.get();

        if (deletionCheck.exists) {
          throw deleteError;
        }

        creationDeleted = true;
      }

      if (mediaBackups.length > 0) {
        try {
          var cleanupResult = await supabase.storage.from(DRAFT_BUCKET).remove(
            mediaBackups.map(function (backup) {
              return backup.backupPath;
            }),
          );

          if (cleanupResult.error) {
            console.error(
              "Unable to remove temporary media backups:",
              cleanupResult.error,
            );
          }
        } catch (cleanupError) {
          console.error(
            "Unable to remove temporary media backups:",
            cleanupError,
          );
        }
      }

      return sendResponse(200, {
        success: true,
        message: "Creation deleted successfully.",
      });
    } catch (error) {
      if (!creationDeleted && supabase && mediaBackups.length > 0) {
        try {
          var restorationErrors = await restoreMedia(supabase, mediaBackups);

          if (restorationErrors.length > 0) {
            console.error(
              "Unable to restore all creation media:",
              restorationErrors,
            );
          }
        } catch (restorationError) {
          console.error("Unable to restore creation media:", restorationError);
        }
      }

      throw error;
    }
  } catch (error) {
    console.error("Delete creation error:", error);

    return sendResponse(500, {
      success: false,
      message: "Unable to delete creation. Please try again.",
    });
  }
};
