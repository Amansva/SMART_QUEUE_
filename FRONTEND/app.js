// ============================================================
// HiveMQ Connection
// ============================================================
const HIVEMQ_HOST = "49bbb472668e4917809918a488d72d02.s1.eu.hivemq.cloud";
const HIVEMQ_USER = "Amansva";
const HIVEMQ_PASS = "@Asva123";

const client = mqtt.connect(`wss://${HIVEMQ_HOST}:8884/mqtt`, {
  username: HIVEMQ_USER,
  password: HIVEMQ_PASS,
  clientId: "browser-" + Math.random().toString(16).slice(2, 8),
  clean: true,
});

let queue          = [];
let timerInterval  = null;
let timerSeconds   = 0;
const MAX_CONSULT  = 600; // 10 min cap for progress bar

// ── MQTT EVENTS ───────────────────────────────────────────────
client.on("connect", () => {
  console.log("✅ Connected to HiveMQ");
  setStatus("connected");
  client.subscribe("hospital/next",  { qos: 1 });
  client.subscribe("hospital/queue", { qos: 1 });
});

client.on("error",     (e) => { setStatus("error");        console.error("MQTT:", e.message); });
client.on("reconnect", ()  =>   setStatus("reconnecting"));
client.on("offline",   ()  =>   setStatus("offline"));

// ── STATUS DOT ────────────────────────────────────────────────
function setStatus(state) {
  const dot = document.getElementById("status-dot");
  const lbl = document.getElementById("status-label");
  if (!dot) return;
  dot.className = "status-dot " + state;
  lbl.textContent = {
    connected:    "Live",
    error:        "Error",
    reconnecting: "Reconnecting…",
    offline:      "Offline"
  }[state] ?? state;
}

// ── MESSAGE HANDLER ───────────────────────────────────────────
client.on("message", (topic, message) => {
  let data;
  try { data = JSON.parse(message.toString()); }
  catch (e) { console.error("Bad JSON:", e.message); return; }

  if (topic === "hospital/next") {
    updateCurrentPatient(data);
    updateLastSeen();
  }

  if (topic === "hospital/queue") {
    queue = Array.isArray(data) ? data : [];
    renderQueue();
    updateLastSeen();
  }
});

// ── CURRENT PATIENT ───────────────────────────────────────────
function updateCurrentPatient(data) {
  const noPatient  = document.getElementById("no-patient");
  const card       = document.getElementById("patient-card");
  const nameEl     = document.getElementById("current-name");
  const ageEl      = document.getElementById("current-age");
  const diseaseEl  = document.getElementById("current-disease");
  const severityEl = document.getElementById("current-severity");
  const avatarEl   = document.getElementById("patient-avatar");

  if (!data) {
    noPatient.style.display = "flex";
    card.classList.add("hidden");
    stopTimer();
    return;
  }

  noPatient.style.display = "none";
  card.classList.remove("hidden");

  const name     = data.name     ?? "Unknown";
  const age      = data.age      ?? null;
  const severity = (data.severity ?? data.disease ?? "mild").toLowerCase();

  nameEl.textContent    = name;
  ageEl.textContent     = age ? `Age ${age}` : "";
  diseaseEl.textContent = data.disease ?? "";

  // Avatar — first letters of name
  if (avatarEl) {
    avatarEl.textContent = name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
  }

  // Severity badge
  severityEl.textContent = severity.toUpperCase();
  severityEl.className   = "severity-badge " +
    (severity === "critical" ? "sev-critical" :
     severity === "moderate" ? "sev-moderate" : "sev-mild");

  // 🚨 CRITICAL ALERT
  if (severity === "critical") showCriticalAlert(name);

  startTimer();
}

// ── CRITICAL ALERT BANNER ─────────────────────────────────────
function showCriticalAlert(name) {
  const banner    = document.getElementById("critical-alert");
  const alertName = document.getElementById("alert-name");
  if (!banner) return;

  alertName.textContent = name;
  banner.classList.remove("hidden");

  // Flash body border
  document.body.style.outline = "3px solid #ff4444";
  setTimeout(() => document.body.style.outline = "none", 1500);

  // Auto-dismiss after 8 s
  setTimeout(() => dismissAlert(), 8000);
}

function dismissAlert() {
  const banner = document.getElementById("critical-alert");
  if (banner) banner.classList.add("hidden");
}

// ── QUEUE ─────────────────────────────────────────────────────
function renderQueue() {
  const container = document.getElementById("queue");
  const countEl   = document.getElementById("queue-count");
  if (!container) return;

  countEl.textContent = queue.length;

  if (queue.length === 0) {
    container.innerHTML = `<div class="empty-queue">Queue is empty</div>`;
    return;
  }

  container.innerHTML = "";
  queue.forEach((p, index) => {
    const s   = (p.severity ?? p.disease ?? "mild").toLowerCase();
    const cls = s === "critical" ? "critical" : s === "moderate" ? "moderate" : "normal";
    const div = document.createElement("div");
    div.className = `queue-item ${cls}`;
    div.innerHTML = `
      <div class="q-left">
        <span class="q-rank">#${index + 1}</span>
        <span class="q-name">${p.name ?? "Unknown"}</span>
        ${p.age ? `<span class="q-age">Age ${p.age}</span>` : ""}
      </div>
      <span class="q-priority priority-${cls}">P${p.priority}</span>
    `;
    container.appendChild(div);
  });
}

// ── TIMER ─────────────────────────────────────────────────────
function startTimer() {
  stopTimer();
  timerSeconds = 0;
  updateTimerDisplay();
  timerInterval = setInterval(() => {
    timerSeconds++;
    updateTimerDisplay();
    updateTimerBar();
  }, 1000);
}

function stopTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

function updateTimerDisplay() {
  const el = document.getElementById("timer");
  if (!el) return;
  const m = Math.floor(timerSeconds / 60).toString().padStart(2, "0");
  const s = (timerSeconds % 60).toString().padStart(2, "0");
  el.textContent = `${m}:${s}`;
}

function updateTimerBar() {
  const bar = document.getElementById("timer-bar");
  if (!bar) return;
  const pct = Math.min((timerSeconds / MAX_CONSULT) * 100, 100);
  bar.style.width = pct + "%";
  // Turn red if over 5 minutes
  bar.style.background = timerSeconds > 300 ? "#ff4444" : "var(--accent)";
}

// ── LAST UPDATED ──────────────────────────────────────────────
function updateLastSeen() {
  const el = document.getElementById("last-update");
  if (!el) return;
  el.textContent = "Updated " + new Date().toLocaleTimeString();
}