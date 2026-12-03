// Public "Free website check" page (armethods.web.app/check).
// Runs the same Google PageSpeed check the team's Old-website finder uses, shows the result in plain
// English, and turns the visitor into an enquiry (package "Website check") when they ask for a call.
import { initializeApp } from "firebase/app";
import { getFirestore, connectFirestoreEmulator, collection, addDoc, serverTimestamp } from "firebase/firestore/lite";
import { firebaseConfig, PAGESPEED_KEY } from "./config.js";
import { quickSignals, pageSpeed, scoreSite, SetupError, CheckQuotaError } from "./oldsite.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
if (["localhost", "127.0.0.1"].includes(location.hostname)) connectFirestoreEmulator(db, "127.0.0.1", 8080);

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const show = (...ids) => ["start", "running", "result", "lead", "thanks"].forEach((id) => { $("#" + id).hidden = !ids.includes(id); });
let summary = "", noSite = false;

export function normaliseUrl(raw) {
  let v = String(raw || "").trim().replace(/\s+/g, "");
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) v = "https://" + v;
  try {
    const u = new URL(v);
    if (!/\.[a-z]{2,}$/i.test(u.hostname)) return null;
    return u.href;
  } catch { return null; }
}

/** Turns the raw check into rows of { mark: ok|so|no, title, text }. */
export function checkRows(quick, full) {
  const rows = [];
  if (full?.down) {
    rows.push({ mark: "no", title: "Your website didn't load", text: "Google couldn't open it. Anyone who clicks through from a search right now gets an error page." });
    return rows;
  }
  if (full) rows.push({ mark: "ok", title: "Your website loads", text: "It opened fine when we checked." });
  if (full?.mobile === true) rows.push({ mark: "ok", title: "Set up for phones", text: "It resizes properly on a phone screen." });
  if (full?.mobile === false) rows.push({ mark: "no", title: "Not set up for phones", text: "On a phone people have to pinch and zoom to read it, and most give up and go back to Google." });
  if (full?.speed != null) {
    const s = full.speed;
    rows.push(s >= 50
      ? { mark: "ok", title: `Speed on phones: ${s} out of 100`, text: "That's a reasonable speed on mobile data." }
      : { mark: s < 30 ? "no" : "so", title: `Speed on phones: ${s} out of 100`, text: s < 30 ? "Very slow on mobile data. People often leave before a slow page finishes loading." : "On the slow side on mobile data. Shaving a few seconds off helps keep people on the page." });
  }
  const https = full?.https ?? quick.https;
  rows.push(https
    ? { mark: "ok", title: "Secure (padlock)", text: "Browsers show it as a safe site." }
    : { mark: "no", title: "No padlock", text: "Chrome and Safari label it \"Not secure\", which puts people off before they've read anything." });
  rows.push(quick.builder
    ? { mark: "so", title: `Free ${quick.builder} address`, text: "A free builder address looks less established than your own .com.au and is harder for people to remember." }
    : { mark: "ok", title: "Your own web address", text: "Good, it's on your own domain." });
  if (full?.noDoctype || full?.oldJquery) rows.push({ mark: "so", title: "Built with old code", text: "Parts of the site use code from 10+ years ago, which can break in newer browsers and is harder to update." });
  else if (full) rows.push({ mark: "ok", title: "Modern code", text: "Nothing outdated stood out." });
  return rows;
}

function headline(rows, score) {
  const bad = rows.filter((r) => r.mark !== "ok").length;
  if (rows[0]?.title.startsWith("Your website didn't load")) return { color: "var(--bad)", title: "Your website isn't loading", lead: "Want us to get it back up?" };
  if (score >= 50) return { color: "var(--bad)", title: `${bad} thing${bad === 1 ? "" : "s"} could be costing you customers`, lead: "Want a hand fixing this?" };
  if (score >= 25) return { color: "var(--warn)", title: `Not bad, but ${bad} thing${bad === 1 ? "" : "s"} need${bad === 1 ? "s" : ""} work`, lead: "Want a hand fixing this?" };
  return { color: "var(--good)", title: "Your website's in good shape", lead: "Want more enquiries from it?" };
}

function renderResult(url, quick, full, note) {
  const rows = checkRows(quick, full);
  const { score } = scoreSite({ quick, full });
  const h = headline(rows, score);
  const passed = rows.filter((r) => r.mark === "ok").length;
  $("#result").innerHTML = `
    <div class="grade"><span class="dial" style="background:${h.color}">${passed}/${rows.length}</span>
      <div><h2>${esc(h.title)}</h2><div class="site">${esc(url)}</div></div></div>
    ${note ? `<p class="muted" style="margin:14px 0 0">${esc(note)}</p>` : ""}
    <ul class="checks">${rows.map((r) => `<li><span class="ic ${r.mark}" aria-hidden="true">${r.mark === "ok" ? "✓" : "!"}</span>
      <div><b>${esc(r.title)}</b><span class="t">${esc(r.text)}</span></div></li>`).join("")}</ul>
    <button class="link" type="button" id="again">Check another site</button>`;
  $("#again").addEventListener("click", reset);
  $("#leadTitle").textContent = h.lead;
  $("#leadText").textContent = score >= 25 || full?.down
    ? "Leave your details and we'll call you to go through what we found and what it would take to fix. No cost and no pressure. We're a small web studio here in Perth."
    : "Leave your details and we'll call you with a couple of ideas to get more calls and bookings from it. No cost and no pressure.";
  summary = [`Checked ${url}: ${passed} of ${rows.length} passed.`, ...rows.filter((r) => r.mark !== "ok").map((r) => `• ${r.title}`)].join("\n");
  show("result", "lead");
}

function renderNoSite() {
  noSite = true;
  $("#result").innerHTML = `
    <div class="grade"><span class="dial" style="background:var(--warn)">!</span>
      <div><h2>No website yet</h2><div class="site">That's more common than you'd think</div></div></div>
    <ul class="checks">
      <li><span class="ic so">!</span><div><b>People Google you before they call</b><span class="t">Without a site, they only see what Google and Facebook show, and it's easy to pick the next business in the list.</span></div></li>
      <li><span class="ic so">!</span><div><b>No easy way to book or enquire</b><span class="t">A simple site gives people your hours, prices, photos and a button to call or book, any time of day.</span></div></li>
    </ul>
    <p class="muted" style="margin:14px 0 0">We build simple, fast websites for Perth businesses from $500.</p>
    <button class="link" type="button" id="again">Actually, I do have one</button>`;
  $("#again").addEventListener("click", reset);
  $("#leadTitle").textContent = "Want to see what a site could do for you?";
  $("#leadText").textContent = "Leave your details and we'll give you a call. No cost and no pressure.";
  summary = "Doesn't have a website yet (used the free website check).";
  show("result", "lead");
}

function reset() {
  noSite = false;
  $("#checkErr").hidden = true;
  show("start");
  $("#url").focus();
}

async function runCheck(url) {
  show("running");
  $("#runSite").textContent = new URL(url).hostname.replace(/^www\./, "");
  const steps = ["Loading your site the way a phone would…", "Timing how long it takes on mobile data…", "Checking it fits a phone screen…", "Looking for the padlock and old code…", "Nearly there…"];
  let i = 0;
  const timer = setInterval(() => { i = Math.min(i + 1, steps.length - 1); $("#runStep").textContent = steps[i]; }, 7000);
  const quick = quickSignals(url);
  try {
    const full = await pageSpeed(url, PAGESPEED_KEY, { timeoutMs: 75000 });
    if (full.timedOut) renderResult(url, quick, null, "Your site took too long to answer, so we could only run the quick checks. A slow first load is worth looking at on its own.");
    else if (full.error) renderResult(url, quick, null, "We couldn't run the full check on this site, so here are the quick checks.");
    else renderResult(url, quick, full);
  } catch (e) {
    const note = e instanceof CheckQuotaError || e instanceof SetupError ? "Our full checker is busy right now, so here are the quick checks. Leave your details and we'll run the full one for you." : "We couldn't reach Google's checker just now, so here are the quick checks.";
    renderResult(url, quick, null, note);
  } finally { clearInterval(timer); }
}

$("#checkForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const url = normaliseUrl($("#url").value);
  if (!url) { $("#checkErr").textContent = "That doesn't look like a web address. Try something like yourbusiness.com.au"; $("#checkErr").hidden = false; return; }
  $("#checkErr").hidden = true;
  runCheck(url);
});
$("#noSite").addEventListener("click", renderNoSite);

$("#leadForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const v = (id) => $("#" + id).value.trim();
  const err = (m) => { $("#leadErr").textContent = m; $("#leadErr").hidden = false; };
  const name = v("name"), phone = v("phone"), email = v("email");
  if (!name) return err("Please add your name.");
  if (!phone && !email) return err("Please add a phone number or email so we can reach you.");
  if (email && !/^[^@ ]+@[^@ ]+\.[^@ ]+$/.test(email)) return err("That email doesn't look right.");
  if (phone && phone.replace(/\D/g, "").length < 8) return err("That phone number looks too short.");
  const btn = e.submitter || $("#leadForm button");
  btn.disabled = true; $("#leadErr").hidden = true;
  try {
    await addDoc(collection(db, "enquiries"), {
      name: name.slice(0, 80), business: v("business").slice(0, 120), phone: phone.slice(0, 30), email: email.slice(0, 120),
      suburb: v("suburb").slice(0, 60), message: summary.slice(0, 1500), package: noSite ? "Website check (no site)" : "Website check",
      createdAt: serverTimestamp(), status: "new",
    });
    $("#thanksText").textContent = `Someone from our team will call you soon, usually within one business day.${email && !noSite ? " We've emailed you a copy of the check too." : ""}`;
    show("result", "thanks");
    $("#thanks").scrollIntoView({ behavior: "smooth", block: "center" });
  } catch {
    err("That didn't go through. Please try again, or tap Call us at the top.");
    btn.disabled = false;
  }
});

// ?site=example.com.au runs the check straight away (handy for links in DMs and emails)
const pre = new URLSearchParams(location.search).get("site");
if (pre && normaliseUrl(pre)) { $("#url").value = pre; runCheck(normaliseUrl(pre)); }
