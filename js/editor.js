import { supabase } from "./supabase.js";
import { auth, db } from "./firebase.js";
import {
  clearTimedMessage,
  showInlineMessage,
  showTimedMessage,
  showTimedNotification,
} from "./messages.js";

import {
  addDoc,
  collection,
  serverTimestamp,
  doc,
  updateDoc,
  getDoc,
  deleteField
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// Get the selected template from the URL
var urlParams = new URLSearchParams(window.location.search);
var templateId = urlParams.get("template");
var editId = urlParams.get("edit");

// Store the existing creation ID when editing
var currentCreationId = editId;
var lastSavedDraftSignature = null;
var editorBaselineSignature = null;

window.loveSmsCurrentCreationId = currentCreationId;
window.isLoveSmsDraftSaved = function () {
  return Boolean(
    currentCreationId &&
      lastSavedDraftSignature &&
      lastSavedDraftSignature === getCurrentDraftSignature(),
  );
};

// Find the selected template
var selectedTemplate = window.loveTemplates.find(function (template) {
  return template.id === templateId;
});

// Use the love letter template if no valid template was selected
if (!selectedTemplate) {
  selectedTemplate = window.loveTemplates[0];
}

// Get form elements
var recipientName = document.getElementById("recipientName");
var senderName = document.getElementById("senderName");
var messageTitle = document.getElementById("messageTitle");
var messageContent = document.getElementById("messageContent");

var characterCount = document.getElementById("characterCount");

// Get preview elements
var previewEmoji = document.getElementById("previewEmoji");
var previewRecipient = document.getElementById("previewRecipient");
var previewTitle = document.getElementById("previewTitle");
var previewMessage = document.getElementById("previewMessage");
var previewSender = document.getElementById("previewSender");
var livePreview = document.getElementById("livePreview");

// Image upload elements
var imageUpload = document.getElementById("imageUpload");
var previewImage = document.getElementById("previewImage");
var previewImageContainer = document.getElementById("previewImageContainer");
var imageError = document.getElementById("imageError");
var removeImageButton = document.getElementById("removeImage");

// Audio upload elements
var audioUpload = document.getElementById("audioUpload");
var previewAudio = document.getElementById("previewAudio");
var audioPreviewContainer = document.getElementById("audioPreviewContainer");
var audioError = document.getElementById("audioError");
var removeAudioButton = document.getElementById("removeAudio");
var editorLoadError = document.getElementById("editorLoadError");

function showEditorLoadError(message) {
  editorLoadError.hidden = false;
  showInlineMessage(
    editorLoadError,
    message,
    "error",
    "auth-message editor-load-error",
  );
}

function showMediaMessage(element, message, type) {
  showTimedMessage(element, message, type, "auth-message image-error");
}

function clearMediaMessage(element) {
  clearTimedMessage(element, "auth-message image-error");
}

// Background options
var backgroundButtons = document.querySelectorAll(".background-option");

// Store the current audio URL
var currentAudioURL = null;
// Track selected files and saved media paths
var selectedImageFile = null;
var selectedAudioFile = null;

var savedImagePath = null;
var savedAudioPath = null;

var removeSavedImage = false;
var removeSavedAudio = false;

// Set default content from the selected template
function loadTemplate() {
  previewEmoji.innerHTML = selectedTemplate.icon;
  previewTitle.textContent = selectedTemplate.title;
  previewRecipient.textContent = selectedTemplate.subtitle;

  messageTitle.value = selectedTemplate.title;

  document.title = "Create " + selectedTemplate.title + " | Love SMS";

  changeTheme(selectedTemplate.theme || "rose");
  changeBackground(selectedTemplate.defaultBackground || "soft");

  //   livePreview.classList.add(selectedTemplate.background);

  updatePreview();
  editorBaselineSignature = getCurrentDraftSignature();
}

// Update the preview whenever the user types
function updatePreview() {
  var recipient = recipientName.value.trim();
  var sender = senderName.value.trim();
  var title = messageTitle.value.trim();
  var message = messageContent.value.trim();

  previewRecipient.textContent = recipient
    ? "To " + recipient
    : selectedTemplate.subtitle;

  previewSender.textContent = sender || "Your Name";

  previewTitle.textContent = title || selectedTemplate.title;

  previewMessage.textContent =
    message ||
    "Your beautiful message will appear here. Start typing in the editor to personalize it.";

  characterCount.textContent = messageContent.value.length;
}

// Listen for changes in the form
recipientName.addEventListener("input", updatePreview);
senderName.addEventListener("input", updatePreview);
messageTitle.addEventListener("input", updatePreview);
messageContent.addEventListener("input", updatePreview);

// Theme selection
var themeButtons = document.querySelectorAll(".theme-option");

function changeTheme(themeName) {
  // Remove all previous themes
  livePreview.classList.remove(
    "rose-preview",
    "purple-preview",
    "gold-preview",
    "dark-preview",
  );

  // Apply the new theme
  livePreview.classList.add(themeName + "-preview");

  // Remove active class from all theme buttons
  themeButtons.forEach(function (button) {
    button.classList.remove("active");
  });

  // Highlight the selected theme button
  var selectedButton = document.querySelector(
    '[data-theme="' + themeName + '"]',
  );

  if (selectedButton) {
    selectedButton.classList.add("active");
  }
}

themeButtons.forEach(function (button) {
  button.addEventListener("click", function () {
    var selectedTheme = button.getAttribute("data-theme");

    changeTheme(selectedTheme);
  });
});

// Reset the editor
var resetButton = document.getElementById("resetEditor");

resetButton.addEventListener("click", async function () {
  resetButton.disabled = true;

  try {
    // Delete saved image from Supabase
    if (savedImagePath) {
      await deleteMediaFromServer(savedImagePath);
      savedImagePath = null;
    }

    // Delete saved audio from Supabase
    if (savedAudioPath) {
      await deleteMediaFromServer(savedAudioPath);
      savedAudioPath = null;
    }

    recipientName.value = "";
    senderName.value = "";
    messageTitle.value = selectedTemplate.title;
    messageContent.value = "";

    clearSelectedImage();
    clearSelectedAudio();

    removeSavedImage = false;
    removeSavedAudio = false;

    changeTheme("rose");
    changeBackground("soft");

    updatePreview();

    showSaveMessage("Editor reset successfully.", "success");
  } catch (error) {
    console.error("Editor reset error:", error);

    showSaveMessage("Unable to remove saved media. Please try again.", "error");
  } finally {
    resetButton.disabled = false;
  }
});


// Display the selected image
function displaySelectedImage(file) {
  clearMediaMessage(imageError);

  // Check whether the selected file is an image
  var allowedTypes = ["image/jpeg", "image/png", "image/webp"];

  if (!allowedTypes.includes(file.type)) {
    showMediaMessage(
      imageError,
      "Please select a JPG, PNG or WebP image.",
      "error",
    );
    imageUpload.value = "";
    return;
  }

  // Check image size (5 MB maximum)
  var maxSize = 5 * 1024 * 1024;

  if (file.size > maxSize) {
    showMediaMessage(
      imageError,
      "Image is too large. Maximum size is 5 MB.",
      "error",
    );
    imageUpload.value = "";
    return;
  }
  
  selectedImageFile = file;
  removeSavedImage = false;

  // Read the image
  var reader = new FileReader();

  reader.onload = function (event) {
    previewImage.src = event.target.result;

    previewImageContainer.hidden = false;

    removeImageButton.hidden = false;
  };

  reader.onerror = function () {
    showMediaMessage(
      imageError,
      "Could not read this image. Try another one.",
      "error",
    );
  };

  reader.readAsDataURL(file);
}

// Listen for image selection
imageUpload.addEventListener("change", function () {
  var selectedFile = imageUpload.files[0];

  if (selectedFile) {
    displaySelectedImage(selectedFile);
  }
});

// Remove the selected image
function clearSelectedImage() {
  imageUpload.value = "";
  previewImage.src = "";
  previewImageContainer.hidden = true;
  removeImageButton.hidden = true;
  clearMediaMessage(imageError);

  selectedImageFile = null;
  removeSavedImage = true;
}

// Remove image button
removeImageButton.addEventListener("click", async function () {
  // If this is a newly selected image, cancel that selection
  if (selectedImageFile) {
    selectedImageFile = null;
    imageUpload.value = "";

    if (savedImagePath) {
      removeSavedImage = false;
      await loadPrivateMedia(savedImagePath, "image");
    } else {
      clearSelectedImage();
      removeSavedImage = false;
    }

    return;
  }

  // If an uploaded image exists, delete it from Supabase
  if (savedImagePath) {
    removeImageButton.disabled = true;
    clearMediaMessage(imageError);
    showTimedNotification("Removing image...", "info", undefined, "image-removal");

    try {
      await deleteMediaFromServer(savedImagePath);

      savedImagePath = null;

      clearSelectedImage();
      removeSavedImage = false;

      showTimedNotification(
        "Image removed successfully.",
        "success",
        undefined,
        "image-removal",
      );

    } catch (error) {
      console.error("Image deletion error:", error);

      showTimedNotification(
        "Unable to remove image. Please try again.",
        "error",
        undefined,
        "image-removal",
      );

    } finally {
      removeImageButton.disabled = false;
    }

    return;
  }

  clearSelectedImage();
  removeSavedImage = false;
});


// Display selected audio
function displaySelectedAudio(file) {
  clearMediaMessage(audioError);

  var allowedAudioTypes = [
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/ogg",
    "audio/mp4",
    "audio/x-m4a",
  ];

  if (!allowedAudioTypes.includes(file.type)) {
    showMediaMessage(
      audioError,
      "Please select a supported MP3, WAV, OGG or M4A audio file.",
      "error",
    );

    audioUpload.value = "";
    return;
  }

  // Maximum audio size: 10 MB
  var maxAudioSize = 10 * 1024 * 1024;

  if (file.size > maxAudioSize) {
    showMediaMessage(
      audioError,
      "Audio file is too large. Maximum size is 10 MB.",
      "error",
    );

    audioUpload.value = "";
    return;
  }

  selectedAudioFile = file;
  removeSavedAudio = false;

  // Remove the previous audio URL if one exists
  if (currentAudioURL) {
    URL.revokeObjectURL(currentAudioURL);
  }

  // Create a temporary URL for the selected audio
  currentAudioURL = URL.createObjectURL(file);

  previewAudio.src = currentAudioURL;

  audioPreviewContainer.hidden = false;
  removeAudioButton.hidden = false;
}

// Listen for audio selection
audioUpload.addEventListener("change", function () {
  var selectedAudio = audioUpload.files[0];

  if (selectedAudio) {
    displaySelectedAudio(selectedAudio);
  }
});

// Remove selected audio
function clearSelectedAudio() {
  previewAudio.pause();
  previewAudio.removeAttribute("src");
  previewAudio.load();

  audioPreviewContainer.hidden = true;
  removeAudioButton.hidden = true;
  audioUpload.value = "";
  clearMediaMessage(audioError);

  selectedAudioFile = null;
  removeSavedAudio = true;

  if (currentAudioURL) {
    URL.revokeObjectURL(currentAudioURL);
    currentAudioURL = null;
  }
}


// Audio removal button
removeAudioButton.addEventListener("click", async function () {
  // If this is a newly selected audio file, cancel that selection
  if (selectedAudioFile) {
    selectedAudioFile = null;
    audioUpload.value = "";

    if (currentAudioURL) {
      URL.revokeObjectURL(currentAudioURL);
      currentAudioURL = null;
    }

    if (savedAudioPath) {
      removeSavedAudio = false;
      await loadPrivateMedia(savedAudioPath, "audio");
    } else {
      clearSelectedAudio();
      removeSavedAudio = false;
    }

    return;
  }

  // If uploaded audio exists, delete it from Supabase
  if (savedAudioPath) {
    removeAudioButton.disabled = true;
    clearMediaMessage(audioError);
    showTimedNotification(
      "Removing audio...",
      "info",
      undefined,
      "audio-removal",
    );

    try {
      await deleteMediaFromServer(savedAudioPath);

      savedAudioPath = null;

      clearSelectedAudio();
      removeSavedAudio = false;

      showTimedNotification(
        "Audio removed successfully.",
        "success",
        undefined,
        "audio-removal",
      );

    } catch (error) {
      console.error("Audio deletion error:", error);

      showTimedNotification(
        "Unable to remove audio. Please try again.",
        "error",
        undefined,
        "audio-removal",
      );

    } finally {
      removeAudioButton.disabled = false;
    }

    return;
  }

  clearSelectedAudio();
  removeSavedAudio = false;
});


// Background customization
function changeBackground(backgroundName) {
  // Remove previous backgrounds
  livePreview.classList.remove(
    "bg-soft",
    "bg-gradient",
    "bg-sunset",
    "bg-night",
  );

  // Apply selected background
  livePreview.classList.add("bg-" + backgroundName);

  // Update active background button
  backgroundButtons.forEach(function (button) {
    button.classList.remove("active");
  });

  var selectedBackground = document.querySelector(
    '[data-background="' + backgroundName + '"]',
  );

  if (selectedBackground) {
    selectedBackground.classList.add("active");
  }
}

// Listen for background selection
backgroundButtons.forEach(function (button) {
  button.addEventListener("click", function () {
    var backgroundName = button.getAttribute("data-background");

    changeBackground(backgroundName);
  });
});

// Start the editor
// ======================================
// EDITOR AUTHENTICATION AND STARTUP
// ======================================

onAuthStateChanged(auth, function (user) {
  // Editing requires an authenticated account
  if (editId && !user) {
    window.location.replace("login.html");

    return;
  }

  // New creation
  if (!editId) {
    loadTemplate();

    return;
  }

  // Retrieve existing creation
  getDoc(doc(db, "creations", editId))
    .then(function (documentSnapshot) {
      if (!documentSnapshot.exists()) {
        showEditorLoadError("This creation could not be found.");

        window.setTimeout(function () {
          window.location.replace("dashboard.html");
        }, 5000);

        return;
      }

      var creationData = documentSnapshot.data();

      // Verify ownership
      if (creationData.ownerUid !== user.uid) {
        showEditorLoadError("You are not allowed to edit this creation.");

        window.setTimeout(function () {
          window.location.replace("dashboard.html");
        }, 5000);

        return;
      }

      // Restore the saved creation
      loadSavedCreation(creationData);
    })

    .catch(function (error) {
      console.error("Load saved creation error:", error);

      showEditorLoadError("Unable to open this creation. Please try again.");

      window.setTimeout(function () {
        window.location.replace("dashboard.html");
      }, 5000);
    });
});


// ======================================
// SUPABASE MEDIA UPLOAD SYSTEM
// ======================================

// Request permission to upload a file
async function uploadMediaFile(file, mediaType) {
  var user = auth.currentUser;

  if (!user) {
    throw new Error("Please log in before uploading media.");
  }

  var idToken = await user.getIdToken();

  var response = await fetch("/.netlify/functions/upload-media", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + idToken
    },
    body: JSON.stringify({
      creationId: currentCreationId,
      fileName: file.name,
      contentType: file.type,
      fileSize: file.size,
      mediaType: mediaType
    })
  });

  var result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to prepare upload.");
  }

  // Upload directly to the private Supabase bucket
  var uploadResult = await supabase.storage
    .from(result.bucket)
    .uploadToSignedUrl(
      result.path,
      result.token,
      file,
      {
        contentType: file.type,
        upsert: false
      }
    );

  if (uploadResult.error) {
    throw uploadResult.error;
  }

  return result.path;
}


// Get a temporary URL for an existing private media file
async function getPrivateMediaURL(filePath) {
  var user = auth.currentUser;

  if (!user) {
    throw new Error("Please log in to access this media.");
  }

  var idToken = await user.getIdToken();

  var response = await fetch("/.netlify/functions/get-media-url", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + idToken
    },
    body: JSON.stringify({
      creationId: currentCreationId,
      filePath: filePath
    })
  });

  var result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to retrieve media.");
  }

  return result.url;
}


// Upload newly selected media files
async function uploadSelectedMedia() {
  if (selectedImageFile) {
    var imagePath = await uploadMediaFile(selectedImageFile, "image");

    await updateDoc(doc(db, "creations", currentCreationId), {
      imagePath: imagePath,
      updatedAt: serverTimestamp(),
    });

    savedImagePath = imagePath;
    selectedImageFile = null;
    imageUpload.value = "";
    removeSavedImage = false;
  }

  if (selectedAudioFile) {
    var audioPath = await uploadMediaFile(selectedAudioFile, "audio");

    await updateDoc(doc(db, "creations", currentCreationId), {
      audioPath: audioPath,
      updatedAt: serverTimestamp(),
    });

    savedAudioPath = audioPath;
    selectedAudioFile = null;
    audioUpload.value = "";
    removeSavedAudio = false;
  }
}

async function cleanupReplacedMedia() {
  var user = auth.currentUser;

  if (!user || !currentCreationId) {
    throw new Error("Unable to verify saved media for cleanup.");
  }

  var idToken = await user.getIdToken();
  var response = await fetch("/.netlify/functions/cleanup-draft-media", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + idToken,
    },
    body: JSON.stringify({
      creationId: currentCreationId,
    }),
  });
  var result;

  try {
    result = await response.json();
  } catch (error) {
    throw new Error("Unable to remove replaced media. Please save again to retry.");
  }

  if (!response.ok || !result.success) {
    throw new Error(
      result.message || "Unable to remove replaced media. Please save again to retry.",
    );
  }
}


// Restore private media when opening a saved draft
async function loadPrivateMedia(filePath, mediaType) {
  try {
    var mediaURL = await getPrivateMediaURL(filePath);

    if (mediaType === "image") {
      previewImage.src = mediaURL;
      previewImageContainer.hidden = false;
      removeImageButton.hidden = false;
    }

    if (mediaType === "audio") {
      previewAudio.src = mediaURL;
      audioPreviewContainer.hidden = false;
      removeAudioButton.hidden = false;
    }

  } catch (error) {
    console.error("Load private media error:", error);

    if (mediaType === "image") {
      showMediaMessage(
        imageError,
        "Unable to load your saved image. Please try again.",
        "error",
      );
    }

    if (mediaType === "audio") {
      showMediaMessage(
        audioError,
        "Unable to load your saved audio. Please try again.",
        "error",
      );
    }
  }
}


// Delete an uploaded file from Supabase
async function deleteMediaFromServer(filePath) {
  var user = auth.currentUser;

  if (!user) {
    throw new Error("Please log in to remove saved media.");
  }

  var idToken = await user.getIdToken();

  var response = await fetch("/.netlify/functions/delete-media", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + idToken
    },
    body: JSON.stringify({
      creationId: currentCreationId,
      filePath: filePath
    })
  });

  var result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to delete media.");
  }

  return true;
}



// ======================================
// FIRESTORE SAVE DRAFT SYSTEM
// ======================================

// Get save elements
var saveDraftButton = document.getElementById("saveDraft");

// Get the currently selected theme
function getSelectedTheme() {
  var activeTheme = document.querySelector(".theme-option.active");

  if (activeTheme) {
    return activeTheme.getAttribute("data-theme");
  }

  return "rose";
}

// Get the currently selected background
function getSelectedBackground() {
  var activeBackground = document.querySelector(".background-option.active");

  if (activeBackground) {
    return activeBackground.getAttribute("data-background");
  }

  return "soft";
}

function getCurrentCreationData() {
  return {
    templateId: selectedTemplate.id,
    category: selectedTemplate.category,
    recipientName: recipientName.value.trim(),
    senderName: senderName.value.trim(),
    title: messageTitle.value.trim(),
    message: messageContent.value.trim(),
    theme: getSelectedTheme(),
    background: getSelectedBackground(),
  };
}

function getFileSignature(file) {
  return file
    ? {
        name: file.name,
        type: file.type,
        size: file.size,
        lastModified: file.lastModified,
      }
    : null;
}

function getCurrentDraftSignature() {
  return JSON.stringify({
    creation: getCurrentCreationData(),
    imagePath: removeSavedImage ? null : savedImagePath,
    audioPath: removeSavedAudio ? null : savedAudioPath,
    selectedImage: getFileSignature(selectedImageFile),
    selectedAudio: getFileSignature(selectedAudioFile),
    removeSavedImage: removeSavedImage,
    removeSavedAudio: removeSavedAudio,
  });
}

window.addEventListener("beforeunload", function (event) {
  if (
    editorBaselineSignature !== null &&
    editorBaselineSignature !== getCurrentDraftSignature()
  ) {
    event.preventDefault();
    event.returnValue = "";
  }
});

// Display save messages
function showSaveMessage(message, type, onExpire) {
  showTimedNotification(message, type, onExpire, "draft-save");
}

function resetSaveDraftButton() {
  saveDraftButton.textContent = currentCreationId ? "Save Changes" : "Save Draft";
  saveDraftButton.classList.remove("is-success");
}


// Save creation and upload media
saveDraftButton.addEventListener("click", async function () {
  resetSaveDraftButton();

  var user = auth.currentUser;

  if (!user) {
    showSaveMessage(
      "Please log in to save your creation.",
      "error"
    );

    return;
  }

  var creationData = getCurrentCreationData();

  showSaveMessage("Saving your creation...", "info");

  saveDraftButton.disabled = true;
  saveDraftButton.textContent = "Saving...";

  var saveSucceeded = false;

  try {
    var draftRef;

    // Save existing draft
    if (currentCreationId) {
      draftRef = doc(db, "creations", currentCreationId);

      var updateData = Object.assign({}, creationData, {
        updatedAt: serverTimestamp()
      });

      // Keep existing image unless removed
      if (removeSavedImage) {
        updateData.imagePath = deleteField();
        savedImagePath = null;
      } else if (savedImagePath) {
        updateData.imagePath = savedImagePath;
      }

      // Keep existing audio unless removed
      if (removeSavedAudio) {
        updateData.audioPath = deleteField();
        savedAudioPath = null;
      } else if (savedAudioPath) {
        updateData.audioPath = savedAudioPath;
      }

      await updateDoc(draftRef, updateData);

    } else {
      // Create a new draft first
      var newDraft = await addDoc(
        collection(db, "creations"),
        Object.assign({}, creationData, {
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );

      currentCreationId = newDraft.id;
      window.loveSmsCurrentCreationId = currentCreationId;

      draftRef = doc(db, "creations", currentCreationId);
    }

    // Upload selected images and audio
    await uploadSelectedMedia();

    await cleanupReplacedMedia();

    // Reset removal flags after successful save
    removeSavedImage = false;
    removeSavedAudio = false;

    if (
      JSON.stringify(getCurrentCreationData()) ===
        JSON.stringify(creationData) &&
      !selectedImageFile &&
      !selectedAudioFile
    ) {
      lastSavedDraftSignature = getCurrentDraftSignature();
      editorBaselineSignature = lastSavedDraftSignature;
    } else {
      lastSavedDraftSignature = null;
    }

    showSaveMessage(
      "Your creation and media have been saved successfully! ❤️",
      "success",
      resetSaveDraftButton
    );
    saveDraftButton.textContent = "Saved";
    saveDraftButton.classList.add("is-success");
    saveSucceeded = true;

  } catch (error) {
    console.error("Save creation error:", error);

    showSaveMessage(
      "Your draft may be saved, but a media upload failed. Please try again.",
      "error"
    );

  } finally {
    if (!saveSucceeded) {
      resetSaveDraftButton();
    }
    saveDraftButton.disabled = false;
  }
});


// ======================================
// LOAD SAVED CREATION
// ======================================

function loadSavedCreation(creationData) {
  // Find the original template
  var savedTemplate = window.loveTemplates.find(function (template) {
    return template.id === creationData.templateId;
  });

  if (!savedTemplate) {
    savedTemplate = window.loveTemplates[0];
  }

  selectedTemplate = savedTemplate;

  // Load the original template
  loadTemplate();

  // Restore message fields
  recipientName.value = creationData.recipientName || "";

  senderName.value = creationData.senderName || "";

  messageTitle.value = creationData.title || "";

  messageContent.value = creationData.message || "";

  // Restore customization
  changeTheme(creationData.theme || "rose");

  changeBackground(creationData.background || "soft");

  // Update the preview
  updatePreview();

  // Update page title
  document.title = "Edit Your Creation | Love SMS";

  // Update save button
  saveDraftButton.textContent = "Save Changes";

  // Restore saved media paths
  savedImagePath = creationData.imagePath || null;
  savedAudioPath = creationData.audioPath || null;

  removeSavedImage = false;
  removeSavedAudio = false;
  window.loveSmsCurrentCreationId = currentCreationId;
  lastSavedDraftSignature = getCurrentDraftSignature();
  editorBaselineSignature = lastSavedDraftSignature;

  // Load the saved image
  if (savedImagePath) {
    loadPrivateMedia(savedImagePath, "image");
  }

  // Load the saved audio
  if (savedAudioPath) {
    loadPrivateMedia(savedAudioPath, "audio");
  }
}
