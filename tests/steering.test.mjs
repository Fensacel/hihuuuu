import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    const info = next(specifier, context);
    return specifier.endsWith(".ts")
      ? { ...info, format: "module-typescript" }
      : info;
  },
});
const { LaneSwipe } = await import("../src/lib/weave3d/laneSwipe.ts");

test("a tap, small jitter and vertical swipe do not steer", () => {
  const swipe = new LaneSwipe(3, 180, 120, 390, 0);
  assert.equal(swipe.move(3, 180, 120), 0);
  assert.equal(swipe.move(3, 187, 120), 0);
  assert.equal(swipe.move(3, 210, 240), 0);
});
test("horizontal swipe commits one lane, a longer one can cross multiple", () => {
  for (const width of [320, 390, 820]) {
    const swipe = new LaneSwipe(7, 120, 30, width, 0);
    assert.equal(swipe.move(8, 260, 30), 0);
    assert.equal(swipe.move(7, 153, 32), 1);
    assert.equal(swipe.move(7, 150, 32), 1);
    assert.equal(swipe.move(7, 300, 38), 2);
    assert.equal(swipe.move(7, 340, 38), 2);
    assert.equal(swipe.move(7, 305, 38), 1);
    assert.equal(swipe.move(7, 10, 38), -2);
  }
});
test("a new swipe starts at the last target lane even mid-animation", () => {
  assert.equal(new LaneSwipe(1, 125, 20, 390, 1).move(1, 89, 20), 0);
  assert.equal(new LaneSwipe(2, 222, 20, 390, -2).move(2, 150, 20), -2);
});
