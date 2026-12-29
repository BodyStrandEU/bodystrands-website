export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { Resend } from "resend";
import { isValidToken, COOKIE_NAME } from "@/lib/auth";
import { buildTrackingUrl, buildStoreTrackingUrl, carrierLabel, isCarrierId, isValidTrackingNumber, normalizeTrackingNumber, resolveTrackingCarrier, sendAndRecordTracking } from "@/lib/tracking";
import { socialRowHtml } from "@/lib/emailSocial";

// Explicit fetch-based HTTP client — required for Stripe's SDK under the Cloudflare Workers runtime.
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  httpClient: Stripe.createFetchHttpClient(),
});
const resend = new Resend(process.env.RESEND_API_KEY);
const HTML_ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => HTML_ENTITIES[char] ?? char);

// A buyer can ask for a different delivery address after paying. Stripe locks the address on a
// completed checkout, so the corrected one lives in PaymentIntent metadata (ship_override_*) and
// wins over the original everywhere an order's address is shown or used.
type ShipOverride = {
  name: string;
  address: { line1: string; line2: string; city: string; postal_code: string; state: string; country: string };
};
function shipOverrideFrom(md: Stripe.Metadata | null | undefined): ShipOverride | null {
  if (!md?.ship_override_line1) return null;
  return {
    name: md.ship_override_name ?? "",
    address: {
      line1:       md.ship_override_line1,
      line2:       md.ship_override_line2 ?? "",
      city:        md.ship_override_city ?? "",
      postal_code: md.ship_override_postal_code ?? "",
      state:       md.ship_override_state ?? "",
      country:     md.ship_override_country ?? "",
    },
  };
}

function checkAuth(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  return !!token && isValidToken(token);
}

export async function GET(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Stripe lists EVERY checkout session (abandoned carts and expired ones too), so a fixed
  // "latest 50" showed only ~8-10 paid orders. Page through until we have enough paid ones;
  // `after` (a session id) continues from where the last page stopped. (Nov 28, 2026)
  const url = new URL(req.url);
  const want = Math.min(Math.max(Number(url.searchParams.get("count")) || 25, 1), 50);
  let cursor: string | undefined = url.searchParams.get("after") || undefined;
  const paid: Stripe.Checkout.Session[] = [];
  let more = true;
  for (let pages = 0; more && paid.length < want && pages < 6; pages++) {
    const res: Stripe.ApiList<Stripe.Checkout.Session> = await stripe.checkout.sessions.list({
      limit: 100,
      ...(cursor ? { starting_after: cursor } : {}),
    });
    let consumed = 0;
    for (const s of res.data) {
      if (paid.length >= want) break;
      consumed++;
      cursor = s.id;
      if (s.payment_status === "paid") paid.push(s);
    }
    more = consumed < res.data.length || res.has_more;
  }
  const nextCursor = more ? cursor ?? null : null;

  const orders = await Promise.all(paid.map(async (s) => {
    const cd   = s.customer_details;
    const sh   = s.collected_information?.shipping_details;
    let addr: Stripe.Address | null | undefined = sh?.address || cd?.address;
    let shipName = sh?.name || cd?.name || "—";
    let addressChanged = false;
    let trackingNumber: string | null = null;
    let trackingSentAt: string | null = null;
    let trackingCarrier: string | null = null;
    let reviewRequestedAt: string | null = null;
    let refundedAmount = 0;

    if (typeof s.payment_intent === "string") {
      try {
        const pi = await stripe.paymentIntents.retrieve(s.payment_intent, { expand: ["latest_charge"] });
        if (pi.latest_charge && typeof pi.latest_charge === "object") refundedAmount = pi.latest_charge.amount_refunded / 100;
        trackingNumber    = pi.metadata?.tracking_number ?? null;
        trackingSentAt    = pi.metadata?.tracking_sent_at ?? null;
        trackingCarrier   = pi.metadata?.tracking_carrier ?? null;
        reviewRequestedAt = pi.metadata?.review_requested_at ?? null;
        const ov = shipOverrideFrom(pi.metadata);
        if (ov) {
          addr = ov.address as Stripe.Address;
          shipName = ov.name || shipName;
          addressChanged = true;
        }
      } catch {}
    }

    return {
      id:            s.id,
      paymentIntent: typeof s.payment_intent === "string" ? s.payment_intent : null,
      createdAt:     s.created,
      productName:   s.metadata?.productName ?? "Unknown",
      giftWrap:      s.metadata?.giftWrap === "yes",
      giftNote:      s.metadata?.giftNote ?? "",
      amount:        (s.amount_total ?? 0) / 100,
      currency:      (s.currency ?? "eur").toUpperCase(),
      customerName:  shipName,
      addressChanged,
      customerEmail: cd?.email || "—",
      address: addr ? {
        line1:       addr.line1 || "",
        line2:       addr.line2 || "",
        city:        addr.city || "",
        postal_code: addr.postal_code || "",
        country:     addr.country || "",
      } : null,
      trackingNumber,
      trackingSentAt,
      trackingCarrier,
      reviewRequestedAt,
      refundedAmount,
    };
  }));

  return NextResponse.json({ orders, nextCursor });
}

export async function POST(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { sessionId?: unknown; trackingNumber?: unknown; carrier?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid request" }, { status: 400 }); }
  if (!body || typeof body.sessionId !== "string" || !body.sessionId || typeof body.trackingNumber !== "string" || !isValidTrackingNumber(body.trackingNumber)) {
    return NextResponse.json({ error: "Enter a valid tracking number" }, { status: 400 });
  }
  if (body.carrier !== undefined && (typeof body.carrier !== "string" || !isCarrierId(body.carrier))) {
    return NextResponse.json({ error: "Invalid carrier" }, { status: 400 });
  }
  const sessionId = body.sessionId;
  const trackNum = normalizeTrackingNumber(body.trackingNumber);
  const carrier = resolveTrackingCarrier(typeof body.carrier === "string" ? body.carrier : undefined, trackNum);
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid" || typeof session.payment_intent !== "string") {
    return NextResponse.json({ error: "Session not paid or missing payment record" }, { status: 400 });
  }

  // Product images were attached at checkout (see product_data.images in /api/checkout) and
  // persist on the ephemeral Stripe Product tied to each line item's price — pull them back
  // out here so the shipping email can show what was actually ordered.
  const lineItems = await stripe.checkout.sessions.listLineItems(sessionId, {
    expand: ["data.price.product"],
    limit: 10,
  });
  const productImages = lineItems.data
    .map((li) => {
      const product = li.price?.product;
      return typeof product === "object" && product && !("deleted" in product && product.deleted) ? product.images?.[0] : undefined;
    })
    .filter((img): img is string => !!img);

  const cd   = session.customer_details;
  const sh   = session.collected_information?.shipping_details;
  let name = sh?.name || cd?.name || "there";
  if (typeof session.payment_intent === "string") {
    try {
      const ov = shipOverrideFrom((await stripe.paymentIntents.retrieve(session.payment_intent)).metadata);
      if (ov) { name = ov.name || name; }
    } catch {}
  }
  const firstName = name.trim().split(/\s+/)[0] || "there";
  const email = cd?.email;
  const productName = session.metadata?.productName ?? "your order";
  const FROM = process.env.RESEND_FROM_EMAIL;
  const trackUrl = buildStoreTrackingUrl(carrier, trackNum);
  const directUrl = buildTrackingUrl(carrier, trackNum);

  if (!email || !FROM) {
    return NextResponse.json({ error: "No customer email or FROM address configured" }, { status: 400 });
  }

  const carrierText = carrierLabel(carrier);

  const result = await sendAndRecordTracking(() => resend.emails.send({
    from:    `Bodystrands <${FROM}>`,
    to:      email,
    subject: `Tracking is ready for your Bodystrands order ✨`,
    text: `Hi ${firstName}! A tracking number is now available for your ${productName}. Tracking: ${trackNum} (${carrierText}). Track on Bodystrands: ${trackUrl}\nDirect carrier tracking: ${directUrl}\nCarrier updates may take time after the parcel is received and scanned. If you need assistance, contact info@bodystrands.com.`,
    html: `
      <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#2C2220;background:#FDF9F7;">
        <div style="height:5px;background:linear-gradient(90deg,#E8B4A8,#A0622A);"></div>

        <div style="padding:48px 40px;">
          <p style="font-size:11px;letter-spacing:0.35em;text-transform:uppercase;color:#A0622A;text-align:center;margin:0 0 6px;">Bodystrands</p>
          <div style="width:28px;height:1px;background:#E8B4A8;margin:0 auto 28px;"></div>

          <p style="font-size:11px;letter-spacing:0.25em;text-transform:uppercase;color:#A0622A;text-align:center;margin:0 0 14px;">✨ &nbsp;Tracking Ready&nbsp; ✨</p>
          <h1 style="font-weight:300;font-size:30px;margin:0 0 16px;line-height:1.3;text-align:center;">Great news, ${escapeHtml(firstName)}!</h1>
          <p style="font-size:14px;color:#8C7B6E;margin:0 0 32px;line-height:1.9;text-align:center;">
            A tracking number is now available for your <strong style="color:#2C2220;">${escapeHtml(productName)}</strong>. The carrier will update its estimated delivery and progress when your parcel is received and scanned. A “label created” message before the first scan is normal.
          </p>

          ${productImages.length > 0 ? `
          <div style="text-align:center;margin:0 0 32px;">
            ${productImages.map((img) => `<img src="${escapeHtml(img)}" alt="${escapeHtml(productName)}" width="220" height="220" style="width:220px;height:220px;object-fit:cover;border:6px solid #ffffff;box-shadow:0 6px 24px rgba(44,34,32,0.15);margin:0 6px;" />`).join("")}
          </div>
          ` : ""}

          <table role="presentation" style="width:100%;margin:0 0 36px;border-collapse:collapse;">
            <tr>
              <td style="text-align:center;width:33.33%;">
                <div style="width:9px;height:9px;border-radius:50%;background:#A0622A;margin:0 auto 8px;"></div>
                <p style="font-size:9px;letter-spacing:0.12em;text-transform:uppercase;color:#2C2220;margin:0;">Ordered</p>
              </td>
              <td style="text-align:center;width:33.33%;border-top:2px solid #A0622A;">
                <div style="width:9px;height:9px;border-radius:50%;background:#A0622A;margin:-5.5px auto 8px;"></div>
                <p style="font-size:9px;letter-spacing:0.12em;text-transform:uppercase;color:#2C2220;margin:0;font-weight:bold;">Tracking ready</p>
              </td>
              <td style="text-align:center;width:33.33%;border-top:2px solid #E8B4A8;">
                <div style="width:9px;height:9px;border-radius:50%;background:#E8B4A8;margin:-5.5px auto 8px;"></div>
                <p style="font-size:9px;letter-spacing:0.12em;text-transform:uppercase;color:#8C7B6E;margin:0;">Delivered</p>
              </td>
            </tr>
          </table>

          <div style="border:1px solid #E8B4A8;margin:0 0 28px;">
            <div style="padding:24px;text-align:center;">
              <p style="font-size:10px;letter-spacing:0.2em;text-transform:uppercase;color:#8C7B6E;margin:0 0 10px;">Tracking Number</p>
              <p style="font-size:22px;letter-spacing:0.2em;color:#2C2220;margin:0 0 6px;font-weight:400;">${escapeHtml(trackNum)}</p>
              <p style="font-size:11px;color:#8C7B6E;margin:0;">${carrierText}</p>
            </div>
            <a href="${escapeHtml(trackUrl)}"
               style="display:block;background:#2C2220;color:#FDF9F7;text-align:center;padding:18px;font-size:11px;letter-spacing:0.28em;text-transform:uppercase;text-decoration:none;">
              Track My Parcel &nbsp;→
            </a>
          </div>

          <p style="font-size:13px;color:#8C7B6E;line-height:1.8;margin:0 0 32px;text-align:center;">
            The Bodystrands tracking page opens with your details already filled in. You can also <a href="${escapeHtml(directUrl)}" style="color:#A0622A;">track directly with ${escapeHtml(carrierText)}</a>.
          </p>

          ${socialRowHtml()}

          <div style="text-align:center;padding-top:24px;border-top:1px solid #E8B4A8;">
            <p style="font-size:13px;color:#8C7B6E;line-height:1.9;margin:0 0 18px;">
              With love from our studio,<br><strong style="color:#2C2220;">The Bodystrands Team</strong>
            </p>
            <p style="font-size:11px;color:#8C7B6E;margin:0;line-height:1.8;">
              Questions? <a href="mailto:info@bodystrands.com" style="color:#A0622A;">info@bodystrands.com</a><br>
              Handcrafted stainless steel jewelry · Waterproof &amp; tarnish-resistant
            </p>
          </div>
        </div>
      </div>
    `,
  }), (emailId) => stripe.paymentIntents.update(session.payment_intent as string, {
      metadata: {
        tracking_number: trackNum,
        tracking_sent_at: new Date().toISOString(),
        tracking_carrier: carrier,
        tracking_email_id: emailId,
      },
    }));
  if (!result.ok) {
    console.error("Tracking workflow failed at", result.stage);
    return NextResponse.json({ error: result.message }, { status: 502 });
  }
  return NextResponse.json({ ok: true, emailId: result.emailId });
}
