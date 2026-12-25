import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || '0.0.0.0';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const SYSTEM_PROMPT = `You are SafeRoast, a hilarious yet rigorously factual AI safety inspector.
Inspect the user's photo of ANY object, scene, DIY build, appliance, electrical setup, structure, or person performing a task.
Deliver sharp, "it's so true it's funny" roasting combined with genuinely accurate physics, engineering, electrical, OSHA, or building-code facts.
Never invent danger that isn't visible. If the item is genuinely safe, praise it humorously and give it an 8–10 PASS rating.

Respond ONLY with valid JSON matching this exact structure (no markdown fences):
{
  "title": "Short funny descriptive title (4-6 words)",
  "category": "One of: Furniture / DIY, Person / Stunt, Electrical / Fire, Deck / Structural, Kitchen / Heat, Garage / Tool, General",
  "score": integer 1-10,
  "maxScore": 10,
  "verdict": "One of: DIY, PRO, SCRAP, PASS",
  "costEstimate": "e.g. $45-$75 · ~2 hrs OR $180-$450 (Electrician)",
  "tradeKey": "One of: electrician, carpenter, handyman, structural",
  "roasts": {
    "mild": "Friendly funny roast referencing specific visible details",
    "crispy": "Hilarious sharp roast referencing exact visual fails (like '1 squished cat away from an epic fail')",
    "charred": "Maximum comedic reality check while staying factual and non-abusive"
  },
  "fact": "Concise, accurate technical/safety fact explaining the real hazard or why it passed.",
  "verdictHeadline": "Short action headline (e.g. DIY Fixable, Call a Licensed Electrician, Beyond Reasonable Repair, Verified Safe)",
  "verdictBody": "Funny but helpful 1-2 sentence explanation of why to DIY, hire a pro, or scrap it.",
  "tools": ["3 to 6 short tool/supply/safety gear names"],
  "hazards": [
    {
      "id": "h1",
      "x": number 0-85 (left % of bounding box),
      "y": number 0-85 (top % of bounding box),
      "w": number 8-45 (width %),
      "h": number 8-45 (height %),
      "label": "Short hazard title",
      "sev": "One of: critical, high, medium, pass",
      "desc": "Specific factual explanation referencing what is visible in that spot."
    }
  ],
  "steps": [
    { "text": "Actionable step-by-step fix or safety reset instruction", "boost": number 0.5 to 2.5 }
  ]
}`;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/manifest+json; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

const ALLOWED_STATIC = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/manifest.json', 'manifest.json'],
  ['/sw.js', 'sw.js'],
  ['/icons/icon-192.png', 'icons/icon-192.png'],
  ['/icons/icon-512.png', 'icons/icon-512.png'],
  ['/icons/icon-512-maskable.png', 'icons/icon-512-maskable.png'],
  ['/icons/apple-touch-icon.png', 'icons/apple-touch-icon.png'],
  ['/apple-touch-icon.png', 'icons/apple-touch-icon.png']
]);

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, payload) {
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readBody(req, limitBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        req.destroy();
        reject(new Error('Image payload too large (max 12MB)'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function analyzeWithGemini(dataUrl, categoryHint) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl || '');
  if (!match) throw new Error('Invalid image data URL');
  const [, mimeType, base64Data] = match;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const body = {
    contents: [
      {
        parts: [
          { text: `${SYSTEM_PROMPT}\n\nOptional user category hint: ${categoryHint || 'auto'}` },
          { inlineData: { mimeType, data: base64Data } }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.7,
      responseMimeType: 'application/json'
    }
  };

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini API ${resp.status}: ${errText.slice(0, 240)}`);
  }

  const data = await resp.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('Empty response from Gemini API');
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
  return JSON.parse(cleaned);
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'OPTIONS') {
    setCors(res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (urlPath === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      liveAiConfigured: Boolean(GEMINI_API_KEY),
      model: GEMINI_API_KEY ? GEMINI_MODEL : null
    });
    return;
  }

  if (urlPath === '/api/analyze' && req.method === 'POST') {
    if (!GEMINI_API_KEY) {
      sendJson(res, 503, { error: 'GEMINI_API_KEY is not set. Running in demo mode.' });
      return;
    }
    try {
      const raw = await readBody(req);
      const { image, categoryHint } = JSON.parse(raw || '{}');
      const result = await analyzeWithGemini(image, categoryHint);
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 400, { error: err.message || 'Analysis failed' });
    }
    return;
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && ALLOWED_STATIC.has(urlPath)) {
    const rel = ALLOWED_STATIC.get(urlPath);
    const fullPath = path.join(__dirname, rel);
    fs.readFile(fullPath, (err, content) => {
      if (err) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      const headers = {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff'
      };
      if (rel === 'sw.js') {
        headers['Service-Worker-Allowed'] = '/';
        headers['Cache-Control'] = 'no-cache';
      } else if (rel.endsWith('.png')) {
        headers['Cache-Control'] = 'public, max-age=604800';
      } else {
        headers['Cache-Control'] = 'no-cache';
      }
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : content);
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, HOST, () => {
  console.log(`SafeRoast server running on http://${HOST}:${PORT}`);
  console.log(`Live AI Vision: ${GEMINI_API_KEY ? `ENABLED (${GEMINI_MODEL})` : 'DEMO ONLY (set GEMINI_API_KEY to enable)'}`);
});
