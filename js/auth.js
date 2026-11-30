// dont forget to remove all the console log statements from the code before deploying it to production.

import { auth, db } from "./firebase.js";
import { rememberDeviceAccount } from "./device-account.js";
import {
  clearTimedMessage,
  showTimedMessage,
  showTimedNotification,
} from "./messages.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

var signupForm = document.getElementById("signupForm");
var loginForm = document.getElementById("loginForm");

var authMessage = document.getElementById("authMessage");

document
  .querySelectorAll("[data-password-toggle]")
  .forEach(function (toggleButton) {
    toggleButton.addEventListener("click", function () {
      var inputId = toggleButton.getAttribute("data-password-toggle");
      var passwordInput = document.getElementById(inputId);
      var isVisible = passwordInput.type === "text";

      passwordInput.type = isVisible ? "password" : "text";
      toggleButton.setAttribute("aria-pressed", String(!isVisible));
      toggleButton.setAttribute(
        "aria-label",
        isVisible ? "Show password" : "Hide password",
      );
    });
  });

// Display messages
function showMessage(message, type) {
  showTimedMessage(authMessage, message, type);
}

function showAuthNotification(message, type) {
  showTimedNotification(message, type);
}

// Firebase error messages
function getErrorMessage(errorCode) {
  var messages = {
    "auth/email-already-in-use": "This email already has an account.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password":
      "Your password is too weak. Use at least 6 characters.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
    "auth/network-request-failed":
      "Network error. Check your internet connection.",
  };

  return messages[errorCode] || "Something went wrong. Please try again.";
}

function ensureUserProfile(user) {
  var profileRef = doc(db, "users", user.uid);

  return getDoc(profileRef).then(function (profileSnapshot) {
    if (profileSnapshot.exists()) {
      return;
    }

    return setDoc(profileRef, {
      displayName: user.displayName || "",
      email: user.email || "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

if (signupForm) {
  signupForm.addEventListener("submit", function (event) {
    event.preventDefault();

    var fullName = document.getElementById("fullName").value.trim();
    var email = document.getElementById("signupEmail").value.trim();
    var password = document.getElementById("signupPassword").value;
    var confirmPassword = document.getElementById("confirmPassword").value;

    var signupButton = document.getElementById("signupButton");

    if (!fullName) {
      showMessage("Please enter your name.", "error");
      return;
    }

    if (password !== confirmPassword) {
      showMessage("Your passwords do not match.", "error");
      return;
    }

    clearTimedMessage(authMessage);
    signupButton.disabled = true;
    signupButton.textContent = "Creating account...";
    var accountCreated = false;

    createUserWithEmailAndPassword(auth, email, password)
      .then(function (userCredential) {
        var user = userCredential.user;
        accountCreated = true;
        rememberDeviceAccount();

        return updateProfile(user, {
          displayName: fullName,
        }).then(function () {
          return ensureUserProfile(user);
        });
      })

      .then(function () {
        showAuthNotification(
          "Account created successfully! Redirecting...",
          "success",
        );

        setTimeout(function () {
          window.location.href = "dashboard.html";
        }, 1500);
      })

      .catch(function (error) {
        console.error("Signup error:", error);

        showAuthNotification(
          accountCreated
            ? "Your account was created, but profile setup did not finish. Log in to retry."
            : getErrorMessage(error.code),
          "error",
        );

        signupButton.disabled = false;
        signupButton.textContent = "Create Account";
      });
  });
}

// LOGIN
if (loginForm) {
  loginForm.addEventListener("submit", function (event) {
    event.preventDefault();

    var email = document.getElementById("loginEmail").value.trim();
    var password = document.getElementById("loginPassword").value;

    var loginButton = document.getElementById("loginButton");

    clearTimedMessage(authMessage);
    loginButton.disabled = true;
    loginButton.textContent = "Logging in...";
    var loginSucceeded = false;

    signInWithEmailAndPassword(auth, email, password)
      .then(function (userCredential) {
        loginSucceeded = true;
        rememberDeviceAccount();
        return ensureUserProfile(userCredential.user);
      })
      .then(function () {
        showAuthNotification("Login successful! Redirecting...", "success");

        setTimeout(function () {
          window.location.href = "dashboard.html";
        }, 1500);
      })

      .catch(function (error) {
        showAuthNotification(
          loginSucceeded
            ? "You are logged in, but profile setup could not finish. Please try again."
            : getErrorMessage(error.code),
          "error",
        );

        loginButton.disabled = false;
        loginButton.textContent = "Log In";
      });
  });
}
