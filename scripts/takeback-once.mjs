// One-off (Dec 2026): takes back new business leads that already have a real website and haven't been called.
// The business stays on the New businesses page under Skipped ("already has its own website").
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const leads = (await db.collection("leads").where("source", "==", "New business (ABN)").get()).docs
  .map((d) => ({ ref: d.ref, id: d.id, ...d.data() })).filter((l) => l.websiteKind === "website");
const nb = new Map((await db.collection("newBiz").where("status", "==", "added").get()).docs.map((d) => [d.data().leadId, d.ref]));
let taken = 0, kept = 0; const per = {};
const b = db.batch();
for (const l of leads) {
  const called = l.status !== "New" || l.lastCalledAt || (await db.collection("calls").where("leadId", "==", l.id).limit(1).get()).size;
  if (called) { kept++; continue; }
  b.delete(l.ref); b.delete(db.doc(`claims/${l.id}`));
  const n = nb.get(l.id); if (n) b.update(n, { status: "skipped", leadId: "", lookup: "has website", updatedAt: FieldValue.serverTimestamp() });
  per[l.assignedName || "pool"] = (per[l.assignedName || "pool"] || 0) + 1; taken++;
}
if (taken) await b.commit();
console.log(`has website: ${leads.length}; taken back ${taken} ${JSON.stringify(per)}; kept ${kept} (already called)`);
