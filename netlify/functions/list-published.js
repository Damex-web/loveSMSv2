const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const PAGE_SIZE = 12;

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

function toMilliseconds(timestamp) {
  return timestamp && typeof timestamp.toMillis === "function"
    ? timestamp.toMillis()
    : null;
}

exports.handler = async function (event) {
  if (event.httpMethod !== "GET") {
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

    var decodedToken = await getAuth().verifyIdToken(authorization.substring(7));
    var publishedQuery = getFirestore()
      .collection("published")
      .where("ownerUid", "==", decodedToken.uid)
      .orderBy("publishedAt", "desc")
      .limit(PAGE_SIZE + 1);
    var cursorId =
      event.queryStringParameters && event.queryStringParameters.cursor;

    if (cursorId) {
      if (!/^[A-Za-z0-9_-]{1,150}$/.test(cursorId)) {
        return sendResponse(400, {
          success: false,
          message: "Invalid page cursor.",
        });
      }

      var cursorSnapshot = await getFirestore()
        .collection("published")
        .doc(cursorId)
        .get();

      if (
        !cursorSnapshot.exists ||
        cursorSnapshot.data().ownerUid !== decodedToken.uid
      ) {
        return sendResponse(400, {
          success: false,
          message: "Invalid page cursor.",
        });
      }

      publishedQuery = publishedQuery.startAfter(cursorSnapshot);
    }

    var snapshot = await publishedQuery.get();
    var hasMore = snapshot.docs.length > PAGE_SIZE;
    var pageDocuments = snapshot.docs.slice(0, PAGE_SIZE);

    var publications = pageDocuments.map(function (documentSnapshot) {
      var publication = documentSnapshot.data();

      return {
        id: documentSnapshot.id,
        ownerUid: publication.ownerUid,
        title: publication.title || "",
        recipientName: publication.recipientName || "",
        message: publication.message || "",
        category: publication.category || "",
        imagePath: publication.imagePath || null,
        audioPath: publication.audioPath || null,
        publishedAt: toMilliseconds(publication.publishedAt),
        createdAt: toMilliseconds(publication.createdAt),
      };
    });

    return sendResponse(200, {
      success: true,
      publications: publications,
      nextCursor:
        hasMore && pageDocuments.length > 0
          ? pageDocuments[pageDocuments.length - 1].id
          : null,
    });
  } catch (error) {
    console.error("List published messages error:", error);

    return sendResponse(500, {
      success: false,
      message: "Unable to load your published messages.",
    });
  }
};
