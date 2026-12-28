import { faqJsonLd, type ProductFAQ } from "@/lib/product-faq";

export default function ProductFAQSection({ faq, heading = "Frequently asked questions", language = "en" }: {
  faq: ProductFAQ[];
  heading?: string;
  language?: string;
}) {
  if (!faq.length) return null;
  return (
    <section className="mt-16 md:mt-24 max-w-3xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(faq, language)).replace(/</g, "\\u003c") }} />
      <h2 className="font-heading text-2xl md:text-3xl font-light text-[#2C2220] mb-6">{heading}</h2>
      <div className="divide-y divide-[#E8B4A8]/30 border-y border-[#E8B4A8]/30">
        {faq.map((f) => (
          <details key={f.question} className="group py-4">
            <summary className="cursor-pointer list-none flex justify-between gap-4 text-[#2C2220] font-body text-sm md:text-base">
              {f.question}<span aria-hidden="true" className="text-[#A0622A] transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-sm md:text-base font-light leading-relaxed text-[#8C7B6E]">{f.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
