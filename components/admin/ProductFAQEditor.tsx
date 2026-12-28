"use client";

import { getAutomaticProductFAQs, type FAQProduct, type ProductFAQ } from "@/lib/product-faq";

export default function ProductFAQEditor({ product, onChange }: {
  product: FAQProduct;
  onChange: (faq: ProductFAQ[] | undefined) => void;
}) {
  const custom = product.faq?.length ? product.faq : undefined;
  const items = custom ?? getAutomaticProductFAQs(product);
  const field = "w-full border border-[#d9c9be] rounded px-3 py-2 text-sm bg-white";
  return (
    <section className="space-y-3 border border-[#e4d6cd] rounded-lg p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Product FAQs</h2>
        <button type="button" className="text-sm underline" onClick={() => onChange(custom ? undefined : items.map(f => ({ ...f })))}>
          {custom ? "Use automatic FAQs" : "Customize automatic FAQs"}
        </button>
      </div>
      <p className="text-xs text-gray-600">
        {custom ? "Edit the English questions and answers below. Only include confirmed product facts. Localized pages keep their translated FAQs until refreshed." : "Automatically generated from confirmed product specifications and selectable options. Changes to those details update the FAQs automatically."}
      </p>
      {items.map((item, index) => (
        <div key={index} className="space-y-2 rounded border border-[#e4d6cd] p-3">
          {custom ? (
            <>
              <input aria-label={`Question ${index + 1}`} className={field} value={item.question} onChange={e => onChange(items.map((f, i) => i === index ? { ...f, question: e.target.value } : f))} />
              <textarea aria-label={`Answer ${index + 1}`} className={field} rows={3} value={item.answer} onChange={e => onChange(items.map((f, i) => i === index ? { ...f, answer: e.target.value } : f))} />
              <button type="button" className="text-xs text-red-700 underline" onClick={() => onChange(items.filter((_, i) => i !== index))}>Remove</button>
            </>
          ) : (<><p className="font-medium text-sm">{item.question}</p><p className="text-sm text-gray-600">{item.answer}</p></>)}
        </div>
      ))}
      <button type="button" className="rounded border border-[#d9c9be] px-3 py-2 text-sm" onClick={() => onChange([...items, { question: "", answer: "" }])}>+ Add question</button>
    </section>
  );
}
