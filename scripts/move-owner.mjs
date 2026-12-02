// One-off: move the owner's login to a new email address, keeping the same account,
// password, leads, calls and admin rights. Run from the "Move owner login" workflow.
//   NEW_OWNER_EMAIL  the address to move to
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const next = String(process.env.NEW_OWNER_EMAIL || "").trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next)) throw new Error("NEW_OWNER_EMAIL is missing or not an email address");

initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId: "armethods" } : { credential: applicationDefault(), projectId: "armethods" });
const auth = getAuth(), db = getFirestore();

// The owner is the first admin ever created (they bootstrap their own profile on first sign-in)
const admins = (await db.collection("users").where("role", "==", "admin").get()).docs
  .sort((a, b) => (a.data().createdAt?.toMillis?.() || 0) - (b.data().createdAt?.toMillis?.() || 0));
if (!admins.length) throw new Error("no admin profile found");
const owner = admins[0], uid = owner.id, old = String(owner.data().email || "").toLowerCase();
console.log(`owner profile: ${owner.data().name} (${uid})`);

if (old === next) { console.log("already on the new address, nothing to do"); process.exit(0); }
const taken = await auth.getUserByEmail(next).catch(() => null);
if (taken && taken.uid !== uid) throw new Error("another login already uses the new address; delete it in Firebase Authentication first, then run this again");

await auth.updateUser(uid, { email: next });
await owner.ref.update({ email: next });
const brief = db.doc("settings/brief"), b = (await brief.get()).data() || {};
if (!b.email || String(b.email).toLowerCase() === old) await brief.set({ email: next }, { merge: true });
console.log("done: sign in with the new address and your usual password");
