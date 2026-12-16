# Cognitive Expectancy & Eriksen Flanker Classroom Experiment (v2)

> **Language:** English | [Polski (`README.pl.md`)](./README.pl.md)
> **Live Interactive Demo (GitHub Pages):** https://michal-wijas.github.io/test-poznawczy/
> **Instructor Guide (2-page A4 PDF, Polish):** [docs/przewodnik-prowadzacego.pdf](./docs/przewodnik-prowadzacego.pdf)

[![Code License: MIT](https://img.shields.io/badge/Code_License-MIT-blue.svg)](./LICENSE)
[![Docs License: CC BY 4.0](https://img.shields.io/badge/Docs_License-CC_BY_4.0-lightgrey.svg)](./LICENSE)
[![Architecture: Zero-Build ES Modules](https://img.shields.io/badge/Architecture-Zero--Build_ES_Modules-0f172a.svg)](#architecture)

An open, zero-build classroom research tool built for cognitive psychology, research methodology, and UX/EdTech teaching. Participants complete a mobile-friendly pre/post subjective arousal check and an **Eriksen Flanker selective-attention task** on their own smartphones while the instructor projects a **progressive-reveal live dashboard** demonstrating the dissociation between subjective expectancy (placebo) and objective attentional control.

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
| Data backend | Local synthetic fixture (`data/demo-data.json`) + `localStorage` overlay | Google Apps Script Web App (`apps-script/Code.gs`) |
| Landing screen (`/`) | **Fork screen:** Participant path (no spoiler) vs. Researcher path | Neutral student menu (`liveMenuStages: ['t0', 't1']`), zero spoilers |
| Methodology tab & demo banner | Visible (`?etap=metodologia`) + 2-page PDF download | **Disabled & removed from DOM** (`?etap=metodologia` blocked) |
| Word *"placebo"* / Debriefing | Shown only in Researcher path or **after** T1 submission | **Absent** from student views and `<title>` |
| Flanker shortcuts | 15 s quick preview / 45 s full; optional skip-practice in researcher view | Strictly 12 practice trials with mastery gate + 45 s main test |
| Live Dashboard (`?etap=wyniki`) | Unlocked with synthetic data + visitor's own appended result | Protected by `ADMIN_KEY` (`sessionStorage` + `?key=` query param) |

If `mode: 'live'` is set with an empty `apiUrl`, the application renders a configuration error rather than falling back to Demo mode, guaranteeing no accidental spoiler leak in class.

---

## 2. Methodological Notes & Citations

- **Flanker Paradigm:** Adapted from **Eriksen, B. A., & Eriksen, C. W. (1974).** *Effects of noise letters upon the identification of a target letter in a nonsearch task.* Perception & Psychophysics, 16(1), 143–149. DOI: [10.3758/BF03203267](https://doi.org/10.3758/BF03203267).
  - Net score: `flanker_net = flanker_correct - (flanker_wrong + flanker_timeouts)` (`+1` correct, `-1` wrong key or timeout `> 1500 ms`).
  - Practice **mastery gate**: 12 balanced trials (6 congruent, 6 incongruent), requiring **≥ 9/12 (75%) overall AND ≥ 4/6 incongruent** within up to 3 attempts. `practice_passed` is stored as an **informational flag** (no classroom deadlock if a student uses all 3 attempts); hard analytical filtering on Dashboard Card 3 relies strictly on `flanker_acc_pct >= 60`, `flanker_answered >= 15` (actual responses excluding timeouts), and finite `flanker_med_rt_ms >= 180`.
- **Ad-Hoc Didactic Scales Disclaimer:** The 1–10 items (energy, focus, sleepiness, perceived task performance, perceived coffee effect) are **unvalidated single-item *ad hoc* didactic scales** designed for classroom demonstration, not standardized psychometric instruments. Composite arousal is computed as `(energy + focus + (11 - sleepiness)) / 3`.
- **Anonymous Longitudinal Linking (SGIC):** Uses a 5-character Self-Generated Identification Code (2 first letters of mother's first name — or any 2 stable letters chosen by the participant — + birth day `01–31` *without* month + last digit of phone number, e.g., `AN057`), paired with a mandatory **"Confirm code"** field and automatic Polish diacritic normalization (`Ł/ł → L`, NFD ASCII uppercase). Informed by longitudinal SGIC methodology (e.g., Yurek et al., 2008; Schnell et al., 2010; Audette et al., 2020).

---

## 3. Ethics, Privacy & Reproducible Synthetic Data

- **Zero Real Participant Data Published:** This repository and its Git history contain **no raw, pseudonymized, or aggregated psychological group results** from the real classroom session (`N = 17`). Given the small class size (re-identification risk), didactic placebo design, and absence of consent for public data sharing, real responses were archived privately offline and the original Apps Script deployment was archived.
- **Reproducible R Generator (`scripts/generate_demo_data.R`):** Generates [`data/demo-data.json`](./data/demo-data.json) deterministically (`set.seed(20261209)`, base R + `jsonlite`) with:
  - 48 paired observations across 3 groups showing clear placebo dissociation (elevated subjective arousal & self-rated performance in *Kawa* vs. *Woda* / *Bez napoju* alongside comparable objective Flanker performance, right-skewed median RTs `380–520 ms`, and `flanker_effect_ms` `~30–60 ms`),
  - 6 intentional Flanker edge cases covering every branch of `isValidFlankerRow()` (48% 2-AFC flanker-following error, timeout trap `answered = 12 < 15` with `total = 16` & `acc = 63%`, spam `RT = 145 ms`, empty `0`-response run, extreme `-40 / 10%` outlier, and an exact boundary pass at `60% / 15 answered / 180 ms`),
  - 2 unpaired diagnostic rows and 1 next-day entry (`2026-12-10`) demonstrating session isolation (`session_id`).

To regenerate the fixture locally:
```bash
Rscript scripts/generate_demo_data.R
```

---

## 4. Field Post-Mortem (v1 Classroom Deployment → v2 Redesign)

Operational and data-quality metrics observed during the live classroom deployment (`v1.0-field-study`, `N = 17` — no real psychological group results disclosed):

1. **100% write reliability (~100 s on campus Wi-Fi, 0 duplicates):** Preceded by a 20-request concurrent browser load test (`20/20` success, `2.7–21.2 s`) after adding randomized retry jitter (`1200 + Math.random() * 1800 ms`) and fixing a cascading `MAX_RT_MS` timer bug (`respTimer` + `trialSeq` + `if (e.repeat) return`).
2. **Mobile screen-lock UX (iOS Safari / Android Chrome):** Deliberately rejected `fetch(..., { keepalive: true })` due to cross-origin `302` redirect fragility on Google Apps Script in Safari/WebKit. Implemented a behavioral guard instead: animated CSS spinner, 5 s high-traffic reassurance message, `beforeunload` attached strictly during `postWithRetry` (cleaned in `finally`), and showing the participant's personal Flanker metrics only after confirmed save.
3. **In-app WebView `localStorage` fragmentation:** Most students opened T0/T1 QR links inside Messenger/Teams WebViews, splitting `client_id`. v2 adds WebView detection with a Safari/Chrome prompt, 5-char SGIC + confirmation field, and a Dashboard pairing diagnostics strip (`T0 | T1 | Sparowane | Niesparowane`).
4. **~1/3 Flanker quality rejections with normal RTs:** Indicated instruction misunderstanding (clicking flanking arrows instead of the middle arrow). v2 replaces the 8-trial practice with a **12-trial balanced mastery gate** (`≥ 9/12` overall & `≥ 4/6` incongruent, max 3 attempts) and displays per-group exclusion counts right on Card 3.
5. **Extended T0→T1 gap & late post-class submission:** v2 tracks median `elapsed_min` (soft warning `> 30 min`), isolates sessions by `session_id` (`YYYY-MM-DD`), adds an idempotent `(session_id, client_id)` upsert inside `LockService`, and provides a Dashboard kill-switch (`PropertiesService`).

---

## 5. Architecture

```text
test-poznawczy/
├── index.html                        # Thin entry point + Chart.js 4.4.3 (MIT, SHA-384 SRI)
├── config.js                         # Single config file for instructors (Demo/Live, Flanker, groups)
├── styles.css                        # Mobile-first forms + 16:9 Dashboard + Methodology styles
├── js/
│   ├── app.js                        # Router, Live/Demo strict isolation, Demo Fork screen
│   ├── storage.js                    # Unified DemoStorage / LiveStorage contract + postWithRetry
│   ├── stats.js                      # Pure measurement & statistical logic (zero DOM)
│   ├── flanker.js                    # 12-trial mastery-gated Flanker engine
│   ├── forms.js                      # T0/T1 forms, SGIC + confirm, WebView banner, Demo debriefing
│   ├── dashboard.js                  # Variant B progressive-reveal Dashboard + kill-switch
│   └── methodology.js                # Built-in Methodology & Post-Mortem tab (Demo only)
├── data/demo-data.json               # Deterministic synthetic dataset generated by R
├── scripts/generate_demo_data.R      # Reproducible R script (base R + jsonlite)
├── apps-script/Code.gs               # Reference Google Apps Script backend (idempotent LockService)
├── tests/stats.test.mjs              # Native Node unit test suite (zero npm dependencies)
└── docs/
    ├── przewodnik-prowadzacego.html  # Printable A4 2-page instructor guide source
    └── przewodnik-prowadzacego.pdf   # Ready-to-print 2-page A4 PDF guide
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

### Deploying your own Live classroom study (5 minutes)
1. Fork this repository and enable **GitHub Pages** (`Settings → Pages → main / root`).
2. Create a blank Google Sheet → **Extensions → Apps Script** → paste [`apps-script/Code.gs`](./apps-script/Code.gs).
3. In **Project Settings → Script Properties**, add `ADMIN_KEY = <your-secret-password>`.
4. **Deploy → New deployment → Web app** (*Execute as: Me*, *Who has access: Anyone*).
   - *Note:* Google will display *"Google hasn't verified this app"* — click **Advanced → Go to [Project] (unsafe) → Allow** (see page 2 of the [Instructor Guide PDF](./docs/przewodnik-prowadzacego.pdf) for full Polish/English steps and Google Workspace notes).
5. In [`config.js`](./config.js), set `mode: 'live'` and paste the `/exec` URL into `apiUrl`. Test one T0+T1 pair on a blank Sheet before class, verify the Dashboard kill-switch, and clear the test row.

---

## 7. Authorship, Licenses & AI Assistance Disclosure

- **Author:** **Michał Wijas** (sole human author; AI tools are not co-authors).
- **Dual License** (see [`LICENSE`](./LICENSE)):
  - Source code: **MIT License**
  - Documentation, methodology narratives, teaching guides, and synthetic demo fixture: **CC BY 4.0**
  - Third-party runtime dependency: **Chart.js 4.4.3** (MIT License, pinned with SHA-384 SRI).
- **AI Assistance Disclosure:** An AI coding assistant (Google Antigravity / Gemini) was used to assist with v2 modular refactoring, JavaScript/CSS/Apps Script implementation, R synthetic data script authoring, unit test drafting, and documentation editing. All experimental design decisions, classroom field deployment, empirical validation, security auditing, and final verification were directed and approved by the human author, who takes full responsibility for the work.
