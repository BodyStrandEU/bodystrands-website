// Holiday processing time. One switch for everything that depends on it:
//  - top banner (components/Navbar.tsx) and cart note (components/HolidayShippingNote.tsx)
// Christmas-arrival badges are retired after the 2026 season; do not infer a new
// seasonal deadline from the calendar year without an explicitly approved window.
//  - Google Customer Reviews delivery estimate (app/(site)/api/session/route.ts)
//
// Dec 14 2026 (user): for the rest of the holidays orders are processed in 1 business day
// (normally 1-2). The pages that say "1-2 business days" (shipping, FAQ, product pages,
// emails) were left as is on purpose: 1 business day is inside that promise.
// To go back to normal: delete the HOLIDAY_PROCESSING line below (or let `until` pass).
export const HOLIDAY_PROCESSING = { days: 1, until: "2026-12-27T23:59:59Z" };

export const NORMAL_PROCESSING_DAYS_MAX = 2;

export function holidayShippingActive(now: number = Date.now()): boolean {
  return now <= Date.parse(HOLIDAY_PROCESSING.until);
}

/** Longest processing time (business days) the site currently promises. */
export function processingDaysMax(now: number = Date.now()): number {
  return holidayShippingActive(now) ? HOLIDAY_PROCESSING.days : NORMAL_PROCESSING_DAYS_MAX;
}
