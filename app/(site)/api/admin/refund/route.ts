export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { Resend } from "resend";
import { isValidToken, COOKIE_NAME } from "@/lib/auth";
import { socialRowHtml } from "@/lib/emailSocial";

// Explicit fetch-based HTTP client — required for Stripe's SDK under the Cloudflare Workers runtime.
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  httpClient: Stripe.createFetchHttpClient(),
});
const resend = new Resend(process.env.RESEND_API_KEY);

function checkAuth(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  return !!token && isValidToken(token);
}

const SYMBOL: Record<string, string> = { EUR: "€", USD: "$", GBP: "£", CHF: "CHF " };
const money = (cents: number, cur: string) => `${SYMBOL[cur] ?? cur + " "}${(cents / 100).toFixed(2)}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// One-click refund from the admin Orders page (Nov 30, 2026).
// Body: { sessionId, amount? } — amount in major units (e.g. 46.25); omit for a full refund of what is left.
// Refunds through Stripe, then emails the buyer a confirmation. The email is only sent after Stripe accepts the refund.
export async function POST(req: NextRequest) {
  if (!checkAuth(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { sessionId, amount } = (await req.json()) as { sessionId?: string; amount?: number };
  if (!sessionId) return NextResponse.json({ error: "Missing sessionId" }, { status: 400 });

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid" || typeof session.payment_intent !== "string") {
    return NextResponse.json({ error: "This order has no completed payment to refund" }, { status: 400 });
  }

  const pi = await stripe.paymentIntents.retrieve(session.payment_intent, { expand: ["latest_charge"] });
  const charge = pi.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
  if (!charge) return NextResponse.json({ error: "No charge found for this order" }, { status: 400 });

  const remaining = charge.amount - charge.amount_refunded;
  if (remaining <= 0) return NextResponse.json({ error: "This order is already fully refunded" }, { status: 400 });

  let cents = remaining;
  if (amount !== undefined && amount !== null) {
    cents = Math.round(Number(amount) * 100);
    if (!Number.isFinite(cents) || cents <= 0) return NextResponse.json({ error: "Enter an amount above 0" }, { status: 400 });
    if (cents > remaining) {
      return NextResponse.json({ error: `Only ${money(remaining, charge.currency.toUpperCase())} is left to refund` }, { status: 400 });
    }
  }

  const currency = charge.currency.toUpperCase();
  let refund: Stripe.Refund;
  try {
    // Idempotency key: a double click (or retry) with the same amount against the same refunded-so-far
    // state returns the same refund instead of creating a second one.
    refund = await stripe.refunds.create(
      { payment_intent: pi.id, amount: cents, reason: "requested_by_customer" },
      { idempotencyKey: `admin-refund-${pi.id}-${charge.amount_refunded}-${cents}` },
    );
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Stripe refused the refund" }, { status: 502 });
  }

  const full = cents === remaining && charge.amount_refunded === 0;
  const totalRefunded = charge.amount_refunded + cents;

  // Confirmation email
  const email = session.customer_details?.email;
  const FROM = process.env.RESEND_FROM_EMAIL;
  const firstName = esc((session.customer_details?.name || "there").split(" ")[0]);
  const productName = esc(session.metadata?.productName ?? "your order");
  let emailSent = false;
  let emailError: string | null = null;
  if (!email || !FROM) {
    emailError = "No customer email or FROM address configured";
  } else {
    try {
      await resend.emails.send({
        from: `Bodystrands <${FROM}>`,
        to: email,
        subject: full ? "Your Bodystrands refund is on its way" : "Your Bodystrands partial refund is on its way",
        html: `
      <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#2C2220;background:#FDF9F7;">
        <div style="height:5px;background:linear-gradient(90deg,#E8B4A8,#A0622A);"></div>
        <div style="padding:48px 40px;">
          <p style="font-size:11px;letter-spacing:0.35em;text-transform:uppercase;color:#A0622A;text-align:center;margin:0 0 6px;">Bodystrands</p>
          <div style="width:28px;height:1px;background:#E8B4A8;margin:0 auto 28px;"></div>

          <h1 style="font-weight:300;font-size:28px;margin:0 0 16px;line-height:1.3;text-align:center;">Hi ${firstName}, your refund is issued</h1>
          <p style="font-size:14px;color:#8C7B6E;margin:0 0 28px;line-height:1.9;text-align:center;">
            We have ${full ? "fully" : "partially"} refunded your order of <strong style="color:#2C2220;">${productName}</strong>.
          </p>

          <div style="border:1px solid #E8B4A8;padding:24px;text-align:center;margin:0 0 28px;">
            <p style="font-size:10px;letter-spacing:0.2em;text-transform:uppercase;color:#8C7B6E;margin:0 0 10px;">Amount refunded</p>
            <p style="font-size:26px;letter-spacing:0.05em;color:#2C2220;margin:0 0 6px;">${money(cents, currency)}</p>
            <p style="font-size:11px;color:#8C7B6E;margin:0;">to your original payment method</p>
          </div>

          <p style="font-size:13px;color:#8C7B6E;line-height:1.8;margin:0 0 32px;text-align:center;">
            Your bank usually shows it within 5–10 business days, depending on the bank.
          </p>

          ${socialRowHtml()}

          <div style="text-align:center;padding-top:24px;border-top:1px solid #E8B4A8;">
            <p style="font-size:13px;color:#8C7B6E;line-height:1.9;margin:0 0 18px;">
              With love from our studio,<br><strong style="color:#2C2220;">The Bodystrands Team</strong>
            </p>
            <p style="font-size:11px;color:#8C7B6E;margin:0;line-height:1.8;">
              Questions? <a href="mailto:info@bodystrands.com" style="color:#A0622A;">info@bodystrands.com</a>
            </p>
          </div>
        </div>
      </div>`,
      });
      emailSent = true;
    } catch (e) {
      emailError = e instanceof Error ? e.message : "Email failed";
    }
  }

  // Remember the email on the PaymentIntent so the Orders page can show it
  await stripe.paymentIntents
    .update(pi.id, { metadata: { refund_email_sent_at: emailSent ? new Date().toISOString() : "" } })
    .catch(() => {});

  return NextResponse.json({
    ok: true,
    refundId: refund.id,
    refunded: cents / 100,
    totalRefunded: totalRefunded / 100,
    remaining: (remaining - cents) / 100,
    emailSent,
    emailError,
  });
}
