// One-off: re-checks the website type on new business (ABN) leads with the app's proper rules.
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { websiteKind } from "../src/search.js";
initializeApp({ credential: applicationDefault() });
const db = getFirestore();
const leads = (await db.collection("leads").where("source", "==", "New business (ABN)").get()).docs;
const counts = {}; let changed = 0; const real = {};
const b = db.batch();
for (const d of leads) {
  const l = d.data(), k = websiteKind(l.website || "");
  counts[k] = (counts[k] || 0) + 1;
  if (k === "website") { try { const h = new URL(l.website.includes("://") ? l.website : "http://" + l.website).hostname.replace(/^www\./, ""); const tld = h.split(".").slice(-2).join("."); real[tld] = (real[tld] || 0) + 1; } catch {} }
  if (k !== l.websiteKind) { b.update(d.ref, { websiteKind: k, updatedAt: FieldValue.serverTimestamp() }); changed++; }
}
if (changed) await b.commit();
console.log(`${leads.length} new business leads: ${JSON.stringify(counts)}; fixed ${changed}`);
console.log("real website domains by ending:", JSON.stringify(Object.entries(real).sort((a, b) => b[1] - a[1]).slice(0, 15)));
