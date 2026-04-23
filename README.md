# OpenDoc

> Look up any U.S. doctor's pharma payments.

A mobile-first web app that lives at `opendoc.casefoster.ai`. Marketing copy for this app lives on the casefoster.ai subpath (`casefoster.ai/opendoc`) — **this repo is just the app itself**.

---

## Architecture note: the casefoster.ai subdomain pattern

Each casefoster.ai project app follows the same architecture:

- `casefoster.ai` — main site with a gallery of projects
- `casefoster.ai/{app-slug}` — marketing subpath with a project description and launch button (lives in the casefoster.ai repo)
- `{app-slug}.casefoster.ai` — the actual app, standalone repo, mobile-first, its own distinct style

**Every subdomain app includes** a fixed `CasefosterBadge` in the bottom-right corner so direct visitors can find their way back to the brand. The component is in `components/CasefosterBadge.tsx` — **copy this file verbatim** into every new subdomain app. Pass the app's slug as a prop so the badge links back to the matching subpath on the main site.

---

## Stack

- **Next.js 14** (App Router, Edge runtime)
- **TypeScript + Tailwind**
- **No database** — live calls to public CMS and NPPES APIs
- **Static peer-stats JSON** shipped with the app, regenerated annually from the CMS CSV

---

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:3000. Try searching `griffith` with state `TX` — Dr. Donald Griffith (NPI 1821102930) is a urologist with real royalty payments on record.

Full step-by-step walkthrough for beginners is in `SETUP.md`.

---

## Project structure

```
opendoc/
├── app/
│   ├── api/search-doctors/          # NPI autocomplete endpoint
│   ├── doctor/[npi]/
│   │   ├── page.tsx                 # Profile page
│   │   ├── loading.tsx              # "Pulling the paper trail…" animation
│   │   ├── not-found.tsx            # 404
│   │   └── opengraph-image.tsx      # Dynamic share card
│   ├── layout.tsx                   # Root layout (dark bg, mounts CasefosterBadge)
│   ├── page.tsx                     # Landing page (just the search input)
│   ├── globals.css                  # Fonts + dark palette
│   ├── manifest.ts                  # PWA manifest
│   └── sitemap.ts                   # SEO sitemap
├── components/
│   ├── CasefosterBadge.tsx          # ⭐ Shared across all casefoster.ai subdomain apps
│   ├── DoctorSearchInput.tsx        # Autocomplete search (hero + compact variants)
│   ├── ProfileTopBar.tsx            # Sticky back + compact search
│   ├── ProfileHero.tsx              # Doctor identity + huge dollar amount above fold
│   ├── ProfileDetails.tsx           # Tables: companies, products, payment natures
│   └── ScoreDisplay.tsx             # Independence score ring
├── lib/
│   ├── cms.ts                       # All CMS + NPI Registry API calls
│   ├── aggregate.ts                 # Payment rows → report card summary
│   ├── score.ts                     # Independence Score calculation
│   └── format.ts                    # Dollar/name formatters
├── data/
│   └── peer-stats.json              # Peer-percentile reference data
├── scripts/
│   └── build-peer-stats.py          # Regenerate peer stats from CMS CSV
└── public/                          # Icons, robots.txt, llms.txt
```

---

## Design system

Dark utility aesthetic, mobile-first. The dollar amount is the hero — everything else is subordinate.

- **Background:** `#0A0A0B` (near-black)
- **Surface:** `#141416` (elevated cards/tables)
- **Text:** `#F4F4F5` primary, `#9A9AA3` muted, `#636370` dim
- **Alert accent:** `#FF4D4D` — used **only** for dollar figures and payment flags
- **Score colors:** green `#4ADE80` (good), amber `#FBBF24` (moderate), red `#FF4D4D` (concerning)
- **Fonts:** Inter for UI and text, JetBrains Mono for numbers

---

## The peer stats file — important before launch

`data/peer-stats.json` is the reference data that powers the Independence Score. The version checked in is a **placeholder** — every doctor is scored against a single nationwide distribution.

To get real per-specialty, per-state scoring:

```bash
cd scripts
pip install pandas requests numpy --break-system-packages
python3 build-peer-stats.py
```

This downloads the ~8 GB CMS CSV, aggregates per-doctor totals, computes percentile breakpoints for every (specialty, state) bucket with 20+ doctors, and writes the result to `data/peer-stats.json`. Runs 20–40 minutes. Re-run each June when CMS publishes new data.

---

## Deployment

Deploy target: `opendoc.casefoster.ai`.

1. Push to GitHub (new repo)
2. Import into Vercel — accept defaults
3. Add custom domain `opendoc.casefoster.ai` in **Settings → Domains**
4. Add the CNAME record Vercel gives you to casefoster.ai's DNS
5. Set env var `NEXT_PUBLIC_SITE_URL=https://opendoc.casefoster.ai` in Vercel
6. Add OpenDoc to the casefoster.ai gallery page and create the subpath at `casefoster.ai/opendoc`

---

## Score calculation

0–100 composite. Higher = more independent from industry money.

| Weight | Component | What it measures |
| ------ | --------- | ---------------- |
| 50% | Volume vs peers | Total $ percentile among peers in same specialty+state |
| 25% | Payment nature | Weighted — consulting/speaking penalized heavily, meals lightly |
| 15% | Concentration | Herfindahl index — single-sponsor relationships are riskier |
| 10% | Disciplinary (reserved) | Full credit in v1. Future: OIG exclusion list integration |

**Bands:** 85–100 *Highly Independent*, 70–84 *Mostly Independent*, 50–69 *Notable Industry Ties*, 0–49 *Heavy Industry Ties*, no data *Unrated*.

Doctors with **zero payments** get 100 (the absence of payments is itself the signal). Doctors with **no record at all** get Unrated — never score 100 by default.

---

## Known v1 limitations

- No Medicare Part D prescribing data (planned for v2, requires self-hosted DB)
- No OIG exclusion list integration yet (10% of score reserved for it)
- Individual physicians only — teaching hospitals, PAs, NPs excluded from v1
- U.S. only

---

## License

MIT. Underlying data is U.S. public domain (federal government work).
