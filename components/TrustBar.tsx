"use client";

import { useCurrency } from "@/lib/currency-context";
import { useT } from "@/lib/i18n/useT";

const DOT = <span className="mx-4 text-[#A0622A]/60">✦</span>;

export default function TrustBar() {
  const { currency, format } = useCurrency();
  const { t } = useT();

  // US/CA get their own fixed native-currency thresholds instead of a converted EUR50 —
  // keep these two figures in sync by hand with lib/shipping.ts's US/CA freeThreshold.
  const shippingLine = currency === "USD"
    ? t("barShipUS")
    : currency === "CAD"
      ? t("barShipCA")
      : t("barShipEU", { price: format(50) });

  const ITEMS = [
    t("tbHandmade"),
    shippingLine,
    t("barDispatch"),
    t("barReturns"),
    t("barTarnish"),
    t("barWorldwide"),
  ];

  const items = [...ITEMS, ...ITEMS];

  return (
    <div className="bg-[#2C2220] text-[#E8B4A8] overflow-hidden py-2.5">
      <div className="flex marquee-track whitespace-nowrap">
        {items.map((item, i) => (
          <span key={i} className="inline-flex items-center text-[0.55rem] tracking-[0.22em] uppercase font-light flex-shrink-0">
            {item}{DOT}
          </span>
        ))}
      </div>
    </div>
  );
}
