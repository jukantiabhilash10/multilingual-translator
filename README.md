# Multilingual Translator Studio

An Aurora Glass Flask web application for fast, resilient multilingual translation across **54+ languages**, with automatic failover, Indic pronunciation, **Compare 3** side-by-side translation, **Back-Translation Confidence Verification**, voice input, learner-friendly slow speech, Unicode PDF export, and MongoDB/in-memory history.

## Highlights
- **Single & Compare 3 Modes**: Translate into one language or compare **3 target languages simultaneously** (`POST /translate_multi`) with individual Copy, Speak, and pronunciation support.
- **Back-Translation Verification (`✓ Verify`)**: Automatically back-translates output into the source language and calculates a meaning-preservation match score (`POST /verify_translation`).
- **Smart Failover + Cache**: Uses `GoogleTranslator` first with automatic cooldown and **MyMemory API** fallback (`autodetect` + chunking) plus an in-memory cache so translations keep working even under rate limits.
- **Indic Pronunciation (`IAST`)**: Displays clean romanized pronunciation alongside Indic translations when **Transliterate** is checked.
- **Quick Phrasebook & Favorites**: Built-in starter phrases across 8 categories, live history search, click-to-load history drawer, and **★ Starred** favorites persisted in `localStorage`.
- **Voice Input & Learner TTS**: Browser speech-to-text input plus server-side `gTTS` playback with **`1×` / `0.7×` slow mode**.
- **Documents & Unicode PDFs**: Drag-and-drop `.pdf`/`.txt` import and Unicode `.pdf` export powered by `fpdf2` and bundled Noto Sans fonts (including Telugu, Devanagari, and Simplified Chinese).
- **Aurora Glass UI**: Responsive `100vh` studio workspace with drifting script watermarks, light/dark modes, toast notifications, and matching split-panel glassmorphism `/login` & `/register` pages with password strength meter and optional Google/GitHub OAuth.

## Local Setup
```bash
git clone https://github.com/jukantiabhilash10/multilingual-translator.git
cd multilingual-translator
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate
pip install -r requirements.txt
```

Create a `.env` file (optional — falls back to in-memory storage & temporary secret key locally):
```env
SECRET_KEY=your-secret-key
MONGO_URI=mongodb+srv://...
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
FLASK_ENV=development
```

Run locally:
```bash
python app.py
```
Open `http://127.0.0.1:5000` (or set `PORT=5050` if port `5000` is in use).

## Deploy to Vercel
This repository includes `vercel.json`, `api/index.py`, and `.vercelignore` (and skips disk file logging on read-only serverless filesystems).

1. Push/import this GitHub repo in [Vercel](https://vercel.com/new).
2. Add environment variables in **Project Settings → Environment Variables**:
   - `SECRET_KEY` (required for persistent sessions)
   - `MONGO_URI` (recommended — serverless instances don't share in-memory storage)
   - Optional: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
3. Deploy — Vercel automatically builds `api/index.py` and serves `static/`.

## Tests
```bash
pytest tests/test_translate.py -v
```

## License
MIT
