#!/usr/bin/env python3
"""
build-database.py — Disk-friendly version
==========================================
Designed for laptops with limited free disk space (<10 GB).

The previous version used a SQLite staging table to hold all 15M raw payment
rows before aggregating, which required ~5 GB of working disk during the
build. This version streams the CSV row-by-row and aggregates DIRECTLY into
the production tables using UPSERT operations.

Tradeoff: slower (~25-35 min vs 15-20 min), but peak disk usage is just the
size of the final database (~1 GB) instead of 5+ GB. Peak memory is also
much lower because we don't hold per-doctor dictionaries in Python.

Pre-aggregation rules:
- doctors: one row per NPI, rolling totals updated as we go
- doctor_company: one row per (npi, company), totals + count
- doctor_product: one row per (npi, product_name), totals + count + type
- doctor_nature: one row per (npi, nature), totals + count
- Top-50 caps for company and product are applied AFTER ingestion via DELETE

USAGE:
    cd scripts
    caffeinate -i python3 build-database.py
"""

import csv
import os
import sqlite3
import sys
import time
from pathlib import Path

SCRIPT_DIR = Path(__file__).parent
CSV_PATH = SCRIPT_DIR / "raw-data" / "general-payments-2024.csv"
OUTPUT_PATH = SCRIPT_DIR.parent / "data" / "opendoc.db"

WANTED_COLS = [
    "Covered_Recipient_NPI",
    "Covered_Recipient_First_Name",
    "Covered_Recipient_Last_Name",
    "Covered_Recipient_Specialty_1",
    "Recipient_City",
    "Recipient_State",
    "Applicable_Manufacturer_or_Applicable_GPO_Making_Payment_Name",
    "Total_Amount_of_Payment_USDollars",
    "Nature_of_Payment_or_Transfer_of_Value",
    "Name_of_Drug_or_Biological_or_Device_or_Medical_Supply_1",
    "Indicate_Drug_or_Biological_or_Device_or_Medical_Supply_1",
    "Program_Year",
]


def short_specialty(raw: str) -> str:
    if not raw:
        return "Unknown"
    parts = [p.strip() for p in raw.split("|") if p.strip()]
    return parts[-1] if parts else "Unknown"


def ensure_csv():
    if not CSV_PATH.exists():
        print(f"✗ CSV not found at {CSV_PATH}")
        sys.exit(1)
    size_gb = CSV_PATH.stat().st_size / 1e9
    print(f"✓ Found CSV: {CSV_PATH} ({size_gb:.2f} GB)")


def init_db() -> sqlite3.Connection:
    if OUTPUT_PATH.exists():
        OUTPUT_PATH.unlink()
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(str(OUTPUT_PATH))
    c = conn.cursor()

    # Performance pragmas — synchronous=OFF is fine because if the script
    # crashes mid-build, we just delete the partial DB and rerun.
    c.executescript("""
        PRAGMA journal_mode = MEMORY;
        PRAGMA synchronous = OFF;
        PRAGMA cache_size = -100000;
        PRAGMA temp_store = MEMORY;
        PRAGMA locking_mode = EXCLUSIVE;

        CREATE TABLE doctors (
            npi TEXT PRIMARY KEY,
            first_name TEXT,
            last_name TEXT,
            specialty_full TEXT,
            specialty_short TEXT,
            city TEXT,
            state TEXT,
            program_year TEXT,
            total_payments REAL NOT NULL DEFAULT 0,
            payment_count INTEGER NOT NULL DEFAULT 0,
            unique_companies INTEGER NOT NULL DEFAULT 0,
            largest_single_payment REAL NOT NULL DEFAULT 0
        );

        CREATE TABLE doctor_company (
            npi TEXT NOT NULL,
            company TEXT NOT NULL,
            total REAL NOT NULL DEFAULT 0,
            count INTEGER NOT NULL DEFAULT 0,
            top_products TEXT,
            PRIMARY KEY (npi, company)
        );

        CREATE TABLE doctor_product (
            npi TEXT NOT NULL,
            product_name TEXT NOT NULL,
            product_type TEXT,
            company TEXT,
            total REAL NOT NULL DEFAULT 0,
            count INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (npi, product_name)
        );

        CREATE TABLE doctor_nature (
            npi TEXT NOT NULL,
            nature TEXT NOT NULL,
            total REAL NOT NULL DEFAULT 0,
            count INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (npi, nature)
        );

        -- Track which company a doctor's product list came from for the top_products field.
        -- Held as a temporary table during ingestion; dropped at end.
        CREATE TABLE _company_product_counts (
            npi TEXT NOT NULL,
            company TEXT NOT NULL,
            product_name TEXT NOT NULL,
            count INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (npi, company, product_name)
        );
    """)
    conn.commit()
    return conn


def stream_aggregate(conn: sqlite3.Connection):
    """
    Single pass through the CSV. For each row, upsert into all four
    production tables. Commits in batches to keep transactions short.
    """
    print("\n→ Streaming CSV and aggregating in place…")
    start = time.time()

    c = conn.cursor()
    BATCH_COMMIT_EVERY = 100_000  # commit transaction every N rows

    # Prepared upsert statements
    UPSERT_DOCTOR = """
        INSERT INTO doctors (npi, first_name, last_name, specialty_full, city, state, program_year,
                             total_payments, payment_count, unique_companies, largest_single_payment)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
        ON CONFLICT(npi) DO UPDATE SET
            total_payments = total_payments + excluded.total_payments,
            payment_count = payment_count + 1,
            largest_single_payment = MAX(largest_single_payment, excluded.largest_single_payment)
    """

    UPSERT_COMPANY = """
        INSERT INTO doctor_company (npi, company, total, count)
        VALUES (?, ?, ?, 1)
        ON CONFLICT(npi, company) DO UPDATE SET
            total = total + excluded.total,
            count = count + 1
    """

    UPSERT_PRODUCT = """
        INSERT INTO doctor_product (npi, product_name, product_type, company, total, count)
        VALUES (?, ?, ?, ?, ?, 1)
        ON CONFLICT(npi, product_name) DO UPDATE SET
            total = total + excluded.total,
            count = count + 1
    """

    UPSERT_NATURE = """
        INSERT INTO doctor_nature (npi, nature, total, count)
        VALUES (?, ?, ?, 1)
        ON CONFLICT(npi, nature) DO UPDATE SET
            total = total + excluded.total,
            count = count + 1
    """

    UPSERT_COMPANY_PRODUCT_COUNT = """
        INSERT INTO _company_product_counts (npi, company, product_name, count)
        VALUES (?, ?, ?, 1)
        ON CONFLICT(npi, company, product_name) DO UPDATE SET
            count = count + 1
    """

    total_rows = 0
    last_print = 0
    c.execute("BEGIN")

    with open(CSV_PATH, "r", encoding="utf-8", errors="replace") as f:
        reader = csv.reader(f)
        header = next(reader)
        try:
            idx = {col: header.index(col) for col in WANTED_COLS}
        except ValueError as e:
            print(f"✗ Column not found in CSV header: {e}")
            sys.exit(1)

        for row in reader:
            if len(row) < len(header):
                continue
            npi = row[idx["Covered_Recipient_NPI"]]
            if not npi:
                continue
            try:
                amount = float(row[idx["Total_Amount_of_Payment_USDollars"]] or 0)
            except ValueError:
                amount = 0.0

            specialty_full = row[idx["Covered_Recipient_Specialty_1"]] or ""
            company = row[idx["Applicable_Manufacturer_or_Applicable_GPO_Making_Payment_Name"]] or "Unknown"
            nature = row[idx["Nature_of_Payment_or_Transfer_of_Value"]] or "Other"
            product_name = row[idx["Name_of_Drug_or_Biological_or_Device_or_Medical_Supply_1"]] or ""
            product_type = row[idx["Indicate_Drug_or_Biological_or_Device_or_Medical_Supply_1"]] or ""

            c.execute(UPSERT_DOCTOR, (
                npi,
                row[idx["Covered_Recipient_First_Name"]],
                row[idx["Covered_Recipient_Last_Name"]],
                specialty_full,
                row[idx["Recipient_City"]],
                row[idx["Recipient_State"]],
                row[idx["Program_Year"]] or "",
                amount,
                amount,  # used for largest_single_payment on first insert
            ))

            c.execute(UPSERT_COMPANY, (npi, company, amount))
            c.execute(UPSERT_NATURE, (npi, nature, amount))

            if product_name:
                c.execute(UPSERT_PRODUCT, (npi, product_name, product_type, company, amount))
                c.execute(UPSERT_COMPANY_PRODUCT_COUNT, (npi, company, product_name))

            total_rows += 1

            if total_rows % BATCH_COMMIT_EVERY == 0:
                conn.commit()
                c.execute("BEGIN")
                if total_rows - last_print >= 500_000:
                    elapsed = time.time() - start
                    rate = total_rows / elapsed
                    print(f"  {total_rows:>12,} rows · {elapsed:>5.0f}s elapsed · {rate:>5,.0f} rows/s")
                    last_print = total_rows

    conn.commit()
    print(f"✓ Streaming done: {total_rows:,} rows in {time.time()-start:.0f}s")


def post_process(conn: sqlite3.Connection):
    """
    After streaming, finalize: compute specialty_short, fill in unique_companies,
    populate top_products on doctor_company, drop the temp table, vacuum.
    """
    print("\n→ Post-processing…")
    start = time.time()
    c = conn.cursor()

    # specialty_short — Python-side computation
    print("  · Computing specialty_short…")
    rows = c.execute("SELECT npi, specialty_full FROM doctors").fetchall()
    updates = [(short_specialty(s or ""), n) for n, s in rows]
    c.execute("BEGIN")
    c.executemany("UPDATE doctors SET specialty_short = ? WHERE npi = ?", updates)
    conn.commit()

    # unique_companies — count distinct companies per doctor
    print("  · Computing unique_companies…")
    c.executescript("""
        UPDATE doctors SET unique_companies = (
            SELECT COUNT(*) FROM doctor_company WHERE doctor_company.npi = doctors.npi
        );
    """)
    conn.commit()

    # top_products — pipe-join top 5 products per (npi, company)
    print("  · Computing top_products per company…")
    c.execute("""
        UPDATE doctor_company AS dc
        SET top_products = (
            SELECT GROUP_CONCAT(product_name, '|')
            FROM (
                SELECT product_name
                FROM _company_product_counts cpc
                WHERE cpc.npi = dc.npi AND cpc.company = dc.company
                ORDER BY count DESC
                LIMIT 5
            )
        )
    """)
    conn.commit()

    # Drop temp table
    print("  · Dropping temp table…")
    c.execute("DROP TABLE _company_product_counts")
    conn.commit()

    # Top-50 caps — delete rows beyond top 50 per doctor in company and product tables
    print("  · Capping doctor_company at top 50 per doctor…")
    c.execute("""
        DELETE FROM doctor_company
        WHERE rowid IN (
            SELECT rowid FROM (
                SELECT rowid, ROW_NUMBER() OVER (PARTITION BY npi ORDER BY total DESC) AS rn
                FROM doctor_company
            ) WHERE rn > 50
        )
    """)
    conn.commit()

    print("  · Capping doctor_product at top 50 per doctor…")
    c.execute("""
        DELETE FROM doctor_product
        WHERE rowid IN (
            SELECT rowid FROM (
                SELECT rowid, ROW_NUMBER() OVER (PARTITION BY npi ORDER BY total DESC) AS rn
                FROM doctor_product
            ) WHERE rn > 50
        )
    """)
    conn.commit()

    print(f"✓ Post-processing done in {time.time()-start:.0f}s")


def finalize(conn: sqlite3.Connection):
    print("\n→ Building indexes and vacuuming…")
    start = time.time()
    c = conn.cursor()

    c.executescript("""
        CREATE INDEX idx_doctor_company_npi ON doctor_company(npi);
        CREATE INDEX idx_doctor_product_npi ON doctor_product(npi);
        CREATE INDEX idx_doctor_nature_npi ON doctor_nature(npi);
        CREATE INDEX idx_doctors_state_specialty ON doctors(state, specialty_short);
    """)
    conn.commit()

    c.executescript("""
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
    """)
    conn.commit()
    c.execute("VACUUM")
    conn.commit()

    print(f"✓ Finalized in {time.time()-start:.0f}s")


def main():
    ensure_csv()
    conn = init_db()
    try:
        stream_aggregate(conn)
        post_process(conn)
        finalize(conn)
    finally:
        conn.close()

    size_mb = OUTPUT_PATH.stat().st_size / 1e6
    n_doctors = sqlite3.connect(str(OUTPUT_PATH)).execute("SELECT COUNT(*) FROM doctors").fetchone()[0]
    print(f"\n✓ Database written: {OUTPUT_PATH}")
    print(f"  Size: {size_mb:.1f} MB ({size_mb/1000:.2f} GB)")
    print(f"  Doctors: {n_doctors:,}")
    if size_mb < 5000:
        print(f"  ✓ Fits Turso free tier (5 GB limit)")
    else:
        print(f"  ✗ Too big for Turso. Need to trim further.")


if __name__ == "__main__":
    main()
