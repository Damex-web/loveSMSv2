const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { createClient } = require("@supabase/supabase-js");
const { randomUUID } = require("crypto");

const PUBLISHED_BUCKET = "love-sms-published";
const PAGE_SIZE = 1000;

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

  for (var index = 0; index < mediaBackups.length; index += 1) {
    var backup = mediaBackups[index];

    try {
      var result = await supabase.storage
        .from(PUBLISHED_BUCKET)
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

    var shareId = body.shareId;

    if (
      typeof shareId !== "string" ||
      !/^[A-Za-z0-9_-]{1,150}$/.test(shareId)
    ) {
      return sendResponse(400, {
        success: false,
        message: "Invalid published message ID.",
      });
    }

    var publishedRef = getFirestore().collection("published").doc(shareId);
    var publishedSnapshot = await publishedRef.get();

    if (!publishedSnapshot.exists) {
      return sendResponse(404, {
        success: false,
        message: "Published message not found.",
      });
    }

    var published = publishedSnapshot.data();

    if (published.ownerUid !== userUid) {
      return sendResponse(403, {
        success: false,
        message: "You cannot delete this published message.",
      });
    }

    var expectedPrefix = userUid + "/" + shareId + "/";
    var referencedPaths = [published.imagePath, published.audioPath].filter(
      function (path) {
        return path !== undefined && path !== null;
      },
    );

    if (
      referencedPaths.some(function (path) {
        return (
          typeof path !== "string" ||
          !path.startsWith(expectedPrefix) ||
          path.length > 500
        );
      })
    ) {
      throw new Error("Published message contains an invalid media path.");
    }

    var supabaseUrl = process.env.SUPABASE_URL;
    var supabaseSecret = process.env.SUPABASE_SECRET_KEY;
    var supabase = null;
    var mediaBackups = [];
    var publishedDeleted = false;

    try {
      if (!supabaseUrl || !supabaseSecret) {
        throw new Error("Supabase server credentials are missing.");
      }

      supabase = createClient(supabaseUrl, supabaseSecret, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      });

      var prefix = userUid + "/" + shareId;
      var mediaPaths = [];
      var offset = 0;

      while (true) {
        var listResult = await supabase.storage
          .from(PUBLISHED_BUCKET)
          .list(prefix, {
            limit: PAGE_SIZE,
            offset: offset,
          });

        if (listResult.error) {
          throw listResult.error;
        }

        var files = listResult.data || [];
        files.forEach(function (file) {
          if (
            file.id &&
            typeof file.name === "string" &&
            !file.name.includes("/")
          ) {
            mediaPaths.push(prefix + "/" + file.name);
          }
        });

        if (files.length < PAGE_SIZE) {
          break;
        }

        offset += files.length;
      }

      var backupRoot =
        userUid + "/.delete-backups/" + shareId + "/" + randomUUID();
      var moveResults = await Promise.all(
        mediaPaths.map(async function (path, index) {
          var fileName = path.substring(path.lastIndexOf("/") + 1);
          var backupPath = backupRoot + "/" + index + "-" + fileName;

          try {
            var result = await supabase.storage
              .from(PUBLISHED_BUCKET)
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
        await publishedRef.delete();
        publishedDeleted = true;
      } catch (deleteError) {
        var deletionCheck = await publishedRef.get();

        if (deletionCheck.exists) {
          throw deleteError;
        }

        publishedDeleted = true;
      }

      if (mediaBackups.length > 0) {
        try {
          var cleanupResult = await supabase.storage
            .from(PUBLISHED_BUCKET)
            .remove(
              mediaBackups.map(function (backup) {
                return backup.backupPath;
              }),
            );

          if (cleanupResult.error) {
            console.error(
              "Unable to remove temporary published media backups:",
              cleanupResult.error,
            );
          }
        } catch (cleanupError) {
          console.error(
            "Unable to remove temporary published media backups:",
            cleanupError,
          );
        }
      }

      return sendResponse(200, {
        success: true,
        message: "Published message deleted successfully.",
      });
    } catch (error) {
      if (!publishedDeleted && supabase && mediaBackups.length > 0) {
        var restorationErrors = await restoreMedia(supabase, mediaBackups);

        if (restorationErrors.length > 0) {
          console.error(
            "Unable to restore all published media:",
            restorationErrors,
          );
        }
      }

      throw error;
    }
  } catch (error) {
    console.error("Delete published message error:", error);

    return sendResponse(500, {
      success: false,
      message: "Unable to delete published message. Please try again.",
    });
  }
};
