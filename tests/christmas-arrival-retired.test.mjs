import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

// Seasonal arrival promises must not recur automatically from the calendar year.
test("retired Christmas arrival badge is absent from product and checkout UI", () => {
  assert.equal(existsSync(new URL("../components/ChristmasArrivalBadge.tsx", import.meta.url)), false);
  for (const file of ["ProductPageClient.tsx", "CartDrawer.tsx"]) {
    const source = readFileSync(new URL("../components/" + file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /ChristmasArrivalBadge|Arrives before Christmas/i);
    assert.match(source, /getShippingRate\(shippingCountry,/);
  }
});
