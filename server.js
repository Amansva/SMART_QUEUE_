const mqtt = require("mqtt");

// ============================================================
// ✅ FIX: Replace with YOUR actual HiveMQ Cloud cluster URL
//    Get it from: https://console.hivemq.cloud → Clusters → Details
//    It looks like: abc123.s1.eu.hivemq.cloud
// ============================================================
const HIVEMQ_HOST = "49bbb472668e4917809918a488d72d02.s1.eu.hivemq.cloud"; // ← SAME AS server.js
const HIVEMQ_USER = "Amansva";
const HIVEMQ_PASS = "@Asva123";                       // ← CHANGE THIS

const client = mqtt.connect(`mqtts://${HIVEMQ_HOST}`, {
  port: 8883,
  username: HIVEMQ_USER,
  password: HIVEMQ_PASS,
  clientId: "node-backend-" + Math.random().toString(16).slice(2, 8),
  clean: true,
  reconnectPeriod: 3000,
  connectTimeout: 10000,
});

let queue = [];
let currentPatient = null;

// ============================================================
// HELPERS
// ============================================================
function getPriority(severity) {
  const s = String(severity ?? "mild").trim().toLowerCase();
  if (s === "critical") return 1;
  if (s === "moderate") return 2;
  return 3;
}

function publishState() {
  client.publish("hospital/queue", JSON.stringify(queue), { qos: 1, retain: true });

  if (queue.length > 0) {
    currentPatient = queue[0];
    client.publish("hospital/next", JSON.stringify(currentPatient), { qos: 1, retain: true });
    client.publish("clinic/patient", JSON.stringify({ status: "in", patient: currentPatient }), { qos: 1, retain: true });
    console.log("→ Current patient:", currentPatient.name, `(P${currentPatient.priority})`);
  } else {
    currentPatient = null;
    client.publish("hospital/next", JSON.stringify(null), { qos: 1, retain: true });
    client.publish("clinic/patient", JSON.stringify({ status: "out" }), { qos: 1, retain: true });
    console.log("→ Queue is now empty");
  }
}

// ============================================================
// MQTT EVENTS
// ============================================================
client.on("connect", () => {
  console.log("✅ Connected to HiveMQ Cloud");
  client.subscribe("hospital/patients", { qos: 1 });
  client.subscribe("hospital/done", { qos: 1 });
});

client.on("error",     (err) => console.error("❌ MQTT error:", err.message));
client.on("reconnect", ()    => console.log("↩  Reconnecting..."));
client.on("offline",   ()    => console.log("⚠  Client offline"));

client.on("message", (topic, message) => {
  let data;
  try {
    data = JSON.parse(message.toString());
  } catch (e) {
    console.error("❌ Bad JSON on", topic, ":", e.message);
    return;
  }

  // ── NEW PATIENT ──────────────────────────────────────────
  if (topic === "hospital/patients") {
    const patient = {
      id:       Date.now(),
      name:     data.name     ?? "Unknown",
      age:      data.age      ?? null,
      severity: data.severity ?? data.disease ?? "mild",   // accepts both field names
      priority: getPriority(data.severity ?? data.disease),
    };

    queue.push(patient);
    queue.sort((a, b) => a.priority - b.priority);

    console.log("📩 New patient:", patient.name, `severity=${patient.severity}`);
    console.log("🧠 Queue:", queue.map(p => `${p.name}(P${p.priority})`).join(" → "));
    publishState();
  }

  // ── PATIENT DONE ─────────────────────────────────────────
  if (topic === "hospital/done") {
    if (!currentPatient) {
      console.warn("⚠  Done received but queue is already empty");
      return;
    }
    if (data.id && data.id !== currentPatient.id) {
      console.warn(`⚠  ID mismatch: got ${data.id}, expected ${currentPatient.id}`);
      return;
    }
    console.log("✅ Patient done:", currentPatient.name);
    queue.shift();
    publishState();
  }
});