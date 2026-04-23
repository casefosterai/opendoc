# Setup — step by step

> This guide assumes you've never run a Next.js project before.
> Walks through every command and explains what's happening.

---

## What you're about to do

1. Install the tools the project needs
2. Run it locally in your browser
3. (Optional) Generate real peer-score data
4. Deploy to the internet as `opendoc.casefoster.ai`
5. Add it to the casefoster.ai gallery and create its subpath

---

## Step 1 — Open the project in VS Code

Unzip the project folder and drag it into VS Code. Open the integrated terminal: **View → Terminal** (or `` Ctrl+` ``). All commands below go in this terminal.

Check you're in the right folder:

```bash
pwd
```

Should print the full path ending in `opendoc`.

---

## Step 2 — Install Node.js (if you don't have it)

Check first:

```bash
node -v
```

If you see `v20` or higher, skip to step 3. Otherwise install the LTS version from https://nodejs.org, then re-open the terminal and run `node -v` again.

---

## Step 3 — Install dependencies

```bash
npm install
```

Downloads Next.js, React, TypeScript, Tailwind, and friends into a `node_modules` folder. Takes ~30 seconds. Some deprecation warnings are normal.

---

## Step 4 — Run the dev server

```bash
npm run dev
```

You'll see:

```
▲ Next.js 14.2.15
- Local:        http://localhost:3000
✓ Ready in 1.2s
```

Open http://localhost:3000 in your browser. You'll see the OpenDoc landing page — dark background, small Rx logomark at the top, search input center, casefoster.ai badge in the bottom-right corner.

To stop the dev server later, press `Ctrl+C` in the terminal.

---

## Step 5 — Test end-to-end

In the search box, type `griffith` and select `TX` from the state dropdown. You should see autocomplete results appear in ~300ms. Click **Donald Griffith** — he's a urologist in Houston with real royalty payments on record.

You'll see the "Pulling the paper trail…" loading screen, then the profile page with the big dollar amount at the top.

If you see an error, check the terminal — Next.js prints real error messages there.

---

## Step 6 (optional, before going live) — Real peer-score data

The `data/peer-stats.json` file that ships with the project is a placeholder. The app works fine, but every doctor gets scored against a single nationwide distribution instead of their specialty+state peers.

To fix this, run the Python script:

```bash
# Check Python is installed
python3 --version   # should be 3.9+

# Install Python dependencies (macOS)
pip3 install pandas requests numpy --break-system-packages

# Run the script
cd scripts
python3 build-peer-stats.py
```

What you'll see:

```
→ Fetching CMS dataset index…
✓ Latest dataset: 2024 General Payment Data
→ Downloading CSV to raw-data/general-payments-2024.csv…
  0.50 GB / 7.80 GB (6.4%)
  ...
→ Reading raw-data/general-payments-2024.csv…
  chunk 10 · 478,930 doctors so far
  ...
✓ Aggregated 1,123,204 unique doctors
✓ Wrote data/peer-stats.json (14.2 MB)
```

Takes 20–40 minutes total (mostly the download). Re-run each June when CMS publishes new data.

---

## Step 7 — Deploy to Vercel

### Push to GitHub

If the repo isn't on GitHub yet:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/opendoc.git
git push -u origin main
```

### Deploy on Vercel

1. Go to https://vercel.com, sign in with GitHub
2. Click **Add New → Project**, pick the `opendoc` repo
3. Accept defaults, click **Deploy**
4. Wait ~2 minutes. You'll get a URL like `opendoc-xyz.vercel.app`

### Add the subdomain

1. In Vercel → **Settings → Domains**
2. Type `opendoc.casefoster.ai` and click **Add**
3. Vercel shows a CNAME record — copy the value (usually `cname.vercel-dns.com`)
4. Log into Namecheap (or wherever casefoster.ai's DNS lives)
5. Add a DNS record:
   - **Type:** CNAME
   - **Host:** `opendoc`
   - **Value:** what Vercel gave you
   - **TTL:** Automatic
6. Save. Wait 1–15 minutes for DNS to propagate.
7. Visit https://opendoc.casefoster.ai.

### Set the env var

Back in Vercel → **Settings → Environment Variables**:

- **Name:** `NEXT_PUBLIC_SITE_URL`
- **Value:** `https://opendoc.casefoster.ai`
- **Environments:** check all three

Then **Deployments** → latest → **Redeploy**.

---

## Step 8 — Link from casefoster.ai

Two things to add on the main casefoster.ai project:

1. **A gallery tile** pointing to `casefoster.ai/opendoc` (the subpath, not the subdomain — users land on the marketing description first)
2. **The subpath page** at `casefoster.ai/opendoc` with:
   - A description of what OpenDoc does
   - A launch button → `https://opendoc.casefoster.ai`

---

## The shared casefoster.ai badge

`components/CasefosterBadge.tsx` is the fixed bottom-right pill that appears on every page. It's identical across all casefoster.ai subdomain apps — copy this file verbatim into every new app.

Usage in `app/layout.tsx`:

```tsx
import CasefosterBadge from "@/components/CasefosterBadge";

// ...in the body:
<CasefosterBadge slug="opendoc" />
```

The `slug` prop is the name of the app's subpath on the main site. Tapping the badge opens `casefoster.ai/{slug}` in a new tab.

---

## Troubleshooting

**`npm install` hangs.** Kill with Ctrl+C, `rm -rf node_modules package-lock.json`, try again.

**Port 3000 in use.** Next.js auto-picks 3001. Check the terminal for the real URL.

**Doctor search returns nothing.** NPI Registry needs ≥2 characters. For very common names, add a state filter.

**Score says "Unrated" for every doctor.** Your `data/peer-stats.json` is still the placeholder. Run `scripts/build-peer-stats.py` to generate the real one.

**OG image shows blank.** Usually a transient CMS timeout during build. Hit the doctor page once in your browser to warm the cache, then the OG image generates correctly.
