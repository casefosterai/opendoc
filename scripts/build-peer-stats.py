#!/usr/bin/env python3
"""
build-peer-stats.py
====================
Download the latest CMS Open Payments General Payments CSV,
aggregate it by (specialty, state) buckets, and emit data/peer-stats.json
containing the percentile distribution for every bucket.

Run this ONCE whenever CMS publishes new data (June each year, refreshed in January).

USAGE:
    cd scripts
    pip install pandas requests --break-system-packages
    python3 build-peer-stats.py

WHAT IT DOES:
    1. Fetches the CMS dataset index, finds the latest "General Payment Data" CSV URL
    2. Streams the ~8GB CSV to disk under scripts/raw-data/
    3. Reads it with pandas in chunks (full file won't fit in memory)
    4. Aggregates total_amount_of_payment_usdollars per (NPI, specialty, state)
    5. For each (specialty, state) bucket, computes percentile breakpoints 0-100
    6. Writes data/peer-stats.json

WHY A SEPARATE SCRIPT:
    This is heavy one-time work (takes 20-40 min). The Next.js app just reads the
    JSON output. You run this on your laptop; the app uses whatever it produces.
"""

import json
import os
import sys
from collections import defaultdict
from pathlib import Path

try:
    import requests
    import pandas as pd
    import numpy as np
except ImportError:
    print("Missing dependencies. Run:")
    print("    pip install pandas requests numpy --break-system-packages")
    sys.exit(1)

SCRIPT_DIR = Path(__file__).parent
RAW_DIR = SCRIPT_DIR / "raw-data"
OUTPUT_PATH = SCRIPT_DIR.parent / "data" / "peer-stats.json"

CMS_DATASET_INDEX = (
    "https://openpaymentsdata.cms.gov/api/1/metastore/schemas/dataset/items"
    "?show-reference-ids=true"
)


def short_specialty(raw: str) -> str:
    """Extract the last segment of a pipe-separated specialty string."""
    if not raw or not isinstance(raw, str):
        return "Unknown"
    parts = [p.strip() for p in raw.split("|") if p.strip()]
    return parts[-1] if parts else "Unknown"


def find_latest_csv_url() -> tuple[str, str]:
    """
    Query CMS dataset index, find the latest General Payment dataset,
    and return (program_year, csv_download_url).
    """
    print("→ Fetching CMS dataset index…")
    res = requests.get(CMS_DATASET_INDEX, timeout=60)
    res.raise_for_status()
    datasets = res.json()

    general = []
    for d in datasets:
        title = d.get("title", "")
        if title.endswith("General Payment Data") and title[:4].isdigit():
            year = int(title[:4])
            general.append((year, d))

    if not general:
        raise RuntimeError("No General Payment Data datasets found")

    general.sort(key=lambda x: x[0], reverse=True)
    year, latest = general[0]

    # Each dataset has a `distribution` list with CSV/JSON download URLs.
    # DKAN's API nests the actual content under a `data` key, so we
    # look inside `dist["data"]` for format, mediaType, and downloadURL.
    distributions = latest.get("distribution", [])
    csv_url = None
    for dist in distributions:
        inner = dist.get("data") or dist
        fmt = (inner.get("format") or "").lower()
        media = (inner.get("mediaType") or "").lower()
        url = inner.get("downloadURL")
        is_csv = fmt == "csv" or media == "text/csv" or (url and url.lower().endswith(".csv"))
        if is_csv and url:
            csv_url = url
            break

    if not csv_url:
        raise RuntimeError(f"No CSV distribution found for {year} dataset")

    print(f"✓ Latest dataset: {year} General Payment Data")
    print(f"  URL: {csv_url}")
    return str(year), csv_url


def download_csv(url: str, dest: Path):
    """Stream-download a large CSV with progress reporting."""
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        print(f"✓ CSV already downloaded at {dest} — delete to re-fetch")
        return
    print(f"→ Downloading CSV to {dest}…")
    with requests.get(url, stream=True, timeout=300) as res:
        res.raise_for_status()
        total = int(res.headers.get("content-length", 0))
        done = 0
        chunk_mb = 0
        with open(dest, "wb") as f:
            for chunk in res.iter_content(chunk_size=8 * 1024 * 1024):  # 8MB chunks
                f.write(chunk)
                done += len(chunk)
                chunk_mb += 1
                if chunk_mb % 10 == 0:
                    pct = (done / total * 100) if total else 0
                    print(f"  {done / 1e9:.2f} GB / {total / 1e9:.2f} GB ({pct:.1f}%)")
    print(f"✓ Download complete: {dest}")


def aggregate(csv_path: Path) -> dict:
    """
    Read the CSV in chunks. Per row:
      - Extract NPI, specialty, state, payment amount
      - Accumulate total payment $ per (NPI, specialty, state) tuple
    Then compute percentile breakpoints for each (specialty, state) bucket.
    """
    print(f"→ Reading {csv_path}…")

    # Only the columns we need — massively speeds up the read
    usecols = [
        "Covered_Recipient_NPI",
        "Covered_Recipient_Specialty_1",
        "Recipient_State",
        "Total_Amount_of_Payment_USDollars",
    ]

    # NPI → aggregated total
    npi_totals: dict[str, dict] = {}
    chunk_num = 0

    for chunk in pd.read_csv(
        csv_path,
        usecols=usecols,
        dtype=str,
        chunksize=500_000,
        low_memory=False,
    ):
        chunk_num += 1
        chunk = chunk.dropna(subset=["Covered_Recipient_NPI"])
        chunk["amount"] = pd.to_numeric(
            chunk["Total_Amount_of_Payment_USDollars"], errors="coerce"
        ).fillna(0)

        for row in chunk.itertuples(index=False):
            npi = row.Covered_Recipient_NPI
            if not npi:
                continue
            if npi not in npi_totals:
                npi_totals[npi] = {
                    "specialty": short_specialty(row.Covered_Recipient_Specialty_1),
                    "state": row.Recipient_State or "UNK",
                    "total": 0.0,
                }
            npi_totals[npi]["total"] += row.amount

        if chunk_num % 5 == 0:
            print(f"  chunk {chunk_num} · {len(npi_totals):,} doctors so far")

    print(f"✓ Aggregated {len(npi_totals):,} unique doctors")

    # Bucket by (specialty, state)
    buckets: dict[str, list[float]] = defaultdict(list)
    all_totals: list[float] = []
    for data in npi_totals.values():
        key = f"{data['specialty']}|{data['state']}"
        buckets[key].append(data["total"])
        all_totals.append(data["total"])
        # Also by specialty alone
        buckets[f"{data['specialty']}|ALL"].append(data["total"])
        # And by state alone
        buckets[f"ALL|{data['state']}"].append(data["total"])

    buckets["ALL|ALL"] = all_totals

    # Build output — only keep buckets with at least 20 doctors (statistical floor)
    output: dict = {}
    for key, totals in buckets.items():
        if len(totals) < 20:
            continue
        arr = np.array(totals, dtype=float)
        percentiles = np.percentile(arr, np.arange(0, 101)).tolist()
        specialty, state = key.split("|", 1)
        output[key] = {
            "specialty": specialty,
            "state": state,
            "count": len(totals),
            "medianTotal": float(np.median(arr)),
            "p75Total": float(np.percentile(arr, 75)),
            "p90Total": float(np.percentile(arr, 90)),
            "percentiles": [round(p, 2) for p in percentiles],
        }

    return output


def main():
    try:
        year, csv_url = find_latest_csv_url()
    except Exception as e:
        print(f"✗ Could not locate CMS dataset: {e}")
        sys.exit(1)

    csv_path = RAW_DIR / f"general-payments-{year}.csv"
    download_csv(csv_url, csv_path)

    stats = aggregate(csv_path)
    print(f"✓ {len(stats):,} peer buckets produced")

    # Add metadata
    output = {
        "_meta": {
            "generatedAt": pd.Timestamp.now().isoformat(),
            "programYear": year,
            "source": "CMS Open Payments General Payment Data",
            "bucketCount": len(stats),
        },
        **stats,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_PATH, "w") as f:
        json.dump(output, f, separators=(",", ":"))
    size_mb = OUTPUT_PATH.stat().st_size / 1e6
    print(f"✓ Wrote {OUTPUT_PATH} ({size_mb:.1f} MB)")


if __name__ == "__main__":
    main()
