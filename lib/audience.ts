import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

// Segment IDs are not secrets. They are hardcoded as fallbacks because a `wrangler deploy`
// once wiped the env vars and subscribers/buyers were silently dropped (Jul-Sep 2026).
export const SEGMENTS = {
  newsletter: process.env.RESEND_NEWSLETTER_SEGMENT_ID || "d9e86a6d-61e5-4e8f-8b29-6bcbc563a6c5",
  customers: process.env.RESEND_CUSTOMER_SEGMENT_ID || "f954475b-0782-4e4d-bb2d-1fa031395df8",
  general: "94fc0ea2-341c-43e7-89fd-29c0be509bc3",
};

// Adds a contact to a Resend Segment (or attaches the segment to an existing
// contact). Never throws — capturing a subscriber or customer for later
// marketing is a side effect, not something that should break a newsletter
// signup or a checkout confirmation if Resend has a hiccup.
export async function addToAudience(
  segmentId: string | undefined,
  rawEmail: string,
  name?: string
): Promise<boolean> {
  const email = (rawEmail ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) return false;
  if (!segmentId) { console.error(`addToAudience: no segment id, email NOT captured: ${email}`); return false; }
  const [firstName, ...rest] = (name ?? "").trim().split(" ");

  // Two attempts: a Resend rate limit or hiccup on the first try must not lose the address.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await resend.contacts.create({
        email,
        firstName: firstName || undefined,
        lastName: rest.join(" ") || undefined,
        unsubscribed: false,
        segments: [{ id: segmentId }],
      });
      if (error) throw error;
      return true;
    } catch {
      // Contact likely already exists — just attach the segment to it. (An existing contact that
      // unsubscribed stays unsubscribed: create() never flips that flag back.)
      try {
        const { error } = await resend.contacts.segments.add({ email, segmentId });
        if (error) throw error;
        return true;
      } catch (e) {
        console.error(`Resend addToAudience(${segmentId}) attempt ${attempt + 1} failed for ${email}:`, e);
      }
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  return false;
}
