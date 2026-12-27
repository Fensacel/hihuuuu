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
const {
  boardingFrame,
  doorTravel,
  doorCenters,
  DWELL_SECONDS,
  accessLayout,
  accessPath,
} = await import("../src/lib/boarding.ts");
const stop = { pickup: true, dropoff: true };
const { createPlatformCrowd, createCabin } = await import(
  "../src/lib/vehicles/passengers.ts"
);
const { createBusModel } = await import("../src/lib/vehicles/tjBus.ts");
const { getVehicleConfig } = await import("../src/lib/weave3d/gameConfig.ts");
test("both access paths stay within the stair opening and go from street to deck", () => {
  for (const brt of [true, false])
    for (const entering of [true, false]) {
      const { deck, edge, width, offset } = accessLayout(brt);
      let last = entering ? 0 : deck;
      for (let i = 0; i <= 100; i++) {
        const { x, y, z } = accessPath(brt, entering, i / 100);
        assert.ok(entering ? y >= last : y <= last);
        if (x >= edge - 0.3)
          assert.ok(Math.abs(Math.abs(z) - offset) < width / 2 - 0.25);
        last = y;
      }
      assert.ok(Math.abs(last - (entering ? deck : 0)) < 1e-6);
    }
});
test("interior seating keeps doorways free on both sides even during rush hour", () => {
  for (const [half, brt] of [
    [5.25, true],
    [5.25, false],
    [4.3, false],
    [3.1, false],
  ]) {
    const floor = brt ? 1.04 : 0.49;
    const mesh = createCabin(half, floor, brt, 2);
    for (const z of doorCenters(brt))
      for (const h of [0.25, 0.76, 1.4]) {
        const ray = new Raycaster(
          new Vector3(2, floor + h, z),
          new Vector3(-1, 0, 0),
        );
        assert.equal(ray.intersectObject(mesh).length, 0);
      }
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

test("idle passengers reuse matrices and update only the changed tail", () => {
  const scene = new Scene(),
    crowd = createPlatformCrowd(scene);
  const idle = { ...stop, index: 1, brt: true, side: 1 };
  const active = { ...idle, index: 2 };
  function frame(remaining, x = 0) {
    crowd.begin();
    crowd.add(idle, new Matrix4().makeTranslation(x, 0, 0), 0, 1.04);
    crowd.add(active, new Matrix4(), remaining, 1.04);
    crowd.end();
    return scene.children.map((m) => m.instanceMatrix.version);
  }
  const initial = frame(0);
  assert.deepEqual(frame(0), initial);
  const idleCounts = scene.children.map((m) => m.count);
  assert.notDeepEqual(frame(2.5), initial);
  let changed = 0;
  for (const m of scene.children)
    for (const r of m.instanceMatrix.updateRanges) {
      changed += r.count;
      assert.ok(
        r.start > 0 || m === scene.children[2] || m === scene.children[5],
      );
      assert.ok(r.start + r.count <= m.count * 16);
    }
  assert.ok(changed > 0);
  assert.notDeepEqual(frame(0, 5), initial);
  // Alighting passengers now leave the platform through the access path.
  assert.equal(scene.children.at(-1).count, idleCounts.at(-1));
  const shifted = frame(0, 5);
  assert.deepEqual(frame(0, 5), shifted);
  crowd.dispose();
});
test("a full viewport fits all instance buffers across repeated arrivals", () => {
  const scene = new Scene(),
    crowd = createPlatformCrowd(scene);
  const stops = Array.from({ length: 256 }, () => ({
    ...stop,
    index: 1,
    brt: true,
    side: 1,
  }));
  const matrix = new Matrix4();
  for (let trip = 0; trip < 5; trip++)
    for (const remaining of [3, 1.5, 0.1, 0]) {
      crowd.begin();
      for (const platform of stops)
        crowd.add(platform, matrix, remaining, 1.04, 2);
      crowd.end();
      for (const mesh of scene.children)
        assert.ok(mesh.count <= mesh.instanceMatrix.count);
      if (remaining === 1.5) assert.equal(scene.children.at(-1).count, 6144);
    }
  crowd.dispose();
});
test("alighting passengers walk away from the boarding queue", () => {
  const scene = new Scene(),
    crowd = createPlatformCrowd(scene);
  const platform = { ...stop, index: 0, brt: false, side: -1 };
  for (const remaining of [2.5, 1.5, 0.5]) {
    crowd.begin();
    crowd.add(platform, new Matrix4(), remaining, 0.49);
    crowd.end();
    const exiting = scene.children[2];
    assert.equal(exiting.count, 1);
    const m = new Matrix4();
    exiting.getMatrixAt(0, m);
    assert.ok(m.elements[14] < -0.6);
  }
  crowd.dispose();
});
test("pickup-only stops begin boarding as soon as the doors are open", () => {
  assert.ok(boardingFrame(4, { pickup: true, dropoff: false }).on > 0);
  assert.equal(boardingFrame(4, stop).on, 0);
});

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
