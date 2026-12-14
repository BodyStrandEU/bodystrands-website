"use client";

import { useEffect, useState } from "react";
import { holidayShippingActive } from "@/lib/holiday-shipping";

// Cart note for the holiday processing time. Checked after mount so cached HTML never shows it
// past its end date. See lib/holiday-shipping.ts.
export default function HolidayShippingNote({ className = "" }: { className?: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => { setShow(holidayShippingActive()); }, []);
  if (!show) return null;
  return (
    <div
      role="status"
      className={`flex items-center gap-2 border border-[#A0622A]/40 bg-[#FDF9F7] px-3 py-2 text-[0.6rem] tracking-[0.12em] uppercase text-[#A0622A] ${className}`}
    >
      <span aria-hidden="true">📦</span>
      <span>Holiday shipping: your order ships within 1 business day</span>
    </div>
  );
}
