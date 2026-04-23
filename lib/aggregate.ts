/**
 * Aggregation logic
 * --------------------------------
 * Turns a flat list of payment records from CMS into the summary data
 * displayed on the doctor report card.
 *
 * Kept separate from cms.ts so we can unit test it without hitting the network.
 */

import type { PaymentRecord } from "./cms";

export interface PaymentNatureBreakdown {
  nature: string; // e.g., "Consulting Fee", "Food and Beverage", "Royalty or License"
  total: number;
  count: number;
}

export interface CompanyBreakdown {
  company: string;
  total: number;
  count: number;
  // The top drugs/products this company paid for
  topProducts: string[];
}

export interface ProductBreakdown {
  name: string;
  type: string; // "Drug", "Device", etc.
  total: number;
  count: number;
  // Which company(ies) paid for this product
  company: string;
}

export interface DoctorSummary {
  npi: string;
  firstName: string;
  lastName: string;
  specialty: string;
  specialtyShort: string; // last part after the pipe, e.g., "Urology"
  city: string;
  state: string;
  programYear: string;
  // Headline figures
  totalPayments: number; // total $ received
  paymentCount: number; // # of individual payment events
  uniqueCompanies: number;
  largestSinglePayment: number;
  // Breakdowns
  byNature: PaymentNatureBreakdown[];
  byCompany: CompanyBreakdown[];
  byProduct: ProductBreakdown[];
}

function toNumber(v: string | undefined): number {
  if (!v) return 0;
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

/**
 * Extract a short, display-friendly specialty from CMS's formatted specialty string.
 * CMS format: "Allopathic & Osteopathic Physicians|Internal Medicine|Cardiovascular Disease"
 * We want: "Cardiovascular Disease" (most specific — the last segment)
 */
export function shortSpecialty(raw: string | undefined): string {
  if (!raw) return "Unknown";
  const parts = raw.split("|").map((s) => s.trim()).filter(Boolean);
  return parts[parts.length - 1] ?? "Unknown";
}

/**
 * Build the summary for one doctor given all their raw payment records.
 */
export function summarizeDoctor(
  records: PaymentRecord[],
  fallbackProfile?: { npi: string; firstName: string; lastName: string; specialty: string; city: string; state: string }
): DoctorSummary {
  // If we have zero records, construct an empty summary from the fallback profile
  if (records.length === 0 && fallbackProfile) {
    return {
      npi: fallbackProfile.npi,
      firstName: fallbackProfile.firstName,
      lastName: fallbackProfile.lastName,
      specialty: fallbackProfile.specialty,
      specialtyShort: shortSpecialty(fallbackProfile.specialty),
      city: fallbackProfile.city,
      state: fallbackProfile.state,
      programYear: "",
      totalPayments: 0,
      paymentCount: 0,
      uniqueCompanies: 0,
      largestSinglePayment: 0,
      byNature: [],
      byCompany: [],
      byProduct: [],
    };
  }

  const first = records[0];
  const totalPayments = records.reduce(
    (sum, r) => sum + toNumber(r.total_amount_of_payment_usdollars),
    0
  );
  const largestSinglePayment = records.reduce(
    (max, r) => Math.max(max, toNumber(r.total_amount_of_payment_usdollars)),
    0
  );

  // By payment nature (consulting, speaking, meals, royalties, etc.)
  const natureMap = new Map<string, { total: number; count: number }>();
  for (const r of records) {
    const nature = r.nature_of_payment_or_transfer_of_value || "Other";
    const e = natureMap.get(nature) ?? { total: 0, count: 0 };
    e.total += toNumber(r.total_amount_of_payment_usdollars);
    e.count += 1;
    natureMap.set(nature, e);
  }
  const byNature: PaymentNatureBreakdown[] = Array.from(natureMap.entries())
    .map(([nature, v]) => ({ nature, total: v.total, count: v.count }))
    .sort((a, b) => b.total - a.total);

  // By company
  const companyMap = new Map<
    string,
    { total: number; count: number; products: Map<string, number> }
  >();
  for (const r of records) {
    const company =
      r.applicable_manufacturer_or_applicable_gpo_making_payment_name || "Unknown";
    const e = companyMap.get(company) ?? { total: 0, count: 0, products: new Map() };
    e.total += toNumber(r.total_amount_of_payment_usdollars);
    e.count += 1;
    const product = r.name_of_drug_or_biological_or_device_or_medical_supply_1;
    if (product) {
      e.products.set(product, (e.products.get(product) ?? 0) + 1);
    }
    companyMap.set(company, e);
  }
  const byCompany: CompanyBreakdown[] = Array.from(companyMap.entries())
    .map(([company, v]) => {
      const topProducts = Array.from(v.products.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([p]) => p);
      return { company, total: v.total, count: v.count, topProducts };
    })
    .sort((a, b) => b.total - a.total);

  // By product (drug/device)
  const productMap = new Map<
    string,
    { type: string; total: number; count: number; company: string }
  >();
  for (const r of records) {
    const name = r.name_of_drug_or_biological_or_device_or_medical_supply_1;
    if (!name) continue;
    const type = r.indicate_drug_or_biological_or_device_or_medical_supply_1 || "Product";
    const company = r.applicable_manufacturer_or_applicable_gpo_making_payment_name || "";
    const e = productMap.get(name) ?? { type, total: 0, count: 0, company };
    e.total += toNumber(r.total_amount_of_payment_usdollars);
    e.count += 1;
    productMap.set(name, e);
  }
  const byProduct: ProductBreakdown[] = Array.from(productMap.entries())
    .map(([name, v]) => ({ name, type: v.type, total: v.total, count: v.count, company: v.company }))
    .sort((a, b) => b.total - a.total);

  return {
    npi: first.covered_recipient_npi,
    firstName: first.covered_recipient_first_name,
    lastName: first.covered_recipient_last_name,
    specialty: first.covered_recipient_specialty_1,
    specialtyShort: shortSpecialty(first.covered_recipient_specialty_1),
    city: first.recipient_city,
    state: first.recipient_state,
    programYear: first.program_year,
    totalPayments,
    paymentCount: records.length,
    uniqueCompanies: companyMap.size,
    largestSinglePayment,
    byNature,
    byCompany,
    byProduct,
  };
}
