import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const { deferredCardSlides } = createJiti(import.meta.url)("../lib/card-carousel.ts");
const slides = (n, active = 0, near = false, visited = [], touched = false) =>
  [...deferredCardSlides(n, active, near, new Set(visited), touched)].sort((a, b) => a - b);

test("server render and offscreen cards mount only the hero, including an override", () => {
  assert.deepEqual(slides(30), [0]);
  assert.deepEqual(slides(30, 12), [12]);
  assert.deepEqual(slides(0), []);
  assert.deepEqual(slides(1, 0, true), [0]);
});
test("nearby card preloads one next photo", () => {
  assert.deepEqual(slides(30, 0, true), [0, 1]);
  assert.deepEqual(slides(30, 29, true), [0, 29]);
});
test("interaction preserves a clicked or visited variant without rendering the whole gallery", () => {
  assert.deepEqual(slides(30, 17, true, [0, 17], true), [0, 16, 17, 18]);
  assert.deepEqual(slides(30, 0, true, [0, 17], true), [0, 1, 17, 29]);
  assert.deepEqual(slides(30, 29, false, [0, 29], true), [0, 28, 29]);
});
