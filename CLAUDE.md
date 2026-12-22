# AR Methods: project notes for Claude

Owner: Aman Raju (CEO, AR Methods, Perth WA web design). Business email and owner login: armethods.au@gmail.com (moved Dec 2026 with `move-owner.yml`). Sales team cold-calls local businesses to sell websites.

## Two separate things (never mix them up)
- **armethods.web.app**: the team app in THIS repo (vanilla JS + esbuild, Firebase Spark: Auth, Firestore australia-southeast2, Hosting site `armethods`). Deploys on push to `main` via GitHub Actions (tests must pass).
- **armethods.com**: public studio website + NFC shop (Stripe), built in **Lovable** (project "AR METHODS", workspace "CLIENT WEBSITES"). Do NOT spend Lovable credits without asking: the owner needs them for client work. Free route: connect the Lovable project to GitHub and edit code directly.
- `site/` here = old public site on Hosting site `armethods-perth`; now redirects to armethods.com. Its `unsubscribe.html` is still used by follow-up emails.

## Hard rules
- No card details anywhere; stay on free tiers (Spark plan, so no Cloud Storage: chat files live in Firestore).
- No personal name or printed phone number on anything public. "Call us" button → tel:+61493523482. Instagram: https://www.instagram.com/ar.methods_/
- No fake testimonials/stats. Australian English. Must not look/sound AI-made.
- Never paste the service account JSON; it lives in the GitHub secret `FIREBASE_SERVICE_ACCOUNT`. Gmail app password is the secret `GMAIL_APP_PASSWORD`. Business emails (follow-ups, enquiry replies, worker emails, brief) send from armethods.au@gmail.com once its app password is in the secret `BUSINESS_GMAIL_APP_PASSWORD` (workflows fall back to the old Gmail until then).

## Business numbers
- Packages: Starter $500, Pro $850, Premium $1200 (write prices without a thousands comma). Care plans $10/$20/$30/$45 a month.
- Commission: $100 per paid site of $500+, else 10%; only counts once "Paid in full".
- NFC: Google review card/stand (black or white), Facebook & Instagram cards (brand colours), $50 each, custom link +$2, shipping $5 flat (AU).
- No free mockups in sales scripts.

## Automations (GitHub Actions)
- `morning-brief.yml` **STOPPED (22 Dec 2026, owner asked): no daily schedule, manual run only.** Was 7:30am Perth: owner brief (email, iPhone spoken link, WhatsApp via CallMeBot when available) + worker progress emails on weekdays. Each channel sends once per day.
- Team WhatsApp group (`scripts/wa-group.mjs`, Green-API free plan, owner's own number linked): morning scoreboard with crown, personal bests, streaks, Monday Hall of Fame + Hall of Shame (under half the weekly target, with a way back); weekday 9am shift start with tip, 1pm check-in, 5pm day wrap; team changes (goals, daily goal, prices, new workers, polls, admin 📣 announcements from chat); hourly deal alerts, ladder unlocks, enquiries/NFC orders. Recognition only, nobody called out, professional tone. Quiet 9pm–7am Perth. Secrets GREEN_API_ID / GREEN_API_TOKEN, variables GREEN_API_URL / WA_GROUP_NAME. Off until those are set.
- **Paused (Dec 2026):** worker progress emails and all WhatsApp group posts only run when ticked in Admin → Team → brief settings (`settings/brief.workerEmails` / `groupPosts`, both off unless set to true).
- Admin **DMs** page (#dms): Instagram/Facebook-only pool leads, rotating DM templates, Copy & open → Sent → Replied → Interested → Won tracker, 3-day follow-ups. Sent by hand only (Meta bans DM bots). Brief reports DM stats.
- Public **free website check** page: armethods.web.app/check (src/check.html + src/check.js, built to public/check.html; must stay on armethods.web.app because the PageSpeed key is locked to that address). `?site=example.com.au` runs it straight away. Call-back form saves an enquiry with package "Website check" (results in the message); follow-ups emails the owner and sends the visitor a copy.
- `new-businesses.yml` Wednesdays: downloads the free ABN bulk extract (data.gov.au), keeps WA ABNs active in the last 28 days with a Perth metro postcode and a registered business name (skips people's own names, trusts, holdings), saves to `newBiz/{abn}`. Admin **New businesses** page (#newbiz): Find on Google → paste phone/link + suburb → Add to pool, or Skip.
- `find-phones.yml` daily 2:41pm + 3:11pm Perth (just before Google's daily reset, so it uses leftover searches; scheduled runs skip unless within 3h before the reset at midnight US Pacific, because GitHub starts crons hours late and a midnight run ate the next day's quota): looks up `newBiz` (status new) on Google Places with the app's key (PHONE_LIMIT, default 100/day, shared daily cap with Find leads), strict name match (`sameBusiness`), WA address, not closed. Already has a real website (`websiteKind` from src/search.js: Linktree/Fresha/Square/Google pages etc. don't count) → newBiz status skipped, lookup "has website", no lead. Otherwise creates the lead and marks it added (foundBy google), then splits every unassigned ABN lead evenly between the owner and ACTIVE workers (`splitEvenly`, scripts/assign.mjs: dealt out in turns so everyone gets the same number, regardless of what they already have). Deactivated users never get leads. No match: retries after 14 then 21 days.
- `share-leads.yml` weekdays 6:51am Perth: splits any unassigned ABN leads evenly (owner + active workers), then deals out up to `settings/brief.shareCount` (default 10) more pool leads each (unassigned, has phone, status New; best first), evenly. Always equal numbers per person, never based on how many they already have. Off when `autoShare` is false (Admin → Team → Lead sharing). Writes claims, an event and `settings/share`.
- armethods.com is the ONLY public website; armethods.web.app is for workers (robots.txt blocks everything but /check). Suburb page content (src/suburbs.js + src/pages.mjs) is NOT built here any more: it's waiting to go on armethods.com once the Lovable project is connected to GitHub. /web-design/** on the app redirects to armethods.com.
- Admin **Fresh call list** (My leads, admin only, `freshCallList` in src/main.js): searches Google Maps (quick coverage, shared 30-day cache) across FRESH_TRADES × FRESH_SUBURBS, keeps businesses with a valid phone, no real website (social/booking pages OK), no `name.com.au` site, not claimed and never saved before; claims up to 25, best lead score first, max 8 per search, max 15 searches (3 at a time), no OpenStreetMap fallback (stops on Google quota); only THEN deletes the owner's old never-called leads (status New), and only if something was found; then starts call mode. Next pair remembered in localStorage.
- `follow-ups.yml` hourly: website/NFC enquiries (email owner, auto-reply) and 4-step follow-up emails for Interested leads (weekdays 8am–6pm).

## Testing
- `npm run test:unit`, `npm run test:rules` (Firestore emulator). Keep rules tests green; add one for any new collection.
- Build: `npm run build` (src/index.html → public/index.html with hashed app js).
