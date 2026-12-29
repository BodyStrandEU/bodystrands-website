// Known carriers get direct, unambiguous official tracking links; 17track can
// misidentify international numbers, so it is only the fallback for unknown formats.
export type CarrierId = "dhl-de" | "chit-chats-ca" | "usps" | "auto";

export const CARRIERS: { id: CarrierId; label: string }[] = [
  { id: "dhl-de", label: "DHL (Germany)" },
  { id: "chit-chats-ca", label: "Chit Chats (Canada)" },
  { id: "usps", label: "USPS (United States)" },
  { id: "auto", label: "Auto-detect (17track)" },
];

export function isCarrierId(value: string | null | undefined): value is CarrierId {
  return CARRIERS.some((carrier) => carrier.id === value);
}

export function normalizeTrackingNumber(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

export function isValidTrackingNumber(value: string): boolean {
  const number = normalizeTrackingNumber(value);
  return /^(?=[A-Z0-9-]{6,80}$)(?=.*\d)[A-Z0-9-]+$/.test(number);
}

const isUSPSNumber = (value: string) => /^(?:420\d{27,31}|9\d{21})$/.test(value);
const isChitChatsId = (value: string) => /^(?=[A-Z0-9]{10}$)(?=.*[A-Z])(?=.*\d)[A-Z0-9]+$/.test(value);

// Only infer distinctive formats. An ambiguous numeric or international code
// stays on auto-detect, and a manual selection always takes precedence.
export function inferTrackingCarrier(value: string): CarrierId {
  const number = normalizeTrackingNumber(value);
  if (/^[A-Z]{2}\d{9}DE$/.test(number)) return "dhl-de";
  if (isUSPSNumber(number)) return "usps";
  if (isChitChatsId(number)) return "chit-chats-ca";
  return "auto";
}

export function resolveTrackingCarrier(value: string | null | undefined, trackingNumber: string): CarrierId {
  return isCarrierId(value) ? value : inferTrackingCarrier(trackingNumber);
}

export function buildTrackingUrl(carrier: string | null | undefined, trackingNumber: string): string {
  const number = normalizeTrackingNumber(trackingNumber);
  const num = encodeURIComponent(number);
  switch (resolveTrackingCarrier(carrier, number)) {
    case "dhl-de": return `https://www.dhl.com/de-en/home/tracking.html?tracking-id=${num}&submit=1`;
    case "chit-chats-ca": return `https://chitchats.com/tracking/${isChitChatsId(number) ? num.toLowerCase() : num}`;
    case "usps": return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${num}`;
    default: return `https://t.17track.net/en#nums=${num}`;
  }
}

export function buildStoreTrackingUrl(carrier: string | null | undefined, trackingNumber: string): string {
  const number = normalizeTrackingNumber(trackingNumber);
  const query = new URLSearchParams({ carrier: resolveTrackingCarrier(carrier, number), number });
  return `https://www.bodystrands.com/track?${query}`;
}

// Chit Chats IDs aren't partner-carrier tracking numbers. Use the official
// Chit Chats search as fallback, or USPS directly when the supplied number is its format.
export function trackingFallbackUrl(carrier: CarrierId, trackingNumber: string): string | null {
  if (carrier === "chit-chats-ca") return isUSPSNumber(normalizeTrackingNumber(trackingNumber))
    ? buildTrackingUrl("usps", trackingNumber) : "https://chitchats.com/tracking";
  return carrier === "auto" ? null : buildTrackingUrl("auto", trackingNumber);
}

export function carrierLabel(carrier: string | null | undefined): string {
  return CARRIERS.find((c) => c.id === carrier)?.label ?? "Auto-detect (17track)";
}

export type TrackingSendResult = { ok: true; emailId: string } | { ok: false; stage: "send" | "save"; message: string };

// The caller supplies the actual provider and persistence functions. A provider
// acceptance is not delivery, and an accepted email must never be blindly resent
// if recording it failed. Tests can exercise this without sending any email.
export async function sendAndRecordTracking(
  send: () => Promise<{ data: { id: string } | null; error: unknown }>,
  persist: (emailId: string) => Promise<unknown>,
): Promise<TrackingSendResult> {
  let result: { data: { id: string } | null; error: unknown };
  try { result = await send(); }
  catch { return { ok: false, stage: "send", message: "Tracking email could not be confirmed. Check the email provider before retrying." }; }
  if (result.error || !result.data?.id) {
    return { ok: false, stage: "send", message: "Tracking email was not accepted. Check the email provider and try again." };
  }
  try { await persist(result.data.id); }
  catch { return { ok: false, stage: "save", message: "Tracking email accepted, but saving to the order failed. Check email logs before resending." }; }
  return { ok: true, emailId: result.data.id };
}
