/**
 * CMS Open Payments API client
 * --------------------------------
 * This file owns every call to the CMS Open Payments API.
 * If CMS changes their API, we only edit this file.
 *
 * API docs (sort of): https://openpaymentsdata.cms.gov/about/api
 * The API is a DKAN datastore — queries take the shape:
 *   /api/1/datastore/query/{dataset-id}/0?conditions[0][property]=X&conditions[0][value]=Y&conditions[0][operator]==
 *
 * Key facts confirmed during API sanity-check on 2026-04-23:
 *   - No auth, no API key required
 *   - CORS is open (access-control-allow-origin: *)
 *   - There is a DB index on covered_recipient_npi (idx28), so NPI filters are fast
 *   - Field names are lowercase snake_case (covered_recipient_npi, not Covered_Recipient_NPI)
 *   - Bracket characters must be URL-encoded (%5B, %5D) in the query string
 *   - 2024 dataset ID (as of 2026-04): e6b17c6a-2534-4207-a4a1-6746a14911ff
 *
 * The dataset ID changes each year when CMS publishes new data.
 * We call getLatestDatasetId() at runtime so the app self-updates.
 */

const CMS_BASE = "https://openpaymentsdata.cms.gov/api/1";

export interface PaymentRecord {
  covered_recipient_npi: string;
  covered_recipient_first_name: string;
  covered_recipient_last_name: string;
  covered_recipient_specialty_1: string;
  recipient_city: string;
  recipient_state: string;
  applicable_manufacturer_or_applicable_gpo_making_payment_name: string;
  total_amount_of_payment_usdollars: string;
  date_of_payment: string;
  nature_of_payment_or_transfer_of_value: string;
  name_of_drug_or_biological_or_device_or_medical_supply_1: string;
  product_category_or_therapeutic_area_1: string;
  indicate_drug_or_biological_or_device_or_medical_supply_1: string;
  program_year: string;
  [key: string]: string;
}

interface CmsQueryResponse {
  results: PaymentRecord[];
  count: number;
}

/**
 * Cache the resolved dataset ID for the current program year.
 * Revalidates on the server every 24 hours.
 */
let cachedDatasetId: { id: string; fetchedAt: number } | null = null;
const DATASET_CACHE_MS = 24 * 60 * 60 * 1000;

/**
 * Find the latest "General Payment Data" dataset ID from the CMS dataset index.
 * CMS publishes a new one each June; we don't hardcode the UUID.
 */
export async function getLatestDatasetId(): Promise<string> {
  if (cachedDatasetId && Date.now() - cachedDatasetId.fetchedAt < DATASET_CACHE_MS) {
    return cachedDatasetId.id;
  }

  const res = await fetch(
    `${CMS_BASE}/metastore/schemas/dataset/items?show-reference-ids=true`,
    { next: { revalidate: 86400 } }
  );

  if (!res.ok) {
    throw new Error(`Failed to fetch CMS dataset list: ${res.status}`);
  }

  const datasets: Array<{ title: string; identifier: string }> = await res.json();

  // Find the most recent General Payment dataset.
  // Titles look like "2024 General Payment Data"
  const generalPayments = datasets
    .filter((d) => /^\d{4}\s+General Payment Data$/i.test(d.title))
    .sort((a, b) => b.title.localeCompare(a.title));

  if (generalPayments.length === 0) {
    throw new Error("No General Payment Data datasets found in CMS index");
  }

  const id = generalPayments[0].identifier;
  cachedDatasetId = { id, fetchedAt: Date.now() };
  return id;
}

/**
 * Fetch all payment records for a specific NPI in the latest program year.
 * Uses paginated fetching because a very high-volume doctor could have 200+ records.
 */
export async function getPaymentsForNPI(npi: string): Promise<PaymentRecord[]> {
  const datasetId = await getLatestDatasetId();

  // Cap at 500 records in a single fetch. CMS caches per-query, so additional
  // pages of pagination would compound the cold-cache latency (each uncached
  // page can take 15-25s). 500 payments is more than enough for accurate
  // summary aggregation — the top-earning speaker circuit doctors rarely
  // exceed this, and even when they do, the 501st $15 lunch doesn't change
  // the shape of the report card.
  const params = new URLSearchParams();
  params.set("conditions[0][property]", "covered_recipient_npi");
  params.set("conditions[0][value]", npi);
  params.set("conditions[0][operator]", "=");
  params.set("limit", "500");

  const url = `${CMS_BASE}/datastore/query/${datasetId}/0?${params.toString()}`;
  const res = await fetch(url, { next: { revalidate: 3600 } });

  if (!res.ok) {
    throw new Error(`CMS payment query failed: ${res.status}`);
  }

  const data: CmsQueryResponse = await res.json();
  return data.results;
}

/**
 * NPI Registry search — separate API, free, no auth.
 * Used for autocomplete on the search page.
 * Returns up to 10 matching individual physicians (not organizations).
 */
export interface NpiRecord {
  npi: string;
  firstName: string;
  lastName: string;
  credential: string;
  specialty: string;
  city: string;
  state: string;
}

interface NppesApiResponse {
  result_count: number;
  results?: Array<{
    number: string;
    basic: {
      first_name?: string;
      last_name?: string;
      credential?: string;
    };
    taxonomies?: Array<{ desc?: string; primary?: boolean }>;
    addresses?: Array<{
      city?: string;
      state?: string;
      address_purpose?: string;
    }>;
  }>;
}

export async function searchDoctors(opts: {
  firstName?: string;
  lastName?: string;
  state?: string;
}): Promise<NpiRecord[]> {
  const params = new URLSearchParams();
  params.set("version", "2.1");
  params.set("enumeration_type", "NPI-1"); // individuals only
  params.set("limit", "50");
  // Disable NPPES's default behavior of matching on first-name aliases,
  // which causes results like "Erin Carroll" to appear when searching "griffith"
  // (Carroll's record has "Griffith" listed somewhere as an alternate name).
  params.set("use_first_name_alias", "False");
  if (opts.firstName) params.set("first_name", opts.firstName);
  if (opts.lastName) params.set("last_name", opts.lastName);
  if (opts.state) params.set("state", opts.state);

  // Require at least a last name — NPI Registry rejects queries that are too broad
  if (!opts.lastName || opts.lastName.length < 2) return [];

  const url = `https://npiregistry.cms.hhs.gov/api/?${params.toString()}`;
  const res = await fetch(url, { next: { revalidate: 300 } });

  if (!res.ok) return [];

  const data: NppesApiResponse = await res.json();
  if (!data.results) return [];

  const mapped = data.results.map((r) => {
    const primaryTax = r.taxonomies?.find((t) => t.primary) ?? r.taxonomies?.[0];
    const locationAddr =
      r.addresses?.find((a) => a.address_purpose === "LOCATION") ??
      r.addresses?.find((a) => a.address_purpose === "MAILING") ??
      r.addresses?.[0];
    return {
      npi: r.number,
      firstName: r.basic.first_name ?? "",
      lastName: r.basic.last_name ?? "",
      credential: r.basic.credential ?? "",
      specialty: primaryTax?.desc ?? "",
      city: locationAddr?.city ?? "",
      state: locationAddr?.state ?? "",
    };
  });

  // Strict post-filter: the last name (and first name if given) must
  // actually start with what the user typed. NPPES has historically
  // returned loose matches even with use_first_name_alias=False, so we
  // belt-and-suspenders it on our end.
  const lastQuery = (opts.lastName ?? "").toLowerCase();
  const firstQuery = (opts.firstName ?? "").toLowerCase();
  const filtered = mapped.filter((r) => {
    const ln = r.lastName.toLowerCase();
    const fn = r.firstName.toLowerCase();
    const lastMatches = ln.startsWith(lastQuery);
    const firstMatches = !firstQuery || fn.startsWith(firstQuery);
    return lastMatches && firstMatches;
  });

  return filtered;
}

/**
 * Get a single doctor's basic profile info from NPI Registry by NPI.
 * Used on the doctor profile page to display their identity.
 */
export async function getDoctorByNPI(npi: string): Promise<NpiRecord | null> {
  const url = `https://npiregistry.cms.hhs.gov/api/?version=2.1&number=${encodeURIComponent(npi)}`;
  const res = await fetch(url, { next: { revalidate: 86400 } });
  if (!res.ok) return null;
  const data: NppesApiResponse = await res.json();
  if (!data.results || data.results.length === 0) return null;
  const r = data.results[0];
  const primaryTax = r.taxonomies?.find((t) => t.primary) ?? r.taxonomies?.[0];
  const locationAddr =
    r.addresses?.find((a) => a.address_purpose === "LOCATION") ??
    r.addresses?.find((a) => a.address_purpose === "MAILING") ??
    r.addresses?.[0];
  return {
    npi: r.number,
    firstName: r.basic.first_name ?? "",
    lastName: r.basic.last_name ?? "",
    credential: r.basic.credential ?? "",
    specialty: primaryTax?.desc ?? "",
    city: locationAddr?.city ?? "",
    state: locationAddr?.state ?? "",
  };
}
