// Read-only: shows who a lead is assigned to and which logins can see it. Env: LEAD_ID
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
initializeApp({ credential: applicationDefault(), projectId: "armethods" });
const db = getFirestore(), auth = getAuth();
const id = process.env.LEAD_ID;
const lead = (await db.doc(`leads/${id}`).get()).data();
console.log("lead:", lead ? JSON.stringify({ name: lead.name, status: lead.status, assignedTo: lead.assignedTo, assignedName: lead.assignedName, phone: lead.phone }) : "MISSING");
for (const d of (await db.collection("users").where("role", "==", "admin").get()).docs) {
  const u = await auth.getUser(d.id).catch(() => null);
  const mail = u?.email || "(no login)";
  console.log(`admin ${d.data().name} uid=${d.id} active=${d.data().active} login=${mail.replace(/^(.{3}).*@/, "$1…@")} lastSignIn=${u?.metadata.lastSignInTime || "-"}`);
}
