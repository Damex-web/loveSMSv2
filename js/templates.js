/* =====================================
   LOVE SMS - TEMPLATE GALLERY
===================================== */

/* TEMPLATE COLLECTION */

var templates = loveTemplates;

/* ELEMENT SELECTION */

const templateGrid = document.getElementById("templateGrid");

const templateSearch = document.getElementById("templateSearch");

const categoryFilters = document.getElementById("categoryFilters");

const templateCount = document.getElementById("templateCount");

const galleryTitle = document.getElementById("galleryTitle");

const emptyState = document.getElementById("emptyState");

const resetFilters = document.getElementById("resetFilters");

/* PREVIEW ELEMENTS */

const previewModal = document.getElementById("previewModal");

const previewOverlay = document.getElementById("previewOverlay");

const closePreview = document.getElementById("closePreview");

const closePreviewButton = document.getElementById("closePreviewButton");

const previewArt = document.getElementById("previewArt");

const previewEmoji = document.getElementById("previewEmoji");

const previewTitle = document.getElementById("previewTitle");

const previewSubtitle = document.getElementById("previewSubtitle");

const previewName = document.getElementById("previewName");

const previewDescription = document.getElementById("previewDescription");

const useTemplate = document.getElementById("useTemplate");

/* CURRENT FILTER */

let currentCategory = "all";

let currentTemplate = null;

function getTemplateName(template) {
  return template.name || template.title || "";
}

/* DISPLAY TEMPLATES */

function displayTemplates(list) {
  templateGrid.innerHTML = "";

  templateCount.textContent =
    list.length + (list.length === 1 ? " template found" : " templates found");

  if (list.length === 0) {
    emptyState.hidden = false;

    return;
  }

  emptyState.hidden = true;

  list.forEach(function (template) {
    const card = document.createElement("article");

    card.className = "gallery-card";

    card.innerHTML = `
            <div class="gallery-art ${template.background}">

                ${
                  template.popular
                    ? '<span class="popular-label">Popular</span>'
                    : ""
                }

                <span class="gallery-emoji">
                    ${template.icon}
                </span>

                <h3>${template.title}</h3>

                <p>${template.subtitle}</p>

            </div>

            <div class="gallery-card-info">

                <div class="gallery-card-details">

                    <h3>${getTemplateName(template)}</h3>

                    <p>${template.category}</p>

                </div>

                <div class="gallery-card-actions">

                    <button class="preview-btn"
                        data-id="${template.id}">
                        Preview
                    </button>

                    <button class="select-btn"
                        data-id="${template.id}">
                        Use →
                    </button>

                </div>

            </div>
        `;

    templateGrid.appendChild(card);
  });
}

/* FILTER TEMPLATES */

function filterTemplates() {
  const searchText = templateSearch.value.toLowerCase().trim();

  const filteredTemplates = templates.filter(function (template) {
    const matchesCategory =
      currentCategory === "all" || template.category === currentCategory;

    const matchesSearch =
      getTemplateName(template).toLowerCase().includes(searchText) ||
      template.title.toLowerCase().includes(searchText) ||
      template.description.toLowerCase().includes(searchText) ||
      template.category.toLowerCase().includes(searchText);

    return matchesCategory && matchesSearch;
  });

  displayTemplates(filteredTemplates);

  if (currentCategory === "all") {
    galleryTitle.textContent = "All Templates";
  } else {
    galleryTitle.textContent =
      currentCategory.charAt(0).toUpperCase() +
      currentCategory.slice(1) +
      " Templates";
  }
}

/* CATEGORY BUTTONS */

categoryFilters.addEventListener("click", function (event) {
  const button = event.target.closest(".filter-btn");

  if (!button) {
    return;
  }

  currentCategory = button.dataset.category;

  const allButtons = categoryFilters.querySelectorAll(".filter-btn");

  allButtons.forEach(function (item) {
    item.classList.remove("active");
  });

  button.classList.add("active");

  filterTemplates();
});

/* SEARCH */

templateSearch.addEventListener("input", function () {
  filterTemplates();
});

/* OPEN PREVIEW */

function openTemplatePreview(templateId) {
  const template = templates.find(function (item) {
    return item.id === templateId;
  });

  if (!template) {
    return;
  }

  currentTemplate = template;

  previewArt.className = "preview-art " + template.background;

  previewEmoji.innerHTML = template.icon;

  previewTitle.textContent = template.title;

  previewSubtitle.textContent = template.subtitle;

  previewName.textContent = getTemplateName(template);

  previewDescription.textContent = template.description;

  previewModal.classList.add("active");

  previewModal.setAttribute("aria-hidden", "false");

  document.body.style.overflow = "hidden";
}

/* CLOSE PREVIEW */

function closeTemplatePreview() {
  previewModal.classList.remove("active");

  previewModal.setAttribute("aria-hidden", "true");

  document.body.style.overflow = "";
}

/* TEMPLATE BUTTON ACTIONS */

templateGrid.addEventListener("click", function (event) {
  const previewButton = event.target.closest(".preview-btn");

  const selectButton = event.target.closest(".select-btn");

  if (previewButton) {
    openTemplatePreview(previewButton.dataset.id);
  }

  if (selectButton) {
    goToEditor(selectButton.dataset.id);
  }
});

/* USE TEMPLATE */

function goToEditor(templateId) {
  window.location.href =
    "create.html?template=" + encodeURIComponent(templateId);
}

/* PREVIEW BUTTON EVENTS */

closePreview.addEventListener("click", function () {
  closeTemplatePreview();
});

closePreviewButton.addEventListener("click", function () {
  closeTemplatePreview();
});

previewOverlay.addEventListener("click", function () {
  closeTemplatePreview();
});

/* USE SELECTED TEMPLATE */

useTemplate.addEventListener("click", function () {
  if (currentTemplate) {
    goToEditor(currentTemplate.id);
  }
});

/* ESCAPE KEY */

document.addEventListener("keydown", function (event) {
  if (event.key === "Escape") {
    closeTemplatePreview();
  }
});

/* RESET FILTERS */

resetFilters.addEventListener("click", function () {
  currentCategory = "all";

  templateSearch.value = "";

  const buttons = categoryFilters.querySelectorAll(".filter-btn");

  buttons.forEach(function (button) {
    button.classList.remove("active");
  });

  buttons[0].classList.add("active");

  filterTemplates();
});

/* MOBILE NAVIGATION */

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

  navLinks.forEach(function (link) {
    link.addEventListener("click", function () {
      navMenu.classList.remove("active");

      menuToggle.setAttribute("aria-expanded", "false");

      menuToggle.textContent = "☰";
    });
  });
}

/* INITIALIZE GALLERY */

const urlParams = new URLSearchParams(window.location.search);

const selectedCategory = urlParams.get("category");

if (selectedCategory) {
  const categoryButton = categoryFilters.querySelector(
    '[data-category="' + selectedCategory + '"]',
  );

  if (categoryButton) {
    currentCategory = selectedCategory;

    categoryFilters.querySelectorAll(".filter-btn").forEach(function (button) {
      button.classList.remove("active");
    });

    categoryButton.classList.add("active");
  }
}

filterTemplates();
