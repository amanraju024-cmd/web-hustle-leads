// Adds one business straight into the owner's My leads (claimed, so no worker grabs it).
// Run from the "Add a lead" workflow. Env: LEAD_NAME, LEAD_SUBURB, LEAD_ADDRESS, LEAD_PHONE, LEAD_CATEGORY, LEAD_WEBSITE, LEAD_NOTES
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { slug } from "../src/util.js";

const e = process.env, s = (k) => String(e[k] || "").trim();
const name = s("LEAD_NAME"), suburb = s("LEAD_SUBURB");
if (!name || !suburb) throw new Error("LEAD_NAME and LEAD_SUBURB are required");
const id = `${slug(name)}--${slug(suburb)}`.slice(0, 300);

initializeApp(e.FIRESTORE_EMULATOR_HOST ? { projectId: "armethods" } : { credential: applicationDefault(), projectId: "armethods" });
const db = getFirestore();
const owner = (await db.collection("users").where("role", "==", "admin").get()).docs
  .sort((a, b) => (a.data().createdAt?.toMillis?.() || 0) - (b.data().createdAt?.toMillis?.() || 0))[0];
if (!owner) throw new Error("no admin profile found");

const ref = db.doc(`leads/${id}`), claim = db.doc(`claims/${id}`);
const existing = await ref.get();
if (existing.exists) {
  const d = existing.data();
  console.log(`already in the app: ${d.name} (${d.status}, ${d.assignedName || "in the pool"})`);
  if (s("LEAD_NOTES") && !String(d.notes || "").includes(s("LEAD_NOTES"))) {
    await ref.update({ notes: [d.notes, s("LEAD_NOTES")].filter(Boolean).join("\n"), updatedAt: FieldValue.serverTimestamp() });
    console.log("added the notes");
  }
  const fill = {};
  for (const [k, env] of [["phone", "LEAD_PHONE"], ["address", "LEAD_ADDRESS"], ["category", "LEAD_CATEGORY"]]) if (s(env) && s(env) !== d[k]) fill[k] = s(env);
  if (s("LEAD_WEBSITE") && s("LEAD_WEBSITE") !== d.website) Object.assign(fill, { website: s("LEAD_WEBSITE"), websiteKind: /instagram\.com|facebook\.com/i.test(s("LEAD_WEBSITE")) ? "social" : "website" });
  if (Object.keys(fill).length) { await ref.update({ ...fill, updatedAt: FieldValue.serverTimestamp() }); console.log(`updated ${Object.keys(fill).join(", ")}`); }
  process.exit(0);
}
const website = s("LEAD_WEBSITE");
const kind = !website ? "none" : /instagram\.com|facebook\.com/i.test(website) ? "social" : "website";
const batch = db.batch();
batch.set(ref, {
  name, phone: s("LEAD_PHONE"), address: s("LEAD_ADDRESS"), suburb, category: s("LEAD_CATEGORY"),
  website, websiteKind: kind, maybeSite: "", mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${s("LEAD_ADDRESS") || suburb} WA`)}`,
  rating: null, reviews: 0, source: "manual", lat: null, lon: null,
  assignedTo: owner.id, assignedName: owner.data().name, status: "New", notes: s("LEAD_NOTES"), callbackAt: null, lastCalledAt: null,
  createdBy: owner.id, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
});
batch.set(claim, { uid: owner.id, name: owner.data().name, at: FieldValue.serverTimestamp() });
await batch.commit();
console.log(`added ${name} (${suburb}) to ${owner.data().name}'s leads`);
