import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const { activeSale, sitewideSalePercent, BOXING_WEEK_END, BOXING_WEEK_END_MS, boxingWeekCountdown } = jiti("../lib/sale.ts");
const { getSalePrice } = jiti("../lib/pricing.ts");

test("the site's real promotion changes at midnight Germany, not UTC midnight", () => {
  const midnightGermany = Date.parse("2027-01-02T00:00:00+01:00");
  assert.equal(BOXING_WEEK_END_MS, midnightGermany);
  assert.equal(BOXING_WEEK_END, "2027-01-01T23:00:00.000Z");
  assert.equal(activeSale(midnightGermany - 1).name, "Boxing Week Sale");
  assert.equal(sitewideSalePercent(midnightGermany - 1), 25);
  assert.equal(activeSale(midnightGermany).name, "Limited Time Sale");
  assert.equal(sitewideSalePercent(midnightGermany), 20);
  assert.equal(sitewideSalePercent(midnightGermany + 1), 20);
});

test("countdown derives from wall clock, rounds up seconds and never resets", () => {
  assert.equal(boxingWeekCountdown(BOXING_WEEK_END_MS - 3_661_000), "01:01:01");
  assert.equal(boxingWeekCountdown(BOXING_WEEK_END_MS - 1001), "00:00:02");
  assert.equal(boxingWeekCountdown(BOXING_WEEK_END_MS - 1000), "00:00:01");
  assert.equal(boxingWeekCountdown(BOXING_WEEK_END_MS - 1), "00:00:01");
  assert.equal(boxingWeekCountdown(BOXING_WEEK_END_MS), null);
  assert.equal(boxingWeekCountdown(BOXING_WEEK_END_MS + 86_400_000), null);
  assert.equal(boxingWeekCountdown(Date.parse("2026-12-25T23:59:59Z")), null);
});

test("checkout pricing uses the same transition, preserving larger item-level discounts", () => {
  const saved = Date.now;
  try {
    Date.now = () => BOXING_WEEK_END_MS - 1;
    assert.equal(getSalePrice({ price: 100 }), 75);
    Date.now = () => BOXING_WEEK_END_MS;
    assert.equal(getSalePrice({ price: 100 }), 80);
    assert.equal(getSalePrice({ price: 100, salePercent: 30 }), 70);
  } finally { Date.now = saved; }
});
