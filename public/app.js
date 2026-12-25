// ==========================================
// 1. MATCH CONFIGURATION & CLIENT STATE
// ==========================================
const MAX_OVERS = 5;

const TEAMS = {
  IND: {
    name: "IND",
    batters: [
      "R. Sharma",
      "V. Kohli",
      "S. Gill",
      "S. Yadav",
      "H. Pandya",
      "R. Jadeja",
      "K. Rahul",
    ],
    bowlers: ["J. Bumrah", "M. Shami", "A. Singh", "K. Yadav"],
    fielders: [
      { name: "K. Rahul", pos: "WK", x: 0.5, y: 0.25 },
      { name: "R. Sharma", pos: "Slip", x: 0.56, y: 0.24 },
      { name: "S. Gill", pos: "Point", x: 0.72, y: 0.36 },
      { name: "V. Kohli", pos: "Cover", x: 0.75, y: 0.54 },
      { name: "H. Pandya", pos: "Mid-Off", x: 0.62, y: 0.7 },
      { name: "R. Jadeja", pos: "Mid-On", x: 0.38, y: 0.7 },
      { name: "S. Yadav", pos: "Mid-Wkt", x: 0.25, y: 0.54 },
      { name: "A. Singh", pos: "Sq Leg", x: 0.28, y: 0.36 },
      { name: "M. Shami", pos: "Fine Leg", x: 0.34, y: 0.18 },
      { name: "K. Yadav", pos: "3rd Man", x: 0.66, y: 0.18 },
      { name: "J. Bumrah", pos: "Long-On", x: 0.36, y: 0.85 },
    ],
  },
  AUS: {
    name: "AUS",
    batters: [
      "T. Head",
      "D. Warner",
      "M. Marsh",
      "G. Maxwell",
      "S. Smith",
      "M. Stoinis",
      "P. Cummins",
    ],
    bowlers: ["P. Cummins", "M. Starc", "J. Hazlewood", "A. Zampa"],
    fielders: [
      { name: "J. Inglis", pos: "WK", x: 0.5, y: 0.25 },
      { name: "S. Smith", pos: "Slip", x: 0.56, y: 0.24 },
      { name: "G. Maxwell", pos: "Point", x: 0.72, y: 0.36 },
      { name: "D. Warner", pos: "Cover", x: 0.75, y: 0.54 },
      { name: "M. Marsh", pos: "Mid-Off", x: 0.62, y: 0.7 },
      { name: "M. Stoinis", pos: "Mid-On", x: 0.38, y: 0.7 },
      { name: "T. Head", pos: "Mid-Wkt", x: 0.25, y: 0.54 },
      { name: "A. Zampa", pos: "Sq Leg", x: 0.28, y: 0.36 },
      { name: "M. Starc", pos: "Fine Leg", x: 0.34, y: 0.18 },
      { name: "J. Hazlewood", pos: "3rd Man", x: 0.66, y: 0.18 },
      { name: "P. Cummins", pos: "Long-On", x: 0.36, y: 0.85 },
    ],
  },
};

const state = {
  apiBase: window.location.origin.startsWith("http")
    ? window.location.origin
    : "http://localhost:4000",
  authMode: "login",
  user: null,
  token: null,
  role: "fan",
  seq: 0,
  lastClientSeq: 0,
  innings: 1,
  battingTeamKey: "IND",
  bowlingTeamKey: "AUS",
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  target: null,
  last6: [],
  striker: "",
  nonStriker: "",
  nextBatterIdx: 2,
  bowlerIdx: 0,
  currentBowler: "",
  batterStats: {},
  bowlerStats: {},
  serverBalls: [],
  clientBalls: [],
  overRuns: 0,
  overFours: 0,
  overSixes: 0,
  overWickets: 0,
  predictions: {},
  userScore: 0,
  leaderboard: [
    { name: "Aarav_IND", score: 26, streak: 2, isYou: false },
    { name: "PriyaCricket", score: 20, streak: 1, isYou: false },
    { name: "ViratFan18", score: 13, streak: 0, isYou: false },
    { name: "You (Fan)", score: 0, streak: 0, isYou: true },
  ],
  chatTimestamps: [],
  isOffline: false,
  isPlaying: true,
  speed: 1,
  intervalId: null,
  notificationsEnabled: false,
};

// ==========================================
// 2. UI HELPERS (OVERS FORMAT & TOASTS)
// ==========================================
function formatOvers(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function showToast(msg, type = "info") {
  const container = document.getElementById("toast-container");
  const div = document.createElement("div");
  const colors = {
    info: "bg-slate-900/95 border-emerald-400/40 text-emerald-200",
    warn: "bg-amber-950/95 border-amber-400/50 text-amber-200",
    error: "bg-rose-950/95 border-rose-500/50 text-rose-200",
  };
  div.className = `pointer-events-auto px-3.5 py-2.5 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-md animate-feed ${colors[type] || colors.info}`;
  div.textContent = msg;
  container.appendChild(div);
  setTimeout(() => {
    div.style.opacity = "0";
    div.style.transition = "opacity 0.3s";
    setTimeout(() => div.remove(), 300);
  }, 3200);
}

// ==========================================
// 3. INNINGS & 2D STADIUM CANVAS RENDERER
// ==========================================
function initInnings(inningsNum) {
  state.innings = inningsNum;
  state.battingTeamKey = inningsNum === 1 ? "IND" : "AUS";
  state.bowlingTeamKey = inningsNum === 1 ? "AUS" : "IND";
  state.runs = 0;
  state.wickets = 0;
  state.legalBalls = 0;
  state.last6 = [];
  state.overRuns = 0;
  state.overFours = 0;
  state.overSixes = 0;
  state.overWickets = 0;
  state.batterStats = {};
  state.bowlerStats = {};

  const batTeam = TEAMS[state.battingTeamKey];
  const bowlTeam = TEAMS[state.bowlingTeamKey];
  state.striker = batTeam.batters[0];
  state.nonStriker = batTeam.batters[1];
  state.nextBatterIdx = 2;
  state.bowlerIdx = 0;
  state.currentBowler = bowlTeam.bowlers[0];

  state.batterStats[state.striker] = { runs: 0, balls: 0 };
  state.batterStats[state.nonStriker] = { runs: 0, balls: 0 };
  state.bowlerStats[state.currentBowler] = {
    balls: 0,
    runs: 0,
    wickets: 0,
  };

  updateScoreboardUI();
  updatePredictionUI();
}

const canvas = document.getElementById("stadium-canvas");
const ctx = canvas.getContext("2d");
const anim = {
  active: false,
  progress: 0,
  outcome: 0,
  targetX: 0.5,
  targetY: 0.5,
  chaserIdx: -1,
  stumpScatter: 0,
};

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeCanvas);
if (window.ResizeObserver)
  new ResizeObserver(resizeCanvas).observe(canvas.parentElement);

function triggerStadiumAnimation(outcome) {
  anim.active = true;
  anim.progress = 0;
  anim.outcome = outcome;
  anim.stumpScatter = outcome === "W" ? 1 : 0;

  const angle = Math.random() * Math.PI * 1.4 - Math.PI * 0.2;
  const dist =
    outcome === 6
      ? 0.45
      : outcome === 4
        ? 0.39
        : outcome === 0
          ? 0.14
          : 0.28;
  anim.targetX = Math.max(
    0.08,
    Math.min(0.92, 0.5 + Math.cos(angle) * dist),
  );
  anim.targetY = Math.max(
    0.08,
    Math.min(0.92, 0.42 + Math.sin(angle) * dist),
  );

  const fielders = TEAMS[state.bowlingTeamKey].fielders;
  let bestIdx = -1;
  let bestDist = Infinity;
  fielders.forEach((f, idx) => {
    if (idx === 0) return;
    const d = Math.hypot(f.x - anim.targetX, f.y - anim.targetY);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = idx;
    }
  });
  anim.chaserIdx = bestIdx;

  const banner = document.getElementById("event-banner");
  const bText = document.getElementById("event-banner-text");
  if (outcome === 6 || outcome === 4 || outcome === "W") {
    if (outcome === 6) {
      bText.textContent = "MAXIMUM SIX!";
      bText.className =
        "px-6 py-2 rounded-2xl font-black text-2xl sm:text-4xl tracking-tight uppercase shadow-2xl border-2 backdrop-blur-md bg-emerald-500/25 border-emerald-400 text-emerald-300";
    } else if (outcome === 4) {
      bText.textContent = "CRACKING FOUR!";
      bText.className =
        "px-6 py-2 rounded-2xl font-black text-2xl sm:text-4xl tracking-tight uppercase shadow-2xl border-2 backdrop-blur-md bg-teal-500/25 border-teal-400 text-teal-200";
    } else {
      bText.textContent = "OUT! WICKET!";
      bText.className =
        "px-6 py-2 rounded-2xl font-black text-2xl sm:text-4xl tracking-tight uppercase shadow-2xl border-2 backdrop-blur-md bg-amber-500/25 border-amber-400 text-amber-300";
    }
    banner.style.opacity = "1";
    banner.style.transform = "scale(1)";
    setTimeout(() => {
      banner.style.opacity = "0";
      banner.style.transform = "scale(0.9)";
    }, 1200);
  }
}

function drawPlayerDot(x, y, color, label, sublabel = "") {
  const sc = Math.max(0.7, Math.min(1, canvas.clientWidth / 640));
  ctx.beginPath();
  ctx.arc(x, y, 4.5 * sc, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#020617";
  ctx.stroke();

  ctx.font = `600 ${9 * sc}px Inter, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
  ctx.fillText(label, x, y - 7 * sc);
  if (sublabel) {
    ctx.font = `500 ${8 * sc}px JetBrains Mono, monospace`;
    ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
    ctx.fillText(sublabel, x, y + 12);
  }
}

function drawStadium() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) {
    requestAnimationFrame(drawStadium);
    return;
  }

  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const rx = w * 0.45;
  const ry = h * 0.44;

  const grad = ctx.createRadialGradient(
    cx,
    cy,
    10,
    cx,
    cy,
    Math.max(rx, ry),
  );
  grad.addColorStop(0, "#065f46");
  grad.addColorStop(0.65, "#064e3b");
  grad.addColorStop(1, "#022c22");
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(248, 250, 252, 0.65)";
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.58, ry * 0.6, 0, 0, Math.PI * 2);
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const pitchW = Math.max(18, w * 0.042);
  const pitchH = h * 0.34;
  const px = cx - pitchW / 2;
  const py = cy - pitchH / 2;
  ctx.fillStyle = "#d6c198";
  ctx.fillRect(px, py, pitchW, pitchH);
  ctx.strokeStyle = "rgba(255,255,255,0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px, py, pitchW, pitchH);

  ctx.beginPath();
  ctx.moveTo(px - 4, py + 10);
  ctx.lineTo(px + pitchW + 4, py + 10);
  ctx.moveTo(px - 4, py + pitchH - 10);
  ctx.lineTo(px + pitchW + 4, py + pitchH - 10);
  ctx.stroke();

  const scatter =
    anim.active && anim.outcome === "W" && anim.progress > 0.45
      ? (anim.progress - 0.45) * 20
      : 0;
  ctx.fillStyle = "#f59e0b";
  for (let i = -1; i <= 1; i++) {
    ctx.fillRect(
      cx + i * 3 - 1 + scatter * i,
      py + 4 - scatter * 0.5,
      2,
      6,
    );
    ctx.fillRect(cx + i * 3 - 1, py + pitchH - 10, 2, 6);
  }

  if (anim.active) {
    anim.progress += 0.025;
    if (anim.progress >= 1) anim.active = false;
  }

  const fielders = TEAMS[state.bowlingTeamKey].fielders;
  fielders.forEach((f, idx) => {
    let fx = f.x * w;
    let fy = f.y * h;
    if (
      anim.active &&
      anim.outcome !== "W" &&
      idx === anim.chaserIdx &&
      anim.progress > 0.4
    ) {
      const chaseT = Math.min(1, (anim.progress - 0.4) / 0.6);
      fx = fx + (anim.targetX * w - fx) * chaseT * 0.72;
      fy = fy + (anim.targetY * h - fy) * chaseT * 0.72;
    }
    drawPlayerDot(
      fx,
      fy,
      "#f59e0b",
      w < 520 ? "" : f.name.split(" ").pop(),
      w < 520 ? "" : f.pos,
    );
  });

  drawPlayerDot(
    cx - pitchW * 0.9,
    py + pitchH + 14,
    "#cbd5e1",
    w < 520 ? "" : "Umpire",
  );
  const bowlerY =
    anim.active && anim.progress < 0.4
      ? py + pitchH + 22 - (anim.progress / 0.4) * 16
      : py + pitchH + 10;
  drawPlayerDot(
    cx + pitchW * 0.65,
    bowlerY,
    "#fbbf24",
    state.currentBowler.split(" ").pop(),
    w < 520 ? "" : "Bowl",
  );
  drawPlayerDot(
    cx,
    py + 12,
    "#34d399",
    state.striker.split(" ").pop() + "*",
  );
  drawPlayerDot(
    cx - pitchW * 0.65,
    py + pitchH - 12,
    "#2dd4bf",
    state.nonStriker.split(" ").pop(),
  );

  if (anim.active) {
    let bx = cx;
    let by = py + pitchH - 10;
    if (anim.progress <= 0.42) {
      const t = anim.progress / 0.42;
      bx = cx + (1 - t) * 4;
      by = py + pitchH - 10 - t * (pitchH - 22);
    } else if (anim.outcome !== "W") {
      const t = (anim.progress - 0.42) / 0.58;
      const startX = cx;
      const startY = py + 12;
      const endX = anim.targetX * w;
      const endY = anim.targetY * h;
      bx = startX + (endX - startX) * t;
      by =
        startY +
        (endY - startY) * t -
        (anim.outcome === 6 ? Math.sin(t * Math.PI) * 32 : 0);

      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(bx, by);
      ctx.strokeStyle =
        anim.outcome >= 4
          ? "rgba(52, 211, 153, 0.7)"
          : "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = anim.outcome >= 4 ? 2.5 : 1.5;
      ctx.stroke();
    } else {
      bx = cx;
      by = py + 6;
    }

    ctx.beginPath();
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  requestAnimationFrame(drawStadium);
}

// ==========================================
// 4. BALL SIMULATOR, FEED & OFFLINE REPLAY
// ==========================================
function generateMockAICommentary(ball) {
  if (ball.isWicket)
    return `${ball.bowler} strikes! ${ball.batterOut} departs after a sharp delivery.`;
  if (ball.runs === 6)
    return `Launched over the ropes! ${ball.batter} sends ${ball.bowler} for a clean 6.`;
  if (ball.runs === 4)
    return `Crisp timing through the gap! Four runs added by ${ball.batter}.`;
  if (ball.runs === 0)
    return `Dot ball. Tight line from ${ball.bowler}, no run conceded.`;
  return `${ball.batter} rotates strike for ${ball.runs} run${ball.runs > 1 ? "s" : ""} off ${ball.bowler}.`;
}

function deliverBallToClient(ball, isReplayed = false) {
  if (ball.seq <= state.lastClientSeq) return;
  state.lastClientSeq = ball.seq;

  const clientEntry = { ...ball, replayed: isReplayed };
  state.clientBalls.unshift(clientEntry);

  document.getElementById("conn-status").textContent = state.isOffline
    ? `Offline • seq #${state.lastClientSeq}`
    : `WS Live • seq #${state.lastClientSeq}`;
  document.getElementById("canvas-last-event").textContent =
    `Ball #${ball.seq}: ${ball.bowler} to ${ball.batter} • ${ball.label}`;

  updateScoreboardUI();
  updateFeedUI();
  if (!isReplayed)
    triggerStadiumAnimation(ball.isWicket ? "W" : ball.runs);

  if (!clientEntry.commentary) {
    const delay = 1200 + Math.floor(Math.random() * 600);
    setTimeout(() => {
      const line = generateMockAICommentary(ball);
      ball.commentary = line;
      clientEntry.commentary = line;
      const el = document.getElementById(`comm-${ball.seq}`);
      if (el) {
        el.className = "text-xs text-slate-300 mt-1 leading-relaxed";
        el.innerHTML = `<span class="text-emerald-400 font-semibold">AI:</span> ${line}`;
      }
    }, delay);
  }
}

function emitBall(forcedOutcome = null) {
  const totalBalls = MAX_OVERS * 6;
  if (
    state.legalBalls >= totalBalls ||
    state.wickets >= 6 ||
    (state.innings === 2 && state.target && state.runs >= state.target)
  ) {
    if (state.innings === 1) {
      state.target = state.runs + 1;
      renderInningsSummary();
      showToast(
        `1st Innings ended! Target: ${state.target} runs.`,
        "info",
      );
      initInnings(2);
      return;
    } else {
      const winner =
        state.runs >= state.target
          ? TEAMS[state.battingTeamKey].name
          : TEAMS[state.bowlingTeamKey].name;
      showToast(
        `Match Finished! ${winner} wins! Restarting demo match...`,
        "info",
      );
      state.target = null;
      document.getElementById("innings-summary-container").innerHTML = "";
      initInnings(1);
      return;
    }
  }

  let outcome = forcedOutcome;
  if (outcome === null) {
    const r = Math.random();
    if (r < 0.08) outcome = "W";
    else if (r < 0.16) outcome = 6;
    else if (r < 0.3) outcome = 4;
    else if (r < 0.5) outcome = 2;
    else if (r < 0.78) outcome = 1;
    else outcome = 0;
  }

  const isWicket = outcome === "W";
  const runs = isWicket ? 0 : Number(outcome);
  const currentOverNum = Math.floor(state.legalBalls / 6) + 1;

  state.seq++;
  state.legalBalls++;
  state.runs += runs;
  state.overRuns += runs;
  if (isWicket) state.overWickets++;
  else if (runs === 4) state.overFours++;
  else if (runs === 6) state.overSixes++;

  const label = isWicket ? "W" : String(runs);
  state.last6.push(label);
  if (state.last6.length > 6) state.last6.shift();

  const batter = state.striker;
  const bowler = state.currentBowler;
  if (!state.batterStats[batter])
    state.batterStats[batter] = { runs: 0, balls: 0 };
  if (!state.bowlerStats[bowler])
    state.bowlerStats[bowler] = { balls: 0, runs: 0, wickets: 0 };
  state.batterStats[batter].runs += runs;
  state.batterStats[batter].balls++;
  state.bowlerStats[bowler].runs += runs;
  state.bowlerStats[bowler].balls++;

  let batterOut = null;
  if (isWicket) {
    state.wickets++;
    state.bowlerStats[bowler].wickets++;
    batterOut = batter;
    const batList = TEAMS[state.battingTeamKey].batters;
    if (state.nextBatterIdx < batList.length) {
      state.striker = batList[state.nextBatterIdx++];
      state.batterStats[state.striker] = { runs: 0, balls: 0 };
    }
    if (state.notificationsEnabled && !state.isOffline) {
      showToast(`WICKET ALERT! ${batterOut} is OUT! (${bowler})`, "warn");
    }
  } else if (runs % 2 === 1) {
    [state.striker, state.nonStriker] = [state.nonStriker, state.striker];
  }

  const ball = {
    seq: state.seq,
    innings: state.innings,
    overLabel: formatOvers(state.legalBalls),
    batter,
    batterOut,
    bowler,
    runs,
    isWicket,
    label,
    scoreAfter: `${state.runs}/${state.wickets}`,
    commentary: null,
  };

  state.serverBalls.push(ball);

  if (state.legalBalls % 6 === 0) {
    scorePrediction(state.innings, currentOverNum, state.overRuns, {
      four: state.overFours > 0,
      six: state.overSixes > 0,
      out: state.overWickets > 0,
    });
    state.overRuns = 0;
    state.overFours = 0;
    state.overSixes = 0;
    state.overWickets = 0;
    [state.striker, state.nonStriker] = [state.nonStriker, state.striker];
    const bowlList = TEAMS[state.bowlingTeamKey].bowlers;
    state.bowlerIdx = (state.bowlerIdx + 1) % bowlList.length;
    state.currentBowler = bowlList[state.bowlerIdx];
    if (!state.bowlerStats[state.currentBowler]) {
      state.bowlerStats[state.currentBowler] = {
        balls: 0,
        runs: 0,
        wickets: 0,
      };
    }
    updatePredictionUI();
  }

  if (state.isOffline) {
    const missedCount = state.serverBalls.filter(
      (b) => b.seq > state.lastClientSeq,
    ).length;
    document.getElementById("buffered-count").textContent = missedCount;
  } else {
    deliverBallToClient(ball, false);
  }
}

function adminTrigger(outcome) {
  if (!state.user || state.user.role !== "admin") {
    showToast("Admin role required for simulation triggers.", "error");
    return;
  }
  emitBall(outcome);
}

function toggleOffline() {
  state.isOffline = !state.isOffline;
  const banner = document.getElementById("offline-banner");
  const label = document.getElementById("offline-label");
  const dot = document.getElementById("conn-dot");

  if (state.isOffline) {
    banner.classList.remove("hidden");
    label.textContent = "Reconnect & Replay";
    dot.className = "w-2 h-2 rounded-full bg-amber-400";
    document.getElementById("conn-status").textContent =
      `Offline • last seq #${state.lastClientSeq}`;
    document.getElementById("buffered-count").textContent = "0";
    showToast(
      "Simulated disconnect! Live balls are buffering on server.",
      "warn",
    );
  } else {
    banner.classList.add("hidden");
    label.textContent = "Simulate Offline";
    dot.className =
      "relative w-2 h-2 rounded-full bg-emerald-400 live-dot";

    const missed = state.serverBalls
      .filter((b) => b.seq > state.lastClientSeq)
      .sort((a, b) => a.seq - b.seq);

    if (missed.length > 0) {
      showToast(
        `Reconnected! Replaying ${missed.length} missed ball(s) in exact seq order...`,
        "info",
      );
      missed.forEach((b, i) => {
        setTimeout(() => deliverBallToClient(b, true), i * 180);
      });
    } else {
      document.getElementById("conn-status").textContent =
        `WS Live • seq #${state.lastClientSeq}`;
      showToast("Reconnected! No balls missed.", "info");
    }
  }
}

function toggleNotifications() {
  state.notificationsEnabled = !state.notificationsEnabled;
  document.getElementById("notify-label").textContent =
    state.notificationsEnabled ? "Alerts On" : "Alerts Off";
  document
    .getElementById("btn-notify")
    .classList.toggle("text-emerald-400", state.notificationsEnabled);
  document
    .getElementById("btn-notify")
    .classList.toggle(
      "border-emerald-400/40",
      state.notificationsEnabled,
    );
  showToast(
    state.notificationsEnabled
      ? "Wicket push alerts enabled!"
      : "Wicket push alerts muted.",
    "info",
  );
}

// ==========================================
// 5. AUTHENTICATION (JWT API + LOCAL FALLBACK)
// ==========================================
function openAuthModal(mode = "login") {
  switchAuthMode(mode);
  document.getElementById("auth-error").classList.add("hidden");
  document.getElementById("auth-modal").classList.remove("hidden");
}

function closeAuthModal() {
  document.getElementById("auth-modal").classList.add("hidden");
}

function switchAuthMode(mode) {
  state.authMode = mode;
  const isSignup = mode === "signup";
  document
    .getElementById("auth-name-group")
    .classList.toggle("hidden", !isSignup);
  document.getElementById("auth-name").required = isSignup;
  document.getElementById("auth-submit-btn").textContent = isSignup
    ? "Create Fan Account"
    : "Log In";
  document.getElementById("auth-tab-login").className = !isSignup
    ? "py-2 rounded-lg text-xs font-bold bg-emerald-500 text-slate-950 transition"
    : "py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition";
  document.getElementById("auth-tab-signup").className = isSignup
    ? "py-2 rounded-lg text-xs font-bold bg-emerald-500 text-slate-950 transition"
    : "py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition";
  document.getElementById("auth-error").classList.add("hidden");
}

function fillAdminCreds() {
  switchAuthMode("login");
  document.getElementById("auth-email").value = "admin@krikbuzz.live";
  document.getElementById("auth-password").value = "admin123";
}

function handleAuthHeaderClick() {
  if (state.user) logoutUser();
  else openAuthModal("login");
}

function setAuthSession(user, token) {
  state.user = user;
  state.token = token;
  state.role = user.role || "fan";
  try {
    localStorage.setItem("kb_auth", JSON.stringify({ user, token }));
  } catch {}

  const you = state.leaderboard.find((u) => u.isYou);
  if (you) you.name = `${user.name} (You)`;

  updateAuthUI();
  updateLeaderboardUI();
  closeAuthModal();
}

function logoutUser() {
  state.user = null;
  state.token = null;
  state.role = "fan";
  try {
    localStorage.removeItem("kb_auth");
  } catch {}
  const you = state.leaderboard.find((u) => u.isYou);
  if (you) you.name = "You (Fan)";
  updateAuthUI();
  updateLeaderboardUI();
  showToast("Logged out successfully.", "info");
}

function updateAuthUI() {
  const btn = document.getElementById("btn-auth");
  const label = document.getElementById("auth-header-label");
  const dot = document.getElementById("auth-role-dot");
  const adminBar = document.getElementById("admin-controls");

  if (!state.user) {
    label.textContent = "Sign In";
    dot.className = "w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0";
    btn.className =
      "px-2 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-bold text-emerald-300 transition flex items-center gap-1 max-w-[82px] sm:max-w-none";
    adminBar.classList.add("hidden");
    return;
  }

  const isAdmin = state.user.role === "admin";
  const firstName = state.user.name.split(" ")[0];
  label.textContent = `${firstName} (${isAdmin ? "Admin" : "Fan"})`;
  dot.className = isAdmin
    ? "w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
    : "w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0";
  btn.className = isAdmin
    ? "px-2 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-xs font-semibold text-amber-300 transition flex items-center gap-1 max-w-[96px] sm:max-w-none"
    : "px-2 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-200 transition flex items-center gap-1 max-w-[96px] sm:max-w-none";
  adminBar.classList.toggle("hidden", !isAdmin);
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById("auth-error");
  errEl.classList.add("hidden");

  const email = document
    .getElementById("auth-email")
    .value.trim()
    .toLowerCase();
  const password = document.getElementById("auth-password").value;
  const name = document.getElementById("auth-name").value.trim();

  try {
    const endpoint =
      state.authMode === "signup"
        ? "/api/auth/signup"
        : "/api/auth/login";
    const payload =
      state.authMode === "signup"
        ? { email, password, name }
        : { email, password };
    const res = await fetch(`${state.apiBase}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.error || "Authentication failed";
      errEl.classList.remove("hidden");
      return;
    }
    setAuthSession(data.user, data.token);
    showToast(
      `Logged in as ${data.user.name} (${data.user.role.toUpperCase()})!`,
      "info",
    );
    return;
  } catch {
    errEl.textContent = "Server unreachable. Start backend with npm start.";
    errEl.classList.remove("hidden");
  }
}

// ==========================================
// 6. SCOREBOARD, FEED & SUMMARY RENDERERS
// ==========================================
function updateScoreboardUI() {
  document.getElementById("innings-badge").textContent =
    state.innings === 1 ? "1st Innings" : "2nd Innings";
  document.getElementById("batting-team").textContent =
    TEAMS[state.battingTeamKey].name;
  document.getElementById("bowling-team").textContent =
    TEAMS[state.bowlingTeamKey].name;
  document.getElementById("score-main").textContent =
    `${state.runs}/${state.wickets}`;
  document.getElementById("overs-main").textContent =
    `(${formatOvers(state.legalBalls)} / ${MAX_OVERS}.0 ov)`;

  const crr =
    state.legalBalls > 0
      ? (state.runs / (state.legalBalls / 6)).toFixed(2)
      : "0.00";
  document.getElementById("crr-val").textContent = crr;

  const rrrBox = document.getElementById("rrr-container");
  const targetBox = document.getElementById("target-container");
  if (state.innings === 2 && state.target) {
    rrrBox.classList.remove("hidden");
    targetBox.classList.remove("hidden");
    document.getElementById("target-val").textContent = state.target;
    const ballsLeft = Math.max(1, MAX_OVERS * 6 - state.legalBalls);
    const runsNeeded = Math.max(0, state.target - state.runs);
    document.getElementById("rrr-val").textContent = (
      runsNeeded /
      (ballsLeft / 6)
    ).toFixed(2);
  } else {
    rrrBox.classList.add("hidden");
    targetBox.classList.add("hidden");
  }

  const ticker = document.getElementById("recent-balls");
  if (state.last6.length > 0) {
    ticker.innerHTML = state.last6
      .map((b) => {
        let cls = "bg-slate-800 text-slate-200 border-white/10";
        if (b === "W")
          cls = "bg-amber-500 text-slate-950 border-amber-300 font-black";
        else if (b === "4" || b === "6")
          cls =
            "bg-emerald-500 text-slate-950 border-emerald-300 font-black";
        return `<span class="w-6 h-6 shrink-0 rounded-full border text-[11px] flex items-center justify-center font-mono ${cls}">${b}</span>`;
      })
      .join("");
  }

  const st = state.batterStats[state.striker] || { runs: 0, balls: 0 };
  const ns = state.batterStats[state.nonStriker] || { runs: 0, balls: 0 };
  document.getElementById("striker-name").textContent = state.striker;
  document.getElementById("striker-stats").textContent =
    `${st.runs} (${st.balls})`;
  document.getElementById("nonstriker-name").textContent =
    state.nonStriker;
  document.getElementById("nonstriker-stats").textContent =
    `${ns.runs} (${ns.balls})`;

  const bw = state.bowlerStats[state.currentBowler] || {
    balls: 0,
    runs: 0,
    wickets: 0,
  };
  document.getElementById("bowler-name").textContent =
    state.currentBowler;
  document.getElementById("bowler-stats").textContent =
    `${formatOvers(bw.balls)} - ${bw.runs} - ${bw.wickets}`;
  document.getElementById("bowler-econ").textContent =
    bw.balls > 0 ? (bw.runs / (bw.balls / 6)).toFixed(2) : "0.00";
}

function updateFeedUI() {
  const list = document.getElementById("feed-list");
  list.innerHTML = state.clientBalls
    .slice(0, 15)
    .map((b) => {
      const badgeCls = b.isWicket
        ? "bg-amber-500 text-slate-950"
        : b.runs >= 4
          ? "bg-emerald-500 text-slate-950"
          : "bg-slate-800 text-slate-200";
      const replayTag = b.replayed
        ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30 text-[9px] font-bold uppercase">Replayed</span>`
        : "";
      const commHtml = b.commentary
        ? `<p id="comm-${b.seq}" class="text-xs text-slate-300 mt-1 leading-relaxed"><span class="text-emerald-400 font-semibold">AI:</span> ${b.commentary}</p>`
        : `<p id="comm-${b.seq}" class="text-xs text-amber-300 italic animate-pulse mt-1 leading-relaxed">Generating AI commentary...</p>`;
      return `
    <article class="glass rounded-xl p-3 flex items-start gap-3 animate-feed">
      <div class="flex flex-col items-center shrink-0 w-10">
        <span class="w-8 h-8 rounded-full font-mono font-black text-xs flex items-center justify-center ${badgeCls}">${b.label}</span>
        <span class="text-[10px] font-mono text-slate-400 mt-1">${b.overLabel}</span>
      </div>
      <div class="flex-1 min-w-0">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <span class="text-xs font-bold text-white truncate">${b.bowler} to ${b.batter}</span>
            ${replayTag}
          </div>
          <span class="text-[10px] font-mono text-slate-400 shrink-0">#${b.seq}</span>
        </div>
        ${commHtml}
      </div>
    </article>
  `;
    })
    .join("");
}

function renderInningsSummary() {
  const box = document.getElementById("innings-summary-container");
  const topBat = Object.entries(state.batterStats).sort(
    (a, b) => b[1].runs - a[1].runs,
  )[0];
  const topBowl = Object.entries(state.bowlerStats).sort(
    (a, b) => b[1].wickets - a[1].wickets,
  )[0];
  box.innerHTML = `
  <div class="glass-strong rounded-2xl p-4 border border-amber-400/30 space-y-2">
    <div class="flex items-center justify-between">
      <h3 class="text-xs font-black uppercase tracking-wider text-amber-400">AI Innings Summary</h3>
      <span class="font-mono text-xs font-bold text-white">${state.runs}/${state.wickets}</span>
    </div>
    <ul class="text-xs text-slate-200 space-y-1 list-disc list-inside">
      <li>Top scorer: <strong>${topBat ? topBat[0] : "N/A"}</strong> with ${topBat ? topBat[1].runs : 0} runs.</li>
      <li>Best bowler: <strong>${topBowl ? topBowl[0] : "N/A"}</strong> with ${topBowl ? topBowl[1].wickets : 0} wickets.</li>
      <li>Target set for chase: <strong>${state.runs + 1} runs</strong> in ${MAX_OVERS} overs.</li>
    </ul>
  </div>
`;
}

// ==========================================
// 7. PREDICTIONS & LEADERBOARD ENGINE
// ==========================================
function getNextOverToPredict() {
  return Math.min(MAX_OVERS, Math.floor(state.legalBalls / 6) + 2);
}

function submitPrediction(bucket) {
  if (!state.user) {
    showToast("Please log in or sign up to submit predictions!", "warn");
    openAuthModal("login");
    return;
  }
  const overNum = getNextOverToPredict();
  const key = `${state.innings}-${overNum}`;
  if (state.predictions[key] && state.predictions[key].bucket) {
    showToast(
      `You already picked ${state.predictions[key].bucket} for Over ${overNum}.`,
      "warn",
    );
    return;
  }
  if (!state.predictions[key]) {
    state.predictions[key] = {
      innings: state.innings,
      overNum,
      bucket,
      specials: [],
      locked: false,
      scored: false,
      actualRuns: null,
      points: 0,
    };
  } else {
    state.predictions[key].bucket = bucket;
  }
  showToast(
    `Locked in "${bucket}" for Innings ${state.innings}, Over ${overNum}!`,
    "info",
  );
  updatePredictionUI();
}

function toggleSpecialPrediction(type) {
  if (!state.user) {
    showToast("Please log in or sign up to make bonus picks!", "warn");
    openAuthModal("login");
    return;
  }
  const overNum = getNextOverToPredict();
  const key = `${state.innings}-${overNum}`;
  if (!state.predictions[key]) {
    state.predictions[key] = {
      innings: state.innings,
      overNum,
      bucket: null,
      specials: [],
      locked: false,
      scored: false,
      actualRuns: null,
      points: 0,
    };
  }
  const pred = state.predictions[key];
  if (pred.locked) {
    showToast(`Over ${overNum} is already locked.`, "warn");
    return;
  }
  if (!pred.specials) pred.specials = [];
  const idx = pred.specials.indexOf(type);
  if (idx === -1) {
    pred.specials.push(type);
    showToast(
      `Added "${type.toUpperCase()}" bonus pick for Over ${overNum}!`,
      "info",
    );
  } else {
    pred.specials.splice(idx, 1);
  }
  updatePredictionUI();
}

function scorePrediction(
  innings,
  overNum,
  actualRuns,
  events = { four: false, six: false, out: false },
) {
  const key = `${innings}-${overNum}`;
  const pred = state.predictions[key];
  if (!pred || pred.scored) return;
  pred.scored = true;
  pred.actualRuns = actualRuns;

  let pts = 0;
  if (pred.bucket) {
    const buckets = ["0-5", "6-10", "11+"];
    const actualBucket =
      actualRuns <= 5 ? "0-5" : actualRuns <= 10 ? "6-10" : "11+";
    const diff = Math.abs(
      buckets.indexOf(pred.bucket) - buckets.indexOf(actualBucket),
    );
    pts += diff === 0 ? 10 : diff === 1 ? 3 : 0;
  }

  if (pred.specials && pred.specials.length > 0) {
    pred.specials.forEach((s) => {
      if (events[s]) pts += 5;
    });
  }

  pred.points = pts;
  state.userScore += pts;

  const you = state.leaderboard.find((u) => u.isYou);
  if (you) {
    you.score = state.userScore;
    you.streak = pts > 0 ? you.streak + 1 : 0;
  }
  showToast(
    `Over ${overNum} finished (${actualRuns} runs)! You earned +${pts} pts.`,
    pts > 0 ? "info" : "warn",
  );
  updateLeaderboardUI();
}

function updatePredictionUI() {
  const overNum = getNextOverToPredict();
  document.getElementById("pred-over-badge").textContent =
    `Over ${overNum}`;
  document.getElementById("user-pred-score").textContent =
    `${state.userScore} pts`;

  const key = `${state.innings}-${overNum}`;
  const current = state.predictions[key];
  document.querySelectorAll(".pred-bucket-btn").forEach((btn) => {
    const active = current && current.bucket === btn.dataset.bucket;
    btn.classList.toggle("border-emerald-400", active);
    btn.classList.toggle("bg-emerald-500/20", active);
  });

  document.querySelectorAll(".pred-special-btn").forEach((btn) => {
    const active =
      current &&
      current.specials &&
      current.specials.includes(btn.dataset.special);
    btn.classList.toggle("border-emerald-400", active);
    btn.classList.toggle("bg-emerald-500/20", active);
  });

  const hist = Object.values(state.predictions).reverse();
  const histEl = document.getElementById("pred-history");
  if (hist.length > 0) {
    histEl.innerHTML = hist
      .map((p) => {
        const specialTags =
          p.specials && p.specials.length > 0
            ? ` • ${p.specials.map((s) => s.toUpperCase()).join(", ")}`
            : "";
        return `
      <div class="flex items-center justify-between py-1.5 border-b border-white/5 last:border-0">
        <span>Inn ${p.innings}, Ov ${p.overNum} — <strong class="text-white">${p.bucket || "No bucket"}</strong><span class="text-emerald-400 text-[10px]">${specialTags}</span></span>
        <span class="font-mono ${p.scored ? (p.points > 0 ? "text-emerald-400" : "text-slate-400") : "text-amber-300"}">
          ${p.scored ? `${p.actualRuns}r (+${p.points})` : "Pending"}
        </span>
      </div>
    `;
      })
      .join("");
  }
}

function updateLeaderboardUI() {
  const sorted = [...state.leaderboard].sort((a, b) => b.score - a.score);
  document.getElementById("leaderboard-list").innerHTML = sorted
    .map(
      (u, idx) => `
  <div class="px-4 py-3 flex items-center justify-between text-xs ${u.isYou ? "bg-emerald-500/10" : ""}">
    <div class="flex items-center gap-3">
      <span class="w-6 text-center font-mono font-bold ${idx === 0 ? "text-amber-400" : "text-slate-400"}">#${idx + 1}</span>
      <span class="font-semibold ${u.isYou ? "text-emerald-300" : "text-white"}">${u.name}</span>
    </div>
    <div class="flex items-center gap-3 font-mono">
      <span class="text-[10px] text-slate-400">${u.streak > 0 ? "🔥" + u.streak : ""}</span>
      <span class="font-bold text-white">${u.score} pts</span>
    </div>
  </div>
`,
    )
    .join("");
}

// ==========================================
// 8. LIVE FAN CHAT + 30-SECOND MUTE LOCK
// ==========================================
function appendChat(user, text, isYou = false) {
  const box = document.getElementById("chat-messages");
  const div = document.createElement("div");
  div.className = `flex flex-col ${isYou ? "items-end" : "items-start"} animate-feed`;
  div.innerHTML = `
  <span class="text-[10px] text-slate-400 mb-0.5">${user}</span>
  <div class="px-3 py-1.5 rounded-xl max-w-[85%] ${isYou ? "bg-emerald-500 text-slate-950 font-medium" : "bg-slate-800 text-slate-200 border border-white/5"}">${text}</div>
`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

// Locks chat input & Send button with a 30s countdown when user is muted
function startChatMuteLock(seconds = 30) {
  const input = document.getElementById("chat-input");
  const btn = input
    ?.closest("form")
    ?.querySelector('button[type="submit"]');
  let left = seconds;

  clearInterval(window._chatMuteInterval);
  if (input) {
    input.disabled = true;
    input.value = "";
    input.placeholder = `Blocked for abusive language (${left}s)...`;
  }
  if (btn) btn.disabled = true;

  window._chatMuteInterval = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      clearInterval(window._chatMuteInterval);
      if (input) {
        input.disabled = false;
        input.placeholder = "Cheer for your team...";
      }
      if (btn) btn.disabled = false;
      const banner = document.getElementById("chat-mod-banner");
      if (banner) banner.classList.add("hidden");
    } else if (input) {
      input.placeholder = `Blocked for abusive language (${left}s)...`;
    }
  }, 1000);
}

// Sends chat message strictly to backend moderation API (/api/matches/demo/chat)
async function sendChatMessage(e) {
  e.preventDefault();
  if (!state.user) {
    showToast("Please log in or sign up to send chat messages!", "warn");
    openAuthModal("login");
    return;
  }

  const input = document.getElementById("chat-input");
  const text = input.value.trim();
  if (!text) return;

  const token = state.token || "";

  try {
    const res = await fetch(`${state.apiBase}/api/matches/demo/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ text }),
    });

    const data = await res.json();

    if (!res.ok) {
      if (res.status === 422 || res.status === 429) {
        const banner = document.getElementById("chat-mod-banner");
        const bannerText = document.getElementById("chat-mod-text");
        if (banner && bannerText) {
          bannerText.textContent =
            data.error || "Message blocked by moderation.";
          banner.classList.remove("hidden");
        }
        showToast(data.error || "Message blocked!", "error");
        // Extract remaining seconds if server sent "in Xs", else default 30s
        const matchSec = String(data.error || "").match(/(\d+)s/);
        startChatMuteLock(matchSec ? Number(matchSec[1]) : 30);
      } else if (res.status === 401) {
        showToast("Session expired. Please sign in again.", "warn");
        openAuthModal("login");
      } else {
        showToast(data.error || "Failed to send message.", "error");
      }
      return;
    }

    // Approved message: clear banner, update rate limit badge & render
    const banner = document.getElementById("chat-mod-banner");
    if (banner) banner.classList.add("hidden");

    const now = Date.now();
    state.chatTimestamps = state.chatTimestamps.filter(
      (ts) => now - ts < 10000,
    );
    state.chatTimestamps.push(now);
    const remaining = Math.max(0, 5 - state.chatTimestamps.length);
    document.getElementById("rate-limit-badge").textContent =
      `${remaining}/5 msgs left (10s)`;

    appendChat(state.user.name, text, true);
    input.value = "";
  } catch {
    showToast("Network error while sending message.", "error");
  }
}

// Simulated ambient fan chat messages
setInterval(() => {
  const msgs = [
    ["RohitFan", "What a shot! 🔥"],
    ["CricketNerds", "Run rate looking solid right now."],
    ["AussieFast", "Need a wicket this over!"],
    ["MatchDayIND", "Keep the energy up team!"],
  ];
  const pick = msgs[Math.floor(Math.random() * msgs.length)];
  appendChat(pick[0], pick[1], false);
}, 6500);

// ==========================================
// 9. GROUNDED AI Q&A + VOICE SEARCH
// ==========================================
function answerFromMatchData(q) {
  const lower = q.toLowerCase();
  if (
    lower.includes("top scorer") ||
    lower.includes("most runs") ||
    lower.includes("highest")
  ) {
    const sorted = Object.entries(state.batterStats).sort(
      (a, b) => b[1].runs - a[1].runs,
    );
    if (!sorted.length)
      return "No batters have scored yet in the current innings.";
    return `Top scorer right now is ${sorted[0][0]} with ${sorted[0][1].runs} runs off ${sorted[0][1].balls} balls.`;
  }
  if (lower.includes("run rate") || lower.includes("crr")) {
    const crr =
      state.legalBalls > 0
        ? (state.runs / (state.legalBalls / 6)).toFixed(2)
        : "0.00";
    return `Current run rate is ${crr} (${state.runs}/${state.wickets} in ${formatOvers(state.legalBalls)} overs).`;
  }
  if (lower.includes("wicket")) {
    const sorted = Object.entries(state.bowlerStats).sort(
      (a, b) => b[1].wickets - a[1].wickets,
    );
    if (!sorted.length || sorted[0][1].wickets === 0)
      return "No wickets have fallen yet in this innings.";
    return `Leading wicket-taker is ${sorted[0][0]} with ${sorted[0][1].wickets} wicket(s).`;
  }
  if (lower.includes("score")) {
    return `${TEAMS[state.battingTeamKey].name} is at ${state.runs}/${state.wickets} after ${formatOvers(state.legalBalls)} overs.`;
  }
  return "I can only answer questions grounded in the live stored match stats (score, top scorer, run rate, wickets).";
}

function quickAsk(q) {
  document.getElementById("ask-input").value = q;
  processAsk(q);
}

function handleAskSubmit(e) {
  e.preventDefault();
  const input = document.getElementById("ask-input");
  const q = input.value.trim();
  if (!q) return;
  processAsk(q);
  input.value = "";
}

function processAsk(q) {
  const box = document.getElementById("ask-history");
  if (box.querySelector(".italic")) box.innerHTML = "";
  const ans = answerFromMatchData(q);
  const item = document.createElement("div");
  item.className =
    "bg-slate-950/60 border border-white/10 rounded-xl p-3 space-y-1 text-xs animate-feed";
  item.innerHTML = `
  <div class="text-slate-400">Q: <span class="text-white font-medium">${q}</span></div>
  <div class="text-emerald-300">A: ${ans}</div>
`;
  box.prepend(item);
}

function startVoiceAsk() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast(
      "Voice recognition is not supported in this browser.",
      "warn",
    );
    return;
  }
  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.start();
  showToast("Listening... Ask about the match!", "info");
  recognition.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    document.getElementById("ask-input").value = transcript;
    processAsk(transcript);
  };
  recognition.onerror = () =>
    showToast("Could not capture voice. Try typing.", "warn");
}

// ==========================================
// 10. TABS, PLAYBACK CONTROLS & APP INIT
// ==========================================
function switchTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.setAttribute("aria-selected", active);
    btn.className = active
      ? "tab-btn flex-1 min-w-[78px] py-2 px-2 rounded-lg text-xs font-bold transition bg-emerald-500 text-slate-950 shadow-sm"
      : "tab-btn flex-1 min-w-[78px] py-2 px-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/5 transition";
  });
  document.querySelectorAll("#tab-panels > section").forEach((p) => {
    p.classList.toggle("hidden", p.id !== `panel-${tabId}`);
  });
}

function startLoop() {
  if (state.intervalId) clearInterval(state.intervalId);
  const ms = state.speed === 1 ? 3000 : 1000;
  state.intervalId = setInterval(() => {
    if (state.isPlaying) emitBall();
  }, ms);
}

function togglePlayPause() {
  state.isPlaying = !state.isPlaying;
  document.getElementById("play-pause-icon").textContent = state.isPlaying
    ? "⏸"
    : "▶";
  document.getElementById("play-pause-text").textContent = state.isPlaying
    ? "Pause"
    : "Play";
}

function toggleSpeed() {
  state.speed = state.speed === 1 ? 3 : 1;
  document.getElementById("speed-text").textContent = `${state.speed}x`;
  startLoop();
}

window.onload = function () {
  resizeCanvas();
  initInnings(1);

  try {
    const saved = JSON.parse(localStorage.getItem("kb_auth") || "null");
    if (saved && saved.user) {
      state.user = saved.user;
      state.token = saved.token;
      state.role = saved.user.role || "fan";
      const you = state.leaderboard.find((u) => u.isYou);
      if (you) you.name = `${saved.user.name} (You)`;
    }
  } catch {}

  updateAuthUI();
  updateLeaderboardUI();
  appendChat(
    "KrikbuzzBot",
    "Welcome to IND vs AUS Live! Sign in to chat & predict.",
    false,
  );
  drawStadium();
  emitBall();
  startLoop();

  if (!state.user) {
    openAuthModal("login");
  }
};