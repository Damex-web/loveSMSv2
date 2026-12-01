const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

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

    var decodedToken = await getAuth().verifyIdToken(
      authorization.substring(7),
    );
    var snapshot = await getFirestore()
      .collection("published")
      .where("ownerUid", "==", decodedToken.uid)
      .get();

    var publications = snapshot.docs.map(function (documentSnapshot) {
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

    publications.sort(function (firstPublication, secondPublication) {
      return (
        (secondPublication.publishedAt || secondPublication.createdAt || 0) -
        (firstPublication.publishedAt || firstPublication.createdAt || 0)
      );
    });

    return sendResponse(200, {
      success: true,
      publications: publications,
    });
  } catch (error) {
    console.error("List published messages error:", error);

    return sendResponse(500, {
      success: false,
      message: "Unable to load your published messages.",
    });
  }
};
