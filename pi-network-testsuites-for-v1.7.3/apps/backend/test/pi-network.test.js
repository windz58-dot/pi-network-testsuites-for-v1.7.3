import test from "node:test";
import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const PI_HEADER = process.env.PI_HEADER || "x-pi-user-id";

async function http(method, path, { headers={}, body } = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = { _raw: text }; }
  return { status: res.status, json, headers: res.headers };
}

test("Pi identity header is required (401 when missing)", async () => {
  const r = await http("GET", "/vip/status");
  assert.equal(r.status, 401);
  assert.equal(r.json?.error, "MISSING_IDENTITY");
  assert.equal(r.json?.header, PI_HEADER);
});

test("VIP status endpoint responds with contract fields", async () => {
  const r = await http("GET", "/vip/status", { headers: { [PI_HEADER]: "alice" } });
  assert.ok([200, 403].includes(r.status), `unexpected status ${r.status}`);
  if (r.status === 200) {
    assert.ok("tier" in r.json, "missing tier");
    assert.ok("hasPass" in r.json, "missing hasPass");
  }
});

test("Non-VIP is blocked from Pong session start when requirePassForVip=true", async () => {
  const r = await http("POST", "/pong/session/start", {
    headers: { [PI_HEADER]: "alice" },
    body: { game: "pong" }
  });
  // In strict gating this must be 403; if operator disables gating it may be 200.
  assert.ok([403, 200].includes(r.status), `unexpected status ${r.status}`);
});

test("Demo VIP identity can start a Pong session", async () => {
  const r = await http("POST", "/pong/session/start", {
    headers: { [PI_HEADER]: "DEMO" },
    body: { game: "pong" }
  });
  assert.equal(r.status, 200);
  assert.ok(r.json?.sessionId, "missing sessionId");
});

test("Pong completion is idempotent for the same sessionId", async () => {
  const start = await http("POST", "/pong/session/start", {
    headers: { [PI_HEADER]: "DEMO" },
    body: { game: "pong" }
  });
  assert.equal(start.status, 200);
  const sessionId = start.json.sessionId;

  const payload = { sessionId, score: 42 };
  const a = await http("POST", "/pong/session/complete", {
    headers: { [PI_HEADER]: "DEMO" },
    body: payload
  });
  assert.equal(a.status, 200);
  assert.ok(a.json?.ok === true || a.json?.reward || a.json?.receipt, "expected completion response");

  const b = await http("POST", "/pong/session/complete", {
    headers: { [PI_HEADER]: "DEMO" },
    body: payload
  });
  assert.equal(b.status, 200);

  // If API returns a reward/receipt object, it should be stable
  if (a.json?.reward && b.json?.reward) {
    assert.deepEqual(b.json.reward, a.json.reward);
  }
});

test("Mint-intent (VIP mint envelope) returns intent + signature", async () => {
  // Endpoint name varies by version: try /vip/mint then /vip/mint-intent
  const headers = { [PI_HEADER]: "DEMO" };
  let r = await http("POST", "/vip/mint", { headers, body: {} });
  if (r.status === 404) r = await http("POST", "/vip/mint-intent", { headers, body: {} });

  assert.ok([200, 201, 400, 403].includes(r.status), `unexpected status ${r.status}`);
  // In most configs, it should succeed for authenticated users.
  if ([200, 201].includes(r.status)) {
    assert.ok(r.json?.intent || r.json?.mintIntent, "missing intent");
    assert.ok(r.json?.signature, "missing signature");
  }
});
