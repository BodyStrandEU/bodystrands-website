import { FALLBACK_RATES, type CurrencyCode } from "./currency";

export type ShippingRate = {
  displayName: string;
  amount:      number; // cents
  deliveryMin: number;
  deliveryMax: number;
  freeThreshold: number | null; // EUR cart total that unlocks free shipping, null = no free tier
};

const EU = new Set([
  "AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR",
  "DE","GR","HU","IE","IT","LV","LT","LU","MT","NL",
  "PL","PT","RO","SK","SI","ES","SE",
]);

// Per-country transit times (business days after dispatch) for Warenpost International
// Premium from Germany, from the Deutsche Post / DHL ranges the user supplied Dec 11 2026.
// Germany itself is handled separately below (1–2 days). Peak-season delays are not added.
const EU_DELIVERY_DAYS: Record<string, [number, number]> = {
  LU: [2, 3], NL: [2, 3],
  AT: [2, 4], BE: [2, 4], CZ: [2, 4], DK: [2, 4],
  FR: [3, 5], HU: [3, 5], IT: [3, 5], PL: [3, 5], SK: [3, 5], SI: [3, 5], ES: [3, 5],
  BG: [4, 6], HR: [4, 6], EE: [4, 6], FI: [4, 6], IE: [4, 6], LV: [4, 6], LT: [4, 6], PT: [4, 6], RO: [4, 6], SE: [4, 6],
  CY: [5, 7], GR: [5, 7], MT: [5, 7],
};

// "Ship fast to North America" profile (user, Dec 18 2026). The free-shipping thresholds are unchanged.
const FAST_NA_PRICE_CENTS = 500;

/** True only when the cart is non-empty and every product in it carries the fast-shipping tag.
 *  One untagged product anywhere in the cart means the slower, normal rates for the whole cart. */
export function cartShipsFastNA(productIds: string[], products: { id: string; fastShipNA?: boolean }[]): boolean {
  if (productIds.length === 0) return false;
  const fast = new Set(products.filter((p) => p.fastShipNA).map((p) => p.id));
  return productIds.every((id) => fast.has(id));
}

export function getShippingRate(
  countryCode: string,
  cartTotal: number,
  // Live CAD rate (from lib/currency.ts's fetchExchangeRates) so Canada's free-shipping
  // cutoff always resolves to an exact $75 CAD, not a stale EUR approximation. US is a flat EUR threshold.
  // Defaults to the static fallback rates for call sites that only need deliveryMin/Max.
  rates: Record<CurrencyCode, number> = FALLBACK_RATES,
  // True when EVERY product in the cart is tagged "Ship fast to North America" (see cartShipsFastNA).
  // Only affects the US and Canada; any other country ignores it.
  fastNA = false,
): ShippingRate {
  // Germany is faster than the rest of the EU (user, Dec 11 2026: 2–3 business days; Dec 18 2026:
  // lowered to 1–2 business days of transit, on top of the 1–2 day processing, so 2–4 in total,
  // 2–3 during the 1-day holiday processing). Same price and free-shipping threshold as the EU tier.
  if (countryCode === "DE") {
    const free = cartTotal >= 50;
    return {
      displayName: free ? "Free Shipping — Germany" : "Standard Shipping — Germany",
      amount:      free ? 0 : 500,
      deliveryMin: 1, deliveryMax: 2,
      freeThreshold: 50,
    };
  }
  if (EU.has(countryCode)) {
    const free = cartTotal >= 50;
    const [min, max] = EU_DELIVERY_DAYS[countryCode] ?? [4, 7];
    return {
      displayName: free ? "Free Shipping — European Union" : "Standard Shipping — European Union",
      amount:      free ? 0 : 500,
      deliveryMin: min, deliveryMax: max,
      freeThreshold: 50,
    };
  }
  if (countryCode === "GB" || countryCode === "CH") {
    const free = cartTotal >= 50;
    return {
      displayName: free ? "Free Shipping — UK & Switzerland" : "Standard Shipping — UK & Switzerland",
      amount:      free ? 0 : 500,
      deliveryMin: 4, deliveryMax: 7,
      freeThreshold: 50,
    };
  }
  if (countryCode === "US") {
    // Exact $100 USD free-shipping threshold — converted to EUR using the live rate passed
    // in, not a hardcoded snapshot, so it always resolves to a real $100.00 regardless of
    // FX drift (same pattern as Canada's $75 CAD threshold below).
    const threshold = 100 / rates.USD;
    const free = cartTotal >= threshold;
    return {
      displayName: free ? "Free Shipping — USA" : "Standard Shipping — USA",
      amount:      free ? 0 : fastNA ? FAST_NA_PRICE_CENTS : 1500,
      // Fast profile (user, Dec 18 2026): €5, 4–8 business days, not incl. processing.
      deliveryMin: fastNA ? 4 : 3, deliveryMax: fastNA ? 8 : 10,
      freeThreshold: threshold,
    };
  }
  if (countryCode === "CA") {
    // Exact $75 CAD threshold — converted to EUR using the live rate passed in, not a
    // hardcoded snapshot, so it always resolves to a real $75.00 regardless of FX drift.
    const threshold = 75 / rates.CAD;
    const free = cartTotal >= threshold;
    return {
      displayName: free ? "Free Shipping — Canada" : "Standard Shipping — Canada",
      amount:      free ? 0 : FAST_NA_PRICE_CENTS,
      // Fast profile (user, Dec 18 2026): €5, 2–3 business days, not incl. processing.
      deliveryMin: fastNA ? 2 : 3, deliveryMax: fastNA ? 3 : 10,
      freeThreshold: threshold,
    };
  }
  // Discounted tier added Oct 17, 2026 for the highest-traffic "Rest of World" countries
  // (ranked by all-time GA4 sessions): €8 standard, free over a clean native-currency number
  // close to a converted 50 EUR, same methodology as the US/CA thresholds above. China, Iran
  // and Pakistan also ranked high but aren't in COUNTRY_GROUPS below (not currently offered
  // as a checkout destination at all), so they're excluded here too until that's resolved.
  const DISCOUNTED_COUNTRIES: Record<string, { name: string; currency: CurrencyCode; freeTarget: number }> = {
    SG: { name: "Singapore",     currency: "SGD", freeTarget: 75 },
    IN: { name: "India",         currency: "INR", freeTarget: 4500 },
    AU: { name: "Australia",     currency: "AUD", freeTarget: 85 },
    BR: { name: "Brazil",        currency: "BRL", freeTarget: 305 },
    SA: { name: "Saudi Arabia",  currency: "SAR", freeTarget: 200 },
    TR: { name: "Turkey",        currency: "TRY", freeTarget: 1850 },
    AE: { name: "UAE",           currency: "AED", freeTarget: 200 },
  };
  const discounted = DISCOUNTED_COUNTRIES[countryCode];
  if (discounted) {
    const threshold = discounted.freeTarget / rates[discounted.currency];
    const free = cartTotal >= threshold;
    return {
      displayName: free ? `Free Shipping — ${discounted.name}` : `Standard Shipping — ${discounted.name}`,
      amount:      free ? 0 : 800,
      deliveryMin: 7, deliveryMax: 20,
      freeThreshold: threshold,
    };
  }
  return {
    displayName: "International Shipping — Rest of World",
    amount:      1500,
    deliveryMin: 7, deliveryMax: 20,
    freeThreshold: null,
  };
}

// Countries available in the shipping dropdown, grouped by zone
export const COUNTRY_GROUPS: { label: string; countries: { code: string; name: string }[] }[] = [
  {
    label: "European Union",
    countries: [
      { code: "AT", name: "Austria" }, { code: "BE", name: "Belgium" },
      { code: "BG", name: "Bulgaria" }, { code: "HR", name: "Croatia" },
      { code: "CY", name: "Cyprus" }, { code: "CZ", name: "Czech Republic" },
      { code: "DK", name: "Denmark" }, { code: "EE", name: "Estonia" },
      { code: "FI", name: "Finland" }, { code: "FR", name: "France" },
      { code: "DE", name: "Germany" }, { code: "GR", name: "Greece" },
      { code: "HU", name: "Hungary" }, { code: "IE", name: "Ireland" },
      { code: "IT", name: "Italy" }, { code: "LV", name: "Latvia" },
      { code: "LT", name: "Lithuania" }, { code: "LU", name: "Luxembourg" },
      { code: "MT", name: "Malta" }, { code: "NL", name: "Netherlands" },
      { code: "PL", name: "Poland" }, { code: "PT", name: "Portugal" },
      { code: "RO", name: "Romania" }, { code: "SK", name: "Slovakia" },
      { code: "SI", name: "Slovenia" }, { code: "ES", name: "Spain" },
      { code: "SE", name: "Sweden" },
    ],
  },
  {
    label: "UK & Switzerland",
    countries: [
      { code: "GB", name: "United Kingdom" },
      { code: "CH", name: "Switzerland" },
    ],
  },
  {
    label: "USA & Canada",
    countries: [
      { code: "US", name: "United States" },
      { code: "CA", name: "Canada" },
    ],
  },
  {
    label: "Rest of World",
    countries: [
      { code: "AU", name: "Australia" }, { code: "NZ", name: "New Zealand" },
      { code: "JP", name: "Japan" }, { code: "KR", name: "South Korea" },
      { code: "SG", name: "Singapore" }, { code: "HK", name: "Hong Kong" },
      { code: "TW", name: "Taiwan" }, { code: "IN", name: "India" },
      { code: "TH", name: "Thailand" }, { code: "ID", name: "Indonesia" },
      { code: "MY", name: "Malaysia" }, { code: "PH", name: "Philippines" },
      { code: "VN", name: "Vietnam" }, { code: "AE", name: "UAE" },
      { code: "SA", name: "Saudi Arabia" }, { code: "QA", name: "Qatar" },
      { code: "KW", name: "Kuwait" }, { code: "BH", name: "Bahrain" },
      { code: "IL", name: "Israel" }, { code: "TR", name: "Turkey" },
      { code: "NO", name: "Norway" }, { code: "IS", name: "Iceland" },
      { code: "BR", name: "Brazil" }, { code: "MX", name: "Mexico" },
      { code: "AR", name: "Argentina" }, { code: "CL", name: "Chile" },
      { code: "CO", name: "Colombia" }, { code: "ZA", name: "South Africa" },
      { code: "NG", name: "Nigeria" }, { code: "EG", name: "Egypt" },
      { code: "MA", name: "Morocco" },
    ],
  },
];

// All supported country codes (for Stripe allowed_countries)
export const ALL_COUNTRIES = COUNTRY_GROUPS.flatMap((g) => g.countries.map((c) => c.code));
