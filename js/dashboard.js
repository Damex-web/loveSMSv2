import { auth, db } from "./firebase.js";
import { supabase } from "./supabase.js";
import {
  clearTimedMessage,
  showInlineMessage,
  showTimedNotification,
} from "./messages.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  collection,
  query,
  where,
  getDocs,
  getDoc,
  doc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Dashboard elements
var userName = document.getElementById("userName");
var accountName = document.getElementById("accountName");
var accountEmail = document.getElementById("accountEmail");
var logoutButton = document.getElementById("logoutButton");

// Creations elements
var creationsList = document.getElementById("creationsList");
var creationsLoading = document.getElementById("creationsLoading");
var dashboardEmpty = document.getElementById("dashboardEmpty");
var creationsError = document.getElementById("creationsError");
var publishedList = document.getElementById("publishedList");
var publishedLoading = document.getElementById("publishedLoading");
var publishedEmpty = document.getElementById("publishedEmpty");
var publishedError = document.getElementById("publishedError");
var lastPublishedMessageLink = document.getElementById(
  "lastPublishedMessageLink",
);
var isLoadingCreations = false;
var isLoadingPublished = false;

// Get category names
function getCategoryName(category) {
  var categories = {
    love: "Love & Romance",
    birthday: "Birthday",
    apology: "Apology",
    friendship: "Friendship",
    anniversary: "Anniversary",
    celebration: "Celebration",
  };

  return categories[category] || "Special Message";
}

// Format creation date
function formatDate(timestamp) {
  if (!timestamp || !timestamp.toDate) {
    return "Recently saved";
  }

  return timestamp.toDate().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Display error messages
function showCreationsError(message) {
  showInlineMessage(creationsError, message, "error");
}

function showPublishedError(message) {
  showInlineMessage(publishedError, message, "error");
}

function getTimestampDate(timestamp) {
  if (!timestamp) {
    return null;
  }

  if (typeof timestamp.toDate === "function") {
    return timestamp.toDate();
  }

  var date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date;
}

function createPublishedAction(label, className, iconPath) {
  var button = document.createElement("button");
  button.type = "button";
  button.className = "published-action " + className;
  button.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    iconPath +
    "</svg><span></span>";
  button.querySelector("span").textContent = label;
  return button;
}

function getPublishedMessageUrl(shareId) {
  return (
    window.location.origin +
    "/pages/view.html?id=" +
    encodeURIComponent(shareId)
  );
}

function getPublishedMediaUrl(path, ownerUid, shareId) {
  var expectedPrefix = ownerUid + "/" + shareId + "/";

  if (
    typeof path !== "string" ||
    !ownerUid ||
    !path.startsWith(expectedPrefix) ||
    path.length > 500
  ) {
    return null;
  }

  return supabase.storage.from("love-sms-published").getPublicUrl(path).data
    .publicUrl;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  var temporaryInput = document.createElement("textarea");
  temporaryInput.value = text;
  temporaryInput.setAttribute("readonly", "");
  temporaryInput.style.position = "fixed";
  temporaryInput.style.opacity = "0";
  document.body.appendChild(temporaryInput);
  temporaryInput.select();

  var copied = document.execCommand("copy");
  temporaryInput.remove();

  if (!copied) {
    throw new Error("Clipboard access is unavailable.");
  }
}

function createPublishedCard(published, user) {
  var shareId = published.id;
  var shareUrl = getPublishedMessageUrl(shareId);
  var card = document.createElement("article");
  card.className = "published-card";

  var imageUrl = getPublishedMediaUrl(
    published.imagePath,
    published.ownerUid,
    shareId,
  );

  if (imageUrl) {
    var image = document.createElement("img");
    image.className = "published-card-image";
    image.src = imageUrl;
    image.alt = "Photo attached to " + (published.title || "published message");
    image.loading = "lazy";
    image.addEventListener("error", function () {
      image.replaceWith(createPublishedImagePlaceholder());
    });
    card.appendChild(image);
  } else {
    card.appendChild(createPublishedImagePlaceholder());
  }

  var content = document.createElement("div");
  content.className = "published-card-content";

  var title = document.createElement("h3");
  title.textContent = published.title || "Untitled Message";
  content.appendChild(title);

  var meta = document.createElement("p");
  meta.className = "published-card-meta";
  var publishedDate = getTimestampDate(
    published.publishedAt || published.createdAt,
  );
  meta.textContent =
    getCategoryName(published.category) +
    " · Published: " +
    (publishedDate
      ? publishedDate.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : "Recently");
  content.appendChild(meta);

  var excerpt = document.createElement("p");
  excerpt.className = "published-card-excerpt";
  excerpt.textContent = published.message || "A special message to share.";
  content.appendChild(excerpt);

  var badges = document.createElement("div");
  badges.className = "published-card-badges";

  if (published.imagePath) {
    var photoBadge = document.createElement("span");
    photoBadge.className = "published-media-badge photo";
    photoBadge.textContent = "♥ Photo";
    badges.appendChild(photoBadge);
  }

  if (published.audioPath) {
    var audioBadge = document.createElement("span");
    audioBadge.className = "published-media-badge";
    audioBadge.textContent = "♫ Audio";
    badges.appendChild(audioBadge);
  }

  if (badges.children.length > 0) {
    content.appendChild(badges);
  }

  card.appendChild(content);

  var actions = document.createElement("div");
  actions.className = "published-card-actions";

  var viewButton = document.createElement("a");
  viewButton.className = "published-action view";
  viewButton.href = "view.html?id=" + encodeURIComponent(shareId);
  viewButton.target = "_blank";
  viewButton.rel = "noopener noreferrer";
  viewButton.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"></path><circle cx="12" cy="12" r="3"></circle></svg><span>View</span>';
  actions.appendChild(viewButton);

  var copyButton = createPublishedAction(
    "Copy Link",
    "copy",
    '<rect x="8" y="8" width="13" height="13" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"></path>',
  );
  copyButton.addEventListener("click", async function () {
    copyButton.disabled = true;
    try {
      await copyTextToClipboard(shareUrl);
      showTimedNotification("Link copied to clipboard.", "success");
    } catch (error) {
      console.error("Copy published link error:", error);
      showTimedNotification(
        "Unable to copy the link. Please try again.",
        "error",
      );
    } finally {
      copyButton.disabled = false;
    }
  });
  actions.appendChild(copyButton);

  var shareButton = createPublishedAction(
    "Share",
    "share",
    '<circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4"></path>',
  );
  shareButton.addEventListener("click", function () {
    var shareText =
      "I created a special message for you" +
      (published.recipientName ? ", " + published.recipientName : "") +
      "! ❤️\n\n" +
      shareUrl;

    if (navigator.share) {
      navigator
        .share({
          title: published.title || "A special message",
          text: shareText,
          url: shareUrl,
        })
        .catch(function (error) {
          if (error.name !== "AbortError") {
            console.error("Share published message error:", error);
            showTimedNotification("Unable to share this message.", "error");
          }
        });
      return;
    }

    window.open(
      "https://wa.me/?text=" + encodeURIComponent(shareText),
      "_blank",
      "noopener,noreferrer",
    );
  });
  actions.appendChild(shareButton);

  var deleteButton = createPublishedAction(
    "Delete",
    "delete",
    '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"></path>',
  );
  deleteButton.addEventListener("click", async function () {
    if (!confirm("Are you sure you want to delete this published message?")) {
      return;
    }

    deleteButton.disabled = true;
    deleteButton.querySelector("span").textContent = "Deleting...";
    var outcomeUnknown = false;

    try {
      var idToken = await user.getIdToken();
      var response;

      try {
        response = await fetch("/.netlify/functions/delete-published", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + idToken,
          },
          body: JSON.stringify({ shareId: shareId }),
        });
      } catch (requestError) {
        outcomeUnknown = true;
        throw requestError;
      }

      var result;
      try {
        result = await response.json();
      } catch (parseError) {
        outcomeUnknown = true;
        throw new Error("Unable to confirm published message deletion.");
      }

      if (response.status === 404) {
        outcomeUnknown = true;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || "Unable to delete published message.",
        );
      }

      removePublishedCard(card);
      showTimedNotification(
        "Published message deleted successfully.",
        "success",
      );
    } catch (error) {
      if (outcomeUnknown) {
        try {
          var publishedSnapshot = await getDoc(doc(db, "published", shareId));
          if (!publishedSnapshot.exists()) {
            removePublishedCard(card);
            showTimedNotification(
              "Published message deleted successfully.",
              "success",
            );
            return;
          }
        } catch (verificationError) {
          console.error(
            "Unable to verify published message deletion:",
            verificationError,
          );
        }
      }

      console.error("Delete published message error:", error);
      deleteButton.disabled = false;
      deleteButton.querySelector("span").textContent = "Delete";
      showTimedNotification(
        "Unable to delete published message. Please try again.",
        "error",
      );
    }
  });
  actions.appendChild(deleteButton);

  card.appendChild(actions);
  return card;
}

function createPublishedImagePlaceholder() {
  var placeholder = document.createElement("div");
  placeholder.className = "published-card-image-placeholder";
  placeholder.setAttribute("aria-hidden", "true");
  placeholder.textContent = "♥";
  return placeholder;
}

function removePublishedCard(card) {
  card.remove();
  if (publishedList.children.length === 0) {
    publishedEmpty.hidden = false;
    lastPublishedMessageLink.hidden = true;
  }
}

function loadPublishedCreations(user) {
  if (isLoadingPublished) {
    return;
  }

  publishedLoading.hidden = false;
  publishedEmpty.hidden = true;
  lastPublishedMessageLink.hidden = true;
  publishedList.innerHTML = "";
  clearTimedMessage(publishedError);
  isLoadingPublished = true;

  user
    .getIdToken()
    .then(function (idToken) {
      return fetch("/.netlify/functions/list-published", {
        headers: {
          Authorization: "Bearer " + idToken,
        },
      });
    })
    .then(async function (response) {
      var result;

      try {
        result = await response.json();
      } catch (error) {
        throw new Error(
          "Published messages service returned an invalid response.",
        );
      }

      if (
        !response.ok ||
        !result.success ||
        !Array.isArray(result.publications)
      ) {
        throw new Error(result.message || "Unable to load published messages.");
      }

      return result;
    })
    .then(function (result) {
      publishedLoading.hidden = true;

      if (result.publications.length === 0) {
        publishedEmpty.hidden = false;
        return;
      }

      lastPublishedMessageLink.href =
        "view.html?id=" + encodeURIComponent(result.publications[0].id);
      lastPublishedMessageLink.hidden = false;

      result.publications.forEach(function (publication) {
        publishedList.appendChild(createPublishedCard(publication, user));
      });
    })
    .catch(function (error) {
      console.error("Load published messages error:", error);
      publishedLoading.hidden = true;
      showPublishedError(
        "Unable to load your published messages. Please refresh and try again.",
      );
    })
    .finally(function () {
      isLoadingPublished = false;
    });
}

// Load user's saved creations
function loadCreations(user) {
  if (isLoadingCreations) {
    return;
  }

  creationsLoading.hidden = false;
  creationsList.innerHTML = "";
  dashboardEmpty.hidden = true;
  clearTimedMessage(creationsError);
  isLoadingCreations = true;
  var creationsQuery = query(
    collection(db, "creations"),
    where("ownerUid", "==", user.uid),
  );

  getDocs(creationsQuery)
    .then(function (snapshot) {
      creationsLoading.hidden = true;

      if (snapshot.empty) {
        dashboardEmpty.hidden = false;
        return;
      }

      var creationDocuments = snapshot.docs
        .slice()
        .sort(function (firstDocument, secondDocument) {
          var firstDate = getTimestampDate(firstDocument.data().updatedAt);
          var secondDate = getTimestampDate(secondDocument.data().updatedAt);

          return (
            (secondDate ? secondDate.getTime() : 0) -
            (firstDate ? firstDate.getTime() : 0)
          );
        });

      creationDocuments.forEach(function (documentSnapshot) {
        var creation = documentSnapshot.data();
        var creationId = documentSnapshot.id;

        // Create card
        var card = document.createElement("div");
        card.className = "creation-card";

        // Creation title
        var title = document.createElement("h3");
        title.textContent = creation.title || "Untitled Creation";

        // Recipient
        var recipient = document.createElement("p");
        recipient.textContent = creation.recipientName
          ? "To: " + creation.recipientName
          : "No recipient added";

        // Category
        var category = document.createElement("span");
        category.className = "creation-category";
        category.textContent = getCategoryName(creation.category);

        // Date
        var date = document.createElement("p");
        date.className = "creation-date";
        date.textContent = "Saved: " + formatDate(creation.updatedAt);

        // Edit button
        var editButton = document.createElement("button");

        editButton.type = "button";
        editButton.className = "edit-creation";
        editButton.textContent = "Edit Draft";

        editButton.addEventListener("click", function () {
          window.location.href =
            "create.html?edit=" + encodeURIComponent(creationId);
        });

        // Delete button
        var deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "delete-creation";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", async function () {
          var confirmDelete = confirm(
            "Are you sure you want to delete this creation?",
          );

          if (!confirmDelete) {
            return;
          }

          deleteButton.disabled = true;
          deleteButton.textContent = "Deleting...";

          var deletionOutcomeUnknown = false;

          try {
            var idToken = await user.getIdToken();
            var response;

            try {
              response = await fetch("/.netlify/functions/delete-creation", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: "Bearer " + idToken,
                },
                body: JSON.stringify({
                  creationId: creationId,
                }),
              });
            } catch (requestError) {
              deletionOutcomeUnknown = true;
              throw requestError;
            }

            var result;

            try {
              result = await response.json();
            } catch (parseError) {
              deletionOutcomeUnknown = true;
              console.warn(
                "Delete function returned a non-JSON response; verifying deletion.",
                response.status,
              );
              throw new Error("Unable to confirm creation deletion.");
            }

            if (!response.ok || !result.success) {
              throw new Error(result.message || "Unable to delete creation.");
            }

            card.remove();

            if (creationsList.children.length === 0) {
              dashboardEmpty.hidden = false;
            }

            showTimedNotification("Creation deleted successfully.", "success");
          } catch (error) {
            if (deletionOutcomeUnknown) {
              try {
                var creationSnapshot = await getDoc(
                  doc(db, "creations", creationId),
                );

                if (!creationSnapshot.exists()) {
                  card.remove();

                  if (creationsList.children.length === 0) {
                    dashboardEmpty.hidden = false;
                  }

                  showTimedNotification(
                    "Creation deleted successfully.",
                    "success",
                  );
                  return;
                }
              } catch (verificationError) {
                console.error(
                  "Unable to verify creation deletion:",
                  verificationError,
                );
              }
            }

            console.error("Delete creation error:", error);

            deleteButton.disabled = false;
            deleteButton.textContent = "Delete";

            showTimedNotification(
              "Unable to delete creation. Please try again.",
              "error",
            );
          }
        });

        // Add elements to card
        card.appendChild(title);
        card.appendChild(recipient);
        card.appendChild(category);
        card.appendChild(date);
        card.appendChild(editButton);
        card.appendChild(deleteButton);

        creationsList.appendChild(card);
      });
    })

    .catch(function (error) {
      console.error("Load creations error:", error);

      creationsLoading.hidden = true;

      showCreationsError(
        "Unable to load your creations. Please refresh and try again.",
      );
    })
    .finally(function () {
      isLoadingCreations = false;
    });
}

// Check login session
onAuthStateChanged(auth, function (user) {
  if (user) {
    var name = user.displayName || "Friend";

    userName.textContent = name;
    accountName.textContent = name;
    accountEmail.textContent = user.email || "No email available";

    // Load saved creations
    loadCreations(user);
    loadPublishedCreations(user);
  } else {
    window.location.replace("login.html");
  }
});

// Logout
logoutButton.addEventListener("click", function () {
  logoutButton.disabled = true;
  logoutButton.textContent = "Logging out...";

  signOut(auth)
    .then(function () {
      window.location.replace("login.html");
    })

    .catch(function (error) {
      console.error("Logout error:", error);

      logoutButton.disabled = false;
      logoutButton.textContent = "Log Out";

      showTimedNotification("Unable to log out. Please try again.", "error");
    });
});
