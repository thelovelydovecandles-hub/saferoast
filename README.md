# SafeRoast — Installable Phone App (PWA) & AI Safety Inspector

Take a picture of anything (furniture, wiring, sketchy ladders, rotted decks, or people making bold choices) and get:
- A **gamified `*/10` safety grade** (`PASS` / `WARN` / `FAIL` / `EPIC FAIL`) + XP & badges
- **Hilarious, factual roasts** (`Mild`, `Crispy`, `Charred`)
- **Visual hazard highlights** + **Fix Blueprint** SVG overlay + **Before / After** slider
- **DIY vs. Hire a Pro vs. Beyond Repair** verdict with live score-boosting instructions
- **Local Pros** directory with trade filters, cost ranges, licensing checklist, and real search links
- **Full PWA support**: installs right onto your iPhone or Android home screen with rear-camera capture and automatic mobile photo compression

## Put SafeRoast on Your Phone (Free HTTPS Hosting via Render)

Phones require **HTTPS** for live camera access and Home Screen installation. The easiest path takes ~3 minutes:

1. Push this folder to a **GitHub** repo.
2. Go to **https://render.com** → **New** → **Blueprint** (or **Web Service**) and pick your GitHub repo.
   - Render automatically reads `render.yaml` (`node server.mjs`, `/api/health`).
3. When prompted for **`GEMINI_API_KEY`**, paste your key from **https://aistudio.google.com/apikey** (or leave blank to start in Demo/On-Device mode and add it later).
4. Click **Apply / Deploy** and wait ~60 seconds for your **`https://saferoast-xxxx.onrender.com`** link.
5. Open that URL on your phone:
   - **iPhone (Safari):** Tap **Share** (square with arrow) → **Add to Home Screen**.
   - **Android (Chrome):** Tap **Install** in the app header (or **⋮** → **Install app**).

*(Also works cleanly on **Railway**, **Fly.io**, or any Docker host using `package.json` or `Dockerfile`.)*

## Run Locally on Your Computer

Requires **Node.js 22+**.

```bash
export GEMINI_API_KEY="your-key-here"   # Optional: omit for demo mode
node server.mjs
```

Open `http://localhost:3456`. It automatically detects `/api/health` and switches to **Live AI API** when `GEMINI_API_KEY` is set.

## Project Files
- `index.html` — Complete mobile-ready PWA (5 embedded case studies + camera compression + install modal)
- `server.mjs` — Zero-dependency HTTP server (`0.0.0.0`, static PWA routes + `/api/health` + `/api/analyze`)
- `manifest.json` & `sw.js` — PWA Home Screen manifest and offline app-shell cache
- `icons/` — App icons (`192×192`, `512×512`, maskable `512×512`, iOS `180×180`)
- `render.yaml`, `package.json`, `Dockerfile` — Cloud deployment configs
