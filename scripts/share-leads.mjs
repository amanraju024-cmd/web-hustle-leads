// Weekday mornings: shares unassigned pool leads out to the team, so good leads don't sit uncalled.
// Each active worker is topped up to `shareCount` uncalled leads (Admin → Team → Lead sharing, default 10).
// New businesses with a phone number go first. Off when settings/brief.autoShare is false.
// Env: DRY=1 to print the plan without saving.
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { sharePlan } from "../src/extras.js";
import { perthDay } from "../src/util.js";

const DRY = process.env.DRY === "1" || process.env.DRY === "true";
initializeApp({ credential: applicationDefault() });
const db = getFirestore();

const brief = (await db.doc("settings/brief").get()).data() || {};
if (brief.autoShare === false) { console.log("lead sharing: off"); process.exit(0); }
const perWorker = Number.isInteger(brief.shareCount) ? brief.shareCount : 10;

const users = (await db.collection("users").where("active", "==", true).get()).docs
  .map((d) => ({ id: d.id, ...d.data() })).filter((u) => u.role === "worker");
if (!users.length) { console.log("lead sharing: no active workers"); process.exit(0); }

const workers = [];
for (const u of users) {
  const mine = await db.collection("leads").where("assignedTo", "==", u.id).where("status", "==", "New").count().get();
  workers.push({ id: u.id, name: u.name || "Worker", newCount: mine.data().count });
}
const pool = (await db.collection("leads").where("assignedTo", "==", null).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const plan = sharePlan(workers, pool, perWorker);

for (const w of workers) console.log(`${w.name}: ${w.newCount} uncalled, gets ${plan.find((p) => p.worker.id === w.id)?.leads.length || 0}`);
console.log(`pool: ${pool.length} unassigned, ${plan.reduce((n, p) => n + p.leads.length, 0)} shared`);
if (DRY || !plan.length) process.exit(0);

for (const { worker, leads } of plan) {
  for (let i = 0; i < leads.length; i += 200) {
    const b = db.batch();
    for (const l of leads.slice(i, i + 200)) {
      b.update(db.doc(`leads/${l.id}`), { assignedTo: worker.id, assignedName: worker.name, sharedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
      b.set(db.doc(`claims/${l.id}`), { uid: worker.id, name: worker.name, at: FieldValue.serverTimestamp() });
    }
    await b.commit();
  }
}
const total = plan.reduce((n, p) => n + p.leads.length, 0);
await db.collection("events").add({
  type: "assign", uid: "system", userName: "App", day: perthDay(), createdAt: FieldValue.serverTimestamp(),
  text: `shared ${total} pool lead${total === 1 ? "" : "s"}: ${plan.map((p) => `${p.worker.name} ${p.leads.length}`).join(", ")}`,
});
await db.doc("settings/share").set({ lastRun: FieldValue.serverTimestamp(), lastShared: total, perWorker });
console.log("done");
