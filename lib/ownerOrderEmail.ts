import type Stripe from "stripe";
import { getOrderLines, makeSheetUrl, productPageUrl, lineImage, escapeHtml, type OrderLine } from "@/lib/orderSheet";

// The "Cha-Ching" owner email. Shared by the Stripe webhook and the admin resend/test endpoint
// so both always produce the same thing.
export async function buildOwnerOrderEmail(stripe: Stripe, session: Stripe.Checkout.Session): Promise<{ subject: string; html: string; lines: OrderLine[] }> {
  const lines = await getOrderLines(stripe, session.id);

  const amountTotal = ((session.amount_total ?? 0) / 100).toFixed(2);
  const currency    = (session.currency ?? "eur").toUpperCase();
  const giftWrap    = session.metadata?.giftWrap === "yes";
  const giftNote    = session.metadata?.giftNote ?? "";
  const measurementNote = session.metadata?.measurementNote ?? "";
  const customerEmail = session.customer_details?.email ?? "—";
  const customerName  = session.customer_details?.name ?? "—";
  const productName   = session.metadata?.productName ?? lines.map((l) => l.name).join(", ") ?? "Unknown product";

  // Where the parcel goes: the shipping address the buyer entered, not the card-holder's billing address.
  const address       = session.collected_information?.shipping_details?.address || session.customer_details?.address;
  const recipientName = session.collected_information?.shipping_details?.name;
  const addressLine   = address
    ? [recipientName, address.line1, address.line2, address.city, address.postal_code, address.country].filter(Boolean).join(", ")
    : "—";

  const orderDate = new Date(session.created * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Lisbon" });
  const orderRef  = `BS-${session.id.slice(-8).toUpperCase()}`;
  const sheetUrl  = makeSheetUrl(session.id);
  const pieces    = lines.reduce((n, l) => n + l.quantity, 0);

  const itemRows = lines.map((l) => {
    const img = lineImage(l);
    const url = productPageUrl(l);
    const details = (l.variant ?? "").split(" — ").filter(Boolean).map(escapeHtml).join(" · ");
    return `
      <tr>
        <td style="padding:10px 0;border-top:1px solid #F1E3DC;width:76px;vertical-align:top;">
          ${img ? `<img src="${img}" alt="${escapeHtml(l.name)}" width="64" height="64" style="width:64px;height:64px;object-fit:cover;border:1px solid #E8B4A8;" />` : ""}
        </td>
        <td style="padding:10px 0;border-top:1px solid #F1E3DC;vertical-align:top;font-size:14px;">
          <strong>${url ? `<a href="${url}" style="color:#2C2220;text-decoration:none;">${escapeHtml(l.name)}</a>` : escapeHtml(l.name)}</strong>${l.quantity > 1 ? ` × ${l.quantity}` : ""}
          ${details ? `<br><span style="font-size:12px;color:#8C7B6E;">${details}</span>` : ""}
          ${l.note ? `<br><span style="font-size:12px;color:#A0622A;">📏 ${escapeHtml(l.note)}</span>` : ""}
        </td>
      </tr>`;
  }).join("");

  const subject = `${giftWrap ? "🎁 " : ""}Cha-Ching! 💰 ${productName} (${currency} ${amountTotal})`;

  const html = `
        <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;color:#2C2220;">
          <h2 style="font-weight:300;letter-spacing:0.05em;border-bottom:1px solid #E8B4A8;padding-bottom:12px;">
            New Order Received
          </h2>
          <table style="width:100%;border-collapse:collapse;margin:8px 0 4px;">${itemRows}</table>
          <p style="text-align:center;margin:20px 0 6px;">
            <a href="${sheetUrl}" style="display:inline-block;background:#2C2220;color:#FDF9F7;padding:12px 28px;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;text-decoration:none;">Open Make Sheet</a>
          </p>
          <p style="text-align:center;font-size:11px;color:#8C7B6E;margin:0 0 16px;">
            All ${pieces} piece${pieces === 1 ? "" : "s"} with finish, size, measurements and specs, on one page.
          </p>
          ${giftWrap ? `
          <div style="border:2px solid #A0622A;background:#FBF2EC;padding:16px 20px;margin:16px 0;">
            <p style="font-size:13px;font-weight:bold;color:#A0622A;margin:0 0 6px;">🎁 GIFT WRAP REQUESTED</p>
            ${giftNote ? `<p style="font-size:13px;color:#2C2220;margin:0;white-space:pre-wrap;">Note: "${escapeHtml(giftNote)}"</p>` : `<p style="font-size:13px;color:#8C7B6E;margin:0;">No note left.</p>`}
          </div>
          ` : ""}
          ${measurementNote ? `
          <div style="border:2px solid #A0622A;background:#FBF2EC;padding:16px 20px;margin:16px 0;">
            <p style="font-size:13px;font-weight:bold;color:#A0622A;margin:0 0 6px;">📏 TAILORED FIT REQUESTED</p>
            <p style="font-size:13px;color:#2C2220;margin:0;white-space:pre-wrap;">${escapeHtml(measurementNote)}</p>
          </div>
          ` : ""}
          <table style="width:100%;border-collapse:collapse;margin:20px 0;">
            <tr>
              <td style="padding:8px 0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#8C7B6E;width:120px;">Amount</td>
              <td style="padding:8px 0;font-size:14px;font-weight:bold;color:#A0622A;">${currency} ${amountTotal}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#8C7B6E;">Customer</td>
              <td style="padding:8px 0;font-size:14px;">${escapeHtml(customerName)}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#8C7B6E;">Email</td>
              <td style="padding:8px 0;font-size:14px;"><a href="mailto:${customerEmail}" style="color:#A0622A;">${customerEmail}</a></td>
            </tr>
            <tr>
              <td style="padding:8px 0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#8C7B6E;">Ship to</td>
              <td style="padding:8px 0;font-size:14px;">${escapeHtml(addressLine)}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#8C7B6E;">Date</td>
              <td style="padding:8px 0;font-size:14px;">${orderDate}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#8C7B6E;">Order #</td>
              <td style="padding:8px 0;font-size:14px;font-weight:bold;">${orderRef}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#8C7B6E;">Session ID</td>
              <td style="padding:8px 0;font-size:11px;color:#8C7B6E;">${session.id}</td>
            </tr>
          </table>
          <p style="font-size:12px;color:#8C7B6E;margin-top:24px;border-top:1px solid #E8B4A8;padding-top:16px;">
            View in Stripe: <a href="https://dashboard.stripe.com/payments/${session.payment_intent}" style="color:#A0622A;">Open dashboard</a>
          </p>
        </div>
      `;
  return { subject, html, lines };
}
