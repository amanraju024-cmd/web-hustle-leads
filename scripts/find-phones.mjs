// Daily: looks up phone numbers for the New businesses list on Google Maps (Places API, the app's free key)
// and puts every confident match straight into the pool, ready to call.
// Strict name matching, because Google happily returns a different business with a similar name.
// Not on Google yet (common in the first weeks): checked again after 14 days, then 21, then given up on.
// Env: PHONE_LIMIT (lookups per run, default 100; the key has a daily cap shared with Find leads).
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { GOOGLE_MAPS_KEY } from "../src/config.js";
import { leadKey, websiteKind } from "../src/search.js";
import { cleanPhone } from "../src/util.js";
import { splitEvenly } from "../src/extras.js";
import { loadTeam, applyPlan, unassignedNewBusinesses } from "./assign.mjs";

const LIMIT = Number(process.env.PHONE_LIMIT || 100);
const DAY = 864e5;
const RETRY_DAYS = [14, 21]; // after the 1st and 2nd miss; a 3rd miss ends it
const FIELDS = ["displayName", "nationalPhoneNumber", "formattedAddress", "addressComponents", "websiteUri", "googleMapsUri", "rating", "userRatingCount", "businessStatus", "primaryTypeDisplayName"].map((f) => "places." + f).join(",");

const FILLER = new Set(["the", "and", "of", "co", "company", "pty", "ltd", "wa", "perth", "australia", "aus", "services", "service", "group", "solutions", "by", "a", "n"]);
export const words = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/['’]s\b/g, "s").replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w && !FILLER.has(w));

/** Is Google's place really this business? Most of our name's words must be in theirs, and most of theirs in ours (place names often add the suburb). */
export function sameBusiness(ourName, place) {
  const ours = words(ourName), theirs = words(place.displayName?.text);
  if (!ours.length || !theirs.length) return false;
  const suburbWords = new Set(words((place.addressComponents || []).filter((c) => (c.types || []).includes("locality")).map((c) => c.longText).join(" ")));
  const theirsCore = theirs.filter((w) => !suburbWords.has(w));
  const hits = ours.filter((w) => theirs.includes(w)).length;
  const a = hits / ours.length;
  const b = theirsCore.length ? theirsCore.filter((w) => ours.includes(w)).length / theirsCore.length : 1;
  // e.g. "Endure Built Carpentry" listed on Google as "Endure Built": 2 of 3 words and nothing extra
  return (a >= 0.75 && b >= 0.6) || (hits >= 2 && a >= 0.6 && b === 1);
}

export function pickPlace(ourName, places) {
  return (places || []).find((p) => / WA \d{4}/.test(p.formattedAddress || "") && p.businessStatus !== "CLOSED_PERMANENTLY" && sameBusiness(ourName, p)) || null;
}

// Same rules as the app's search: Linktree, Fresha, Square, Google business pages etc. are not a real website
const socialOf = websiteKind;

async function searchPlaces(text) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": GOOGLE_MAPS_KEY, "X-Goog-FieldMask": FIELDS, Referer: "https://armethods.web.app/" },
    body: JSON.stringify({ textQuery: text, regionCode: "AU", pageSize: 5 }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 429 || data?.error?.status === "RESOURCE_EXHAUSTED") { const e = new Error("quota"); e.quota = true; throw e; }
  if (!res.ok) throw new Error(data?.error?.message || `Google Maps error ${res.status}`);
  return data.places || [];
}

/** Hours until Google's daily limit resets (midnight US Pacific time). */
export function hoursToReset(now = new Date()) {
  const la = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  return 24 - la.getHours() - la.getMinutes() / 60;
}

async function main() {
  // GitHub often starts scheduled runs hours late. Only spend Google searches in the 3 hours before
  // the daily reset, so a late run can't use up the next day's allowance before the team starts calling.
  if (process.env.GITHUB_EVENT_NAME === "schedule" && hoursToReset() > 3) {
    console.log(`skipped: ${hoursToReset().toFixed(1)}h until Google's daily reset, too early (would eat tomorrow's searches if late)`);
    return;
  }
  initializeApp(process.env.FIRESTORE_EMULATOR_HOST ? { projectId: "armethods" } : { credential: applicationDefault(), projectId: "armethods" });
  const db = getFirestore();
  const now = Date.now();
  const due = (await db.collection("newBiz").where("status", "==", "new").get()).docs
    .map((d) => ({ ref: d.ref, ...d.data() }))
    .filter((b) => (b.phoneTries || 0) < RETRY_DAYS.length + 1 && !(b.nextLookup?.toMillis?.() > now))
    .sort((a, z) => (!!z.trade - !!a.trade) || String(z.registered).localeCompare(String(a.registered)))
    .slice(0, LIMIT);
  let added = 0, noPhone = 0, missed = 0, looked = 0, hasSite = 0;
  for (const b of due) {
    let places;
    try { places = await searchPlaces(`${b.name} ${b.postcode} WA`); looked++; }
    catch (e) { if (e.quota) { console.log("Google's free daily limit reached, the rest wait for tomorrow"); break; } console.log(`${b.name}: ${e.message}`); continue; }
    const p = pickPlace(b.name, places);
    const tries = (b.phoneTries || 0) + 1;
    if (!p) {
      missed++;
      await b.ref.update({ phoneTries: tries, lookedUpAt: FieldValue.serverTimestamp(), lookup: "not on Google yet",
        nextLookup: tries <= RETRY_DAYS.length ? Timestamp.fromMillis(now + RETRY_DAYS[tries - 1] * DAY) : null });
      continue;
    }
    const phone = cleanPhone(p.nationalPhoneNumber || "");
    const website = p.websiteUri || "";
    const suburb = (p.addressComponents || []).find((c) => (c.types || []).includes("locality"))?.longText || "";
    const found = { phone: phone.valid ? phone.display : "", website, suburb, address: p.formattedAddress || "", mapsUrl: p.googleMapsUri || "", googleName: p.displayName?.text || "" };
    if (!phone.valid && socialOf(website) !== "social") {
      noPhone++; // on Google but no number: keep it for a manual look, with what we found
      await b.ref.update({ phoneTries: tries, lookedUpAt: FieldValue.serverTimestamp(), lookup: "on Google, no phone", found,
        nextLookup: tries <= RETRY_DAYS.length ? Timestamp.fromMillis(now + RETRY_DAYS[tries - 1] * DAY) : null });
      continue;
    }
    if (websiteKind(website) === "website") {
      hasSite++; // already has a real website: not worth a cold call to sell one
      await b.ref.update({ status: "skipped", foundBy: "google", found, phoneTries: tries, lookedUpAt: FieldValue.serverTimestamp(), lookup: "has website" });
      continue;
    }
    const lead = { name: b.name, suburb: suburb || `WA ${b.postcode}` };
    const id = leadKey(lead);
    const ref = db.doc(`leads/${id}`);
    if (!(await ref.get()).exists) {
      await ref.set({
        name: b.name, phone: found.phone, address: found.address, suburb: lead.suburb, category: b.trade || p.primaryTypeDisplayName?.text || "",
        website, websiteKind: socialOf(website), maybeSite: "", mapsUrl: found.mapsUrl,
        rating: p.rating ?? null, reviews: p.userRatingCount ?? 0, source: "New business (ABN)", lat: null, lon: null,
        assignedTo: null, assignedName: "", status: "New", notes: `New business: registered ${b.registered}.`, callbackAt: null, lastCalledAt: null,
        createdBy: "system", createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      });
    }
    await b.ref.update({ status: "added", leadId: id, foundBy: "google", found, phoneTries: tries, lookedUpAt: FieldValue.serverTimestamp(), lookup: "added" });
    added++;
  }
  // Hand every new business found (plus any left in the pool from before) straight to the team, split evenly
  const team = await loadTeam(db);
  const shared = await applyPlan(db, splitEvenly(team, await unassignedNewBusinesses(db), Math.floor(Date.now() / 864e5)), "new businesses split");
  console.log(`split ${shared} new business lead${shared === 1 ? "" : "s"} between ${team.map((t) => t.name).join(", ") || "nobody (no active team)"}`);
  await db.doc("settings/newBiz").set({ lastPhoneRun: FieldValue.serverTimestamp(), lastPhoneAdded: added }, { merge: true });
  console.log(`looked up ${looked} of ${due.length} due: ${added} added, ${hasSite} skipped (already have a website), ${noPhone} on Google without a phone, ${missed} not on Google yet`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
