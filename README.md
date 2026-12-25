# 🏏 Krikbuzz Live — Real-Time Cricket Match Centre

A production-ready, mobile-first real-time cricket match centre engineered for low-latency WebSocket fan-out, sequential offline replay, AI-powered commentary & moderation, and interactive over predictions.

> **Live Demo:** `https://<YOUR-RENDER-URL>.onrender.com`  
> **Health Check:** `https://<YOUR-RENDER-URL>.onrender.com/api/health`

---

## ⚡ Engineering Highlights (Built for Scale & Reliability)

* **Sub-50ms 50-Client WebSocket Fan-Out:** Broadcasts live deliveries directly from an in-memory RAM cache *before* asynchronous MongoDB persistence, keeping 50+ concurrent client delivery well under the `< 1000ms` SLA.
* **Zero-Gap Offline Reconnect & Replay:** Tracks monotonic ball sequence numbers (`seq`). On disconnect or simulated offline mode, reconnecting clients pass `?since=<lastSeq>` to replay only missed balls in exact order from RAM (with MongoDB fallback).
* **Self-Cleaning Database (24h TTL):** `Ball` and `Chat` collections use MongoDB TTL indexes (`expires: 86400`), preventing unbounded storage growth on free-tier clusters while preserving full match resumption across restarts.
* **Horizontal Scaling Ready (Redis Pub/Sub):** Optional Redis Pub/Sub adapter (`krikbuzz:events`) synchronizes WebSocket broadcasts across multiple Node.js instances, with automatic fallback to local broadcast when Redis is not configured.
* **Mobile-First Dark UI:** Built with strict zero-overflow layouts, native-app touch targets, iOS zoom prevention, and a responsive 2D on-ground stadium canvas that dynamically adapts fielder labels for compact screens.

---

## ✅ Complete Feature Coverage

### Core Match & Fan Features
| Category | Implementation Details |
| :--- | :--- |
| **Authentication & RBAC** | JWT-based Signup/Login (`bcryptjs` password hashing) with `fan` and `admin` roles. Auto-seeded Admin account on startup. |
| **Live Sequenced Feed** | Real-time ball-by-ball engine with monotonic `seq`, strike rotation, over progression, innings transitions, and MongoDB state resumption. |
| **WebSocket Real-Time Hub** | Native `ws` server (`/ws?matchId=demo&since=N`) handling live balls, async AI commentary upgrades, live chat, leaderboard updates, and innings summaries. |
| **Over Predictions & Leaderboard** | Fans lock run-bucket predictions (`0-5`, `6-10`, `11+` for `+10 pts`) + optional bonus event (`FOUR`, `SIX`, `OUT` for `+5 pts`). Automatically settled at over completion with MongoDB aggregation leaderboard. |
| **AI-Moderated Live Chat** | Two-layer moderation (fast keyword filter + Groq LLM policy check) with per-user sliding-window rate limiting (`5 messages / 10 seconds`). |
| **Grounded Ask-AI Q&A** | Answers fan questions strictly grounded in live match state and recent deliveries—prevents hallucination when data isn't available. |
| **Admin Match Controls** | Role-protected `/api/matches/:id/simulate` endpoint and UI controls to inject `FOUR`, `SIX`, or `WICKET` events on demand. |

### Advanced & Bonus Features
* **2D On-Ground Cricket Stadium:** HTML5 Canvas rendering of the oval, 30-yard circle, pitch, batters, and 11 positioned fielders with animated ball trajectories, pause/resume, and speed controls (`0.5x / 1x / 2x`).
* **Non-Blocking AI Commentary & Innings Summaries:** Instant deterministic commentary on every ball, asynchronously upgraded via Groq LLM (`llama-3.1-8b-instant`) and pushed via `commentary_update` events. Auto-generates 3-bullet innings summaries at innings end.
* **Voice-Enabled Ask AI:** Browser Web Speech API (`en-IN`) integration for hands-free match queries.
* **PWA & Wicket Push Alerts:** Installable Progressive Web App (`manifest.json` + `sw.js`) with browser notification alerts on wickets.
* **Offline Simulator Toggle:** One-tap navbar toggle to test network drops and verify sequential ball replay live in the browser.

---

## 🛠️ Tech Stack

* **Backend:** Node.js, Express.js, `ws` (WebSockets), Mongoose (MongoDB), `redis` (optional Pub/Sub)
* **Security:** `jsonwebtoken` (JWT), `bcryptjs`, CORS, `.env` secret isolation
* **AI / LLM:** Groq API (`llama-3.1-8b-instant`) / xAI Grok compatible client with deterministic fallback
* **Frontend:** Vanilla JS (ES6+), HTML5 Canvas, Mobile-First CSS / Tailwind, Service Worker (PWA)
* **Testing:** Node.js native `assert` contract + 50-client concurrent WebSocket load test (`test.js`)

---

## 📁 Project Structure

```text
Krikbuzz Live/
├── public/
│   ├── index.html        # Mobile-first semantic layout & modals
│   ├── style.css         # Dark-mode responsive styling & zero-overflow rules
│   ├── app.js            # WebSocket client, 2D stadium renderer & API integration
│   ├── manifest.json     # PWA manifest
│   └── sw.js             # Service worker for offline shell caching
├── server.js             # Express API, MongoDB models, WS hub, Match engine & AI
├── test.js               # Automated API contract & 50-client WS load suite
├── package.json
└── .gitignore