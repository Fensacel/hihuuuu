import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { Matrix4, Raycaster, Scene, Vector3 } from "three";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "./vehicleParts" || specifier === "../boarding")
      specifier += ".ts";
    if (specifier.endsWith(".ts"))
      return { ...next(specifier, context), format: "module-typescript" };
    return next(specifier, context);
  },
});
const { boardingFrame, doorTravel, doorCenters, DWELL_SECONDS } = await import(
  "../src/lib/boarding.ts"
);
const stop = { pickup: true, dropoff: true };
const { createPlatformCrowd } = await import(
  "../src/lib/vehicles/passengers.ts"
);
const { createBusModel } = await import("../src/lib/vehicles/tjBus.ts");
const { getVehicleConfig } = await import("../src/lib/weave3d/gameConfig.ts");

test("passengers have a clear passage into each map vehicle on both sides", () => {
  for (const id of ["classic", "metrotrans", "mikrotrans"]) {
    const brt = id === "classic",
      floor = brt ? 1.04 : 0.49;
    const centers = doorCenters(brt);
    const bus = createBusModel(getVehicleConfig(id), true, undefined, {
      centers,
      floor,
    });
    for (const side of [-1, 1])
      for (const z of centers) {
        for (const height of [0.22, 0.85, 1.61]) {
          const ray = new Raycaster(
            new Vector3(side * 2, floor + height, z),
            new Vector3(-side, 0, 0),
          );
          const [hit] = ray.intersectObject(bus);
          assert.ok(hit && Math.abs(hit.point.x) < 0.2, id);
        }
      }
    bus.children[0].geometry.dispose();
    bus.children[0].material.dispose();
  }
});

test("passengers use the correct path on either platform and clear the lane", () => {
  const scene = new Scene(),
    crowd = createPlatformCrowd(scene);
  const matrix = new Matrix4();
  for (const brt of [true, false])
    for (const side of [-1, 1]) {
      const platform = { ...stop, index: 5, brt, side };
      for (let i = 0; i <= 100; i++) {
        const remaining = 5 - i / 20;
        crowd.begin();
        crowd.add(platform, new Matrix4(), remaining, brt ? 1.04 : 0.49);
        crowd.end();
        for (const mesh of scene.children) {
          assert.ok(mesh.count <= mesh.instanceMatrix.count);
          for (let k = 0; k < mesh.count; k++) {
            mesh.getMatrixAt(k, matrix);
            const pos = new Vector3().setFromMatrixPosition(matrix);
            assert.ok(matrix.elements.every(Number.isFinite));
            assert.ok(pos.x * side > 0);
            if (pos.x * side < 1.54) {
              assert.equal(boardingFrame(remaining, stop).open, 1);
              assert.ok(
                doorCenters(brt).some((z) => Math.abs(pos.z - z) < 0.73),
              );
            }
          }
        }
      }
    }
  crowd.dispose();
  assert.equal(scene.children.length, 0);
});
test("sliding doors stay shut in motion and open only on the platform side", () => {
  for (const side of [-1, 1]) {
    const stage = boardingFrame(3, stop);
    assert.equal(doorTravel(side, side, stage), 1);
    assert.equal(doorTravel(-side, side, stage), 0);
    for (const remaining of [DWELL_SECONDS, 0, -1]) {
      assert.equal(doorTravel(side, side, boardingFrame(remaining, stop)), 0);
    }
  }
});
test("everyone clears the doorway before the panels start closing", () => {
  let lastOff = -1,
    firstOn = Infinity;
  for (let i = 0; i <= DWELL_SECONDS * 100; i++) {
    const frame = boardingFrame(DWELL_SECONDS - i / 100, stop);
    if (frame.off > 0 && frame.off < 1) {
      assert.equal(frame.open, 1);
      lastOff = i;
    }
    if (frame.on > 0 && frame.on < 1) {
      assert.equal(frame.open, 1);
      firstOn = Math.min(firstOn, i);
    }
  }
  assert.ok(lastOff > 0 && firstOn < Infinity && lastOff < firstOn);
});
test("respect pickup and drop-off restrictions", () => {
  assert.equal(boardingFrame(1, { ...stop, pickup: false }).on, 0);
  assert.equal(boardingFrame(3, { ...stop, dropoff: false }).off, 0);
  assert.equal(boardingFrame(3, { pickup: false, dropoff: false }).open, 0);
  assert.deepEqual(doorCenters(true), [-3.75, 3.75]);
  assert.deepEqual(doorCenters(false), [0]);
});
