# Cognitive Expectancy & Eriksen Flanker Classroom Experiment (v2)

> **Language:** English | [Polski (`README.pl.md`)](./README.pl.md)
> **Live Interactive Demo (GitHub Pages):** https://michal-wijas.github.io/test-poznawczy/
> **Instructor Guide (2-page A4 PDF, Polish):** [docs/przewodnik-prowadzacego.pdf](./docs/przewodnik-prowadzacego.pdf)

[![Code License: MIT](https://img.shields.io/badge/Code_License-MIT-blue.svg)](./LICENSE)
[![Docs License: CC BY 4.0](https://img.shields.io/badge/Docs_License-CC_BY_4.0-lightgrey.svg)](./LICENSE)
[![Architecture: Zero-Build ES Modules](https://img.shields.io/badge/Architecture-Zero--Build_ES_Modules-0f172a.svg)](#architecture)

An open-source, zero-build teaching tool for running live, smartphone-based classroom demonstrations comparing the impact of expectancy manipulation (caffeine placebo effect) on subjective arousal against behavioral performance in a modified Flanker task. Participants complete a pre/post subjective arousal check and the Flanker task on their own smartphones while the instructor projects a **progressive-reveal live dashboard** (Variant B: `1 → 2 → 3`).

*Note on UI language:* The interactive web interface is in **Polish**, reflecting its authentic deployment in Polish university teaching, while this README documents the architecture, methodology, and lessons learned for an international Open Science audience.

---

## Visual Preview (Demo Mode)

| Fork Landing Screen (Participant vs. Researcher) | Mobile Eriksen Flanker Task |
|---|---|
| ![Fork landing screen](./docs/screenshots/fork-landing.png) | <img src="./docs/screenshots/flanker-task.png" alt="Mobile Flanker task" width="260" /> |

### Live Dashboard (16:9 Projector Layout — Variant B Progressive Reveal & Quality Filter)
![Dashboard 16:9](./docs/screenshots/dashboard-16x9.png)

---

## 1. Two Modes: Demo (Portfolio) vs. Live (Classroom Blind Mode)

Everything is controlled from a single configuration file — [`config.js`](./config.js) — with no bundler and no build step:

| Feature | `mode: 'demo'` (default) | `mode: 'live'` (classroom blind mode) |
|---|---|---|
| Data backend | Fully simulated local dataset (`data/demo-data.json`) + `localStorage` overlay | Google Apps Script Web App (`apps-script/Code.gs`) |
| Landing screen (`/`) | **Fork screen:** Participant path (no spoiler) vs. Researcher path | Neutral student menu (`liveMenuStages: ['t0', 't1']`), zero spoilers |
| Methodology tab & demo banner | Visible (`?etap=metodologia`) + 2-page PDF download | **Disabled & removed from DOM** (`?etap=metodologia` blocked) |
| Word *"placebo"* / Debriefing | Shown only in Researcher path or in the external Demo panel **after** exiting the participant view post-T1 | **Absent** from student views and `<title>` |
| Flanker shortcuts | 15 s quick preview / 45 s full; optional skip-practice in researcher view | Strictly 12 practice trials with mastery gate + 45 s main test |
| Live Dashboard (Results Panel, `?etap=wyniki`) | Unlocked with simulated demo data + visitor's result + technical-operational summary preview | Protected by `START!B2` password (auto-hidden SHA-256 hash + `CacheService` rate-limit + `POST admin_fetch` with `credentials: 'omit'`) + operational-only session summary (`n < 3` masked) |

If `mode: 'live'` is set with an empty `apiUrl`, the application renders a configuration error rather than falling back to Demo mode, guaranteeing no accidental spoiler leak in class.

---

## 2. Methodological Notes & Citations

- **Flanker Paradigm:** Adapted from **Eriksen, B. A., & Eriksen, C. W. (1974).** *Effects of noise letters upon the identification of a target letter in a nonsearch task.* Perception & Psychophysics, 16(1), 143–149. DOI: [10.3758/BF03203267](https://doi.org/10.3758/BF03203267).
  - Net score: `flanker_net = flanker_correct - (flanker_wrong + flanker_timeouts)` (`+1` correct, `-1` wrong key or timeout `> 1500 ms`).
  - Practice **mastery gate**: 12 balanced trials (6 congruent, 6 incongruent), requiring **≥ 9/12 (75%) overall AND ≥ 4/6 incongruent** within up to 3 attempts. `practice_passed` is stored as an **informational flag** (no classroom deadlock if a student uses all 3 attempts); hard analytical filtering on Dashboard Card 3 relies strictly on `flanker_acc_pct >= 60`, `flanker_answered >= 15` (actual responses excluding timeouts), and finite `flanker_med_rt_ms >= 180`.
- **Ad-Hoc Didactic Scales Disclaimer:** The 1–10 items (energy, focus, sleepiness, perceived task performance, perceived coffee effect) are **unvalidated single-item *ad hoc* didactic scales** designed for classroom demonstration, not standardized psychometric instruments. Composite arousal is computed as `(energy + focus + (11 - sleepiness)) / 3`.
- **Non-Biographical Session Linking (K5b — custom, non-validated scheme):** Replaces biographical SGIC (mother's initials / birth day / phone digit) with a 15-minute ephemeral **icon + number code (K5b)**: 3 distinct icons selected from a fixed 4×4 grid of 16 inline SVG icons + a favorite integer `1–99` (no birth dates; canonical ASCII format e.g. `KOT-RAK-KLU-24`). K5b is an **original non-biographical scheme informed by cognitive psychology and HCI principles that requires classroom field validation** (it is not an empirically validated SGIC standard). Matching runs through a **5-layer strict mutually unique 1-to-1 cascade** (zero greedy matching, zero fuzzy number matching) plus append-only last-write-wins deduplication and minute-rounded timestamps.
- **AppSec & Privacy Hardening (Phase 0):** `/** @OnlyCurrentDoc */` least-privilege OAuth scope in `Code.gs`, auto-hiding SHA-256 hashed `START!B2` password + `CacheService` rate-limiting, `POST admin_fetch` (legacy `GET ?key=` removed), 4 KB payload cap checked before `JSON.parse`, strict schema & Flanker algebraic consistency validation, string-only Formula Injection neutralization (preserving negative `flanker_net`), separate 5,000-row caps per tab, strict CSP (`script-src 'self'`, `style-src 'self'`), `no-referrer`, locally vendored lazy-loaded `vendor/chart.umd.min.js` (0 KB on student phones), and lazy-loaded `dashboard.js`/`methodology.js`/`demo-ui.js`.

---

## 3. Ethics, Privacy & Simulated Demo Data

- **Zero Real Participant Data Published or Collected:** This repository and its Git history contain **no raw, pseudonymized, or aggregated psychological group results** from the real classroom session (`N = 17`). Likewise, the optional instructor feedback form collects **strictly UX/instructional feedback and operational/technical metrics** (zero psychological group means). Classroom documentation mandates immediate deletion of raw `t0`/`t1` rows right after class (APA 8.07(c) & GDPR data minimization).
- **Fully Simulated Demo Data:** The dataset displayed in Demo mode ([`data/demo-data.json`](./data/demo-data.json)) is **fully simulated (no real participant data)** and includes:
  - 48 paired observations across 3 groups illustrating an expectancy pattern (elevated subjective arousal & self-rated performance in *Kawa* vs. *Woda* / *Bez napoju* alongside comparable behavioral Flanker performance, right-skewed median RTs `380–520 ms`, and `flanker_effect_ms` `~30–60 ms`),
  - 6 intentional Flanker edge cases covering every branch of `isValidFlankerRow()` (48% 2-AFC flanker-following error, timeout trap `answered = 12 < 15` with `total = 16` & `acc = 63%`, spam `RT = 145 ms`, empty `0`-response run, extreme `-40 / 10%` run, and an exact boundary pass at `60% / 15 answered / 180 ms`),
  - 2 unpaired diagnostic rows and 1 next-day entry (`2026-12-10`) demonstrating session isolation (`session_id`).

To regenerate the simulated fixture locally (`scripts/generate_demo_data.R`, base R + `jsonlite`, fixed seed `20261209`):
```bash
Rscript scripts/generate_demo_data.R
```

---

## 4. Field Post-Mortem (v1 Classroom Deployment → v2 Redesign)

Operational and data-quality metrics observed during the live classroom deployment (`v1.0-field-study`, `N = 17` — no real psychological group results disclosed):

1. **100% write reliability (~100 s on campus Wi-Fi, 0 duplicates):** Before the session, I ran a 20-request concurrent browser load test (`20/20` success, `2.7–21.2 s`), added randomized retry jitter (`1200 + Math.random() * 1800 ms`), and fixed a cascading `MAX_RT_MS` timer bug (`respTimer` + `trialSeq` + `if (e.repeat) return`).
2. **Mobile screen-lock UX (iOS Safari / Android Chrome):** I deliberately rejected `fetch(..., { keepalive: true })` due to cross-origin `302` redirect fragility on Google Apps Script in Safari/WebKit. Instead, I implemented a behavioral guard: an animated CSS spinner, a 5 s high-traffic reassurance message, `beforeunload` attached strictly during `postWithRetry` (cleaned in `finally`), and displaying the participant's personal Flanker metrics only after confirmed save.
3. **In-app WebView `localStorage` fragmentation:** Most students opened T0/T1 links inside Messenger/Teams WebViews, splitting `client_id`. After an initial v2 SGIC iteration, Phase 0 replaced biographical prompts (mother's initials / birth day / phone digit) with the custom non-biographical **K5b** icon+number code (awaiting classroom field validation), a T0 waiting screen preserving `cid` via `history.replaceState`, automatic WebView detection, and a Dashboard pairing diagnostics strip (`T0 | T1 | Sparowane | Niesparowane`).
4. **~1/3 of runs excluded by a priori Flanker data-quality criteria despite normal RTs:** This pattern pointed to instruction misunderstanding (clicking flanking arrows instead of the middle arrow). In v2, I replaced the 8-trial practice with a **12-trial balanced mastery gate** (`≥ 9/12` overall & `≥ 4/6` incongruent, max 3 attempts) and added per-group exclusion counts directly on Card 3.
5. **Extended T0→T1 gap, late post-class submission & operational reporting:** Added median `elapsed_min` tracking (soft warning `> 30 min`), `session_id` (`YYYY-MM-DD`) isolation, fast append-only writes with client-side last-write-wins deduplication, a one-click kill-switch (`PropertiesService`), 6 ready-to-use debriefing discussion questions, and a discrete **Technical-Operational Session Report** modal (strictly operational/data-quality metrics with `n < 3` disclosure masking and zero psychological group outcomes).

---

## 5. Architecture

```text
test-poznawczy/
├── index.html                        # Thin entry point + strict CSP + no-referrer (0 KB Chart.js on student phones)
├── config.js                         # Single config file for main Demo/Live repo (titles, Flanker, B++ URLs)
├── styles.css                        # Mobile-first forms (K5b 4x4 grid) + 16:9 Dashboard + Creator & Methodology styles
├── blind/                            # Clean Blind Runner sources for Cloudflare Pages (/uwaga/v2/, _headers, favicon, Art. 13 Privacy modal)
├── vendor/
│   ├── chart.umd.min.js              # Local Chart.js 4.4.3 (MIT, SHA-384 verified, lazy-loaded only in Dashboard)
│   └── qrcodegen.js                  # Local Project Nayuki QR encoder 1.8.0 (MIT, SHA-384 verified, Creator only)
├── js/
│   ├── app.js                        # Main repo router with lazy dynamic imports (dashboard, methodology, creator, demo-*)
│   ├── routing.js                    # Pure #s=<SCRIPT_ID> / ?s= parser, /exec validator & hash-preserving URL helpers
│   ├── icons.js                      # 16 monochrome inline SVG icons (DOM createElementNS) + K5b picker
│   ├── storage.js                    # Pure Live storage + credentials:'omit' + POST admin_fetch + isolated namespaces
│   ├── demo-storage.js               # Demo-only local storage (never bundled into Blind Runner)
│   ├── stats.js                      # Pure K5b validation, append-only dedup, 5-layer 1-to-1 pairing & operational summary
│   ├── flanker.js                    # 12-trial mastery-gated Flanker engine
│   ├── forms.js                      # T0/T1 forms, ethics notice, K5b picker, waiting screen (cid + #s= backup), post-T1 cleanup
│   ├── dashboard.js                  # Lazy Variant B Dashboard + DOM/textContent XSS-safe rendering + Logout
│   ├── creator.js                    # Local Live Session Creator (?etap=kreator): /exec validator, health check, local SVG/PNG QR
│   ├── demo-ui.js                    # Demo-only UI & debriefing (never loaded in Live mode or Blind Runner)
│   └── methodology.js                # Built-in Methodology & Post-Mortem tab (Demo only, lazy-loaded)
├── data/demo-data.json               # Fully simulated demo dataset (K5b codes, no real participant data)
├── scripts/
│   ├── build-blind-runner.mjs        # Zero-dep deterministic builder -> dist/blind-runner/ (SHA-384 + spoiler self-audit)
│   └── generate_demo_data.R          # R script generating the simulated fixture (base R + jsonlite)
├── apps-script/Code.gs               # Hardened GAS backend (@OnlyCurrentDoc, START!B2 auto-hide, rate-limit, append-only)
├── tests/
│   ├── stats.test.mjs                # K5b, 5-layer 1-to-1 cascade, dedup, operational summary & fixture tests
│   ├── code_gs.test.mjs              # Real Code.gs execution in node:vm (auth, rate-limit, Formula Injection, 5000-row caps)
│   ├── routing.test.mjs              # #s=/?s= router, /exec validator & hash preservation tests
│   └── security.test.mjs             # Static CSP, SHA-384 vendor checks, XSS audit & full dist/blind-runner/ spoiler audit
└── docs/
    ├── przewodnik-prowadzacego.html  # Printable A4 2-page instructor guide source (ethics, BHP/allergens, B++ setup)
    ├── przewodnik-prowadzacego.pdf   # Ready-to-print 2-page A4 PDF guide
    ├── cloudflare-pages-setup.md     # One-time Cloudflare Pages deployment guide for Blind Runner
    └── szablon-arkusza-spec.md       # Master Google Sheet (/copy) template specification
```

---

## 6. Quick Start for Instructors & Local Development

### Local preview & unit tests
Because v2 uses native ES modules (`type="module"`), serve the folder over HTTP instead of opening `file://`:

```bash
# Run unit tests (Node.js >= 18, zero npm install required)
node --test

# Start local preview server
python -m http.server 8080
# Open http://localhost:8080/
```

### Deploying your own Live classroom study — Recommended Path (B++, ~5 minutes, no GitHub account needed)
1. [Make your own private copy of the master Google Sheet template (`/copy`)](https://docs.google.com/spreadsheets/d/14MLuono7_JqsfoJlmqEnSrPRY4soC9F5rvU93wH19dw/copy) (structure spec: [`docs/szablon-arkusza-spec.md`](./docs/szablon-arkusza-spec.md)) with pre-attached [`apps-script/Code.gs`](./apps-script/Code.gs) (`/** @OnlyCurrentDoc */`).
2. Enter a one-time session password (min. 8 characters) in `START!B2`.
3. Open **Extensions → Apps Script → Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone* — do **NOT** click Google Sheets' Share button!). Copy the `/exec` URL.
4. Open the [**Live Session Creator (`?etap=kreator`)**](https://michal-wijas.github.io/test-poznawczy/?etap=kreator), paste your `/exec` URL, click **Check connection** (`?action=health` verifies the backend and automatically hides `START!B2`), and generate local vector QR cards (T0 & T1) pointing to the neutral **Blind Runner** (`/uwaga/v2/?etap=t0#s=<SCRIPT_ID>`). Delete raw `t0`/`t1` rows immediately after class.

### Self-Hosting / Zero-Trust Option (Own GitHub Pages Fork or University Server)
If your institution prefers zero runtime dependency on a shared Blind Runner:
1. Build the standalone Blind Runner folder (`node scripts/build-blind-runner.mjs` → `dist/blind-runner/`) and deploy it on your own Cloudflare Pages / university web server (see [`docs/cloudflare-pages-setup.md`](./docs/cloudflare-pages-setup.md)), **or** fork this repository and enable **GitHub Pages** (`Settings → Pages → main / root`).
2. For a GitHub Pages fork, set `mode: 'live'` and paste your `/exec` URL into `apiUrl` in [`config.js`](./config.js).
3. Test one T0+T1 pair before class and delete raw `t0`/`t1` rows immediately after class.

---

## 7. Methodological Critique, Field Snags & Contact

Version v2 grew directly out of real classroom failure modes — concrete methodological critiques, unclear setup steps, and reports from null or logistically messy sessions are just as valuable as smooth runs.

- **Anonymous 20-second form (no login, no email required):** [Report a critique or snag →](https://forms.gle/u5rdB97vwg2FbgnL8)
- **Technical bugs & code issues:** [GitHub Issues](https://github.com/michal-wijas/test-poznawczy/issues)
- **Direct email:** available via the *"Kopiuj adres e-mail"* (*"Copy email address"*) button in the *Methodology* tab on the [live GitHub Pages Demo](https://michal-wijas.github.io/test-poznawczy/?etap=metodologia).

---

## 8. Authorship, Licenses & AI Assistance Disclosure

- **Author:** **Michał Wijas**
- **Dual License** (see [`LICENSE`](./LICENSE)):
  - Source code: **MIT License**
  - Documentation, methodology narratives, teaching guides, and simulated demo dataset: **CC BY 4.0**
  - Third-party runtime dependencies (vendored locally, SHA-384 verified, zero external CDNs): **Chart.js 4.4.3** (MIT License) and **Project Nayuki QR Code generator 1.8.0** (MIT License, Creator only).
- **AI Assistance Disclosure:** The teaching concept, methodological design, classroom deployment, field post-mortem analysis, and final verification are my own work. The implementation code (HTML/CSS/JS, Google Apps Script, R script, unit tests) and the initial draft of the documentation were largely created with AI coding tools (Google Antigravity / Gemini) under my supervision and specification. In line with Open Science standards, full responsibility for the project rests with the author (AI tools are not treated as co-authors).

Using this tool in your class? You can credit it on a slide as: Michał Wijas (2026), github.com/michal-wijas/test-poznawczy (citation metadata in [`CITATION.cff`](./CITATION.cff)).
