// NOT BUILT: content for suburb pages, to be moved onto armethods.com (see CLAUDE.md).
// Writes the suburb landing pages, the /web-design/ list page and sitemap.xml into public/.
// Plain HTML, no script: they load instantly and Google reads every word.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { SUBURBS } from "./suburbs.js";
import { DEFAULT_PACKAGES } from "./extras.js";

const SITE = "https://armethods.web.app";
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const bySlug = Object.fromEntries(SUBURBS.map((s) => [s.slug, s]));

const STYLE = `
  @font-face { font-family: "Geist"; src: url("/fonts/Geist-Variable.woff2") format("woff2"); font-weight: 100 900; font-display: swap; }
  :root { --bg: #fbf7f2; --card: #fff; --ink: #1c1412; --muted: #6b5b55; --line: #eadfd6; --brand: #6e0f1f; --deep: #2a0a10; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 "Geist", system-ui, -apple-system, sans-serif; -webkit-font-smoothing: antialiased; }
  header, .hero { background: var(--deep); color: #f6ece4; }
  .bar { max-width: 760px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .brand { display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; font-weight: 700; letter-spacing: .14em; font-size: 14px; }
  .brand img { width: 22px; height: 28px; }
  a.call { color: #f6ece4; border: 1px solid rgba(246,236,228,.35); padding: 6px 14px; border-radius: 999px; text-decoration: none; font-size: 14px; white-space: nowrap; }
  .hero { padding: 28px 20px 56px; }
  .hero > div { max-width: 760px; margin: 0 auto; }
  h1 { font-size: clamp(28px, 6vw, 42px); line-height: 1.15; margin: 0 0 10px; letter-spacing: -.02em; }
  .hero p { color: #d9c8bf; margin: 0; max-width: 580px; }
  main { max-width: 760px; margin: -36px auto 40px; padding: 0 16px; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 22px; margin-bottom: 16px; box-shadow: 0 6px 24px rgba(42,10,16,.06); }
  h2 { font-size: 21px; line-height: 1.25; margin: 0 0 8px; }
  h3 { font-size: 17px; margin: 0 0 4px; }
  label { display: block; font-weight: 600; font-size: 14px; margin: 4px 0 6px; }
  input { width: 100%; font: inherit; padding: 12px 14px; border: 1px solid #d9cbc0; border-radius: 12px; background: #fff; color: var(--ink); }
  input:focus { outline: 2px solid var(--brand); outline-offset: 1px; border-color: transparent; }
  .btn { display: block; text-align: center; font: inherit; font-weight: 650; cursor: pointer; border-radius: 12px; padding: 12px 18px; border: 0; background: var(--brand); color: #fff; width: 100%; margin-top: 12px; text-decoration: none; }
  .muted { color: var(--muted); font-size: 14px; }
  a { color: var(--brand); }
  ul.ticks { padding-left: 20px; margin: 10px 0 0; }
  ul.ticks li { margin: 4px 0; }
  .pk { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 12px; }
  @media (max-width: 640px) { .pk { grid-template-columns: 1fr; } }
  .pk > div { border: 1px solid var(--line); border-radius: 14px; padding: 14px; }
  .pk .price { font-size: 26px; font-weight: 800; color: var(--brand); }
  .pk ul { padding-left: 18px; margin: 6px 0 0; font-size: 14px; }
  ol.steps { padding-left: 20px; margin: 10px 0 0; }
  ol.steps li { margin: 6px 0; }
  details { border-top: 1px solid var(--line); padding: 10px 0; }
  summary { cursor: pointer; font-weight: 600; }
  details p { margin: 6px 0 0; }
  .near { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .near a { border: 1px solid var(--line); border-radius: 999px; padding: 6px 12px; text-decoration: none; font-size: 14px; background: #fff; }
  footer { text-align: center; color: var(--muted); font-size: 13px; padding: 0 16px 40px; }`;

function shell({ title, description, path, body, jsonLd }) {
  return `<!doctype html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/icon-512.png">
<link rel="icon" href="/favicon.png">
<link rel="preload" href="/fonts/Geist-Variable.woff2" as="font" type="font/woff2" crossorigin>
<style>${STYLE}</style>
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body>
<header><div class="bar">
  <a class="brand" href="https://armethods.com"><img src="/logo.png" alt="" width="22" height="28">AR METHODS</a>
  <a class="call" href="tel:+61493523482">Call us</a>
</div></header>
${body}
<footer>AR Methods · Websites for Perth businesses · <a href="https://armethods.com">armethods.com</a> · <a href="/web-design/">Areas we cover</a> · <a href="https://www.instagram.com/ar.methods_/">Instagram</a></footer>
</body>
</html>
`;
}

const checkForm = () => `<section class="card">
    <h2>Got a website already? See how it does first</h2>
    <p class="muted">Free check, about 30 seconds. We test it on a phone the same way Google does: speed, mobile layout, security and the basics customers look for.</p>
    <form action="/check" method="get">
      <label for="site">Your website address</label>
      <input id="site" name="site" inputmode="url" autocomplete="url" placeholder="e.g. yourbusiness.com.au" required>
      <button class="btn" type="submit">Check my website</button>
    </form>
    <p class="muted">No website yet? <a href="tel:+61493523482">Give us a call</a> or <a href="https://www.instagram.com/ar.methods_/">message us on Instagram</a>.</p>
  </section>`;

const packages = () => `<section class="card">
    <h2>Prices</h2>
    <p class="muted">One-off price for the build.</p>
    <div class="pk">${DEFAULT_PACKAGES.map((p) => `
      <div><h3>${esc(p.name)}</h3><div class="price">$${p.price}</div><ul>${p.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")}
    </div>
    <p class="muted">Optional care plans from $10 a month if you'd rather we look after it once it's live.</p>
  </section>`;

function suburbPage(s) {
  const path = `/web-design/${s.slug}/`;
  const near = s.near.map((n) => bySlug[n]).filter(Boolean);
  const body = `<section class="hero"><div>
  <h1>Web design in ${esc(s.name)}</h1>
  <p>Websites for ${esc(s.name)} businesses that load fast on a phone, show up when people search on Google, and make it easy to call you. Built by AR Methods, a small Perth studio.</p>
</div></section>
<main>
  ${checkForm()}
  <section class="card">
    <h2>Local businesses in ${esc(s.name)}</h2>
    <p>${esc(s.local)}</p>
    <p>If someone nearby searches for what you do and finds a competitor's site first, or finds yours but it's hard to use on a phone, that's a job you never hear about. That's the gap we fix.</p>
    <h3>What a site from us includes</h3>
    <ul class="ticks">
      <li>Works properly on phones, which is where most of your customers will see it</li>
      <li>A tap-to-call button and a simple enquiry form</li>
      <li>Your opening hours, location and service area, set up so Google understands them</li>
      <li>Written in plain English about what you actually do, not filler</li>
    </ul>
  </section>
  ${packages()}
  <section class="card">
    <h2>How it works</h2>
    <ol class="steps">
      <li><b>Have a chat.</b> Call us or run the free check above. We'll ask what you do, who your customers are and what you want the site to do.</li>
      <li><b>We build it.</b> You send what you have (logo, photos, prices) and we put the pages together.</li>
      <li><b>You check it.</b> Nothing goes live until you're happy with it.</li>
    </ol>
  </section>
  <section class="card">
    <h2>Questions people ask</h2>
    <details><summary>Do you only work with ${esc(s.name)} businesses?</summary><p>No, we work with businesses right across Perth, from the ${esc(s.area)} to everywhere else. Most of it can be sorted over the phone.</p></details>
    <details><summary>What do I need to have ready?</summary><p>Not much. Your business name, what you offer, and any photos or logo you've got. If you don't have a logo or photos yet, tell us and we'll work around it.</p></details>
    <details><summary>Can you fix my old website instead?</summary><p>Often, yes. Run the free check above and we'll tell you honestly whether it's worth fixing or better to start fresh.</p></details>
  </section>
  ${near.length ? `<section class="card">
    <h2>Nearby areas</h2>
    <div class="near">${near.map((n) => `<a href="/web-design/${n.slug}/">Web design ${esc(n.name)}</a>`).join("")}</div>
  </section>` : ""}
</main>`;
  return shell({
    title: `Web design ${s.name} · Websites for local businesses · AR Methods`,
    description: `Websites for ${s.name} businesses that work on phones and show up on Google. Starter sites from $${DEFAULT_PACKAGES[0].price}. Free website check from AR Methods, Perth.`,
    path, body,
    jsonLd: {
      "@context": "https://schema.org", "@type": "ProfessionalService", name: "AR Methods",
      description: `Web design for businesses in ${s.name} and across Perth.`,
      url: `${SITE}${path}`, image: `${SITE}/icon-512.png`, priceRange: `$${DEFAULT_PACKAGES[0].price}-$${DEFAULT_PACKAGES[DEFAULT_PACKAGES.length - 1].price}`,
      areaServed: [{ "@type": "Place", name: `${s.name}, Western Australia` }, { "@type": "City", name: "Perth" }],
      sameAs: ["https://armethods.com", "https://www.instagram.com/ar.methods_/"],
    },
  });
}

function hubPage() {
  const body = `<section class="hero"><div>
  <h1>Web design around Perth</h1>
  <p>We build websites for small businesses right across the Perth metro area. Pick your area, or run a free check on the website you've got now.</p>
</div></section>
<main>
  ${checkForm()}
  <section class="card">
    <h2>Areas we cover</h2>
    <div class="near">${[...SUBURBS].sort((a, b) => a.name.localeCompare(b.name)).map((s) => `<a href="/web-design/${s.slug}/">${esc(s.name)}</a>`).join("")}</div>
    <p class="muted">Not on the list? We still work with you. These are just the areas we get asked about most.</p>
  </section>
  ${packages()}
</main>`;
  return shell({ title: "Web design Perth · Websites for local businesses · AR Methods",
    description: `Websites for Perth small businesses, from $${DEFAULT_PACKAGES[0].price}. Pick your suburb or get a free website check.`, path: "/web-design/", body });
}

export function writePages(dir = "public") {
  rmSync(`${dir}/web-design`, { recursive: true, force: true });
  mkdirSync(`${dir}/web-design`, { recursive: true });
  writeFileSync(`${dir}/web-design/index.html`, hubPage());
  for (const s of SUBURBS) {
    mkdirSync(`${dir}/web-design/${s.slug}`, { recursive: true });
    writeFileSync(`${dir}/web-design/${s.slug}/index.html`, suburbPage(s));
  }
  const day = new Date().toISOString().slice(0, 10);
  const urls = ["/check", "/web-design/", ...SUBURBS.map((s) => `/web-design/${s.slug}/`)];
  writeFileSync(`${dir}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${day}</lastmod></url>`).join("\n")}
</urlset>
`);
  return SUBURBS.length;
}
