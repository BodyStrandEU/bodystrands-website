"use client";

import { useEffect, useState } from "react";
import { getShippingRate } from "@/lib/shipping";
import { processingDaysMax } from "@/lib/holiday-shipping";

// Processing time comes from lib/holiday-shipping.ts: 1 business day over the holidays,
// otherwise the 1–2 business days published on /shipping and the FAQ (so 2 as the worst case).

// Last day a parcel can land and still count as "before Christmas" (Dec 24, inclusive).
const DEADLINE_MONTH = 11; // December (0-indexed)
const DEADLINE_DAY = 24;

function isWeekend(d: Date) {
  const day = d.getDay();
  return day === 0 || day === 6;
}

// Business days only (Mon–Fri). Public holidays are not modelled, which is why the
// "should arrive" wording exists for anything that isn't comfortably early.
function addBusinessDays(from: Date, n: number): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  // An order placed on a weekend starts being prepared on Monday.
  while (isWeekend(d)) d.setDate(d.getDate() + 1);
  let left = n;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    if (!isWeekend(d)) left--;
  }
  return d;
}

// Only true when even the slowest case (the longest processing time + the longest delivery estimate) lands
// by Dec 24. Anything uncertain returns false and the box is simply not shown.
export function arrivesBeforeChristmas(countryCode: string, today: Date = new Date()): boolean {
  const deadline = new Date(today.getFullYear(), DEADLINE_MONTH, DEADLINE_DAY, 23, 59, 59);
  if (today > deadline) return false;
  const deliveryMax = getShippingRate(countryCode, 0).deliveryMax;
  return addBusinessDays(today, processingDaysMax(today.getTime()) + deliveryMax) <= deadline;
}

export default function ChristmasArrivalBadge({ country, className = "" }: { country: string; className?: string }) {
  // Computed after mount so the server-rendered HTML (cached) never shows a stale date.
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(country ? arrivesBeforeChristmas(country) : false);
  }, [country]);

  if (!show) return null;

  return (
    <div
      role="status"
      className={`flex items-center gap-2 border border-[#4F7A55]/40 bg-[#EAF3EA] px-3 py-2 text-[0.6rem] tracking-[0.12em] uppercase text-[#2F5A36] ${className}`}
    >
      <span aria-hidden="true">🎄</span>
      <span>Arrives before Christmas</span>
    </div>
  );
}
