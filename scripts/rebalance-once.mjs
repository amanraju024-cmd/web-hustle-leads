// One-off (Dec 2026): evens out the new business leads shared in the last 3 days. Only moves uncalled ones.
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { loadTeam } from "./assign.mjs";
initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const team = await loadTeam(db);
const since = Timestamp.fromMillis(Date.now() - 3 * 864e5);
const recent = (await db.collection("leads").where("sharedAt", ">=", since).get()).docs
  .map((d) => ({ id: d.id, ...d.data() })).filter((l) => l.source === "New business (ABN)");
const by = Object.fromEntries(team.map((t) => [t.id, recent.filter((l) => l.assignedTo === t.id)]));
console.log("before:", team.map((t) => `${t.name} ${by[t.id].length}`).join(", "));
const b = db.batch(); let moved = 0;
for (;;) {
  const sorted = [...team].sort((x, y) => by[x.id].length - by[y.id].length);
  const lo = sorted[0], hi = sorted[sorted.length - 1];
  const l = by[hi.id].find((x) => x.status === "New");
  if (by[hi.id].length - by[lo.id].length <= 1 || !l) break;
  b.update(db.doc(`leads/${l.id}`), { assignedTo: lo.id, assignedName: lo.name, updatedAt: FieldValue.serverTimestamp() });
  b.set(db.doc(`claims/${l.id}`), { uid: lo.id, name: lo.name, at: FieldValue.serverTimestamp() });
  by[hi.id] = by[hi.id].filter((x) => x.id !== l.id); by[lo.id].push(l); moved++;
}
if (moved) await b.commit();
console.log(`moved ${moved}; after:`, team.map((t) => `${t.name} ${by[t.id].length}`).join(", "));
