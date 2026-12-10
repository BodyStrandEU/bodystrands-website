import type { Metadata } from "next";
import Stripe from "stripe";
import { getOrderLines, verifyMakeSheetToken, absoluteUrl, lineImage, productPageUrl, type OrderLine } from "@/lib/orderSheet";
import { SIZE_GUIDE } from "@/lib/size-guide";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Make Sheet — Bodystrands",
  robots: { index: false, follow: false },
};

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  httpClient: Stripe.createFetchHttpClient(),
});

// "Gold Tone — Size: Plus 2 — Length: 40" → finish + labelled choices
function parseVariant(line: OrderLine): { finish?: string; choices: { label: string; value: string }[] } {
  const parts = (line.variant ?? "").split(" — ").map((s) => s.trim()).filter(Boolean);
  let finish: string | undefined;
  const choices: { label: string; value: string }[] = [];
  for (const part of parts) {
    const i = part.indexOf(": ");
    if (i > 0) choices.push({ label: part.slice(0, i), value: part.slice(i + 2) });
    else if (!finish) finish = part;
    else choices.push({ label: "Option", value: part });
  }
  return { finish, choices };
}

function Invalid() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-6 py-24 text-center">
      <div>
        <p className="text-[0.6rem] tracking-[0.35em] uppercase text-[#A0622A] mb-3">Bodystrands</p>
        <h1 className="font-heading text-4xl font-light text-[#2C2220] mb-3">Link not valid</h1>
        <p className="text-[0.8rem] text-[#8C7B6E]">Open the make sheet from the order email again.</p>
      </div>
    </div>
  );
}

export default async function MakeSheetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params;
  const { t } = await searchParams;
  if (!/^cs_(live|test)_[A-Za-z0-9]+$/.test(id) || !verifyMakeSheetToken(id, t)) return <Invalid />;

  let session: Stripe.Checkout.Session;
  let lines: OrderLine[];
  try {
    session = await stripe.checkout.sessions.retrieve(id);
    lines = await getOrderLines(stripe, id);
  } catch {
    return <Invalid />;
  }

  const giftWrap = session.metadata?.giftWrap === "yes";
  const giftNote = session.metadata?.giftNote ?? "";
  const orderRef = `BS-${session.id.slice(-8).toUpperCase()}`;
  const orderDate = new Date(session.created * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Lisbon" });
  const totalPieces = lines.reduce((n, l) => n + l.quantity, 0);

  return (
    <div className="max-w-3xl mx-auto px-5 pt-24 md:pt-32 pb-20 text-[#2C2220]">
      <p className="text-[0.6rem] tracking-[0.35em] uppercase text-[#A0622A] mb-2">Bodystrands · Make sheet</p>
      <h1 className="font-heading text-4xl md:text-5xl font-light mb-2">{orderRef}</h1>
      <p className="text-[0.8rem] text-[#8C7B6E] mb-8">
        {orderDate} · {totalPieces} piece{totalPieces === 1 ? "" : "s"} to make
      </p>

      {giftWrap && (
        <div className="border-2 border-[#A0622A] bg-[#FBF2EC] p-4 mb-4">
          <p className="text-[0.75rem] font-bold text-[#A0622A] mb-1">🎁 GIFT WRAP REQUESTED</p>
          <p className="text-[0.85rem] whitespace-pre-wrap">{giftNote ? `Note: “${giftNote}”` : "No note left."}</p>
        </div>
      )}

      <div className="space-y-6">
        {lines.map((line, idx) => {
          const p = line.product;
          const { finish, choices } = parseVariant(line);
          const img = lineImage(line);
          const sizes = p ? SIZE_GUIDE.filter((e) => e.productId === p.id) : [];
          const url = productPageUrl(line);
          return (
            <section key={idx} className="border border-[#E8B4A8] bg-white">
              <div className="flex gap-4 p-4 border-b border-[#E8B4A8]">
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt={line.name} width={120} height={120} className="w-28 h-28 md:w-32 md:h-32 object-cover border border-[#E8B4A8] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-[0.6rem] tracking-[0.25em] uppercase text-[#8C7B6E] mb-1">Piece {idx + 1} of {lines.length}{p ? ` · ${p.category}` : ""}</p>
                  <h2 className="font-heading text-2xl md:text-3xl font-light leading-tight mb-2">{line.name}</h2>
                  <p className="text-[0.85rem]"><strong>Quantity: {line.quantity}</strong></p>
                  {url && <a href={url} className="text-[0.7rem] text-[#A0622A] underline">View on website</a>}
                </div>
              </div>

              <div className="p-4 space-y-4">
                <table className="w-full text-[0.85rem]">
                  <tbody>
                    {finish && <tr><td className="py-1.5 pr-4 text-[#8C7B6E] w-36">Finish</td><td className="py-1.5 font-bold">{finish}</td></tr>}
                    {choices.map((c, i) => (
                      <tr key={i}><td className="py-1.5 pr-4 text-[#8C7B6E] w-36">{c.label}</td><td className="py-1.5 font-bold">{c.value}</td></tr>
                    ))}
                    {!finish && choices.length === 0 && <tr><td className="py-1.5 text-[#8C7B6E]" colSpan={2}>No finish or size options on this piece (standard version).</td></tr>}
                  </tbody>
                </table>

                {line.note && (
                  <div className="border-2 border-[#A0622A] bg-[#FBF2EC] p-3">
                    <p className="text-[0.75rem] font-bold text-[#A0622A] mb-1">📏 TAILORED FIT — customer measurements</p>
                    <p className="text-[0.85rem] whitespace-pre-wrap">{line.note}</p>
                  </div>
                )}

                {sizes.length > 0 && (
                  <div>
                    <p className="text-[0.6rem] tracking-[0.25em] uppercase text-[#8C7B6E] mb-1">Fits (from size guide)</p>
                    {sizes.map((s, i) => (
                      <p key={i} className="text-[0.85rem]">{s.minCm}–{s.maxCm} cm · {s.region}</p>
                    ))}
                  </div>
                )}

                {p?.specs && p.specs.length > 0 && (
                  <div>
                    <p className="text-[0.6rem] tracking-[0.25em] uppercase text-[#8C7B6E] mb-1">Specs</p>
                    <table className="w-full text-[0.8rem]">
                      <tbody>
                        {p.specs.map((s, i) => (
                          <tr key={i} className="border-t border-[#F1E3DC]">
                            <td className="py-1.5 pr-4 text-[#8C7B6E] w-36 align-top">{s.label}</td>
                            <td className="py-1.5">{s.value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {p?.description && (
                  <div>
                    <p className="text-[0.6rem] tracking-[0.25em] uppercase text-[#8C7B6E] mb-1">Description</p>
                    <p className="text-[0.8rem] leading-relaxed text-[#2C2220]/80">{p.fullDescription ?? p.description}</p>
                  </div>
                )}

                {p?.sizeGuideImage && (
                  <div>
                    <p className="text-[0.6rem] tracking-[0.25em] uppercase text-[#8C7B6E] mb-1">Size guide</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={absoluteUrl(p.sizeGuideImage)} alt={`${line.name} size guide`} className="w-full max-w-md border border-[#E8B4A8]" />
                  </div>
                )}

                {!p && (
                  <p className="text-[0.8rem] text-[#A0622A]">This item isn&apos;t in the catalogue any more — check the order in Stripe for its details.</p>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <p className="text-[0.65rem] text-[#8C7B6E] mt-10">Order {orderRef}. Shipping details are in the order email, not on this sheet.</p>
    </div>
  );
}
