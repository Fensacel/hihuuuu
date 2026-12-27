import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
registerHooks({
  resolve(id, ctx, next) {
    if (id.endsWith(".ts"))
      return { ...next(id, ctx), format: "module-typescript" };
    return next(id, ctx);
  },
});
const {
  AdaptiveGraphics,
  followingLimit,
  pixelRatio,
  initialDistance,
  CLEARANCE,
  jakartaHour,
  daylight,
  crowdLevel,
} = await import("../src/lib/mapSimulation.ts");
test("WIB drives the day cycle and hub crowds peak at commute times", () => {
  assert.equal(jakartaHour(Date.parse("2026-12-22T10:30Z")), 17);
  assert.equal(daylight(17), "senja");
  assert.equal(daylight(23), "malam");
  assert.equal(daylight(8), "siang");
  assert.equal(crowdLevel(8, 5, false), 2);
  assert.ok(crowdLevel(8, 5, false) > crowdLevel(8, 1, false));
  assert.ok(crowdLevel(17, 1, true) > crowdLevel(13, 1, true));
  assert.equal(crowdLevel(23, 6, true), 0);
});
test("graphics resist isolated stalls, reduce load on slow screens and recover gradually", () => {
  const graphics = new AdaptiveGraphics(8, 8);
  assert.equal(graphics.level, "detail");
  graphics.sample(88);
  assert.equal(graphics.level, "detail");
  for (let i = 0; i < 160; i++) graphics.sample(52);
  assert.equal(graphics.level, "hemat");
  for (let i = 0; i < 30; i++) graphics.sample(16);
  assert.equal(graphics.level, "hemat");
  for (let i = 0; i < 1200; i++) graphics.sample(16);
  assert.equal(graphics.level, "detail");
  assert.equal(new AdaptiveGraphics(2, 2).level, "hemat");
  assert.ok(pixelRatio("hemat", 3) < pixelRatio("detail", 3));
});
test("fleet spacing leaves a safe gap without stopping half a kilometre early", () => {
  const bus = {
    id: "a",
    direction: "outbound",
    distanceMeters: 0,
    baseSpeedKmh: 32,
    speedKmh: 32,
  };
  const lead = { ...bus, id: "b", speedKmh: 0, distanceMeters: 400 };
  const fleet = [bus, lead];
  assert.equal(followingLimit(bus, fleet, 1000, true, 0.1), 32);
  lead.distanceMeters = 50;
  for (let i = 0; i < 500; i++) {
    const v = followingLimit(bus, fleet, 1000, true, 0.1);
    bus.distanceMeters += v / 36;
    assert.ok(lead.distanceMeters - bus.distanceMeters >= CLEARANCE - 1e-8);
  }
  assert.ok(bus.distanceMeters > 25);
  lead.direction = "inbound";
  assert.equal(followingLimit(bus, fleet, 1000, true, 0.1), 32);
  assert.equal(initialDistance(2, 4, 1200), 600);
});
test("the opposite terminal and a one-way loop cannot dispatch into an occupied origin", () => {
  const bus = {
    direction: "outbound",
    distanceMeters: 999,
    id: "a",
    baseSpeedKmh: 30,
  };
  const other = {
    ...bus,
    id: "b",
    direction: "inbound",
    distanceMeters: 3,
    speedKmh: 0,
  };
  assert.equal(followingLimit(bus, [bus, other], 1000, true, 0.1), 0);
  other.direction = "outbound";
  assert.equal(followingLimit(bus, [bus, other], 1000, false, 0.1), 0);
});
