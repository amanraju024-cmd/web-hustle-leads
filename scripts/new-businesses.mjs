// Weekly: new Perth businesses from the free ABN Lookup bulk extract (data.gov.au, updated weekly).
// The workflow pipes in only the WA lines:  unzip -p public_split_*.zip | grep -F '<State>WA</State>' | node scripts/new-businesses.mjs
// Keeps ABNs that went active in the last NEW_BIZ_DAYS days (default 28), sit in a Perth metro postcode and
// have a registered business name (trading names, not people's names). Saves them to newBiz/{abn} for the
// admin "New businesses" page. Already-seen ABNs are skipped; untouched ones are cleared after 90 days.
import { createInterface } from "node:readline";

const DAYS = Number(process.env.NEW_BIZ_DAYS || 28);
const DRY = process.argv.includes("--dry");

const unxml = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
export const perthMetro = (pc) => { const n = Number(pc); return (n >= 6000 && n <= 6199) || (n >= 6207 && n <= 6214); };
const SKIP_TYPES = /trust|superannuation|super fund|partnership of trust|deceased|government|state|local|non-regulated|approved deposit/i;
const SKIP_NAMES = /\b(foundation|association|church|ministr(y|ies)|club inc|holdings?|investments?|nominees?|super(annuation)?|trust|trustee|capital|property group|properties|family|corporation|equity|securities|asset|finance group)\b/i;
const SMALL = new Set(["and", "of", "the", "for", "in", "on", "at", "to", "by", "a", "an", "&"]);

export function niceName(s) {
  return unxml(s).toLowerCase().replace(/\s+/g, " ").trim().split(" ").map((w, i) => {
    if (i > 0 && SMALL.has(w)) return w;
    if (/^(wa|nfc|bbq|diy|it|hr|abn|au|nbn|ndis|cbd|pty|ltd)$/.test(w)) return w === "pty" ? "Pty" : w === "ltd" ? "Ltd" : w.toUpperCase();
    return w.replace(/(^|[-(/])([a-z])/g, (m, p, c) => p + c.toUpperCase());
  }).join(" ");
}

// Best guess at the trade from the business name, using the same labels as Find leads
const TRADES = [
  [/barber/i, "Barber"], [/\bhair|salon|stylist/i, "Hair salon"], [/nail/i, "Nail salon"], [/beauty|lash|brow|skin|aesthetic|cosmetic|spray tan|wax/i, "Beauty salon"],
  [/massage|remedial|myotherapy/i, "Massage"], [/caf[eé]|coffee|espresso/i, "Cafe"], [/restaurant|kitchen|bistro|eatery|grill|dining/i, "Restaurant"],
  [/takeaway|pizza|burger|kebab|noodle|sushi|food truck|catering/i, "Takeaway"], [/bak(e|ery|ing)|cake|patisserie|pastry|dessert/i, "Bakery"],
  [/florist|flower/i, "Florist"], [/mechanic|auto|motor|tyre|car (care|service|repair)|panel|detailing/i, "Mechanic"],
  [/plumb|gas ?fit/i, "Plumber"], [/electric|sparky|solar/i, "Electrician"], [/build|construction|carpent|renovat|joinery|cabinet|roof|tiling|tiler|plaster|concret|bricklay|fenc/i, "Builder"],
  [/paint/i, "Painter"], [/landscap|garden|lawn|mowing|reticulation|tree/i, "Landscaper / gardener"], [/clean|pressure wash|carpet|window/i, "Cleaner"],
  [/dental|dentist|orthodont/i, "Dentist"], [/physio|chiro|osteo|podiatr|pilates/i, "Physiotherapist"], [/gym|fitness|personal train|\bpt\b|boxing|martial|yoga|crossfit/i, "Gym / fitness"],
  [/\bpet|dog|groom|vet\b|veterinar|cat /i, "Pet groomer / pet shop"], [/tattoo|ink/i, "Tattoo"], [/accounting|accountant|bookkeep|tax/i, "Accountant"],
  [/real estate|realty|property manage/i, "Real estate agent"], [/photograph|video|film|media|studio/i, "Photographer / media"],
  [/removal|moving|transport|courier|logistic/i, "Removals / transport"], [/tutor|education|learning|academy|school/i, "Tutoring / education"],
  [/air ?con|hvac|refrigerat/i, "Air conditioning"], [/pest/i, "Pest control"], [/lock ?smith/i, "Locksmith"], [/event|wedding|party|hire/i, "Events / hire"],
];
export const guessTrade = (name) => (TRADES.find(([re]) => re.test(name)) || [null, ""])[1];

/** One <ABR …>…</ABR> line → a candidate, or null. `since` is YYYYMMDD. */
export function parseAbr(line, since) {
  if (!line.includes("<State>WA</State>")) return null;
  const abnM = line.match(/<ABN status="(\w+)" ABNStatusFromDate="(\d{8})">(\d{11})<\/ABN>/);
  if (!abnM || abnM[1] !== "ACT" || abnM[2] < since) return null;
  const pc = (line.match(/<BusinessAddress><AddressDetails><State>WA<\/State><Postcode>(\d{4})<\/Postcode>/) || [])[1];
  if (!pc || !perthMetro(pc)) return null;
  const type = unxml((line.match(/<EntityTypeText>([^<]*)<\/EntityTypeText>/) || [])[1]);
  if (SKIP_TYPES.test(type)) return null;
  // sole traders often register their own name: skip those (a person's name isn't a business to pitch)
  const person = new Set([...line.matchAll(/<(GivenName|FamilyName)>([^<]+)<\/\1>/g)].flatMap((m) => unxml(m[2]).toLowerCase().split(/[\s-]+/)));
  const isPersonName = (n) => { const w = n.toLowerCase().replace(/[^a-z\s'-]/g, " ").split(/[\s-]+/).filter(Boolean); return person.size > 0 && w.length > 0 && w.every((x) => person.has(x) || x.length <= 1); };
  const names = [...line.matchAll(/<NonIndividualName type="(BN|TRD)"><NonIndividualNameText>([^<]+)<\/NonIndividualNameText>/g)]
    .map((m) => niceName(m[2])).filter((n) => n.length > 2 && !SKIP_NAMES.test(n) && !isPersonName(n));
  const unique = [...new Set(names)];
  if (!unique.length) return null;
  const d = abnM[2];
  return { abn: abnM[3], name: unique[0], otherNames: unique.slice(1, 4), postcode: pc, registered: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, entity: type, trade: guessTrade(unique.join(" ")) };
}

async function main() {
  const sinceDate = new Date(Date.now() - DAYS * 864e5);
  const since = sinceDate.toISOString().slice(0, 10).replace(/-/g, "");
  const found = new Map();
  let lines = 0;
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    lines++;
    const c = parseAbr(line, since);
    if (c) found.set(c.abn, c);
  }
  const list = [...found.values()];
  console.log(`read ${lines} WA records, ${list.length} new Perth businesses since ${since}`);
  if (DRY) { for (const c of list.slice(0, 40)) console.log(`  ${c.registered}  ${c.postcode}  ${c.name}${c.trade ? `  [${c.trade}]` : ""}  (${c.entity})`); return; }

  const { initializeApp, applicationDefault } = await import("firebase-admin/app");
  const { getFirestore, FieldValue, Timestamp } = await import("firebase-admin/firestore");
  initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId: "armethods" } : { credential: applicationDefault(), projectId: "armethods" });
  const db = getFirestore();
  const refs = list.map((c) => db.doc(`newBiz/${c.abn}`));
  const seen = new Set();
  for (let i = 0; i < refs.length; i += 300) (await db.getAll(...refs.slice(i, i + 300))).forEach((s) => s.exists && seen.add(s.id));
  const fresh = list.filter((c) => !seen.has(c.abn));
  for (let i = 0; i < fresh.length; i += 400) {
    const b = db.batch();
    for (const c of fresh.slice(i, i + 400)) b.set(db.doc(`newBiz/${c.abn}`), { ...c, status: "new", createdAt: FieldValue.serverTimestamp() });
    await b.commit();
  }
  // tidy up: untouched or skipped ones older than 90 days
  const old = await db.collection("newBiz").where("createdAt", "<", Timestamp.fromMillis(Date.now() - 90 * 864e5)).get();
  const stale = old.docs.filter((d) => d.data().status !== "added");
  for (let i = 0; i < stale.length; i += 400) { const b = db.batch(); stale.slice(i, i + 400).forEach((d) => b.delete(d.ref)); await b.commit(); }
  await db.doc("settings/newBiz").set({ lastRun: FieldValue.serverTimestamp(), lastAdded: fresh.length }, { merge: true });
  console.log(`saved ${fresh.length} new (${seen.size} already seen), cleared ${stale.length} old`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
