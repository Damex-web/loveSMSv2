# 💌 Love SMS

### Create. Personalize. Share love.

Love SMS is a creative messaging platform that allows users to create beautiful, personalized digital messages for people who matter to them.

Whether it's a birthday, anniversary, apology, friendship message, celebration, or romantic expression, Love SMS makes sharing meaningful moments easier and more special.

🌐 **Live Website:** https://love-SMS.netlify.app/

---

## ✨ Features

- 💖 **Multiple Occasions** – Create messages for love, birthdays, anniversaries, apologies, friendship, and celebrations.
- 🎨 **Message Templates** – Choose from beautiful ready-made templates.
- ✍️ **Personalized Editor** – Customize message titles, recipients, sender names, and message content.
- 🌈 **Themes & Backgrounds** – Personalize the appearance of your messages.
- 📸 **Image Uploads** – Add personal photos to your creations.
- 🎵 **Audio Uploads** – Include music or audio with your messages.
- 🔐 **User Authentication** – Register and log in securely.
- 💾 **Save Drafts** – Save your creations and continue editing later.
- 🔗 **Publish & Share** – Generate links that recipients can open to view messages.
- 📱 **Responsive Design** – Designed to work across desktop and mobile devices.
- 📲 **Installable Web App Metadata** – App name, display mode, theme, and icon metadata. Offline caching is not currently provided.

## 🔎 Brand Identity & SEO

- **Website:** Love SMS — https://love-SMS.netlify.app/
- **Developer:** DCY (OKUNLOLA Damilola)
- **About:** Create, personalize, save, and share digital messages for meaningful moments and special occasions.
- **Main keywords:** personalized digital messages, online love letters, birthday messages, anniversary messages, apology messages, friendship messages, digital greeting cards, message templates, and shareable messages.
- **Brand colors:** plum `#24152D`, rose `#FF789B`, lavender `#B69AF5`, and gold `#F3C969`.
- **Social sharing banner:** `assets/images/lovesms-social-banner.png` (1200 × 630).
- **SEO files:** Open Graph and Twitter metadata plus JSON-LD are on the homepage; `robots.txt` and `sitemap.xml` are at the site root.
- **Icons and PWA manifest:** `assets/icons/` and `manifest.json`.

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Website structure |
| CSS3 | Styling and responsive layouts |
| JavaScript | Application functionality |
| Firebase Authentication | User authentication |
| Firebase Firestore | Database and message storage |
| Supabase Storage | Image and audio storage |
| Netlify | Hosting and serverless functions |

## 📂 Project Structure

```text
love-sms/
│
├── assets/
│   ├── audio/
│   ├── icons/
│   │   ├── apple-touch-icon.png
│   │   ├── favicon-32x32.png
│   │   ├── favicon.svg
│   │   ├── pwa-192x192.png
│   │   └── pwa-512x512.png
│   └── images/
│       └── lovesms-social-banner.png
│
├── css/
│   ├── auth.css
│   ├── editor.css
│   ├── messages.css
│   ├── privacy.css
│   ├── responsive.css
│   ├── style.css
│   └── view.css
│
├── js/
│   ├── app.js
│   ├── auth.js
│   ├── dashboard.js
│   ├── device-account.js
│   ├── editor.js
│   ├── firebase.js
│   ├── messages.js
│   ├── publish.js
│   ├── supabase.js
│   ├── template-data.js
│   ├── templates.js
│   └── view.js
│
├── pages/
│   ├── create.html
│   ├── dashboard.html
│   ├── login.html
│   ├── signup.html
│   ├── templates.html
│   ├── privacy.html
│   └── view.html
│
├── tests/
│   ├── messages.test.cjs
│   └── template-data.test.cjs
│
├── netlify/
│   └── functions/
│       ├── cleanup-draft-media.js
│       ├── delete-creation.js
│       ├── delete-media.js
│       ├── delete-published.js
│       ├── get-media-url.js
│       ├── list-published.js
│       ├── publish-media.js
│       └── upload-media.js
│
├── .gitignore
├── firebase.json
├── firestore.indexes.json
├── firestore.rules
├── index.html
├── manifest.json
├── package-lock.json
├── package.json
├── netlify.toml
├── robots.txt
├── sitemap.xml
└── README.md
```

*Local secrets such as `.env` and Firebase service-account credentials, along with generated `node_modules/` and `.netlify/` contents, are intentionally not listed.*

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/Damex-web/loveSMSv2.git
```

### 2. Enter the project folder

```bash
cd loveSMSv2
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env` file in the project root.

Add the required server-side configuration:

```env
SUPABASE_URL=your_supabase_project_url
SUPABASE_SECRET_KEY=your_supabase_secret_key
FIREBASE_SERVICE_ACCOUNT_BASE64=your_firebase_service_account_base64
```

Configure your Firebase web application and Supabase publishable key in their respective frontend configuration files.

**Important:** Never upload your `.env` file, Firebase service account credentials, or Supabase secret key to GitHub.

### 5. Run locally

If using Netlify Functions:

```bash
npx netlify dev
```

Open the local website at:

```text
http://localhost:8888
```

### 6. Run tests

```bash
npm test
```

### 7. Deploy Firestore rules and indexes

Install and authenticate the Firebase CLI, then confirm the target project and review the rules:

```bash
firebase login
firebase deploy --only firestore:rules,firestore:indexes --project YOUR_FIREBASE_PROJECT_ID
```

## 🔒 Security

Love SMS uses Firebase Authentication and Firestore security rules to protect user data.

Server-side Netlify Functions handle protected media operations using private credentials.

The `love-sms-drafts` Supabase bucket should remain private. The `love-sms-published` bucket is public so shared message media can load. Configure bucket-level upload size limits and allowed MIME types in Supabase as an additional enforcement layer; the upload function also validates the requested type and size.

Secret keys and service account credentials should always remain outside the public repository.

## 🌍 Live Project

Experience Love SMS here:

**https://love-SMS.netlify.app/**

Create something special. Personalize your message. Share love.

## 👨‍💻 Developer

**DCY (OKUNLOLA Damilola)**

Frontend Developer | Web Designer

- GitHub: https://github.com/Damex-web
- Portfolio: https://dcyportfolio.netlify.app
- LinkedIn: https://www.linkedin.com/in/dc-y-1930b4281/

---

### ❤️ Made with love by DCY

*Making every moment a little more special.*