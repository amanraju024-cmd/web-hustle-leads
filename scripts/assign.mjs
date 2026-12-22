// Shared by find-phones and share-leads: who gets leads, and handing them out.
import { FieldValue } from "firebase-admin/firestore";
import { OWNER_EMAIL } from "../src/config.js";
import { perthDay } from "../src/util.js";

/** The owner plus every ACTIVE worker (deactivated people never get leads), with their uncalled lead count. */
export async function loadTeam(db) {
  const users = (await db.collection("users").where("active", "==", true).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const admins = users.filter((u) => u.role === "admin");
  const owner = admins.find((u) => String(u.email || "").toLowerCase() === OWNER_EMAIL) || admins.sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0))[0];
  const people = [...(owner ? [owner] : []), ...users.filter((u) => u.role === "worker")];
  const team = [];
  for (const u of people) {
    const c = await db.collection("leads").where("assignedTo", "==", u.id).where("status", "==", "New").count().get();
    team.push({ id: u.id, name: u.name || "Team member", newCount: c.data().count });
  }
  return team;
}

/** Assigns each plan entry's leads (with claims) and logs one event. Returns how many were assigned. */
export async function applyPlan(db, plan, label) {
  let total = 0;
  for (const { worker, leads } of plan) {
    for (let i = 0; i < leads.length; i += 200) {
      const b = db.batch();
      for (const l of leads.slice(i, i + 200)) {
        b.update(db.doc(`leads/${l.id}`), { assignedTo: worker.id, assignedName: worker.name, sharedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
        b.set(db.doc(`claims/${l.id}`), { uid: worker.id, name: worker.name, at: FieldValue.serverTimestamp() });
      }
      await b.commit();
    }
    worker.newCount = (worker.newCount || 0) + leads.length;
    total += leads.length;
  }
  if (total) await db.collection("events").add({
    type: "assign", uid: "system", userName: "App", day: perthDay(), createdAt: FieldValue.serverTimestamp(),
    text: `${label} ${total} lead${total === 1 ? "" : "s"}: ${plan.map((p) => `${p.worker.name} ${p.leads.length}`).join(", ")}`,
  });
  return total;
}

/** Every new business (ABN) lead sitting unassigned in the pool, ready to split. */
export async function unassignedNewBusinesses(db) {
  return (await db.collection("leads").where("assignedTo", "==", null).get()).docs
    .map((d) => ({ id: d.id, ...d.data() })).filter((l) => l.source === "New business (ABN)" && l.websiteKind !== "website");
}
