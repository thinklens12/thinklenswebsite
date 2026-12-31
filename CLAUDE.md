# CLAUDE.md — Thinklens website

Marketing site for **Thinklens Consulting LLP** (`https://www.thinklens.in`).
Multi-page static site (24 URLs) + a custom 404. **Positioning (Dec 2026, from the
owner's brief):** "Enterprise data. Trusted delivery." A founder-led specialist data consulting
firm: data governance & MDM, data quality, BI & analytics, technical business analysis, SAP
data, ETL testing. Works directly with enterprises and through consulting partners. Say
"founder-led, with vetted specialist associates when the scope needs them", never a bench or a
large team. **Don't claim** Fortune 500 anything, test-coverage or compliance percentages,
accreditations, testimonials or client names. Project support, support & maintenance and
training are engagement options, not core services. Live routes:

- `/` — homepage (positioning, industries, six service categories, how we work, FAQ, contact)
- `/about/` — founder-led positioning (owner's copy), three strengths, the four engagements as a list, how the firm is set up
- `/services/` — overview: all eight services as cards, each with its object and the situation it suits
- `/services/etl-testing-report-qa/` — ETL pipeline validation + BI Report QA
- `/services/sap-workday-data/` — SAP S/4HANA/ECC/MM + Workday data services
- `/services/power-bi-tableau-spotfire/` — enterprise BI delivery on the three tools
- `/services/data-governance-technical-ba/` — governance, MDM, Technical BA
- `/services/data-quality-cleanup/` — audits, dedup, schema remediation, analysis
- `/services/project-support/` — overflow / deadline / gap cover (on short notice)
- `/services/support-maintenance/` — run-the-lights monitoring, fixes, enhancements, SLAs
- `/services/training/` — remote hands-on BI/SQL/ETL/governance training
- `/case-studies/` + 4 detail pages (aerospace, medical technology, CPG, pharma). All of it
  renders from `src/data/case-studies.json`: cards, pages, meta, JSON-LD, sitemap. **This
  repo is public: never write an end client's or contracting partner's name anywhere in it**,
  including comments and commit messages. Facts come from the owner's project brief only — no
  invented metrics or outcomes. Illustrations: `node scripts/gen-case-study-art.js` →
  `images/case-studies/`; share images: `node scripts/gen-case-study-og.js` → `og/` (uses
  local Chrome). Keep the art generic so it never hints at who a client is.
- `/partnerships/` — direct, partner-led and offshore delivery; what a partner can rely on; the five
  things to send first (the mail link opens with them). `data-enquiry` on a link picks that option in
  the contact form
- `/engagement-models/` — T&M, Fixed-Scope, MSA Sub-Contracting, B2B Freelance
- `/resources/` — guides hub (top-of-funnel/AEO content) + 5 articles:
  `power-bi-vs-tableau-vs-spotfire`, `what-is-etl-testing`,
  `etl-testing-tools-checklist`, `technical-business-analyst-role`,
  `why-data-governance-matters`. Each = citable lead + `.article-prose` body
  + CTA to a service page. Add new guides under `src/pages/resources/<slug>/`
  + `src/partials/resources/<slug>/body.html`; run `scripts/gen-resource-heads.py`
  for the patterned meta/jsonld (Article + BreadcrumbList).

**Internal linking:** nav + footer link the *real* page URLs (footer is a 3-column
hub: Services / Company / On-this-site). Don't revert these to homepage-anchor-only
links — orphaned pages were a flagged SEO issue. Homepage service items also deep-link
to service pages.

**Entity signals:** `sameAs` + footer now point to the real LinkedIn *company* page
(`https://www.linkedin.com/company/thinklens-consulting/`).

**Public email addresses (one job each):**
- `hello@thinklens.in`: new projects. `cta.html`, `mobile-menu.html`, `contact.html`, JSON-LD.
- `partnerships@thinklens.in`: consulting and staffing partners. `home/why.html`,
  `partnerships/start.html`, `engagement-models/body.html`, `contact.html`, JSON-LD.
- `info@thinklens.in`: general enquiries. `footer.html`, `contact.html`, JSON-LD.

All three are also in `llms.txt` and in thinkbot's answers. `thinklens.in` has had MX records (Cloudflare
Email Routing) since late Dec 2026; whether each address forwards is not confirmed until a test mail arrives.
The three form-failure messages in `main.js` still show `thinklensconsulting@gmail.com`
on purpose, as the last resort when a form breaks; switch them to `hello@` once delivery
is confirmed. Leave the `FREE_MAIL` list in `main.js` alone (it legitimately lists
`gmail.com` for lead tagging).

## ⚠️ Most important rule

**Every `index.html`, `404.html`, and `sitemap.xml` is GENERATED. Never edit them by hand.**
Edit the source in `src/`, then run the build. Direct edits get overwritten on next build.

```bash
node build.js     # or: npm run build   → regenerates ALL pages + sitemap + 404
```

Commit **both** your `src/` change and the regenerated output files
(GitHub Pages serves the generated files from `main` root — there is **no CI build**).

## Architecture

Zero-dependency build (`build.js`) assembles components and **inlines** CSS + JS
into the output, so the deployed page makes no extra requests.

```
src/
  head-base.html       Shared <head> (charset, GA4, favicons, font preloads) with
                       {{PAGE_META}} and {{PAGE_JSONLD}} placeholders that get
                       filled per-page by build.js.
  pages/<route>/meta.html    Per-page title/description/robots/canonical/OG/Twitter.
  pages/<route>/jsonld.html  Per-page JSON-LD graph (often referencing shared
                       Organization/WebSite via @id rather than redefining them).
  styles.css           ALL css  (inlined into <style> on every page)
  main.js              ALL js   (inlined into <script> on every page)
  partials/shared/     used on every page: body-open, nav, mobile-menu, footer, thinkbot
                       + page-top-vis (still line-network backdrop for sub-page heroes — added to
                       every sub-page's partials[] right before its body partial)
  partials/common/     reused by 2+ pages:   trust, cta, contact
  partials/home/       homepage-only:        hero, citable, sectors, services,
                                             why, faq
  partials/partnerships/  /partnerships/ body sections: intro, models, terms, start
  partials/about/      /about/ body sections: intro, strengths, work (rows from case-studies.json), setup
  partials/services/<slug>/body.html    one body partial per service page
  partials/services/index.html + cta.html   /services/ (cards render from SERVICES in build.js)
  partials/case-studies/body.html       /case-studies/ body
  partials/engagement-models/body.html  /engagement-models/ body
  partials/resources/index.html         /resources/ hub (article cards)
  partials/resources/<slug>/body.html   one body partial per guide article
  thinkbot/            the helper in the corner: match.js (finds the answer), bot.js (face and
                       conversation, inlined after main.js), bot.css (inlined after styles.css)
  newyear/             the New Year greeting: boot.js (inlined in the head of public pages, decides whether
                       it plays), newyear.js + newyear.css (built into /newyear.js)
  data/thinkbot.json   what it knows beyond the FAQs, and other ways people ask them
  404-head.html, 404.css, 404.html   → 404 page (reuses styles.css + main.js)
build.js               walks PAGES[] → emits 1 index.html per route + sitemap.xml
                       + 404.html (also injects the js-fade boot script + a
                       "GENERATED FILE" banner)
package.json           npm run build
```

- **Multi-page capable.** `build.js` reads a `PAGES[]` array; each entry declares
  `route` (e.g. `/`, `/about/`), `headFile`, `partials[]` (in body render order), and
  an optional `sitemap` config. Homepage emits to repo-root `index.html`; sub-pages
  emit to `<route>/index.html`. The `sitemap.xml` is **generated** from `PAGES[].sitemap`
  — single source of truth, no hand edits.
- **`{{HOME}}` / `{{HOME_ROOT}}` template substitution** is applied to every partial.
  Source partials use `href="{{HOME}}#why"` so the same nav works everywhere:
  - On `/`: `{{HOME}}` → `''` → `href="#why"` (in-page scroll, unchanged behavior)
  - On `/about/`: `{{HOME}}` → `'/'` → `href="/#why"` (cross-page jump to homepage anchor)
  - Logo uses `{{HOME_ROOT}}` (`'#'` on home, `'/'` on sub-pages).
- New section on homepage? Add `src/partials/home/<name>.html` **and** add
  `'home/<name>'` to the homepage `partials[]` array in `build.js`.
- New sub-page? Add a new entry to `PAGES[]` with its own `metaFile`,
  `jsonldFile`, `partials[]`, and `sitemap` config. Per-page head fragments live
  under `src/pages/<route>/`. Per-page body partials live under `src/partials/<route>/`.
  Sub-pages reuse `.page-top` / `.page-h1` / `.page-deck` for the intro and
  `.page-section` (+ optional `.alt` modifier) / `.exp-grid` / `.exp-card` for
  body sections — no new CSS unless you genuinely need it.
- **`$$$` gotcha** in JSON-LD (`"priceRange": "$$$"`) — `String.replace()` interprets
  `$$` as a literal `$` in the replacement string, eating one `$`. `build.js`
  works around this by passing the replacement as a function (functions skip the
  pattern interpretation). Don't switch back to the string form.
- Section markers `<!-- ══ NAME ══ -->` live inside each partial.

## Conventions

- **The name is spelled "Thinklens"**, one capital, everywhere (owner's decision, Dec 2026), even
  though some briefs write "ThinkLens".
- **One brand blue: `--accent #007AFF`** (Apple blue). `--accent-deep #006FE6` is used
  ONLY as a fill behind white text (buttons), for WCAG AA contrast. Never reintroduce
  other blues (e.g. `#3395ff`, `#3b7bff`) on solid text.
- **Status colours** — the work is pass/fail, so validation state has its own pair:
  `--pass`/`--pass-soft` (green) and `--flag`/`--flag-soft` (amber). Use them ONLY for
  validation states and status badges, never for brand furniture. The blue stays the
  only brand colour.
- **Dark only.** A white theme was tried in Dec 2026 and reverted at the owner's request —
  don't bring it back unasked. There is no theme toggle. Tokens live on `:root` with
  `color-scheme:dark`. **Theme via the tokens, never hardcoded rgba** — `--ink` is the
  strong-foreground token (white), `--on-accent` is text on the blue accent fill,
  `--bg-rgb` powers the fade-to-bg gradient masks, `--grid-line`/`--overlay-soft` carry
  the subtle surface tints, `--err` is the error red. Meets **WCAG 2.1 AA** — small/label
  text uses `--g400` (not `--g500/600`).
- **Calm motion.** Scroll reveals, small hover lifts, and the 3D objects (below).
  `--ease-out` for anything arriving, opening or being pressed; `--ease` for hovers and colour.
  Hover *movement* goes in the one mouse-only block in `styles.css` (a tap would leave it stuck),
  and only things you can click may lift. Presses use `scale`, reveals `translate`, hovers
  `transform`, so they never fight.
  Motion has to explain something or answer the visitor; nothing loops for decoration. The
  custom cursor, film grain, magnetic/ripple buttons, and CTA shimmer were removed as
  "excessive animation" per the owner's brief — don't reintroduce them.
- **Three self-hosted faces** in `/fonts/` (latin variable, SIL OFL — see
  `fonts/LICENSE.md`), bound to type-role tokens. **Use the token, don't name a family:**
  - `--display` Plus Jakarta Sans — headings only. **Ships 700–800 ONLY.** Setting it
    below 700 gets silently clamped, and italic gets synthesised. If you want lighter or
    italic, you want `--body`.
  - `--body` Inter (400–700) — running text, form controls, and buttons. Site buttons
    (`.btn`, `.nav-cta`, `.ap-cta`) are Inter 600.
  - `--mono` JetBrains Mono (400–700) — the utility/data face: counts, metrics, and
    tracked uppercase labels. Pair with `font-variant-numeric:tabular-nums` for anything
    that animates or updates, so digits don't jitter.

  Declared via `@font-face` + `font-display:swap` in `styles.css`; Plus Jakarta + Inter
  are preloaded in the heads. **No Google Fonts** — don't add the `<link>` back.
- Brand spec: `Thinklens-Brand-Guidelines.docx` (Plus Jakarta Sans display, Inter body).
  The mono is a utility face added on top of that spec, not a replacement for either.
- `prefers-reduced-motion` is respected; keep new animations behind it. Fades and colour changes
  stay on, movement lands at once (the global rule limits `transition-property`).
- **Favicons are transparent** (alpha 0 background). The SVG is the source of truth; PNGs
  + `.ico` are rasterized from it. If you regenerate them, keep the background transparent
  — don't bake a white tile back in (iOS will mask the apple-touch icon to whatever
  background it's pinned on).

## 3D objects (owner's choice, Dec 2026)

Objects in brand colours, pre-rendered to WebP frames and drawn on a canvas. There is no 3D
library, and the frames load after the page (the lower ones only as they get near).

- **Hero mark** (`home/hero.html`, `images/home/mark/`, 41 frames): the logo as an object. It
  turns and tilts to face the pointer, or turns with the scroll on touch screens. The motion is a
  spring with no overshoot (`spring()` in `main.js`). Frames are 0.8° apart, because wider steps
  show as a cross-fade. `20.webp` is the resting frame and is preloaded in `src/pages/home/meta.html`.
- **Services stack** (`home/services.html`, `images/home/stack/`, 41 frames): six layers, one per
  service, opening from the bottom as you scroll. `data-layer` ties a service to its layer
  (0 = bottom), so the list order must stay top layer first. Pinned on desktop at 720 px tall
  or more; on phones the stack sticks above the list.
- **Case study pictures** (`renderArt()`, `.cs-art`, `images/industries/<art>/`): on the homepage
  industry cards, `/case-studies/`, the related cards and the top of each case study. Pointing at
  one, or tabbing to its card, sweeps its wireframe into a solid object, which then does one thing: the fan
  spins, the scanner bed slides in, the jar and the capsule open. On touch screens the one in
  mid-screen does it. Frame `00` has the wireframe's exact pose, so if you change a pose or size
  in `gen-case-study-art.js`, change it in `scripts/gen-industry-3d.py` too. The other frames load
  on first use; transparent, so the card's own background shows. The objects are generic on
  purpose: **no client's product, livery or packaging**.
- **Service page objects** (`{{SERVICE_OBJECT}}`, `renderServiceObject()`, `.svc-art`,
  `images/services/<name>/`, 45 or 67 frames): each acts out its page's promise once, from before to
  after, then runs back and forth as the visitor moves or swipes across it. The labels, the
  picture descriptions and which page gets which object are in `SERVICES` in `build.js`, which also
  holds the `/services/` card copy and order, and feeds that page's JSON-LD.
  Frame `00` is "before"; the last frame is "after" and is also the still picture. The scenes are in
  `scripts/gen-service-3d.py` (`--draft` for quick previews): generic shapes only, **no vendor logos**.
- **Services overview** (`/services/`, `.sh-*`): the same eight objects, straight on the page with no
  boxes, because the frames are rendered on `--bg` (so put nothing behind them). They rest on
  "after"; pointing at a card, or tabbing to it, runs the object back to "before" and forward again.
  On touch screens each does it once, in mid-screen. Phones and small cards use the 480 px copies in
  `images/services/<name>/small/`, which the same script makes.
- **About page** (`{{PAGE_OBJECT}}`, from `PAGE_OBJECTS` in `build.js`; `images/about/mark/`, 67 frames): the logo's parts come together
  into the hero mark. Same code and behaviour as a service page object. The three stills beside
  the strengths (`images/about/ring|dots|lens.webp`) are the same mark with one part lit. All from
  `scripts/gen-service-3d.py about`, which takes the mark itself from `gen-home-3d.py`.
- **Partnerships page** (same token, `images/partnerships/join/`, 67 frames): two halves of a joint
  lock, then a ball rolls across. The three stills (`direct|partner|offshore.webp`) show who is
  connected to whom, seen straight on so the labels under them line up. From
  `scripts/gen-service-3d.py join`.
- **Regenerate** the first two with `scripts/gen-home-3d.py` (needs Prisma and `cwebp`, see its header). The
  connecting lines and lit edges are drawn by `main.js` from the same numbers (layer gaps,
  timing, camera, crop). **Change one and you must change the other**, or the lines drift off
  the object. Frames are rendered on `--bg`; a new background colour means new frames.
- Reduced motion, data saver, no JS or failed frames all fall back to the still pictures.
  With reduced motion a case study picture still turns solid, at once and without moving.

## Behaviors (all in `src/main.js`, guarded so they no-op when absent)

Nav scroll bg · page transitions (fade in/out via `.js-fade`/`.page-ready`/`.page-leaving`) ·
scroll progress bar · mobile hamburger menu · thinkbot ·
scroll reveals (`.r`→`.vis`) · 3D objects (`#heroMark`, `.cs-art`, `.svc-art`, `.sh-art`, `#serviceStack`).

## New Year greeting (owner's request, Dec 2026)

Scattered dots gather into last year's number, the last digit turns into the new one, fireworks, then the
dots fly into the Thinklens mark and the page appears. About five seconds.

- **It comes back by itself every year**, 31 Dec to 7 Jan by the visitor's own clock, with the right number.
  Once a day per visitor (`localStorage` `newyear`). To stop it for good: remove `NEWYEAR` from `build.js`.
- **To see it any day, open any public page with `?newyear`.**
- Any click, key or scroll ends it, and there is a Skip button. It doesn't play on `/#section` links, the
  404 page or `/candidate-tracker/`. Reduced motion gets a still version.
- It must never stand between a visitor and the page: if `/newyear.js` fails or takes over two seconds,
  the page opens without it. Outside those dates nothing is downloaded.
- thinkbot's eyes follow the fireworks through a `thinkbot-look` event.

## thinkbot (owner's choice, Dec 2026)

The two eyes in the bottom-right corner of every page except `/candidate-tracker/`. It took the place of
the floating "Talk to us" button, so it always offers "Talk to a person". Written in lowercase: thinkbot.
The line under the homepage FAQs opens it too (`data-tb-ask`). Keep that FAQ section: thinkbot reads from it,
and the `FAQPage` data has to match questions people can see.

- **It only repeats the FAQs, word for word, and shows which question it is answering.** No AI, no server.
  Unsure → it offers the closest questions; nothing close → it says so and hands the question to the
  contact form. Keep it that way: an invented "yes" is exactly the kind of claim the brief forbids.
- **The FAQs are read from each page's `FAQPage` JSON-LD at build time**, so there is one copy to edit.
  `src/data/thinkbot.json` holds the rest: `more` (short answers no FAQ covers, only facts already on the
  site), `also` (other ways of asking an FAQ; **if you reword an FAQ's question, update its key here or the
  build stops**), `same` (synonyms) and `near` (tools and certificates we have no FAQ about: never answered
  outright, so it can't seem to say yes to them).
- `node build.js` writes `/thinkbot.js` (matcher + data, about 10 KB compressed), loaded only when a visitor
  reaches for the bot. **Run `npm test` after any FAQ or data change**: it asks the shipped file about 100
  real-sounding questions, including ones it must refuse. Add the question there when it gets one wrong.
- Every answer ends with "To know more, please reach us." and a button that emails `hello@thinklens.in`
  (`reach()` in `bot.js`; owner's request). Only the latest answer shows it; greetings and answers that
  already offer a contact button don't. **The domain is `.in`:
  `thinklens.com` had no mail records on 2026-12-25, so mail sent there would not arrive.**
- Nothing a visitor types is sent anywhere. GA4 gets `thinkbot_open`, `thinkbot_answer` (which FAQ, never
  the text) and `thinkbot_handover`. The conversation lives in `sessionStorage`, for that tab only.
- The eyes follow the pointer, the typing or the scroll, and blink while somebody is there. They don't
  loop: nothing runs when the page is idle, and reduced motion keeps them still.

## Integrations

- **Contact section** (`common/contact.html`, `.cn-*`; owner's choice, Dec 2026, because the old
  one was too busy): one question and three rows, "Write to us", "Book a call", "WhatsApp". Keep
  it that quiet: no meters, badges, extra links or reply-time promises. Rows are native
  `<details>`, so they work without JS, and more than one can be open (closing one row when
  another opens would make the page jump).
  Each row has a line icon (`.cn-ico`, inline SVG, every path has `pathLength="1"`) that draws
  itself in once and acts out its method on hover or focus. CSS only, off under reduced motion.
- **Scroll reveal** (`.r` → `.vis`): `.r` is hidden only under `.js-fade`, so pages read normally
  without JS. Don't add `opacity:0` to `.r` itself. A component that is also `.r` and has its own
  `transition` must end that list with `var(--reveal)`, or it pops in instead of fading.
- **Contact form** → Formspree `xdapybyb` (the form's `action`; `main.js` sends it in place).
  Four fields: `name`, `email`, `enquiry_type`, `message`. The submit handler also does **lead
  tagging**: adds `lead_type` (`corporate`/`free`, via the `FREE_MAIL` domain list) and
  `email_domain`, and changes `_subject` to "MSA / Partnership Enquiry — …" when the chosen
  `enquiry_type` contains "MSA" (inbox routing), so keep "MSA" in that option's text.
- **Cal.com booking** → the "Book a call" row (`#callRow`) mounts the calendar in `#calInline` the
  first time it opens. Link: `think-lens-consulting-kui4bb/30min`, dark theme,
  `cal-brand:#007AFF`. A plain link to the calendar shows until it loads, or if it is blocked.
- **Google Analytics (GA4)** → gtag.js, measurement ID `G-0L4LLVDPN7`. Lives in
  `src/head-base.html` (so it ships on every multi-page emit) and `src/404-head.html`
  (so 404 landings are tracked too). Loaded `async`; in the head verbatim, not part
  of the inlined JS. **Conversion events** fire from `main.js`: `generate_lead`
  (Formspree success — enquiry_type/lead_type; also the WhatsApp row), `book_appointment` (Cal.com
  `bookingSuccessful`), `cta_click` (delegated on `.btn`/`.trust-link`/
  `.nav-cta`). Every call is guarded (`typeof window.gtag === 'function'`) so the site
  works with GA blocked — keep new events behind the same guard.
- **Google Search Console** verified — keep `google5ea61d290b4d5cc5.html` in the repo root.
- **Google Sheets sync** → `SHEET_SYNC = { endpoint, token }` at the top of `main.js`,
  with the server half in `scripts/google-sheets-sync.gs` (an Apps Script web app bound
  to the Sheet). `syncToSheet(sheet, form)` mirrors a submission into the `applications`
  or `candidates` tab. **Inert until both values are filled in** — same pattern as
  `CV_UPLOAD`. Three properties to preserve if you touch it:
  1. It fires **after** Formspree resolves, so a dead Sheet can't fail a submission —
     and a Formspree failure writes no phantom row.
  2. It is **fire-and-forget** (`sendBeacon`, `fetch`+`keepalive` fallback) and wrapped
     in try/catch. Never `await` it; never surface its errors to the candidate.
  3. Body is **URL-encoded**, which keeps the request CORS-simple (no preflight) and
     lands in Apps Script's `e.parameter`. Switching to JSON breaks it.
  Column order lives in `SHEETS` in the `.gs` file, keyed by the form's `name=` attributes —
  **add a field to a form and you must add it there too**, or it silently won't be captured.
  The endpoint is public (it's in client-side JS); the token only deters drive-by bots.
  Rows carry candidate PII including UAN — keep the Sheet access-restricted.

## SEO

Each page needs mutual reinforcement across **meta + JSON-LD + visible copy** — meta alone
is keyword stuffing, and `<meta name="keywords">` is ignored by Google (removed from this
site, don't add it back). The real entity-graph wins are in JSON-LD:

- **Homepage** (`src/pages/home/jsonld.html`) holds the canonical graph: `Organization`,
  `ProfessionalService` (with `OfferCatalog`), `FAQPage`, `WebSite`. This is where
  `knowsAbout` lives — flat list of capabilities (Data Governance, Technical BA,
  ETL Testing, Report QA, Data Stewardship, Power BI, Tableau, TIBCO Spotfire,
  SAP S/4HANA / ECC / MM, Workday Data, SQL). Add new capabilities here when
  claimed elsewhere on the site.
- **`OfferCatalog`** — every claimed service has a corresponding `Offer` entry, and
  each `Offer.itemOffered` has a `url` pointing to its dedicated page where one
  exists. Wire new pages by adding `url` here so Google can follow Offer → Service → page.
- **Sub-pages** (`src/pages/<route>/jsonld.html`) reference `Organization` and
  `WebSite` via `@id` (don't redefine them — Google merges by `@id`). Each adds a
  page-specific entity (`Service` / `AboutPage` / `WebPage`) and a `BreadcrumbList`.
- **`FAQPage` is homepage-only.** Google requires the schema to match a visible FAQ
  on the same page; don't add it to sub-pages without also adding the FAQ section.

Visible support on the homepage lives in the **services list**
(`src/partials/home/services.html`) and the **"What do you need help with?" options** in contact.
On sub-pages the body partials provide the visible evidence. Don't add a capability
to any JSON-LD without a visible mention somewhere on the same page — Google's
helpful-content system demotes claims with no on-page evidence. And don't claim
capabilities the business doesn't actually deliver.

## Root assets (served as-is)

`CNAME` (www.thinklens.in), favicons (`favicon.*`, `apple-touch-icon.png` — all transparent
PNG/ICO rasterized from `favicon.svg`), `og-image.png` (homepage OG image, drawn by `scripts/gen-case-study-og.js`, like `og/services.png`, `og/about.png` and `og/partnerships.png`; .jpg was removed as a duplicate), `og/<slug>.png` (per-sub-page OG
images, 1200×630 — regenerate with `python3 scripts/gen-og-images.py` after adding a
page; needs `pip install --user pillow fonttools brotli`), `robots.txt`
(hand-edited — explicit AI-crawler Allow/Disallow blocks), `llms.txt` (hand-edited —
AI-discovery file; **update when adding sub-pages**), `site.webmanifest`,
`google5ea61d290b4d5cc5.html` (Search Console — keep it). **`sitemap.xml` is
GENERATED by `build.js`** — don't hand-edit.

## Local preview

```bash
python3 -m http.server 8765 --directory /Users/spdinesh/Documents/thinklens_main
```
Always pass `--directory` explicitly (a bare server can bind to the wrong cwd and serve a
stale file). Note: a backgrounded/hidden preview tab freezes CSS transitions at opacity 0
and returns black screenshots — that's an environment artifact, not a bug.

## Deploy

```bash
git add -A && git commit -m "…" && git push origin main   # Pages auto-publishes (~1 min)
```
