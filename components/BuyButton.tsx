"use client";

import { useState } from "react";
import { useCart } from "@/lib/cart";
import { useT } from "@/lib/i18n/useT";

export default function BuyButton({
  productId,
  variant,
  groupSelections,
  measurementNote,
  disabled: externalDisabled,
  disabledMessage,
  secondary,
}: {
  productId: string;
  variant?: string;
  groupSelections?: Record<string, string>;
  measurementNote?: string;
  disabled?: boolean;
  disabledMessage?: string;
  secondary?: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState("");
  const { shippingCountry }   = useCart();
  const { t } = useT();

  async function handleBuy() {
    setLoading(true);
    setError("");

    if (typeof window !== "undefined") {
      const w = window as Window & { fbq?: (...a: unknown[]) => void; gtag?: (...a: unknown[]) => void };
      w.fbq?.("track", "InitiateCheckout");
      w.gtag?.("event", "begin_checkout", { currency: "EUR", items: [{ item_id: productId, item_variant: variant ?? "", quantity: 1 }] });
    }
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          variant,
          groupSelections,
          measurementNote,
          country:  shippingCountry || undefined,
          cancelPath: window.location.pathname,
        }),
      });
      const data = await res.json() as { url?: string; error?: string };
      if (data.url) {
        window.location.href = data.url;
      } else {
        setLoading(false);
        setError(data.error ?? t("buyError"));
      }
    } catch {
      setLoading(false);
      setError(t("connError"));
    }
  }

  const isDisabled = loading || externalDisabled;

  return (
    <div className="flex flex-col gap-2">
      <button
        onClick={handleBuy}
        disabled={isDisabled}
        title={externalDisabled && disabledMessage ? disabledMessage : undefined}
        className={`w-full text-center py-4 disabled:opacity-60 disabled:cursor-not-allowed transition-colors duration-200 ${
          secondary
            ? "btn-primary text-[0.6rem] tracking-[0.22em] uppercase py-3"
            : "btn-primary-filled"
        }`}
      >
        {loading ? t("processing") : t("buyNow")}
      </button>
      {error && (
        <p className="text-[0.6rem] tracking-wide text-[#A0622A] text-center">{error}</p>
      )}
    </div>
  );
}
