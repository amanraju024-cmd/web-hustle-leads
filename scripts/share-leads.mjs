// Weekday mornings: shares pool leads out to the owner and every active worker (deactivated people get none).
// 1. New businesses (ABN) in the pool are always split evenly, all of them.
// 2. Then everyone is topped up to `shareCount` uncalled leads (Admin → Team → Lead sharing, default 10) from the rest.
// Off when settings/brief.autoShare is false. Env: DRY=1 to print the plan without saving.
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { sharePlan, splitEvenly } from "../src/extras.js";
import { loadTeam, applyPlan, unassignedNewBusinesses } from "./assign.mjs";

const DRY = process.env.DRY === "1" || process.env.DRY === "true";
initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId: process.env.GCLOUD_PROJECT || "armethods" } : { credential: applicationDefault() });
const db = getFirestore();

const brief = (await db.doc("settings/brief").get()).data() || {};
if (brief.autoShare === false) { console.log("lead sharing: off"); process.exit(0); }
const perWorker = Number.isInteger(brief.shareCount) ? brief.shareCount : 10;

const team = await loadTeam(db);
if (!team.length) { console.log("lead sharing: nobody active"); process.exit(0); }

const nb = splitEvenly(team, await unassignedNewBusinesses(db));
const show = (title, plan) => console.log(`${title}: ${team.map((t) => `${t.name} ${plan.find((p) => p.worker.id === t.id)?.leads.length || 0}`).join(", ")}`);
show("new businesses", nb);
if (DRY) process.exit(0);
const a = await applyPlan(db, nb, "new businesses split");

const pool = (await db.collection("leads").where("assignedTo", "==", null).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const top = sharePlan(team, pool, perWorker);
show("top-up", top);
const b = await applyPlan(db, top, "shared");
await db.doc("settings/share").set({ lastRun: FieldValue.serverTimestamp(), lastShared: a + b, perWorker });
console.log(`done: ${a + b} assigned`);
