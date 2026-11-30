
import { auth, db } from "./firebase.js";
import {
  clearTimedMessage,
  showTimedMessage,
  showTimedNotification,
} from "./messages.js";

import {
  addDoc,
  collection,
  serverTimestamp,
  doc,
  getDoc,
  deleteDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Page elements
var publishButton = document.getElementById("publishCreation");
var publishMessage = document.getElementById("publishMessage");

var publishModal = document.getElementById("publishModal");
var closePublishModal = document.getElementById("closePublishModal");

var shareLinkInput = document.getElementById("shareLink");
var copyShareLinkButton = document.getElementById("copyShareLink");
var shareWhatsAppButton = document.getElementById("shareWhatsApp");
var openSharedMessage = document.getElementById("openSharedMessage");

// Form elements
var recipientInput = document.getElementById("recipientName");
var senderInput = document.getElementById("senderName");
var titleInput = document.getElementById("messageTitle");
var messageInput = document.getElementById("messageContent");

var imageUpload = document.getElementById("imageUpload");
var audioUpload = document.getElementById("audioUpload");

// URL parameters
var urlParams = new URLSearchParams(window.location.search);
var editId = urlParams.get("edit");

// Display messages
function showPublishMessage(message, type, onExpire) {
  showTimedNotification(message, type, onExpire, "publish");
}

function showPublishValidation(message, type) {
  showTimedMessage(publishMessage, message, type);
}

function resetPublishButton() {
  publishButton.textContent = "Publish & Share";
  publishButton.classList.remove("is-success");
}

// Get template and saved media information
async function getPublishingTemplate(user) {
  var creationId = window.loveSmsCurrentCreationId || editId;

  if (creationId) {
    var draftSnapshot = await getDoc(doc(db, "creations", creationId));
    if (!draftSnapshot.exists()) {
      throw new Error("This creation could not be found.");
    }

    var draftData = draftSnapshot.data();

    if (draftData.ownerUid !== user.uid) {
      throw new Error("You cannot publish someone else's creation.");
    }

    return {
      templateId: draftData.templateId,
      category: draftData.category,
      creationId: creationId,
      hasMedia: Boolean(draftData.imagePath || draftData.audioPath),
    };
  }

  // New media must be saved to a draft first
  return {
    templateId: getSelectedTemplate().id,
    category: getSelectedTemplate().category,
    creationId: null,
    hasMedia: false,
  };
}

// Get selected template
function getSelectedTemplate() {
  var templateId = urlParams.get("template");

  var selectedTemplate = window.loveTemplates.find(function (template) {
    return template.id === templateId;
  });

  if (!selectedTemplate) {
    selectedTemplate = window.loveTemplates[0];
  }

  return selectedTemplate;
}

// Get selected theme
function getSelectedThemeForPublish() {
  var activeTheme = document.querySelector(".theme-option.active");

  return activeTheme ? activeTheme.getAttribute("data-theme") : "rose";
}

// Get selected background
function getSelectedBackgroundForPublish() {
  var activeBackground = document.querySelector(".background-option.active");

  return activeBackground
    ? activeBackground.getAttribute("data-background")
    : "soft";
}

// Publish creation
publishButton.addEventListener("click", async function () {
  resetPublishButton();

  var user = auth.currentUser;

  if (!user) {
    showPublishValidation(
      "Please log in before publishing your message.",
      "error",
    );
    return;
  }

  var currentCreationId = window.loveSmsCurrentCreationId || editId;

  if (
    currentCreationId &&
    (typeof window.isLoveSmsDraftSaved !== "function" ||
      !window.isLoveSmsDraftSaved())
  ) {
    showPublishValidation(
      "Please save your latest changes before publishing.",
      "error",
    );
    return;
  }

  var message = messageInput.value.trim();

  if (!message) {
    showPublishValidation("Please write your message first.", "error");
    return;
  }

  // Check for media that has not yet been saved
  if (
    (imageUpload && imageUpload.files.length > 0) ||
    (audioUpload && audioUpload.files.length > 0)
  ) {
    showPublishValidation(
      "Please save your draft first so your photo and audio are uploaded before publishing.",
      "error",
    );
    return;
  }

  clearTimedMessage(publishMessage);
  showPublishMessage("Preparing your message...", "info");

  publishButton.disabled = true;
  publishButton.textContent = "Publishing...";

  var publishSucceeded = false;
  var publishedRef = null;

  try {
    var templateInfo = await getPublishingTemplate(user);

    var publishedData = {
      ownerUid: user.uid,

      templateId: templateInfo.templateId,
      category: templateInfo.category,

      recipientName: recipientInput.value.trim(),
      senderName: senderInput.value.trim(),
      title: titleInput.value.trim(),
      message: message,

      theme: getSelectedThemeForPublish(),
      background: getSelectedBackgroundForPublish(),

      createdAt: serverTimestamp(),
      publishedAt: serverTimestamp(),
    };

    // Create the published message
    publishedRef = await addDoc(collection(db, "published"), publishedData);

    // Copy saved media into the public bucket when available
    if (templateInfo.hasMedia) {
      if (!templateInfo.creationId) {
        throw new Error(
          "Please save your message as a draft before publishing its media.",
        );
      }

      publishButton.textContent = "Publishing media...";

      showPublishMessage(
        "Uploading your photo and audio for sharing...",
        "info",
      );

      var idToken = await user.getIdToken();

      var mediaResponse = await fetch("/.netlify/functions/publish-media", {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + idToken,
        },

        body: JSON.stringify({
          creationId: templateInfo.creationId,
          shareId: publishedRef.id,
        }),
      });

      var mediaResponseText = await mediaResponse.text();
      var mediaResult;

      try {
        mediaResult = JSON.parse(mediaResponseText);
      } catch (parseError) {
        if (/timeout|timed out/i.test(mediaResponseText)) {
          console.warn(
            "Media publishing function timed out:",
            mediaResponse.status,
          );
          throw new Error(
            "Uploading your photo and audio took too long. Please check your connection and try again.",
          );
        }

        console.error(
          "Media publishing returned an invalid response:",
          mediaResponse.status,
          mediaResponseText.slice(0, 200),
          parseError,
        );
        throw new Error(
          "We couldn't upload your photo and audio right now. Please try again.",
        );
      }

      if (!mediaResponse.ok || !mediaResult.success) {
        throw new Error(
          mediaResult.message || "Unable to publish your photo or audio.",
        );
      }
    }

    // Prepare sharing link
    var shareURL =
      window.location.origin + "/pages/view.html?id=" + publishedRef.id;

    shareLinkInput.value = shareURL;
    openSharedMessage.href = shareURL;

    // Show success popup only after media publishing succeeds
    publishModal.hidden = false;

    showPublishMessage(
      "Your message has been published successfully!",
      "success",
      resetPublishButton,
    );
    publishButton.textContent = "Published";
    publishButton.classList.add("is-success");
    publishSucceeded = true;
  } catch (error) {
    console.error("Publishing error:", error);

    // Remove the published document if publishing failed
    if (publishedRef) {
      try {
        await deleteDoc(publishedRef);
      } catch (deleteError) {
        console.error("Unable to remove incomplete publication:", deleteError);
      }
    }

    showPublishMessage(
      error.message || "Unable to publish your message.",
      "error",
    );
  } finally {
    if (!publishSucceeded) {
      resetPublishButton();
    }
    publishButton.disabled = false;
  }
});

// Close popup
closePublishModal.addEventListener("click", function () {
  publishModal.hidden = true;
});

// Close popup when clicking outside
publishModal.addEventListener("click", function (event) {
  if (event.target === publishModal) {
    publishModal.hidden = true;
  }
});

// Close popup with Escape key
document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") {
    publishModal.hidden = true;
  }
});

// Copy sharing link
var copyFeedbackTimer;
var copyButtonLabel = copyShareLinkButton.innerHTML;

copyShareLinkButton.addEventListener("click", async function () {
  try {
    await navigator.clipboard.writeText(shareLinkInput.value);

    window.clearTimeout(copyFeedbackTimer);

    copyShareLinkButton.classList.remove("is-copied");

    copyShareLinkButton.innerHTML =
      '<svg class="copy-check-icon" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="m5 12 4 4L19 6"></path></svg>' +
      "<span>Copied!</span>";

    copyShareLinkButton.classList.add("is-copied");

    copyShareLinkButton.setAttribute("aria-label", "Link copied");

    copyFeedbackTimer = window.setTimeout(function () {
      copyShareLinkButton.classList.remove("is-copied");

      copyShareLinkButton.innerHTML = copyButtonLabel;

      copyShareLinkButton.removeAttribute("aria-label");
    }, 1800);
  } catch (error) {
    shareLinkInput.select();

    showTimedNotification("Please select and copy the link manually.", "error");
  }
});

// Share on WhatsApp
shareWhatsAppButton.addEventListener("click", function () {
  var recipient = recipientInput.value.trim();

  var shareText =
    "I created a special message for you" +
    (recipient ? ", " + recipient : "") +
    "! ❤️\n\n" +
    shareLinkInput.value;

  var whatsappURL = "https://wa.me/?text=" + encodeURIComponent(shareText);

  window.open(whatsappURL, "_blank");
});
