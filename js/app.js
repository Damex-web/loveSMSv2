/* LOVE SMS - APPLICATION JAVASCRIPT */

import { auth } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  hasDeviceAccount,
  rememberDeviceAccount,
} from "./device-account.js";

const siteHeader = document.querySelector(
  ".navbar, .auth-header, .editor-header, .dashboard-header",
);

if (siteHeader) {
  function updateHeaderSize() {
    siteHeader.classList.toggle("is-compact", window.scrollY > 24);
  }

  updateHeaderSize();
  window.addEventListener("scroll", updateHeaderSize, { passive: true });
}

const menuToggle = document.getElementById("menuToggle");
const navMenu = document.getElementById("navMenu");

if (menuToggle && navMenu) {
  menuToggle.addEventListener("click", function () {
    navMenu.classList.toggle("active");

    const isOpen = navMenu.classList.contains("active");

    menuToggle.setAttribute("aria-expanded", isOpen);

    menuToggle.textContent = isOpen ? "✕" : "☰";
  });

  const navLinks = navMenu.querySelectorAll("a");

  function setActiveNavLink(activeLink) {
    navLinks.forEach(function (link) {
      const isActive = link === activeLink;
      link.classList.toggle("active", isActive);

      if (isActive) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  navLinks.forEach(function (link) {
    link.addEventListener("click", function () {
      setActiveNavLink(link);
      navMenu.classList.remove("active");

      menuToggle.setAttribute("aria-expanded", "false");

      menuToggle.textContent = "☰";
    });
  });

  const sectionLinks = Array.from(navLinks).filter(function (link) {
    return link.hash && document.querySelector(link.hash);
  });

  if (sectionLinks.length > 0) {
    function updateActiveNavLink() {
      const activationLine =
        document.querySelector(".navbar").getBoundingClientRect().bottom + 24;
      let activeLink = sectionLinks[0];

      sectionLinks.forEach(function (link) {
        const section = document.querySelector(link.hash);
        if (section.getBoundingClientRect().top <= activationLine) {
          activeLink = link;
        }
      });

      setActiveNavLink(activeLink);
    }

    window.addEventListener("scroll", updateActiveNavLink, {
      passive: true,
    });
    window.addEventListener("resize", updateActiveNavLink);
    window.addEventListener("hashchange", updateActiveNavLink);
    updateActiveNavLink();
  }
}

function showProfileLink(link) {
  link.href = link.dataset.dashboardHref;
  link.dataset.authenticated = "true";
  link.setAttribute("aria-label", "Go to your dashboard");
  link.innerHTML =
    '<svg class="profile-icon" viewBox="0 0 24 24" aria-hidden="true">' +
    '<circle cx="12" cy="8" r="3.5"></circle>' +
    '<path d="M5 20c.5-3.7 3.2-5.5 7-5.5s6.5 1.8 7 5.5"></path>' +
    "</svg><span>Profile</span>";
}

function showGuestLink(link) {
  link.dataset.authenticated = "false";
  link.removeAttribute("aria-label");

  if (link.hasAttribute("data-home-auth-link") && !hasDeviceAccount()) {
    link.href = link.dataset.signupHref;
    link.textContent = "Sign Up";
    return;
  }

  link.href = link.dataset.loginHref;
  link.textContent = "Login";
}

onAuthStateChanged(auth, function (user) {
  if (user) {
    rememberDeviceAccount();
  }

  document.querySelectorAll("[data-auth-link]").forEach(function (link) {
    if (user) {
      showProfileLink(link);
    } else {
      showGuestLink(link);
    }
  });
});
