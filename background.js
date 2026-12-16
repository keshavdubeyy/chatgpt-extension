// Mell background service worker: usage events.
//
// content.js reports what happened (chrome.runtime.sendMessage). This worker
// keeps a queue in chrome.storage.local and sends it in small batches to our
// dashboard (POST /api/events). Requests come from here, not from the
// chatgpt.com page, because the server only accepts extension origins.
//
// Only fixed event names and counts are sent: never chat titles, chat ids or
// chat content. The server rejects anything else.
//
// Chrome stops this worker whenever it's idle, so nothing important is kept
// in memory: the queue, the install id and the backoff all live in storage.

// Our dashboard, e.g. "https://mell.example.com". While empty, events are
// queued but not sent; build.sh refuses to build a release without it.
const API_BASE = "https://getmell.vercel.app"; // dev: "http://localhost:3000"

const DEBUG = false;

const KEYS = {
  installId: "mell-install-id",
  queue: "mell-event-queue",
  enabled: "mell-telemetry-enabled", // false = the user switched it off
  lastActiveDay: "mell-last-active-day", // "YYYY-MM-DD" (UTC)
  retryAt: "mell-retry-at", // ms; don't send before this (after an error)
  backoffMs: "mell-backoff-ms",
};

const EVENT_NAMES = new Set([
  "install",
  "active",
  "selection_started",
  "action_completed",
  "organize_changed",
  "select_all",
  "run_stop_pressed",
  "run_resumed",
  "rate_limited",
  "update_banner_shown",
  "update_banner_clicked",
]);

const BATCH_SIZE = 50; // the server's limit per request
const FLUSH_AT = 20; // send right away once this many are waiting
const QUEUE_MAX = 500; // oldest are dropped beyond this
const SEND_NOW = new Set(["install", "active"]);
const FLUSH_ALARM = "mell-flush";
const FLUSH_EVERY_MIN = 5;
const BACKOFF_MIN_MS = 60 * 1000;
const BACKOFF_MAX_MS = 60 * 60 * 1000;

const store = chrome.storage.local;

function log(...args) {
  if (DEBUG) console.log("[Mell bg]", ...args);
}

// Storage reads and writes run one at a time, so a send and a new event
// can't overwrite each other's change to the queue.
let chain = Promise.resolve();
function serial(task) {
  const run = chain.then(task, task);
  chain = run.catch(() => {});
  return run;
}

async function isEnabled() {
  const { [KEYS.enabled]: enabled } = await store.get(KEYS.enabled);
  return enabled !== false;
}

async function getInstallId() {
  const { [KEYS.installId]: id } = await store.get(KEYS.installId);
  if (id) return id;
  const fresh = crypto.randomUUID();
  await store.set({ [KEYS.installId]: fresh });
  return fresh;
}

function isPlainProps(props) {
  if (props == null) return true;
  if (typeof props !== "object" || Array.isArray(props)) return false;
  return Object.values(props).every((v) => ["string", "number", "boolean"].includes(typeof v));
}

function track(name, props = {}) {
  if (!EVENT_NAMES.has(name) || !isPlainProps(props)) {
    log("ignored event", name, props);
    return Promise.resolve();
  }
  return serial(async () => {
    if (!(await isEnabled())) return;
    const { [KEYS.queue]: queue = [] } = await store.get(KEYS.queue);
    queue.push({ name, props, ts: Date.now() });
    if (queue.length > QUEUE_MAX) queue.splice(0, queue.length - QUEUE_MAX);
    await store.set({ [KEYS.queue]: queue });
    log("queued", name, props, `(${queue.length} waiting)`);
    return queue.length;
  }).then((waiting) => {
    if (waiting >= FLUSH_AT || SEND_NOW.has(name)) flush();
  });
}

// ---- Who we are (sent with every batch) ----

let platform = null;
async function getPlatform() {
  if (platform) return platform;
  const ua = navigator.userAgent;
  const brands = (navigator.userAgentData?.brands || []).map((b) => b.brand);
  let browser = "chrome";
  if (/Edg\//.test(ua) || brands.includes("Microsoft Edge")) browser = "edge";
  else if (/OPR\//.test(ua) || brands.includes("Opera")) browser = "opera";
  else if (brands.includes("Brave") || navigator.brave) browser = "brave";
  else if (!brands.includes("Google Chrome") && brands.length) browser = "other";

  let os = "other";
  try {
    const info = await chrome.runtime.getPlatformInfo();
    os = { mac: "mac", win: "windows", linux: "linux", cros: "chromeos" }[info.os] || "other";
  } catch {
    // keep "other"
  }
  platform = { browser, os };
  return platform;
}

// ---- Who downloaded this copy ----
// Copies from our download page carry config.json with a signed token that
// links this install to the email that asked for it. Copies built from
// source have none, and their installs stay unlinked.

let userToken; // undefined = not read yet, null = none
async function getUserToken() {
  if (userToken !== undefined) return userToken;
  try {
    const response = await fetch(chrome.runtime.getURL("config.json"));
    const config = response.ok ? await response.json() : null;
    userToken = typeof config?.user_token === "string" ? config.user_token : null;
  } catch {
    userToken = null;
  }
  return userToken;
}

// ---- Sending ----

async function post(events) {
  const body = {
    install_id: await getInstallId(),
    version: chrome.runtime.getManifest().version,
    ...(await getPlatform()),
    events,
  };
  const token = await getUserToken();
  if (token) body.user_token = token;
  const response = await fetch(`${API_BASE}/api/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "omit",
  });
  return response.status;
}

let flushing = false;

async function flush() {
  if (!API_BASE || flushing) return;
  flushing = true;
  try {
    while (true) {
      const state = await store.get([KEYS.queue, KEYS.retryAt]);
      const queue = state[KEYS.queue] || [];
      if (!queue.length) return;
      if (Date.now() < (state[KEYS.retryAt] || 0)) return;
      if (!(await isEnabled())) return;

      const batch = queue.slice(0, BATCH_SIZE);
      let status = 0;
      try {
        status = await post(batch);
      } catch (error) {
        log("send failed:", error.message);
      }

      if (status === 202 || status === 400 || status === 413) {
        // Sent, or the server will never accept it: drop those events.
        // New events only ever go on the end, so the first ones are ours.
        if (status !== 202) console.warn("[Mell] usage events rejected by the server, dropped:", status);
        await serial(async () => {
          const { [KEYS.queue]: current = [] } = await store.get(KEYS.queue);
          current.splice(0, batch.length);
          await store.set({ [KEYS.queue]: current, [KEYS.backoffMs]: 0, [KEYS.retryAt]: 0 });
        });
        log(`sent ${batch.length}, status ${status}`);
        continue;
      }

      // Offline, rate limited (429) or server error: try again later.
      const { [KEYS.backoffMs]: last = 0 } = await store.get(KEYS.backoffMs);
      const backoff = Math.min(BACKOFF_MAX_MS, Math.max(BACKOFF_MIN_MS, last * 2));
      await store.set({ [KEYS.backoffMs]: backoff, [KEYS.retryAt]: Date.now() + backoff });
      log(`send failed (status ${status}); retry in ${backoff / 1000}s`);
      return;
    }
  } finally {
    flushing = false;
  }
}

// ---- Daily "active" ----

async function markActive() {
  const today = new Date().toISOString().slice(0, 10);
  const isNewDay = await serial(async () => {
    const { [KEYS.lastActiveDay]: last } = await store.get(KEYS.lastActiveDay);
    if (last === today) return false;
    await store.set({ [KEYS.lastActiveDay]: today });
    return true;
  });
  if (isNewDay) await track("active");
  else flush();
}

// ---- Turning it off and on ----

async function setEnabled(enabled) {
  if (enabled) {
    await store.set({ [KEYS.enabled]: true });
    log("usage stats on");
    return;
  }
  // Drop what's waiting and tell the server once, then go quiet.
  await serial(() => store.set({ [KEYS.enabled]: false, [KEYS.queue]: [] }));
  log("usage stats off");
  if (!API_BASE) return;
  try {
    await post([{ name: "telemetry_disabled", props: {}, ts: Date.now() }]);
  } catch {
    // best effort
  }
}

// ---- Wiring ----

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  chrome.alarms.create(FLUSH_ALARM, { periodInMinutes: FLUSH_EVERY_MIN });
  if (reason === "install") {
    await getInstallId();
    await track("install");
  }
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(FLUSH_ALARM, { periodInMinutes: FLUSH_EVERY_MIN });
  flush();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === FLUSH_ALARM) flush();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Only our own content script.
  if (sender.id !== chrome.runtime.id || !message || typeof message !== "object") return;
  if (message.type === "mell-track") track(message.name, message.props);
  else if (message.type === "mell-page-open") markActive();
  else if (message.type === "mell-set-telemetry") {
    setEnabled(Boolean(message.enabled)).then(() => sendResponse({ ok: true }));
    return true; // answer after the async work
  }
});
