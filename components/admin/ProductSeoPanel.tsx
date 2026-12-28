"use client";
import { useMemo } from "react";
import type { Product } from "@/lib/products";
import { INFOGRAPHIC_IMAGES } from "@/lib/products";
import { getProductMetaFields } from "@/lib/product-metadata";
import { getProductSeoScore } from "@/lib/product-seo-score";
import { getProductFAQs } from "@/lib/product-faq";

type Props = { product: Product; onAltTextChange: (value: string | undefined) => void };
export default function ProductSeoPanel({ product, onAltTextChange }: Props) {
  const metadata = useMemo(() => getProductMetaFields(product), [product]);
  const { score, checks } = useMemo(() => getProductSeoScore({ ...product, faq: getProductFAQs(product) }, metadata, INFOGRAPHIC_IMAGES), [product, metadata]);
  const color = score >= 85 ? "#16803d" : score >= 60 ? "#A0622A" : "#b45309";
  return (
    <section aria-label="SEO readiness" style={{ background: "var(--admin-surface)", border: "1px solid var(--admin-border)", borderRadius: 8, padding: "1.25rem", marginBottom: "1.5rem", color: "var(--admin-text)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: "0.9rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>SEO readiness</h2>
        <strong aria-live="polite" style={{ color, fontSize: "1.3rem" }}>{score}<span style={{ color: "var(--admin-muted)", fontWeight: 400, fontSize: "0.85rem" }}>/100</span></strong>
      </div>
      <progress value={score} max={100} aria-label="SEO content readiness score" style={{ width: "100%", margin: "0.65rem 0 0.3rem", height: 10, accentColor: color }} />
      <p style={{ fontSize: "0.75rem", margin: "0.3rem 0 1rem", color: "var(--admin-muted)" }}>
        Live draft checklist, not a Google ranking score or publishing requirement. It never rewrites your titles, descriptions or URLs.
      </p>
      <div style={{ background: "var(--admin-surface2)", border: "1px solid var(--admin-border)", borderRadius: 5, padding: "0.8rem", marginBottom: "1rem", overflowWrap: "anywhere" }}>
        <p style={{ margin: "0 0 0.3rem", fontSize: "0.72rem", color: "var(--admin-muted)" }}>English search preview • {metadata.titleOverridden || metadata.descriptionOverridden ? "existing Search Console metadata override" : "generated from catalog fields"}</p>
        <div style={{ fontSize: "0.8rem", color: "var(--admin-muted)" }}>www.bodystrands.com/shop/{product.id || "product-id"}</div>
        <strong style={{ display: "block", fontSize: "1rem", color: "var(--admin-text)", margin: "0.35rem 0" }}>{metadata.title}</strong>
        <p style={{ fontSize: "0.83rem", margin: 0, lineHeight: 1.5, color: "var(--admin-text2)" }}>{metadata.description}</p>
        {(metadata.titleOverridden || metadata.descriptionOverridden) && <p style={{ color: "var(--admin-muted)", fontSize: "0.72rem", margin: "0.55rem 0 0" }}>The saved override remains in effect; ordinary product edits won't replace it.</p>}
      </div>
      <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 500, color: "var(--admin-text2)", marginBottom: "0.35rem" }} htmlFor="product-alt-text">Product image alt text (optional)</label>
      <textarea id="product-alt-text" value={product.altText ?? ""} onChange={e => onAltTextChange(e.target.value.trim() ? e.target.value : undefined)} placeholder="Describe the actual jewelry, finish and visible design." style={{ display: "block", width: "100%", boxSizing: "border-box", minHeight: 62, resize: "vertical", background: "var(--admin-surface)", color: "var(--admin-text)", border: "1px solid var(--admin-border2)", borderRadius: 4, padding: "0.55rem", fontSize: "0.82rem" }} />
      <p style={{ color: "var(--admin-muted)", fontSize: "0.72rem", margin: "0.35rem 0 1rem" }}>Used for product images and, where no description override exists, the generated search description. Edit only if it describes the real piece accurately.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))", gap: "0.65rem" }}>
        {checks.map(check => (
          <div key={check.id} style={{ border: "1px solid var(--admin-border)", borderRadius: 5, padding: "0.75rem", minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem", fontSize: "0.8rem", fontWeight: 600 }}>
              <span>{check.points === check.max ? "✓" : check.points ? "◐" : "○"} {check.label}</span>
              <span style={{ flexShrink: 0, color: check.points === check.max ? "#16803d" : "var(--admin-muted)" }}>{check.points}/{check.max}</span>
            </div>
            <p style={{ fontSize: "0.73rem", color: "var(--admin-muted)", lineHeight: 1.5, margin: "0.4rem 0 0" }}>{check.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
