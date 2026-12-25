// Run while `npm start` is running: npm test
require("dotenv").config();
const assert = require("assert");
const WebSocket = require("ws");

const PORT = process.env.PORT || 4000;
const BASE = `http://localhost:${PORT}`;
const WS_URL = `ws://localhost:${PORT}/ws`;

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function runTests() {
  console.log(
    "🚀 Running Krikbuzz Live Full Contract & 50-Client Realtime Suite...\n",
  );

  // 1. Health Check
  const health = await req("/api/health");
  assert.strictEqual(health.status, 200);
  assert.strictEqual(health.data.status, "ok");
  console.log('✅ 1. GET /api/health → { status: "ok" }');

  // 2. Auth: Fan Signup + Admin Login + RBAC
  const fanEmail = `fan_${Date.now()}@test.com`;
  const signup = await req("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify({
      email: fanEmail,
      password: "password123",
      name: "Test Fan",
    }),
  });
  assert.strictEqual(signup.status, 201);
  assert.ok(signup.data.token);
  assert.strictEqual(signup.data.user.role, "fan");
  const fanToken = signup.data.token;

  const adminLogin = await req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: process.env.ADMIN_EMAIL || "admin@krikbuzz.live",
      password: process.env.ADMIN_PASSWORD || "admin123",
    }),
  });
  assert.strictEqual(adminLogin.status, 200);
  assert.strictEqual(adminLogin.data.user.role, "admin");
  const adminToken = adminLogin.data.token;

  const fanSim = await req("/api/matches/demo/simulate", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ outcome: 4 }),
  });
  assert.strictEqual(fanSim.status, 403, "Fan must get 403 on /simulate");
  console.log(
    "✅ 2. Auth & RBAC (Fan signup, Admin login, 403 on fan /simulate)",
  );

  // 3. Matches & Balls Endpoint
  const mRes = await req("/api/matches");
  assert.strictEqual(mRes.status, 200);
  const demo = mRes.data.matches.find((m) => m.id === "demo");
  assert.ok(demo);
  const bRes = await req(
    `/api/matches/demo/balls?since=${Math.max(0, demo.lastSeq - 3)}`,
  );
  assert.strictEqual(bRes.status, 200);
  assert.ok(Array.isArray(bRes.data.balls));
  console.log("✅ 3. GET /api/matches & GET /api/matches/demo/balls?since=");

  // 4. 50 Concurrent WebSocket Clients (< 1s Fan-Out Test)
  const latestSeq = demo.lastSeq || 0;
  const sockets = [];
  await Promise.all(
    Array.from(
      { length: 50 },
      () =>
        new Promise((resolve, reject) => {
          const ws = new WebSocket(`${WS_URL}?matchId=demo&since=${latestSeq}`);
          ws.on("open", () => {
            sockets.push(ws);
            resolve();
          });
          ws.on("error", reject);
        }),
    ),
  );

  const startTs = Date.now();
  const receivedPromises = sockets.map(
    (ws) =>
      new Promise((resolve) => {
        ws.on("message", (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === "ball" && msg.seq > latestSeq)
            resolve(Date.now() - startTs);
        });
      }),
  );

  const simRes = await req("/api/matches/demo/simulate", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ outcome: 6 }),
  });
  assert.strictEqual(simRes.status, 200);
  const latencies = await Promise.all(receivedPromises);
  const maxLatency = Math.max(...latencies);
  sockets.forEach((ws) => ws.close());
  assert.ok(maxLatency < 1000, `Expected < 1000ms, got ${maxLatency}ms`);
  console.log(
    `✅ 4. 50-Client Realtime Fan-Out: all 50 received ball in max ${maxLatency}ms (<1000ms)`,
  );

  // 5. Reconnect Replay Test
  const replayStartSeq = simRes.data.ball.seq;
  await req("/api/matches/demo/simulate", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ outcome: 4 }),
  });
  await req("/api/matches/demo/simulate", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ outcome: "W" }),
  });

  const replayedSeqs = await new Promise((resolve) => {
    const seqs = [];
    const ws = new WebSocket(`${WS_URL}?matchId=demo&since=${replayStartSeq}`);
    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === "ball") {
        seqs.push(msg.seq);
        if (seqs.length >= 2) {
          ws.close();
          resolve(seqs);
        }
      }
    });
  });
  assert.deepStrictEqual(replayedSeqs, [
    replayStartSeq + 1,
    replayStartSeq + 2,
  ]);
  console.log(
    `✅ 5. Reconnect Replay: received exact missed seqs [${replayedSeqs.join(", ")}] in order`,
  );

  // 6. Predictions + No Double Prediction + Leaderboard
  const mNow = (await req("/api/matches")).data.matches.find(
    (m) => m.id === "demo",
  );
  const nextOver = Math.min(5, Math.floor(mNow.legalBalls / 6) + 2);
  const pred1 = await req("/api/matches/demo/predictions", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({
      innings: mNow.innings,
      over: nextOver,
      bucket: "6-10",
      specials: ["four"],
    }),
  });
  assert.strictEqual(pred1.status, 201);
  const predDup = await req("/api/matches/demo/predictions", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({
      innings: mNow.innings,
      over: nextOver,
      bucket: "11+",
    }),
  });
  assert.strictEqual(
    predDup.status,
    409,
    "Duplicate prediction must be blocked",
  );
  const lb = await req("/api/matches/demo/leaderboard");
  assert.strictEqual(lb.status, 200);
  console.log(
    "✅ 6. Predictions (201), Duplicate Lock (409), & Leaderboard (200)",
  );

  // 7. Fan Chat: Moderation (HTTP 422) & Rate Limit (HTTP 429)
  const abuse = await req("/api/matches/demo/chat", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ text: "You are a stupid idiot!" }),
  });
  assert.strictEqual(abuse.status, 422, "Abusive chat must return HTTP 422");

  for (let i = 1; i <= 5; i++) {
    const okMsg = await req("/api/matches/demo/chat", {
      method: "POST",
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: `Go India! #${i}` }),
    });
    assert.strictEqual(okMsg.status, 201);
  }
  const rateLimited = await req("/api/matches/demo/chat", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}` },
    body: JSON.stringify({ text: "Message #6 should be blocked" }),
  });
  assert.strictEqual(
    rateLimited.status,
    429,
    "6th msg in 10s must return HTTP 429",
  );
  console.log(
    "✅ 7. Fan Chat AI Moderation (HTTP 422) & Rate Limit 5/10s (HTTP 429)",
  );

  // 8. Grounded Ask the Match
  const ask1 = await req("/api/matches/demo/ask", {
    method: "POST",
    body: JSON.stringify({ question: "Who is the top scorer?" }),
  });
  assert.strictEqual(ask1.status, 200);
  assert.ok(ask1.data.answer && ask1.data.answer.length > 5);
  console.log(`✅ 8. Ask the Match (Grounded AI): "${ask1.data.answer}"`);

  console.log("\n🎉 ALL 8 CONTRACT & LOAD TESTS PASSED 100%!");
  process.exit(0);
}

runTests().catch((err) => {
  console.error("❌ Test failed:", err);
  process.exit(1);
});
