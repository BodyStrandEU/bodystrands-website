"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/lib/i18n/config";
import { activeSale, boxingWeekCountdown, BOXING_WEEK_END_MS, type SalePhase } from "@/lib/sale";
import { holidayShippingActive } from "@/lib/holiday-shipping";

const COPY: Record<Locale, { boxing: string; limited: string; off: string; storewide: string; endsIn: string; endsAt: string; shop: string }> = {
  en: { boxing: "Boxing Week Sale", limited: "Limited Time Sale", off: "{percent}% off", storewide: "storewide", endsIn: "Ends in", endsAt: "Ends at midnight (CET)", shop: "Shop the sale" },
  fr: { boxing: "Offre Boxing Week", limited: "Offre à durée limitée", off: "-{percent} %", storewide: "sur tout le site", endsIn: "Se termine dans", endsAt: "Se termine à minuit (CET)", shop: "Voir les offres" },
  de: { boxing: "Boxing Week Sale", limited: "Zeitlich begrenztes Angebot", off: "{percent} % Rabatt", storewide: "auf alles", endsIn: "Endet in", endsAt: "Endet um Mitternacht (MEZ)", shop: "Jetzt shoppen" },
  es: { boxing: "Ofertas Boxing Week", limited: "Oferta por tiempo limitado", off: "{percent}% de descuento", storewide: "en toda la tienda", endsIn: "Termina en", endsAt: "Termina a medianoche (CET)", shop: "Ver ofertas" },
  it: { boxing: "Saldi Boxing Week", limited: "Offerta a tempo limitato", off: "{percent}% di sconto", storewide: "su tutto il sito", endsIn: "Termina tra", endsAt: "Termina a mezzanotte (CET)", shop: "Scopri le offerte" },
  pt: { boxing: "Promoção Boxing Week", limited: "Promoção por tempo limitado", off: "{percent}% de desconto", storewide: "em toda a loja", endsIn: "Termina em", endsAt: "Termina à meia-noite (CET)", shop: "Ver ofertas" },
  nl: { boxing: "Boxing Week Sale", limited: "Tijdelijke aanbieding", off: "{percent}% korting", storewide: "op alles", endsIn: "Eindigt over", endsAt: "Eindigt om middernacht (CET)", shop: "Bekijk de sale" },
};

type Props = {
  initialSale: SalePhase | null;
  initialHolidayShipping: boolean;
  scrolled: boolean;
  locale: Locale;
  shippingLineFull: string;
  shippingLineShort: string;
};

export default function SaleAnnouncement({ initialSale, initialHolidayShipping, scrolled, locale, shippingLineFull, shippingLineShort }: Props) {
  // Stable, server-provided first render prevents a cached page's countdown
  // causing hydration mismatches. The browser immediately checks the real clock.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      if (timer) clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      if (current < BOXING_WEEK_END_MS && activeSale(current)?.name === "Boxing Week Sale") {
        timer = setTimeout(tick, 1000 - (current % 1000));
      }
    };
    timer = setTimeout(tick, 0);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const sale = now === null ? initialSale : activeSale(now);
  const holiday = now === null ? initialHolidayShipping : holidayShippingActive(now);
  const copy = COPY[locale] ?? COPY.en;
  const isBoxing = sale?.name === "Boxing Week Sale";
  const countdown = isBoxing && now !== null ? boxingWeekCountdown(now) : null;
  const saleName = isBoxing ? copy.boxing : sale?.name === "Limited Time Sale" ? copy.limited : sale?.name;

  return (
    <div className={`overflow-hidden transition-all duration-300 ${sale ? "bg-[#A0622A]" : "bg-[#2C2220]"} ${
      scrolled ? "max-h-0 opacity-0" : sale ? "max-h-20 opacity-100" : "max-h-12 opacity-100"
    }`}>
      {sale ? (
        <Link href="/sales" className="block text-center px-2.5 py-2 sm:px-4 sm:py-2.5 text-[#FDF9F7]">
          <span className="block text-[0.68rem] sm:text-[0.8rem] font-medium tracking-[0.07em] sm:tracking-[0.18em] uppercase leading-tight">
            {saleName} · {copy.off.replace("{percent}", String(sale.percent))}{sale.endLabel ? ` ${copy.storewide}` : ""}
          </span>
          {isBoxing ? (
            <span className="mt-1 flex items-center justify-center gap-2 text-[0.65rem] sm:text-[0.72rem] leading-tight tracking-[0.05em] sm:tracking-[0.1em]">
              {countdown ? <>
                <span aria-hidden="true">{copy.endsIn} <span data-sale-countdown className="font-semibold tabular-nums whitespace-nowrap">{countdown}</span></span>
                <span className="sr-only">{copy.endsAt}</span>
              </> : <span>{copy.endsAt}</span>}
              <span className="hidden sm:inline text-[#FDF9F7]/90">· {copy.shop}</span>
            </span>
          ) : sale.endLabel ? (
            <span className="block text-[0.55rem] tracking-[0.12em] uppercase text-[#FDF9F7]/90 mt-0.5">
              Ends {sale.endLabel} · {copy.shop}
            </span>
          ) : null}
          {holiday && (
            <span className="block text-[0.5rem] sm:text-[0.55rem] tracking-[0.2em] uppercase text-[#FDF9F7]/90 mt-0.5">
              Holiday shipping · Orders ship in 1 business day
            </span>
          )}
        </Link>
      ) : (
        <p className="text-[0.52rem] tracking-[0.14em] sm:tracking-[0.22em] whitespace-nowrap uppercase text-[#E8B4A8]/70 text-center py-2.5 px-4">
          Handmade&nbsp;&nbsp;·&nbsp;&nbsp;{holiday ? "Ships in 1 Business Day" : "Ships in 1–2 Days"}&nbsp;&nbsp;·&nbsp;&nbsp;
          <span className="hidden sm:inline">{shippingLineFull}</span>
          <span className="sm:hidden">{shippingLineShort}</span>
        </p>
      )}
    </div>
  );
}
