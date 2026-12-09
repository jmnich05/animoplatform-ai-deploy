# Ánimo marketing site

Source for [animoplatform.net](https://animoplatform.net), deployed by Netlify from the `main` branch.

## Local preview

```bash
netlify dev
```

The site is intentionally static: standalone HTML pages, a shared design system under `assets/`, and no build step.

## Current site architecture

- `/` — short homepage for small businesses, built around the four problems Ánimo solves; the hero is a 3D turntable of the four fixes (see "Homepage, 2026-12-08" below)
- `/small-businesses/` — the work shown step by step on Tanager Auto Works, an auto shop made up for the page (keywords, SEO pages, booking flow, ads); see the note below
- `/therapy-practices/` — therapy and mental-health practices (HIPAA-aware wording; client-approved clinical facts only)
- `/services/` — websites, search and ads for small businesses, organised by the same four fixes (was `/web-commerce/` until 2026-11-20)
- SEO pages added 2026-11-29, one search topic each, all on one template with `assets/seo.css`: `/therapy-practices/seo-for-therapists/`, `/therapy-practices/website-design/`, `/therapy-practices/google-ads/`, `/louisville-seo/`, `/louisville-web-design/`, `/louisville-digital-marketing/`, `/lexington-seo/`, `/lexington-web-design/`, `/kentucky-seo/`, `/services/website-maintenance/`, `/services/seo-packages/`, `/services/ai-search-optimization/`, `/services/squarespace-seo/`, `/services/conversion-optimization/`, `/small-businesses/auto-repair-shop-marketing/`, and the guides `/insights/therapist-website-examples/`, `/insights/how-to-get-more-therapy-clients/`, `/insights/seo-vs-google-ads/`. Targets and search volumes are in the design workspace at `clients/animo-platform/2026-11-29-seo-pages-build-brief.md`. Rules: real proof only, no client numbers without the client's OK, no ranking or AI-answer guarantees, and each page quotes the plan that covers it
- Offer wording set 2026-12-05 (Jon's decisions after the Louisville competitor research): the free offer is the **AI Search Visibility Check**, a written report within 2 business days, limited to 10 a month, with the 30-minute call optional. "Get the free check" buttons go to `/contact/#check`, a Netlify form named `ai-search-visibility-check` that lands on `/contact/check-requested/` (noindex). Growth + Ads is $999 a month for ad setup, creative and monitoring, plus a standard 15% of ad spend; the ad budget is paid to the platform. A new website is live within 14 days of kickoff. Plans are month to month and the client owns the website, domain, Google Business Profile and ad accounts. Keep these statements the same on every page that quotes them
- `/insights/louisville-therapy-practice-websites-2026/` (2026-12-05) is a local study: homepage checks on 78 Louisville therapy practice websites, totals only, no practice named. The site list, the checking script and the raw results are in the design workspace at `outputs/therapy-site-study-2026-12-05/`. If the numbers are refreshed, rerun the script and update every figure on the page together
- `/work/` — current and former clients
- `/insights/` — proof library and implementation guides
- `/about/` — founder and company story
- `/contact/` — booking and direct-email paths
- `/closer-horizons-data-deletion/` — data deletion instructions for the Closer Horizons Studio app (left out of `sitemap.xml` on purpose since 2026-12-05; it is not a marketing page)

Retired on 2026-10-28 (301s in `netlify.toml`): `/personal-ai/`, `/ai-coaching/`, `/small-business-ai-consulting/` and `/tools/ai-readiness`. Since 2026-12-05 `/small-business-ai-consulting/` redirects to `/insights/ai-consulting-louisville-small-business/` instead of `/services/`: Search Console showed both URLs appearing for the same "ai consulting louisville" searches, and the article is the one that ranks. Retired on 2026-10-31: `/insights/practical-ai-for-work-and-family-life/` (301 to `/insights/`), plus the unused People film and personal-AI demo scripts. The About-page launch film was replaced with the 30-second “Be the answer” film.

Homepage, 2026-12-08 (Jon approved the design on a separate proposal site first). The header, guide bar and footer are the shared ones from `assets/site.css` and `site.js`, the same as every other page (a first version replaced them with its own; Jon had them put back the same day). Everything inside `<main>` is styled inline in `index.html`, using its own variable names (`--tx`, `--ln`, `--inter`) and class names (`.hero3`, `.start`) so the two sets of styles do not collide. Check new class names against `site.css` before adding them: `.hero`, `.steps` and `.step` are taken. What to know:

- The four cards under the hero were removed on 2026-12-08 because the hero already covers the four fixes. With them went the "1.5 to 3×" figure, the "Run a therapy practice? Start here" link and the `home_fix_*` and `home_practice_link` click names.
- "Three steps to start" is a numbered row joined by a dashed line: when the row scrolls into view each stop fills in turn and the line draws to the next, then the dashes keep moving. On phones the line runs down the left. With reduced motion everything is shown still. Its two links are `home_step_check` and `home_step_plans`.
- The four fixes on the homepage are now **Traffic, Website, Reputation, What’s next**. "Foot traffic" was folded into Traffic and the second fix is website design and UX for conversion. `/services/` still uses the older four (with Foot traffic).
- The hero is a three.js turntable (`assets/vendor/three/`, already in the repo) on a studio backdrop (`assets/hero/animo-studio-stage-20261208.jpg`). One model per fix, built in code. It turns every 6 seconds, by clicking the four text tabs, or by dragging or swiping sideways; up and down still scrolls. With reduced motion it does not turn by itself. Without WebGL it shows `assets/hero/animo-studio-still-20261208.jpg`.
- Type is Outfit (headings and hero) and Inter (body), self-hosted in `assets/fonts/`. Headings are light with one bold phrase.
- The two client cards play looping silent clips recorded from the client sites on 2026-12-08 (`assets/clients/*-20261208.mp4`): a scroll down the Closer Horizons About page and the Acadia "Find your fit" filter. Closer Horizons launches a new site in mid-December; re-record that clip afterwards.
- Under the hero is the 40-second film "How a business gets found" (`assets/films/20261208/`, 1280 × 720, CRF 25, source `~/Downloads/how-a-business-gets-found.mp4`). Jon asked for it to autoplay with sound. It starts when 60% of it is on screen and pauses when scrolled away. Browsers only allow sound once the visitor has clicked or tapped the page, so otherwise it starts muted with a "Turn sound on" button that restarts it with sound. It does not autoplay for reduced motion, does not loop, and a visitor's own pause is kept. `video_start` is sent once when it plays with sound. It has no captions yet.
- Analytics, the Meta pixel, the canonical and social tags and the JSON-LD were carried over unchanged. CTA clicks keep the `data-track` names, and the hero links report `hero_fix_1` to `hero_fix_4`.
- The paragraphs below about the gradient hero and the expanding fix row describe files the homepage no longer uses; the glass header and footer paragraphs still apply.

The phrase featured across the site (closing call to action and footer) is: “Modernize your website. Drive more revenue.”

The homepage hero is a live gradient with the headline over it (`assets/gradient.js`, `assets/gradient-hero.css`), added 2026-12-04 at Jon's request in place of the basketball court. It is a plain-JavaScript port of the "Velaris" WebGL gradient from 21st.dev, in the Ánimo palette: a deep sage field (`#4a5d3a`), sage (`#7a8c5d`) lighting the centre, marigold (`#f5a623`) and coral (`#e8826b`) drifting through. Colours must be six-digit hex. The drift speed is 4.5 (set in `gradient.js`): the first version shipped at 0.8, which moved so slowly that Jon saw it as a static image, so do not lower it much. The canvas only draws while the hero is on screen and the tab is visible; with reduced motion on it draws one frame and stops. The section's CSS background is a still of the same colours, which is what shows before the first frame, without JavaScript and without WebGL. A dark shade sits behind the copy because the colours move under it. The four fixes the court used to reveal are listed in full in the section below the hero.

The court files (`assets/court.css`, `assets/court.js`, `assets/hoops.css`, `assets/hoops.js`, media under `assets/court/`) are no longer loaded by any page. They are still in the repository. The social-share image (`og:image`) on the homepage and `/small-businesses/` is a 1200×630 still of the gradient hero with the headline, `assets/hero/animo-gradient-share-20261204.jpg`; to change it, save a new dated file rather than overwriting this one.

Under the hero, the four fixes sit in one expanding row on screens 1000px and wider (`assets/fix-row.css`, `assets/fix-row.js`, added 2026-12-04): an adaptation of the 21st.dev "ExpandableGallery". One card is always open and shows everything; the other three are narrow coloured spines with the card's icon, number and headline. Pointing at, focusing or clicking a spine opens that card. The component's lightbox was left out because these are words, not photos, and the open card already shows them in full. Below 1000px, and without JavaScript, the cards are the ordinary stacked grid. Each card ends with its own button (`home_fix_traffic`, `home_fix_foot_traffic`, `home_fix_reputation`, `home_fix_next`); the Reputation card goes to `/contact/` because there is no reputation page yet. `/services/` uses the same cards without the row or the buttons.

Every `mailto:` link on the site also copies its address and shows a small "Copied" note (`site.js`). A mailto link does nothing in a browser with no mail app set up, which is how Jon found the footer's "Email Jonathan" link apparently dead in an incognito window.

The header is the same liquid glass as the footer: one floating bar drawn by `assets/site.css` and given its elastic edge and click ripples by `mountGlassHeader` in `assets/glass-footer.js`. It has no pointer droplet, so nothing sits on the navigation words. Where the browser refuses to copy an email address, the note shows the address instead.

The footer on every page is a liquid glass panel, also added 2026-12-04: a port of the "Liquid Glass Wordmark Footer" by Troy Lorents / Automate Flows (21st.dev). The footer's markup, links and wording were not changed. `assets/site.css` draws it as frosted glass over a CSS gradient, which is what a browser without JavaScript shows. `assets/glass-footer.js` (started from `site.js` when the browser is idle) then adds the same live gradient as the backdrop (drawn only while the footer is on screen), edges that bulge toward the pointer, a droplet that follows it, and ripples on a click. The original component's 3D glass wordmark shipped briefly and was removed the same day at Jon's request: the footer ends with the copyright line and the featured phrase. Things to know:

- The true refraction of the page behind the glass (the inner pane behind the link columns, and the droplet) uses an SVG filter as a backdrop filter, which only Chromium browsers support. Safari and Firefox show the same footer with plain frosted glass.
- Glass needs colour behind it, so the footer has its own gradient backdrop; over the flat paper colour it would read as a grey box. The glass settings are the `--glass-*` variables on `.site-footer`.
- The moving edges draw up to 32px outside the panel, so the footer keeps at least that much padding around it.
- All of it stops for visitors who ask for reduced motion: no edge movement, droplet or ripples, and the backdrop holds one frame.

The 30-second hero film (`assets/films/20261029/hero30.mp4`) is no longer on the homepage because its end card still reads "For e-commerce brands · therapy practices". Campaign films use native playback controls and load on demand. See `docs/website-films.md` for placement, source assets and playback behavior. Motion 13.1.1 handles restrained scroll effects; the sprout illustration on About is a static, fully visible image. Phosphor Icons 2.1.2 provides interface icons.

Search changes on 2026-12-05, from a Search Console review of 2026-09-04 to 2026-12-03 (report in the design workspace at `outputs/search-console-2026-12-05/report.md`): the footer on every page now links Louisville web design, Louisville SEO and, from "Louisville, Kentucky", Louisville digital marketing; the homepage title and description name Louisville and the services; five SEO pages gained one section each for searches already showing in Search Console (counselor SEO, Louisville trades and auto SEO, small business web design in Louisville, AI search in Louisville, conversion optimization in Louisville). These sections sit just above the sage "Who does the work" block and reuse `seo-steps`.

Structured data, 2026-12-05: every public page except the data-deletion page and the guide's thank-you page carries JSON-LD. Nodes point at the homepage's `#organization` and `#website` by `@id`; keep that when adding pages. The Organization has a city-level address only, and no phone or `sameAs` profile links yet (waiting on Jon). `llms.txt` at the site root is a plain summary of the site for AI tools: update it when pages or prices change.

## Deployment contract

- GitHub `main` is the production source of truth.
- Netlify site: `stellar-cascaron-987df0` (`082d1f81-8d97-4335-bf9a-a9df5d96272a`).
- Use pull requests and Netlify deploy previews for review.
- Do not manually deploy a production-only copy that is not committed here.
- Keep canonical and social URLs on `https://animoplatform.net`.
- Update `sitemap.xml` when adding or removing public pages.

## Measurement setup

GA4 is installed directly site-wide with measurement ID `G-H20MPFJEKF`; Google Tag Manager is not installed. CTA clicks and demo interactions send lightweight events when `gtag` is available.

The public booking path is an inline Calendly embed on `/contact/`, backed by `https://calendly.com/letsconnect-animoplatform/30min`. A validated `calendly.event_scheduled` message sends the GA4 recommended event `generate_lead` once per page load. Only generic fields are recorded; Calendly invitee details and payloads are never forwarded to GA4.

The Meta Pixel is loaded site-wide from `assets/meta-pixel.js` (the pixel ID lives only there; the file does nothing until a numeric ID is set). It sends `PageView` on every page, `Lead` on the same validated Calendly booking, and a custom `CTAClick` with the `data-track` name. Automatic event detection is turned off, and no invitee or visitor details are sent. Bump the `?v=` query on `meta-pixel.js` and `site.js` references when either file changes (`/assets/*` is cached as immutable).

On 2026-10-28 the homepage hero events were renamed: `hero_business` became `hero_store`, `hero_personal` became `hero_practice`, and `hero_launch_film` was removed. The homepage offer cards now send `home_store_card` and `home_practice_card`, and the therapy section sent `home_therapy_cta`. On `/contact/`, `contact_business_calendly` became `contact_store_calendly` and `contact_personal_calendly` became `contact_practice_calendly`.

On 2026-10-29 the homepage was cut to seven sections and the therapy content moved to `/therapy-practices/`, so `home_therapy_cta` is gone. New events: `nav_contact` (header button), `mobile_nav_contact` (phone menu button), `therapy_hero_contact` and `therapy_final_contact`. The header is sticky on every page, and the old two-card announcement rail above it was removed.

On 2026-11-20 Ánimo stopped featuring e-commerce and refocused on small businesses. `/web-commerce/` became `/services/` (301 in `netlify.toml`), the nav and footer link changed from "E-commerce" to "Services", and the homepage was rebuilt around four fixes: traffic that converts, foot traffic, reputation, and readiness for AI search. Event changes: `hero_store` and `hero_practice` are gone, replaced by `hero_contact` and `hero_four_fixes`; `home_store_card` and `home_practice_card` are replaced by `home_services` and `home_practice_link`; `commerce_hero_contact` and `commerce_final_contact` became `services_hero_contact` and `services_final_contact`; `contact_store_calendly` became `contact_business_calendly`. The hero court sends `hero_shot` (with `shot_number` 1–4), `hero_game_complete`, `hero_game_replay`, and the banner button sends `hero_game_cta`. Meta also receives a custom `HeroGameComplete`.

The "1.5 to 3×" figure on the homepage and `/services/` is Jon’s stated expectation for traffic and conversions in a client’s first 12 months, based on client results so far. Keep the "not a guarantee" note beside it, and update or remove the figure if the evidence changes.

The film hero (2026-11-20) sends `hero_film_play` (with `source`: `ball`, `button` or `next`, and `shot_number`), `hero_film_shot` (with `shot_number` 1–4), `hero_film_complete`, `hero_film_replay`, and its closing button sends `hero_film_cta`. Meta receives a custom `HeroFilmComplete`. The tap court keeps its own `hero_shot` and `hero_game_*` events.

`/small-businesses/` (2026-11-26) exists so the site does not read as therapy-only. Tanager Auto Works is fictional: the page says so beside the shop's card, on each mock-up and under the year-one numbers, and those notes should stay. Its web address is on the reserved `.example` domain and its phone number is in the 555 range kept for fiction. The mock-ups (`assets/smallbiz.css`) are drawn in Ánimo's own style and carry no platform logos, because most platforms restrict logo use on a services page. The numbers are illustrations of the same "1.5 to 3×" expectation used elsewhere, not results. The paragraph on ads inside AI answers describes late 2026 (Google's AI results and Microsoft Copilot through the usual ad accounts; ChatGPT ads priced for larger advertisers) and will date quickly: check it when the page is next edited. The booking demo (`assets/smallbiz.js`) sends `smallbiz_demo` with `demo_step` 1–3; the page's links send `smallbiz_hero_contact`, `smallbiz_final_contact` and `smallbiz_therapy_link`, and the links into it send `home_smallbiz_link` and `services_smallbiz_link`.

The homepage's "without the agency" comparison is a glass board (`assets/compare-board.css`, `assets/compare-board.js`) in place of the old table: one active row, a glow that follows it, a pointer sheen on Ánimo's answers and rows that rise in on first view. The layout follows a Juice design direction from 2026-12-05; type and logo are the site's own. Below 680px each row is one card.
