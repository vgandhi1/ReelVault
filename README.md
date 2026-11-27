# ReelVault — Personal Video, Book & Podcast Knowledge Vault

**ReelVault** is a zero-backend, single-page web application that turns short-form social media recommendations (*"Watch these 5 YouTube videos"*, BookTok reading lists, bookshelf photos, and podcast clips) into an organized, searchable knowledge library.

---

## Key Features

- **Dedicated Top Tabs (`Videos` • `Books` • `Podcasts` • `All`)**:
  - **Videos**: Includes all 24 curated YouTube talks across **Deep Focus**, **Motivational**, **Food & Diet**, **Clear Thinking**, **Public Speaking**, and **Time & Systems** with live thumbnails and inline theater playback.
  - **Books**: Preloaded with 10 starter books and automatic **Open Library API** enrichment (`cover_i` covers, ISBN, publish year, page count, ratings) plus one-click **Open Library**, **Goodreads**, **WorldCat**, and **Amazon** links.
  - **Podcasts**: Preloaded with 6 starter podcast episodes with **Spotify**, **Apple Podcasts**, and inline YouTube playback support.
- **AI Reel & Media Extraction Studio**:
  - Upload a saved Reel/BookTok video (`.mp4`, `.mov`, `.webm`), a screenshot or physical bookshelf photo (`.png`, `.jpg`, `.webp`), or paste captions/reading lists/show notes.
  - Uses Google Gemini (`gemini-2.5-flash`) multimodal extraction or the built-in **Smart Offline Text Parser** fallback when no API key is configured.
- **Zero-Backend Persistence & Backup**:
  - Runs completely in the browser with `localStorage` persistence (plus optional Firebase config support), JSON export/import backup, and starter-pack reset.

---

## Host on GitHub Pages (2-Minute Setup)

1. Create a new public or private repository on [GitHub](https://github.com/new) (e.g., `reelvault`).
2. Upload all files from this bundle (`index.html`, `README.md`, `.nojekyll`, `LICENSE`) to the root of your repository.
3. Open your repository **Settings** → **Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose `main` (or `master`) and `/ (root)`, and click **Save**.
5. Your live app will be available at `https://<your-username>.github.io/reelvault/`.

---

## Optional: Enabling Multimodal Video & Photo Extraction

When hosting statically on GitHub Pages:
1. Obtain a free API key from [Google AI Studio](https://aistudio.google.com/).
2. Click **API Key** in the Extraction Studio header and paste your key.
3. Your key is stored strictly in your own browser's `localStorage` and is sent only to Google's Gemini API when extracting files.
