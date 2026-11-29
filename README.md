# ReelVault — Personal Growth, DIY Remedies & Fitness Vault

**ReelVault** is a zero-backend, modular web application that turns short-form social media recommendations (*"Watch these 5 YouTube videos"*, BookTok reading lists, DIY hair/face remedies, gym workouts, and scalp exercises) into an organized, searchable personal library.

---

## Key Features

- **Dedicated Top Tabs (`Videos` • `Books` • `Podcasts` • `DIY Remedies` • `Exercises` • `My Routine` • `All`)**:
  - **Personal Growth (`Videos`, `Books`, `Podcasts`)**: 37 curated YouTube talks, 10 starter books (with automatic **Open Library API** cover/ISBN enrichment), and 6 starter podcast episodes across **Deep Focus**, **Motivational**, **Food & Diet**, **Clear Thinking**, **Public Speaking**, and **Time & Systems**.
  - **DIY Remedies (`Hair Remedies` & `Face & Skin`)**: 12 curated starter DIY remedies with interactive **Ingredient Checklists**, preparation/application steps, built-in **Countdown Timer**, suitability/avoid tags, automatic **Irritant & Patch-Test safety callouts**, and usage logging.
  - **Exercises (`Gym Fitness` & `Hair & Scalp Exercises`)**: 12 curated starter exercises covering compound gym lifts and daily scalp-circulation/posture drills with sets, reps/duration, rest timers, form cues, weekly schedule chips, and YouTube form links.
  - **My Routine Dashboard**: Aggregates every active DIY remedy, gym lift, scalp exercise, and book you're currently reading into one daily/weekly action view with one-click session logging.
- **Edit Items, Personal Notes, Ratings & Freshness Filters**:
  - Edit any item's fields, add personal results/notes, rate `1–5 ★`, favorite items, filter by **New (30d)** or **Favorites**, and sort by **Latest Added**, **Active Routine**, **Recently Used**, or **Top Rated**.
- **AI Reel & Media Extraction Studio**:
  - Upload a saved Reel video (`.mp4`, `.mov`, `.webm`), a screenshot/photo (`.png`, `.jpg`, `.webp`), or paste captions/recipes/workouts.
  - Uses Google Gemini (`gemini-2.5-flash`) structured multimodal extraction or the built-in **Smart Offline Text Parser** (supports numbered lists, workout `3x12` patterns, and `Ingredients: / Steps:` DIY recipe blocks).
- **Zero-Backend Persistence & Backup**:
  - Runs completely on GitHub Pages with automatic `localStorage` persistence (`v3` → `v4` non-destructive migration), optional Firebase sync, JSON export/import backup, and starter-pack reset.

---

## Modular Project Structure

```text
reelvault-app/
├── index.html                    # Clean semantic app shell & modals
├── styles/main.css               # Custom dark theme & utility styles
├── data/
│   ├── categories.json           # Pillar-scoped categories & metadata
│   ├── starter-growth.json       # Curated Videos, Books, Podcasts
│   ├── starter-remedies.json     # Curated Hair & Face DIY remedies
│   └── starter-exercises.json    # Curated Gym & Hair/Scalp exercises
├── js/
│   ├── main.js                   # Entry point & delegated event wiring
│   ├── state.js                  # Central state, catalog loader & v4 schema
│   ├── storage.js                # LocalStorage v4 + Firebase Firestore adapter
│   ├── enrichment.js             # Open Library metadata lookup
│   ├── extraction.js             # Gemini AI + Smart Offline Text Parser
│   ├── renderers.js              # Pillar-scoped nav, 5 card types & Routine view
│   ├── modals.js                 # Detail modals, timers & unified Add/Edit modal
│   └── utils.js                  # Sanitization, parsing, irritant detection & toasts
├── EXPANSION_RECOMMENDATIONS.md  # Architectural review & multi-user roadmap
└── .nojekyll
```

---

## Host on GitHub Pages (2-Minute Setup)

1. Push the full repository folder (`index.html`, `styles/`, `data/`, `js/`, `.nojekyll`, `README.md`, `LICENSE`) to GitHub.
2. Open your repository **Settings** → **Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose `main` and `/ (root)`, and click **Save**.
4. Your live app will be available at `https://<your-username>.github.io/<repo-name>/`.

*(Note: Because the app uses native ES modules, run it via a local HTTP server such as `python3 -m http.server 8000` when testing locally rather than opening `index.html` directly over `file://`.)*

---

## Optional: Enabling Multimodal Video & Photo Extraction

1. Obtain a free API key from [Google AI Studio](https://aistudio.google.com/).
2. Click **API Key** in the Extraction Studio header and paste your key.
3. Your key is stored strictly in your own browser's `localStorage` and sent only to Google's Gemini API when extracting files.
