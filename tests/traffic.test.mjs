import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { Box3 } from "three";
registerHooks({
  resolve(spec, ctx, next) {
    if (
      /^\.\.?\//.test(spec) &&
      ctx.parentURL?.includes("/src/lib/") &&
      !spec.endsWith(".ts")
    )
      spec += ".ts";
    const info = next(spec, ctx);
    return spec.endsWith(".ts")
      ? { ...info, format: "module-typescript" }
      : info;
  },
});
const { TrafficFlow, DIMENSIONS } = await import(
  "../src/lib/weave3d/trafficFlow.ts"
);
const { createTrafficVehicleMesh } = await import(
  "../src/lib/weave3d/assetFactory.ts"
);
const {
  WEAVE_MAPS,
  GAME_MODES,
  buildStageConfig,
  BUSWAY_LANE,
  LANE_WIDTH,
  hasBusway,
} = await import("../src/lib/weave3d/gameConfig.ts");
function seeded(seed = 8) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
test("traffic meshes are grounded and fit their collision boxes", () => {
  for (const [type, { halfW, halfL }] of Object.entries(DIMENSIONS)) {
    for (let variant = 0; variant < 3; variant++) {
      const model = createTrafficVehicleMesh(type, variant);
      const bounds = new Box3().setFromObject(model, true);
      assert.ok(Math.abs(bounds.min.y) < 0.015, type + " floats");
      assert.ok(
        bounds.max.x < halfW + 0.16 && bounds.min.x > -halfW - 0.16,
        type + " width",
      );
      assert.ok(
        bounds.max.z < halfL + 0.16 && bounds.min.z > -halfL - 0.16,
        type + " length",
      );
      if (type === "ojol")
        assert.ok(bounds.max.y > 1.54 && model.children.length <= 5);
    }
  }
});
for (const map of WEAVE_MAPS)
  test(map.id + " has local traffic, clearance and an opening", () => {
    const flow = new TrafficFlow(seeded());
    const stage = buildStageConfig(map.id, 7);
    flow.reset(stage, GAME_MODES.sibuk);
    const seen = new Set();
    assert.ok(flow.active.some((v) => v.z > -35 && v.z < 0));
    for (let i = 0; i < 1500; i++) {
      flow.update(1 / 30, i % 300 < 240 ? 46 : 68);
      const vehicles = flow.active;
      const blocked = new Set();
      for (const [j, v] of vehicles.entries()) {
        seen.add(v.type);
        if (hasBusway(map.id))
          assert.equal(v.x > 1.5 * LANE_WIDTH, v.type === "slowBus");
        assert.ok(
          Math.abs(v.x) <= 2 * LANE_WIDTH + 0.3 && Number.isFinite(v.speed),
        );
        if (Math.abs(v.z) < v.halfL + 3.1)
          for (let lane = -2; lane <= 2; lane++) {
            if (Math.abs(lane * LANE_WIDTH - v.x) < v.halfW + 0.84)
              blocked.add(lane);
          }
        for (let k = j + 1; k < vehicles.length; k++) {
          const b = vehicles[k];
          assert.ok(
            Math.abs(v.x - b.x) >= v.halfW + b.halfW ||
              Math.abs(v.z - b.z) >= v.halfL + b.halfL,
            v.type + " overlaps " + b.type,
          );
        }
      }
      assert.ok(blocked.size < 5);
    }
    if (map.id === "skyway") assert.deepEqual([...seen], ["slowBus"]);
    else if (map.id === "becakayu_rain") {
      for (const t of seen)
        assert.ok(["car", "taxi", "truck", "slowBus"].includes(t));
      assert.ok(seen.has("truck") && seen.has("car"));
    } else {
      assert.ok(
        seen.has("ojol") &&
          seen.has("motor") &&
          seen.has("car") &&
          seen.has("slowBus"),
      );
      if (map.id === "pasar_minggu")
        assert.ok(seen.has("bajaj") && seen.has("angkot"));
    }
  });
test("rush hour is denser and scooters filter between lanes", () => {
  const stage = buildStageConfig("pasar_minggu", 1);
  const count = [];
  for (const mode of [GAME_MODES.santai, GAME_MODES.sibuk]) {
    const traffic = new TrafficFlow(seeded());
    traffic.reset(stage, mode);
    let total = 0,
      filter = false,
      braked = false,
      blink = false;
    for (let i = 0; i < 1200; i++) {
      traffic.update(1 / 30, 28);
      total += traffic.active.length;
      filter ||= traffic.active.some(
        (v) =>
          ["ojol", "motor"].includes(v.type) &&
          Math.abs((v.x / LANE_WIDTH) % 1) > 0.42,
      );
      braked ||= traffic.active.some((v) => v.braking);
      blink ||= traffic.active.some((v) => v.signal !== 0);
    }
    assert.ok(filter && braked && blink);
    count.push(total);
  }
  assert.ok(count[1] > count[0] * 1.18);
  assert.equal(BUSWAY_LANE, 2);
});
test("traffic resets without leftover meshes and a collision is counted once", async () => {
  const { TrafficManager } = await import(
    "../src/lib/weave3d/trafficManager.ts"
  );
  const { Scene } = await import("three");
  const { getVehicleConfig } = await import("../src/lib/weave3d/gameConfig.ts");
  const scene = new Scene();
  const manager = new TrafficManager(scene);
  const mode = GAME_MODES.santai;
  manager.reset(buildStageConfig("pasar_minggu", 1), mode);
  const player = { x: -LANE_WIDTH, speed: 28, recoveryTimer: 0 };
  const vehicle = getVehicleConfig("classic");
  let crashes = 0;
  const events = {
    onCrash() {
      crashes++;
      player.recoveryTimer = 1.6;
    },
    onNearMiss() {},
    onComebackBoost() {},
  };
  for (let i = 0; i < 75; i++)
    manager.update(1 / 60, player, vehicle, mode, events);
  assert.equal(crashes, 1);
  manager.reset();
  assert.equal(scene.children.length, 0);
  manager.reset(buildStageConfig("skyway", 3), mode);
  assert.ok(scene.children.length > 0);
  manager.dispose();
  assert.equal(scene.children.length, 0);
});

test("ordinary lane changes blink before crossing the lane line", () => {
  const traffic = new TrafficFlow(seeded(29));
  traffic.reset(buildStageConfig("sudirman", 1), GAME_MODES.santai);
  const warned = new Map();
  let merged = 0;
  for (let i = 0; i < 3600; i++) {
    traffic.update(1 / 30, 28);
    for (const v of traffic.active) {
      if (v.signal && !warned.has(v)) warned.set(v, i);
      if (v.changed && !v.checked) {
        assert.ok(i - warned.get(v) >= 24);
        v.checked = true;
        merged++;
      }
    }
  }
  assert.ok(merged > 0);
});
