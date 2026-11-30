// Import Firebase functions
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyA4a_Av__RL_yexPA6BJ8nJqLHgXkamc40",
  authDomain: "love-sms-355cc.firebaseapp.com",
  projectId: "love-sms-355cc",
  storageBucket: "love-sms-355cc.firebasestorage.app",
  messagingSenderId: "98597922580",
  appId: "1:98597922580:web:c940b08398fadfcf35c401",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Authentication
const auth = getAuth(app);

// Initialize Firestore
const db = getFirestore(app);

// Export Firebase services
export { app, auth, db };
