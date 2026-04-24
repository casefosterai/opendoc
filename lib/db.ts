/**
 * Turso (libSQL) data layer
 * --------------------------------
 * Replaces the local SQLite approach with remote Turso queries.
 *
 * Connection details come from environment variables:
 *   TURSO_DATABASE_URL   — the libsql:// URL (from `turso db show opendoc`)
 *   TURSO_AUTH_TOKEN     — auth token (from `turso db tokens create opendoc`)
 *
 * The client is shared across the app via a module-level singleton.
 * libSQL handles connection pooling internally so we don't need to worry
 * about opening/closing connections per query.
 */

import { createClient, type Client } from "@libsql/client";
import { shortSpecialty } from "./aggregate";

export type { PaymentRecord, NpiRecord } from "./cms";

let _client: Client | null = null;
function client(): Client {
  if (!_client) {
    const url = process.env.TURSO_DATABASE_URL;
    const authToken = process.env.TURSO_AUTH_TOKEN;
    if (!url) {
      throw new Error("TURSO_DATABASE_URL environment variable is not set");
    }
    _client = createClient({
      url,
      authToken: authToken || undefined, // local/dev may not need a token
    });
  }
  return _client;
}

export interface PreAggregatedSummary {
  npi: string;
  firstName: string;
  lastName: string;
  specialty: string;
  specialtyShort: string;
  city: string;
  state: string;
  programYear: string;
  totalPayments: number;
  paymentCount: number;
  uniqueCompanies: number;
  largestSinglePayment: number;
  byNature: Array<{ nature: string; total: number; count: number }>;
  byCompany: Array<{ company: string; total: number; count: number; topProducts: string[] }>;
  byProduct: Array<{ name: string; type: string; company: string; total: number; count: number }>;
}

/**
 * Get a single doctor's pre-aggregated summary.
 * Returns null if the NPI isn't in our CMS payments data.
 */
export async function getDoctorSummary(
  npi: string
): Promise<PreAggregatedSummary | null> {
  const c = client();

  // Fire all four queries in parallel — libSQL handles this efficiently
  const [doctorResult, naturesResult, companiesResult, productsResult] =
    await Promise.all([
      c.execute({ sql: "SELECT * FROM doctors WHERE npi = ?", args: [npi] }),
      c.execute({
        sql: "SELECT nature, total, count FROM doctor_nature WHERE npi = ? ORDER BY total DESC",
        args: [npi],
      }),
      c.execute({
        sql: "SELECT company, total, count, top_products FROM doctor_company WHERE npi = ? ORDER BY total DESC",
        args: [npi],
      }),
      c.execute({
        sql: "SELECT product_name, product_type, company, total, count FROM doctor_product WHERE npi = ? ORDER BY total DESC",
        args: [npi],
      }),
    ]);

  if (doctorResult.rows.length === 0) return null;

  const doctor = doctorResult.rows[0] as unknown as {
    npi: string;
    first_name: string;
    last_name: string;
    specialty_full: string;
    specialty_short: string;
    city: string;
    state: string;
    program_year: string;
    total_payments: number;
    payment_count: number;
    unique_companies: number;
    largest_single_payment: number;
  };

  return {
    npi: doctor.npi,
    firstName: doctor.first_name,
    lastName: doctor.last_name,
    specialty: doctor.specialty_full,
    specialtyShort: doctor.specialty_short || shortSpecialty(doctor.specialty_full),
    city: doctor.city,
    state: doctor.state,
    programYear: doctor.program_year,
    totalPayments: doctor.total_payments,
    paymentCount: doctor.payment_count,
    uniqueCompanies: doctor.unique_companies,
    largestSinglePayment: doctor.largest_single_payment,
    byNature: naturesResult.rows.map((n: any) => ({
      nature: n.nature,
      total: n.total,
      count: n.count,
    })),
    byCompany: companiesResult.rows.map((c: any) => ({
      company: c.company,
      total: c.total,
      count: c.count,
      topProducts: String(c.top_products || "").split("|").filter(Boolean),
    })),
    byProduct: productsResult.rows.map((p: any) => ({
      name: p.product_name,
      type: p.product_type || "Product",
      company: p.company || "",
      total: p.total,
      count: p.count,
    })),
  };
}
