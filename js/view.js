
import { db } from "./firebase.js";
import { supabase } from "./supabase.js";

import {
  doc,
  getDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Page elements
var loadingMessage = document.getElementById("loadingMessage");
var errorMessage = document.getElementById("errorMessage");
var errorText = document.getElementById("errorText");

var sharedMessage = document.getElementById("sharedMessage");
var shareActions = document.getElementById("shareActions");

var recipientName = document.getElementById("recipientName");
var senderName = document.getElementById("senderName");
var messageTitle = document.getElementById("messageTitle");
var messageContent = document.getElementById("messageContent");
var messageCategory = document.getElementById("messageCategory");
var mediaContainer = document.getElementById("sharedMedia");

// Get the message ID from the sharing link
var urlParams = new URLSearchParams(window.location.search);
var shareId = urlParams.get("id");

// Category names
function getCategoryName(category) {
  var categories = {
    love: "LOVE MESSAGE",
    birthday: "BIRTHDAY MESSAGE",
    apology: "APOLOGY MESSAGE",
    friendship: "FRIENDSHIP MESSAGE",
    anniversary: "ANNIVERSARY MESSAGE",
    celebration: "CELEBRATION MESSAGE",
  };

  return categories[category] || "SPECIAL MESSAGE";
}

// Show an error
function showViewError(message) {
  loadingMessage.hidden = true;
  sharedMessage.hidden = true;
  shareActions.hidden = true;

  errorText.textContent = message;
  errorMessage.hidden = false;
}

// Validate that a media path belongs to this published message
function isValidMediaPath(path, ownerUid) {
  if (typeof path !== "string" || !ownerUid || !shareId) {
    return false;
  }

  var expectedPrefix = ownerUid + "/" + shareId + "/";

  return path.startsWith(expectedPrefix) && path.length <= 500;
}

// Get public media URL
function getPublicMediaURL(path) {
  var result = supabase.storage.from("love-sms-published").getPublicUrl(path);

  return result.data.publicUrl;
}

// Display published photo
function displayPublishedImage(path, ownerUid) {
  if (!isValidMediaPath(path, ownerUid)) {
    return;
  }

  var imageURL = getPublicMediaURL(path);

  var image = document.createElement("img");

  image.className = "shared-photo";
  image.src = imageURL;
  image.alt = "Photo attached to this Love SMS message";
  image.loading = "lazy";

  image.addEventListener("error", function () {
    image.remove();
  });

  mediaContainer.appendChild(image);
}

// Display published audio
function displayPublishedAudio(path, ownerUid) {
  if (!isValidMediaPath(path, ownerUid)) {
    return;
  }

  var audioURL = getPublicMediaURL(path);

  var audio = document.createElement("audio");

  audio.className = "shared-audio";
  audio.controls = true;
  audio.preload = "metadata";

  var audioSource = document.createElement("source");

  audioSource.src = audioURL;

  audio.appendChild(audioSource);

  audio.addEventListener("error", function () {
    audio.remove();
  });

  mediaContainer.appendChild(audio);
}

// Display published media
function displayPublishedMedia(data) {
  // Clear previous media
  mediaContainer.innerHTML = "";

  if (data.imagePath) {
    displayPublishedImage(data.imagePath, data.ownerUid);
  }

  if (data.audioPath) {
    displayPublishedAudio(data.audioPath, data.ownerUid);
  }

  if (mediaContainer.children.length > 0) {
    mediaContainer.hidden = false;
  } else {
    mediaContainer.hidden = true;
  }
}

// Display the published message
function displayPublishedMessage(data) {
  recipientName.textContent = data.recipientName || "Someone special";

  senderName.textContent = data.senderName || "Someone who cares";

  messageTitle.textContent = data.title || "A Special Message";

  // Display message safely
  messageContent.textContent = data.message || "";

  messageCategory.textContent = getCategoryName(data.category);

  // Only allow supported themes and backgrounds
  var allowedThemes = ["rose", "purple", "gold", "dark"];

  var allowedBackgrounds = ["soft", "gradient", "sunset", "night"];

  var theme = allowedThemes.includes(data.theme) ? data.theme : "rose";

  var background = allowedBackgrounds.includes(data.background)
    ? data.background
    : "soft";

  sharedMessage.className =
    "shared-card theme-" + theme + " background-" + background;

  // Display photo and audio
  displayPublishedMedia(data);

  // Update page visibility
  loadingMessage.hidden = true;
  errorMessage.hidden = true;

  sharedMessage.hidden = false;
  shareActions.hidden = false;

  document.title = (data.title || "A Special Message") + " | Love SMS";
}

// Load the published message
async function loadPublishedMessage() {
  if (!shareId) {
    showViewError(
      "The sharing link is incomplete. Please check the link and try again.",
    );

    return;
  }

  try {
    var messageRef = doc(db, "published", shareId);

    var messageSnapshot = await getDoc(messageRef);

    if (!messageSnapshot.exists()) {
      showViewError("This message does not exist or may have been removed.");

      return;
    }

    var messageData = messageSnapshot.data();

    displayPublishedMessage(messageData);
  } catch (error) {
    console.error("Unable to load published message:", error);

    showViewError(
      "We couldn't load this message. Please check your internet connection and try again.",
    );
  }
}

// Start loading the message
loadPublishedMessage();
