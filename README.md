# 🏏 Krikbuzz Live — Real-Time Cricket Match Centre

**Krikbuzz Live** is a live, mobile-first cricket web application where fans can watch ball-by-ball match updates in real time, see a 2D live cricket stadium, predict runs for each over to win points, chat safely with other fans, and ask an AI assistant questions about the ongoing match.

> **🌐 Live App:** https://krikbuzz-live-assignment-work.onrender.com/
>
> 
> **🩺 Server Health Check:** https://krikbuzz-live-assignment-work.onrender.com/api/health

---

## ✨ Key Upgrades & Engineering Improvements

- **Secure Modular Frontend (`public/` Architecture):** Separated the monolithic frontend into standalone `public/index.html`, `public/style.css`, `public/app.js`, `public/manifest.json`, and `public/sw.js`. Express now serves only the `public/` directory (`express.static(path.join(__dirname, 'public'))`), ensuring backend files (`server.js`, `.env`) are never exposed and static assets benefit from browser caching.
- **Zero-Hardcode Two-Layer Chat Moderation:** Replaced hardcoded profanity arrays with `leo-profanity` + an environment-driven custom Hindi/Hinglish/English blocklist (`EXTRA_BLOCKED_WORDS` in `.env`) as Layer 1 (0ms), paired with **Groq AI** moderation as Layer 2.
- **30-Second Auto-Mute & UI Input Lock:** Flagged messages return `HTTP 422`, are never stored or broadcast, and automatically mute the offending user for **30 seconds** on both the server (`chatMuteUntil` map) and the frontend (`startChatMuteLock` disables the chat input & Send button with a live countdown).
- **Custom Cricket SVG Brand Icon & Compact Mobile Header:** Added a custom HD colored cricket SVG icon (stumps, golden bat, red leather ball) for both the browser tab favicon and the sticky single-line mobile navigation bar.

---

## 🚀 How to Setup and Run This Project (Step-by-Step)

Follow these simple steps to run Krikbuzz Live on your own computer.

### Before You Start (Prerequisites)
Make sure you have:
1. **Node.js (v18 or higher)** installed on your computer ([Download here](https://nodejs.org/)).
2. A free **MongoDB Atlas** database link (to store users, match balls, predictions, and chat).
3. A free **Groq API Key** (optional, for AI commentary, chat moderation, and Ask-AI answers).

---

### Step 1: Download the Code
Open your terminal (or VS Code terminal) and run:
```bash
git clone [https://github.com/Abhayv273/krikbuzz-live-assignment-work.git](https://github.com/Abhayv273/krikbuzz-live-assignment-work.git)
cd "Krikbuzz Live"
```

### Step 2: Install All Required Packages
Run this command to download all libraries listed in `package.json`:
```bash
npm install
```

### Step 3: Create the `.env` Configuration File
In the main project folder, create a new file named `.env` and paste the following lines into it (replace the placeholder values with your own):

```env
# Port where the app will run locally
PORT=4000

# Your MongoDB Atlas connection string
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/krikbuzz

# Any random secret string for securing user login tokens
JWT_SECRET=krikbuzz-super-secret-key

# Default Admin account (created automatically when the server starts)
ADMIN_EMAIL=admin@krikbuzz.live
ADMIN_PASSWORD=admin123

# Groq AI API Key (for live AI commentary, chat moderation, and Ask AI)
GROQ_API_KEY=gsk_your_groq_api_key_here
GROQ_MODEL=llama-3.1-8b-instant

# Optional custom comma-separated blocklist loaded into leo-profanity at startup
EXTRA_BLOCKED_WORDS=word1,word2,word3

# Speed of live match simulation (3000 = 1 new ball every 3 seconds)
BALL_MS=3000

# Optional: Redis URL if you want multi-server scaling
# REDIS_URL=rediss://default:password@host:port
```

### Step 4: Start the Application
Run this command in **Terminal 1**:
```bash
npm start
```
When you see these messages, the server is ready:
- `✅ MongoDB connected`
- `🚀 Krikbuzz Live running at http://localhost:4000`

Now open your browser and go to: **`http://localhost:4000`**

### Step 5: Run the Automated Test Suite (Optional)
While the server is still running in **Terminal 1**, open a **second terminal (Terminal 2)** and run:
```bash
npm test
```
This automatically tests login, predictions, chat moderation, rate limiting, offline replay, and checks that **50 users connected at the same time** receive a live ball in under 1 second.

---

## 🔑 Login Credentials for Testing

- **Admin Account (Auto-Created):**
  - **Email:** `admin@krikbuzz.live`
  - **Password:** `admin123`
  - *What Admin can do:* Everything a fan can do, plus special `+4`, `+6`, and `+Wicket` buttons on the stadium card to manually trigger match events.
- **Fan Account:**
  - Click the **Sign In** button at the top-right, switch to **Sign Up**, and create a new account in seconds.

---

## 🌟 What This App Can Do (Detailed Features)

### 1. Live Ball-by-Ball Match & 2D On-Ground Stadium
- Every 3 seconds, a new ball is bowled with real cricket logic (runs, wickets, strike rotation, over completion, and innings changes).
- A live **2D Cricket Stadium** shows the pitch, batters, and all **11 fielders** with animated ball movement for every shot.
- Users can **Pause/Resume** the animation or toggle playback speed (`1x`, `3x`).

### 2. Never Miss a Ball (Offline Reconnect & Replay)
- Every ball has a unique sequence number (`#1`, `#2`, `#3`...).
- If your internet disconnects—or if you click the **Simulate Offline** button in the top bar—the app remembers the last ball you saw.
- As soon as you come back online, it automatically fetches and replays only the missed balls in the exact order so you never lose track of the match.

### 3. Over Predictions & Live Leaderboard
- Fans can predict how many runs will be scored in the next over:
  - **0–5 Runs**, **6–10 Runs**, or **11+ Runs** (**+10 points** exact, **+3 points** adjacent).
  - Optional **Bonus Event** pick: **FOUR**, **SIX**, or **OUT** (**+5 extra points** if it happens in that over).
- As soon as the over finishes, points are calculated and the **Live Leaderboard** updates automatically.

### 4. Safe Live Fan Chat (AI-Moderated + 30s Auto-Mute + Spam Control)
- Fans can cheer and chat live during the match via `POST /api/matches/demo/chat`.
- **Two-Layer Safety:** Abusive or inappropriate messages (English, Hindi, Hinglish, and slang) are automatically blocked using `leo-profanity` + `.env` `EXTRA_BLOCKED_WORDS` and **Groq AI moderation**.
- **30-Second Auto-Mute:** Blocked messages are never sent; the user is muted for 30 seconds on the server and their chat input/button locks with a live countdown.
- **Anti-Spam:** Each user can send up to **5 messages every 10 seconds** to keep the chat clean.

### 5. Ask AI About the Match (With Voice Support 🎙️)
- Fans can type or **speak** (using the microphone button) questions like *"Who is the top scorer?"* or *"What is the run rate?"*
- The AI answers strictly using the **real live match data** so it does not make up fake scores.

### 6. Live AI Commentary & Innings Summaries
- Every ball gets instant commentary, which is upgraded in the background by **Groq AI** into energetic, natural cricket commentary without slowing down the score.
- When an innings finishes, the AI automatically generates a **3-bullet summary** of the innings.

### 7. Mobile-First Design & App Experience (PWA)
- Designed primarily for mobile screens with a single-line compact header, custom cricket SVG favicon, zero horizontal scrolling, clean dark mode, and comfortable tap buttons.
- Can be installed on a phone home screen like a regular app (**PWA**).
- Includes a **🔔 Wicket Alert** button for instant notifications whenever a wicket falls.

---

## ⚙️ How It Works Under the Hood (For Technical Reviewers)

- **Sub-50ms 50-Client WebSocket Fan-Out:** When a new ball is generated, it is cached in server RAM and broadcast to all connected WebSocket clients *before* writing to MongoDB. This ensures 50+ concurrent clients receive updates in under 50ms (well within the `< 1000ms` target).
- **Self-Cleaning Database (24-Hour Auto-Cleanup):** MongoDB TTL indexes (`expires: 86400`) automatically delete balls and chat messages older than 24 hours, keeping free-tier database storage permanently safe while still resuming the live match across server restarts.
- **Horizontal Scaling Ready (Redis Pub/Sub):** If `REDIS_URL` is provided, all WebSocket events are published through Redis (`krikbuzz:events`) so multiple server instances stay in sync. If Redis is not configured, it gracefully falls back to local broadcasting.

---

## 📁 Project Folder Structure

```text
Krikbuzz Live/
├── public/
│   ├── index.html        # Mobile-first HTML markup & custom cricket SVG favicon
│   ├── style.css         # Glassmorphism, animations & responsive layout styles
│   ├── app.js            # Client state, 2D stadium canvas, auth, predictions & chat mute lock
│   ├── manifest.json     # Makes the website installable as a mobile app (PWA)
│   └── sw.js             # Service worker for offline caching
├── server.js             # Backend server (APIs, MongoDB, WebSockets, Match Engine, Moderation & AI)
├── test.js               # Automated test script (API checks + 50-client load test)
├── package.json          # Project info, scripts (start/test), and dependencies
├── README.md             # Setup guide and documentation
└── .gitignore            # Keeps private files (.env, node_modules) out of GitHub
```

---

## 🛠️ Tech Stack

- **Backend:** Node.js, Express.js, WebSockets (`ws`), MongoDB (Mongoose), `leo-profanity`, Redis (optional)
- **Frontend:** HTML5, CSS3, Tailwind CSS, Vanilla JavaScript (ES6+), HTML5 Canvas, Service Worker (PWA)
- **AI Engine:** Groq API (`llama-3.1-8b-instant`) with automatic offline fallback
- **Security:** JWT Authentication, `bcryptjs` password encryption, CORS, Environment Variables (`.env`), isolated `public/` static serving

---

## 🔌 API & WebSocket Quick Reference

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Check server, database, Redis, and AI status |
| `POST` | `/api/auth/signup` | Create a new fan account |
| `POST` | `/api/auth/login` | Login and get JWT token |
| `GET` | `/api/matches` | Get live match list and current state |
| `GET` | `/api/matches/:id/balls?since=0` | Fetch sequenced balls from RAM/MongoDB |
| `POST` | `/api/matches/:id/predictions` | *(Login required)* Submit over prediction |
| `GET` | `/api/matches/:id/leaderboard` | Get live fan points ranking |
| `GET` | `/api/matches/:id/chat` | Load recent chat messages |
| `POST` | `/api/matches/:id/chat` | *(Login required)* Send AI-moderated chat (returns `422`/`429` + 30s mute on abuse) |
| `POST` | `/api/matches/:id/ask` | Ask AI a question grounded in live match data |
| `POST` | `/api/matches/:id/simulate` | *(Admin only)* Force a `FOUR`, `SIX`, or `WICKET` |
| `WS` | `/ws?matchId=demo&since=N` | Real-time feed for balls, chat, and updates |

---

## 🔮 Future Scope

- **Real Live Cricket API Integration:** Connect official live cricket feeds (such as CricAPI or Sportradar) directly into the match engine without changing the frontend.
- **Multiple Live Matches:** Support simultaneous international and league matches with separate WebSocket rooms.
- **Win Probability & Charts:** Add live worm graphs, Manhattan over-by-over charts, and interactive batting wagon wheels.
- **Background Push Notifications:** Use Web Push (VAPID) so fans receive wicket alerts even when the browser is closed.

---

## 👨‍💻 Author

**Abhay Verma**
- **Portfolio:** [abhayvermaportfolio.vercel.app](https://abhayvermaportfolio.vercel.app/)
- **Email:** abhay73verma@gmail.com
- **LinkedIn:** https://www.linkedin.com/in/abhay-verma-36488325b/
