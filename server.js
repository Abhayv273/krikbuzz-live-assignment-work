require("dotenv").config();
const express = require("express");
const http = require("http");
const path = require("path");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { WebSocketServer } = require("ws");
const profanityFilter = require("leo-profanity");

if (process.env.EXTRA_BLOCKED_WORDS) {
  profanityFilter.add(
    process.env.EXTRA_BLOCKED_WORDS.split(",")
      .map((w) => w.trim())
      .filter(Boolean),
  );
}

const app = express();
app.use(cors());
app.use(express.json());
// app.use(express.static(__dirname));
app.use(express.static(path.join(__dirname, "public")));

const PORT = Number(process.env.PORT) || 4000;
const JWT_SECRET = process.env.JWT_SECRET || "krikbuzz-super-secret-key";
const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || "admin@krikbuzz.live"
).toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const MONGODB_URI = process.env.MONGODB_URI || "";
const GROQ_API_KEY = process.env.GROQ_API_KEY || process.env.GROK_API_KEY || "";
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";
const BALL_MS = Number(process.env.BALL_MS) || 3000;
const OVER_BREAK_MS = Number(process.env.OVER_BREAK_MS) || 0;
const REDIS_URL = process.env.REDIS_URL || "";
const DISABLE_SIMULATOR = process.env.DISABLE_SIMULATOR === "true";

// ==========================================
// 1. MONGODB MODELS (WITH 24H TTL CLEANUP)
// ==========================================
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ["fan", "admin"], default: "fan" },
  createdAt: { type: Date, default: Date.now },
});

const ballSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  seq: { type: Number, required: true },
  over: Number,
  ballInOver: Number,
  innings: Number,
  runs: Number,
  isWicket: Boolean,
  isExtra: Boolean,
  extraType: String,
  eventType: String,
  batter: String,
  bowler: String,
  totalRuns: Number,
  wickets: Number,
  commentary: String,
  ts: Number,
  createdAt: { type: Date, default: Date.now, expires: 86400 }, // Auto-delete after 24h
});
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

const predictionSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  userName: String,
  overNumber: { type: Number, required: true },
  bucket: { type: String, enum: ["0-5", "6-10", "11+"], required: true },
  bonusPick: {
    type: String,
    enum: ["NONE", "FOUR", "SIX", "OUT"],
    default: "NONE",
  },
  pointsAwarded: { type: Number, default: 0 },
  settled: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});
predictionSchema.index(
  { matchId: 1, userId: 1, overNumber: 1 },
  { unique: true },
);

const chatSchema = new mongoose.Schema({
  matchId: { type: String, required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  userName: String,
  role: String,
  text: String,
  ts: Number,
  createdAt: { type: Date, default: Date.now, expires: 86400 }, // Auto-delete after 24h
});

const UserModel = mongoose.model("User", userSchema);
const BallModel = mongoose.model("Ball", ballSchema);
const PredictionModel = mongoose.model("Prediction", predictionSchema);
const ChatModel = mongoose.model("Chat", chatSchema);

// ==========================================
// 2. OPTIONAL REDIS PUB/SUB + RATE LIMITING
// ==========================================
let redisPub = null;
let redisSub = null;
let redisStatus = "disabled";

async function initRedis() {
  if (!REDIS_URL) return;
  try {
    const { createClient } = require("redis");
    redisPub = createClient({ url: REDIS_URL });
    redisSub = redisPub.duplicate();
    redisPub.on("error", (err) =>
      console.error("Redis Pub Error:", err.message),
    );
    redisSub.on("error", (err) =>
      console.error("Redis Sub Error:", err.message),
    );
    await redisPub.connect();
    await redisSub.connect();
    redisStatus = "connected";
    await redisSub.subscribe("krikbuzz:events", (raw) => {
      try {
        const { matchId, payload } = JSON.parse(raw);
        localBroadcast(matchId, payload);
      } catch (e) {
        console.error("Redis message parse error:", e.message);
      }
    });
    console.log("✅ Redis Pub/Sub connected");
  } catch (err) {
    redisStatus = "error";
    console.warn(
      "⚠️ Redis unavailable, falling back to local WS broadcast:",
      err.message,
    );
  }
}

// ==========================================
// 3. IN-MEMORY MATCH STATE & RAM CACHE
// ==========================================
const TEAMS = {
  IND: {
    name: "India",
    batters: [
      "R. Sharma",
      "V. Kohli",
      "S. Yadav",
      "R. Pant",
      "H. Pandya",
      "R. Jadeja",
      "A. Patel",
    ],
    bowlers: ["J. Bumrah", "M. Siraj", "A. Singh", "K. Yadav"],
  },
  AUS: {
    name: "Australia",
    batters: [
      "T. Head",
      "M. Marsh",
      "S. Smith",
      "G. Maxwell",
      "M. Stoinis",
      "T. David",
      "P. Cummins",
    ],
    bowlers: ["M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa"],
  },
};

const matches = {
  demo: {
    id: "demo",
    title: "IND vs AUS • Live T20",
    status: "LIVE",
    innings: 1,
    battingTeam: "IND",
    bowlingTeam: "AUS",
    totalRuns: 0,
    wickets: 0,
    over: 0,
    ballInOver: 0,
    seq: 0,
    strikerIdx: 0,
    nonStrikerIdx: 1,
    bowlerIdx: 0,
    overRuns: 0,
    overEvents: new Set(),
  },
};

const recentBallsByMatch = { demo: [] };
const clientsByMatch = new Map();
const chatRateLimitMap = new Map();
const chatMuteUntil = new Map(); // userId -> mute expiry timestamp (30s)

// ==========================================
// 4. AI HELPERS (GROQ / GROK) & MODERATION
// ==========================================
async function callLLM(systemPrompt, userPrompt, maxTokens = 90) {
  if (!GROQ_API_KEY) return null;
  const isXai = GROQ_API_KEY.startsWith("xai-");
  const url = isXai
    ? "https://api.x.ai/v1/chat/completions"
    : "https://api.groq.com/openai/v1/chat/completions";
  const model = isXai ? "grok-2-latest" : GROQ_MODEL;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: maxTokens,
        temperature: 0.2,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

async function moderateMessage(text) {
  // Layer 1: Auto English profanity check (no hardcoded list)
  if (profanityFilter.check(text)) {
    return {
      allowed: false,
      reason: "Abusive language detected. You are muted for 30s.",
    };
  }

  // Layer 2: Strict Groq AI check (English + Hindi/Hinglish slang & shortforms)
  if (GROQ_API_KEY) {
    const reply = await callLLM(
      'You are a strict Indian cricket chat moderator. Reply ONLY with one word: "BLOCK" or "ALLOW". Always BLOCK any profanity, swear words, insults, mild British/Indian slang (like bloody, idiot, stupid), or Hindi/Hinglish abusive slang and shortforms (like bc, mc, bkl, bsdk, mkc, chutiya, etc.), hate speech, or spam links.',
      `Message: "${text}"`,
      5,
    );
    if (reply && reply.toUpperCase().includes("BLOCK")) {
      return {
        allowed: false,
        reason: "Blocked by AI moderation. You are muted for 30s.",
      };
    }
  }

  return { allowed: true };
}

// ==========================================
// 5. BROADCAST & MATCH ENGINE
// ==========================================
function localBroadcast(matchId, payload) {
  const clients = clientsByMatch.get(matchId);
  if (!clients || clients.size === 0) return;
  const msg = JSON.stringify(payload);
  for (const client of clients) {
    if (client.ws.readyState === 1) {
      client.ws.send(msg);
    }
  }
}

function broadcastEvent(matchId, payload) {
  if (redisPub && redisStatus === "connected") {
    redisPub
      .publish("krikbuzz:events", JSON.stringify({ matchId, payload }))
      .catch(() => {
        localBroadcast(matchId, payload);
      });
  } else {
    localBroadcast(matchId, payload);
  }
}

async function settleOverPredictions(
  matchId,
  completedOver,
  overRuns,
  overEvents,
) {
  const bucket = overRuns <= 5 ? "0-5" : overRuns <= 10 ? "6-10" : "11+";
  const preds = await PredictionModel.find({
    matchId,
    overNumber: completedOver,
    settled: false,
  });
  for (const p of preds) {
    let pts = 0;
    if (p.bucket === bucket) pts += 10;
    if (p.bonusPick && p.bonusPick !== "NONE" && overEvents.has(p.bonusPick))
      pts += 5;
    p.pointsAwarded = pts;
    p.settled = true;
    await p.save();
  }
  broadcastEvent(matchId, {
    type: "leaderboard_update",
    overNumber: completedOver,
    bucket,
    overRuns,
  });
}

function emitBallForMatch(matchId, forcedOutcome = null) {
  const m = matches[matchId];
  if (!m) return null;

  const batTeam = TEAMS[m.battingTeam];
  const bowlTeam = TEAMS[m.bowlingTeam];

  let runs = 0;
  let isWicket = false;
  let eventType = "DOT";

  if (forcedOutcome === "WICKET") {
    isWicket = true;
    eventType = "WICKET";
  } else if (forcedOutcome === "FOUR") {
    runs = 4;
    eventType = "FOUR";
  } else if (forcedOutcome === "SIX") {
    runs = 6;
    eventType = "SIX";
  } else {
    const roll = Math.random();
    if (roll < 0.08) {
      isWicket = true;
      eventType = "WICKET";
    } else if (roll < 0.35) {
      runs = 0;
      eventType = "DOT";
    } else if (roll < 0.68) {
      runs = 1;
      eventType = "SINGLE";
    } else if (roll < 0.8) {
      runs = 2;
      eventType = "DOUBLE";
    } else if (roll < 0.93) {
      runs = 4;
      eventType = "FOUR";
    } else {
      runs = 6;
      eventType = "SIX";
    }
  }

  m.seq += 1;
  m.ballInOver += 1;
  m.totalRuns += runs;
  m.overRuns += runs;
  if (isWicket) m.wickets += 1;

  if (eventType === "FOUR") m.overEvents.add("FOUR");
  if (eventType === "SIX") m.overEvents.add("SIX");
  if (isWicket) m.overEvents.add("OUT");

  const batter = batTeam.batters[m.strikerIdx % batTeam.batters.length];
  const bowler = bowlTeam.bowlers[m.bowlerIdx % bowlTeam.bowlers.length];
  const overCompleted = m.ballInOver === 6;
  const ballObj = {
    matchId,
    seq: m.seq,
    over: m.over,
    ballInOver: m.ballInOver,
    innings: m.innings,
    runs,
    isWicket,
    isExtra: false,
    extraType: null,
    eventType,
    batter,
    bowler,
    totalRuns: m.totalRuns,
    wickets: m.wickets,
    commentary: `${bowler} to ${batter}: ${isWicket ? "OUT! Big breakthrough!" : runs === 6 ? "HUGE SIX!" : runs === 4 ? "Cracking FOUR!" : `${runs} run(s).`}`,
    ts: Date.now(),
  };

  // Update RAM cache immediately for sub-5ms WS replay
  if (!recentBallsByMatch[matchId]) recentBallsByMatch[matchId] = [];
  recentBallsByMatch[matchId].push(ballObj);
  if (recentBallsByMatch[matchId].length > 200)
    recentBallsByMatch[matchId].shift();

  // Instant WebSocket broadcast BEFORE DB write so 50-client latency stays < 50ms
  broadcastEvent(matchId, { type: "ball", ball: ballObj });

  // Persist to MongoDB asynchronously
  BallModel.create(ballObj).catch((err) => {
    if (err.code !== 11000) console.error("Ball save error:", err.message);
  });

  // Non-blocking AI commentary upgrade
  if (GROQ_API_KEY) {
    callLLM(
      "You are an energetic cricket commentator. Write ONE crisp sentence (max 18 words) describing this exact ball.",
      `Over ${ballObj.over}.${ballObj.ballInOver}, ${bowler} to ${batter}, outcome: ${eventType} (${runs} runs). Score: ${m.totalRuns}/${m.wickets}.`,
      45,
    ).then((aiLine) => {
      if (!aiLine) return;
      ballObj.commentary = aiLine;
      BallModel.updateOne(
        { matchId, seq: ballObj.seq },
        { commentary: aiLine },
      ).catch(() => {});
      broadcastEvent(matchId, {
        type: "commentary_update",
        seq: ballObj.seq,
        commentary: aiLine,
      });
    });
  }

  // Rotate strike / advance over / handle innings reset
  if (isWicket) {
    m.strikerIdx = Math.max(m.strikerIdx, m.nonStrikerIdx) + 1;
  } else if (runs % 2 === 1) {
    [m.strikerIdx, m.nonStrikerIdx] = [m.nonStrikerIdx, m.strikerIdx];
  }

  if (overCompleted) {
    const finishedOver = m.over;
    const finishedRuns = m.overRuns;
    const finishedEvents = new Set(m.overEvents);
    settleOverPredictions(
      matchId,
      finishedOver,
      finishedRuns,
      finishedEvents,
    ).catch(() => {});

    m.over += 1;
    m.ballInOver = 0;
    m.overRuns = 0;
    m.overEvents = new Set();
    m.bowlerIdx = (m.bowlerIdx + 1) % bowlTeam.bowlers.length;
    [m.strikerIdx, m.nonStrikerIdx] = [m.nonStrikerIdx, m.strikerIdx];
  }

  // Reset innings after 6 overs or 10 wickets
  if (m.over >= 6 || m.wickets >= 10) {
    const summaryPrompt = `${m.battingTeam} finished ${m.totalRuns}/${m.wickets} in ${m.over}.${m.ballInOver} overs.`;
    callLLM(
      "Summarize this cricket innings in 3 short bullet highlights.",
      summaryPrompt,
      100,
    ).then((summary) => {
      broadcastEvent(matchId, {
        type: "innings_summary",
        innings: m.innings,
        summary:
          summary ||
          `• ${summaryPrompt}\n• High-intensity battle throughout.\n• Next innings starting shortly.`,
      });
    });

    m.innings = m.innings === 1 ? 2 : 1;
    [m.battingTeam, m.bowlingTeam] = [m.bowlingTeam, m.battingTeam];
    m.totalRuns = 0;
    m.wickets = 0;
    m.over = 0;
    m.ballInOver = 0;
    m.strikerIdx = 0;
    m.nonStrikerIdx = 1;
    m.bowlerIdx = 0;
    m.overRuns = 0;
    m.overEvents = new Set();
  }

  return ballObj;
}

// ==========================================
// 6. AUTH MIDDLEWARE
// ==========================================
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ error: "Admin role required" });
  }
  next();
}

// ==========================================
// 7. REST API ROUTES
// ==========================================
// app.get("/", (req, res) => {
//   res.sendFile(path.join(__dirname, "krikbuzz-live.html"));
// });

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    db: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    redis: redisStatus,
    ai: GROQ_API_KEY ? "configured" : "fallback",
    uptimeSec: Math.round(process.uptime()),
  });
});

app.post("/api/auth/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password || password.length < 4) {
      return res
        .status(400)
        .json({ error: "Valid name, email, and password (4+ chars) required" });
    }
    const existing = await UserModel.findOne({ email: email.toLowerCase() });
    if (existing)
      return res.status(409).json({ error: "Email already registered" });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await UserModel.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: "fan",
    });
    const token = jwt.sign(
      { id: user._id, name: user.name, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: "7d" },
    );
    res.status(201).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password)
      return res.status(400).json({ error: "Email and password required" });
    const user = await UserModel.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(401).json({ error: "Invalid credentials" });

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { id: user._id, name: user.name, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: "7d" },
    );
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/matches", (req, res) => {
  res.json({ matches: Object.values(matches) });
});

app.get("/api/matches/:id/balls", async (req, res) => {
  const matchId = req.params.id;
  const since = Number(req.query.since) || 0;
  const cached = recentBallsByMatch[matchId] || [];
  if (cached.length > 0 && since >= cached[0].seq - 1) {
    return res.json({ balls: cached.filter((b) => b.seq > since) });
  }
  const balls = await BallModel.find({ matchId, seq: { $gt: since } })
    .sort({ seq: 1 })
    .limit(100)
    .lean();
  res.json({ balls });
});

app.post("/api/matches/:id/predictions", requireAuth, async (req, res) => {
  try {
    const matchId = req.params.id;
    const m = matches[matchId];
    if (!m) return res.status(404).json({ error: "Match not found" });

    const { overNumber, bucket, bonusPick = "NONE" } = req.body || {};
    const targetOver = overNumber !== undefined ? Number(overNumber) : m.over;
    if (!["0-5", "6-10", "11+"].includes(bucket)) {
      return res
        .status(400)
        .json({ error: "Bucket must be 0-5, 6-10, or 11+" });
    }

    const pred = await PredictionModel.findOneAndUpdate(
      { matchId, userId: req.user.id, overNumber: targetOver },
      { userName: req.user.name, bucket, bonusPick },
      { upsert: true, new: true },
    );
    res.status(201).json({ prediction: pred });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/matches/:id/leaderboard", async (req, res) => {
  try {
    const matchId = req.params.id;
    const rows = await PredictionModel.aggregate([
      { $match: { matchId } },
      {
        $group: {
          _id: "$userId",
          name: { $first: "$userName" },
          points: { $sum: "$pointsAwarded" },
          predictions: { $sum: 1 },
        },
      },
      { $sort: { points: -1, predictions: -1 } },
      { $limit: 20 },
    ]);
    res.json({ leaderboard: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/matches/:id/chat", async (req, res) => {
  const messages = await ChatModel.find({ matchId: req.params.id })
    .sort({ ts: -1 })
    .limit(50)
    .lean();
  res.json({ messages: messages.reverse() });
});

app.post("/api/matches/:id/chat", requireAuth, async (req, res) => {
  try {
    const matchId = req.params.id;
    const text = (req.body?.text || "").trim();
    if (!text || text.length > 300) {
      return res.status(400).json({ error: "Message must be 1-300 chars" });
    }

    const now = Date.now();
    const key = String(req.user.id);

    // 1. Check 30-second mute first
    const mutedUntil = chatMuteUntil.get(key) || 0;
    if (now < mutedUntil) {
      const secsLeft = Math.ceil((mutedUntil - now) / 1000);
      return res.status(429).json({
        error: `You are muted for abusive language. Try again in ${secsLeft}s.`,
      });
    }

    // 2. Rate limit: 5 messages per 10 seconds per user
    const timestamps = (chatRateLimitMap.get(key) || []).filter(
      (t) => now - t < 10000,
    );
    if (timestamps.length >= 5) {
      return res
        .status(429)
        .json({ error: "Rate limit exceeded (max 5 messages per 10s)" });
    }
    timestamps.push(now);
    chatRateLimitMap.set(key, timestamps);

    // 3. Moderate message -> if blocked, mute user for 30 seconds
    const mod = await moderateMessage(text);
    if (!mod.allowed) {
      chatMuteUntil.set(key, now + 30000);
      return res.status(422).json({ error: mod.reason });
    }

    const msgObj = {
      matchId,
      userId: req.user.id,
      userName: req.user.name,
      role: req.user.role,
      text,
      ts: now,
    };
    const saved = await ChatModel.create(msgObj);
    broadcastEvent(matchId, { type: "chat", message: saved });
    res.status(201).json({ message: saved });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/matches/:id/ask", async (req, res) => {
  const matchId = req.params.id;
  const question = (req.body?.question || "").trim();
  const m = matches[matchId];
  if (!m) return res.status(404).json({ error: "Match not found" });
  if (!question) return res.status(400).json({ error: "Question is required" });

  const recent = (recentBallsByMatch[matchId] || []).slice(-12);
  const contextText = `Match: ${m.title}. Batting: ${m.battingTeam}, Score: ${m.totalRuns}/${m.wickets} in ${m.over}.${m.ballInOver} overs. Recent balls: ${recent.map((b) => `${b.over}.${b.ballInOver}:${b.eventType}(${b.runs})`).join(", ")}`;

  const aiAnswer = await callLLM(
    "You are Krikbuzz AI. Answer strictly using ONLY the provided live match facts. If the answer is not in the facts, say you do not have that data yet. Keep it under 2 sentences.",
    `Facts: ${contextText}\nQuestion: ${question}`,
    90,
  );

  res.json({
    answer:
      aiAnswer ||
      `Live score is ${m.battingTeam} ${m.totalRuns}/${m.wickets} after ${m.over}.${m.ballInOver} overs.`,
    grounded: true,
  });
});

app.post("/api/matches/:id/simulate", requireAuth, requireAdmin, (req, res) => {
  const matchId = req.params.id;
  const outcome = req.body?.outcome || null; // 'FOUR', 'SIX', 'WICKET', or null
  const ball = emitBallForMatch(matchId, outcome);
  if (!ball) return res.status(404).json({ error: "Match not found" });
  res.json({ ball });
});

// ==========================================
// 8. HTTP + WEBSOCKET SERVER
// ==========================================
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (ws, req) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const matchId = url.searchParams.get("matchId") || "demo";
  const since = Number(url.searchParams.get("since")) || 0;

  const clientObj = { ws, matchId };
  if (!clientsByMatch.has(matchId)) clientsByMatch.set(matchId, new Set());
  clientsByMatch.get(matchId).add(clientObj);

  // Instant RAM replay (sub-5ms even for 50+ concurrent clients)
  const m = matches[matchId];
  if (m && since > 0 && since < m.seq) {
    const missed = (recentBallsByMatch[matchId] || []).filter(
      (b) => b.seq > since,
    );
    for (const ball of missed) {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({ type: "ball", ball, replayed: true }));
      }
    }
  }

  ws.on("close", () => {
    const set = clientsByMatch.get(matchId);
    if (set) set.delete(clientObj);
  });
});

// ==========================================
// 9. STARTUP & DATABASE INIT
// ==========================================
async function initDatabase() {
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is missing in .env");
  }
  await mongoose.connect(MONGODB_URI);
  console.log("✅ MongoDB connected");

  // Seed admin user if missing
  const adminExists = await UserModel.findOne({ email: ADMIN_EMAIL });
  if (!adminExists) {
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await UserModel.create({
      name: "Match Admin",
      email: ADMIN_EMAIL,
      passwordHash,
      role: "admin",
    });
    console.log(`✅ Admin user seeded (${ADMIN_EMAIL})`);
  }

  // Warm RAM cache & resume seq from MongoDB
  const lastBalls = await BallModel.find({ matchId: "demo" })
    .sort({ seq: -1 })
    .limit(200)
    .lean();

  if (lastBalls.length > 0) {
    const ordered = lastBalls.reverse();
    recentBallsByMatch.demo = ordered;
    const latest = ordered[ordered.length - 1];
    matches.demo.seq = latest.seq;
    matches.demo.totalRuns = latest.totalRuns || 0;
    matches.demo.wickets = latest.wickets || 0;
    matches.demo.over = latest.over || 0;
    matches.demo.ballInOver = latest.ballInOver || 0;
    matches.demo.innings = latest.innings || 1;
    console.log(`✅ Resumed demo match from seq #${latest.seq}`);
  }
}

async function start() {
  await initDatabase();
  await initRedis();

  server.listen(PORT, () => {
    console.log(`🚀 Krikbuzz Live running at http://localhost:${PORT}`);
  });

  if (!DISABLE_SIMULATOR) {
    setInterval(() => {
      emitBallForMatch("demo");
    }, BALL_MS + OVER_BREAK_MS);
  }
}

start().catch((err) => {
  console.error("❌ Failed to start server:", err.message);
  process.exit(1);
});
