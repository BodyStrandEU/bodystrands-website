export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { Resend } from "resend";
import { isValidToken, COOKIE_NAME } from "@/lib/auth";
import { buildOwnerOrderEmail } from "@/lib/ownerOrderEmail";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  httpClient: Stripe.createFetchHttpClient(),
});
const resend = new Resend(process.env.RESEND_API_KEY);

// Re-sends the owner "Cha-Ching" email for an existing paid order to info@bodystrands.com,
// subject-prefixed "[TEST]". Body: { sessionId?: string } — omit to use the latest paid order.
export async function POST(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token || !isValidToken(token)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { sessionId } = (await req.json().catch(() => ({}))) as { sessionId?: string };

  let session: Stripe.Checkout.Session | undefined;
  if (sessionId) {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } else {
    const list = await stripe.checkout.sessions.list({ limit: 20 });
    session = list.data.find((s) => s.payment_status === "paid");
  }
  if (!session || session.payment_status !== "paid") return NextResponse.json({ error: "No paid session found" }, { status: 404 });

  const email = await buildOwnerOrderEmail(stripe, session);
  const sent = await resend.emails.send({
    from:    "Bodystrands <info@bodystrands.com>",
    to:      "info@bodystrands.com",
    subject: `[TEST] ${email.subject}`,
    html:    email.html,
  });
  return NextResponse.json({
    sent: !sent.error,
    error: sent.error?.message,
    sessionId: session.id,
    lines: email.lines.map((l) => ({ name: l.name, variant: l.variant, qty: l.quantity, productId: l.productId })),
  });
}
