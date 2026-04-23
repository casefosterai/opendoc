/**
 * Formatting helpers
 */

export function formatDollars(n: number, opts: { compact?: boolean } = {}): string {
  if (opts.compact && n >= 10000) {
    if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
    return `$${Math.round(n / 1000)}K`;
  }
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n >= 100 ? 0 : 2,
    maximumFractionDigits: n >= 100 ? 0 : 2,
  });
}

export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

/**
 * Names in CMS are ALL CAPS. Convert to Title Case with special handling for
 * common prefixes (Mc, O', etc.)
 */
export function toTitleCase(s: string): string {
  if (!s) return "";
  return s
    .toLowerCase()
    .split(" ")
    .map((w) => {
      if (w.length === 0) return w;
      if (w.startsWith("mc") && w.length > 2) return "Mc" + w[2].toUpperCase() + w.slice(3);
      if (w.startsWith("o'") && w.length > 2) return "O'" + w[2].toUpperCase() + w.slice(3);
      return w[0].toUpperCase() + w.slice(1);
    })
    .join(" ");
}

export function displayName(first: string, last: string, credential?: string): string {
  const name = `${toTitleCase(first)} ${toTitleCase(last)}`.trim();
  if (credential) return `${name}, ${credential}`;
  return name;
}
