import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { Box3, Vector3 } from "three";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith("/vehicleParts") || specifier === "../boarding")
      specifier += ".ts";
    if (specifier.endsWith(".ts"))
      return { ...next(specifier, context), format: "module-typescript" };
    return next(specifier, context);
  },
});
const { TJ_VEHICLES } = await import("../src/lib/weave3d/gameConfig.ts");
const { commuterCar, stationSection, railSection } = await import("../src/lib/vehicles/krlTrain.ts");
test("KRL coaches clear both platforms and meet the railhead", () => {
  const bed = railSection();
  const height = new Box3().setFromObject(bed).max.y;
  for (const cab of [true,false]) {
    const car = commuterCar(cab);
    const bounds = new Box3().setFromObject(car);
    assert.ok(Math.abs(bounds.min.y - height) < 0.03);
    assert.ok(bounds.max.x + 2.06 < 3.85);
    assert.ok(bounds.max.z - bounds.min.z < 20.05);
    assert.ok(car.geometry.getAttribute("color"));
  }
  for (const open of [true,false]) {
    const platform = stationSection(open);
    const p = platform.geometry.attributes.position;
    for (let i=0; i<p.count; i++) assert.ok(Math.abs(p.getX(i))>3.59);
  }
});
const { createShelter } = await import("../src/lib/vehicles/tjShelter.ts");
test("both shelter types are grounded and fit beside the bus lane", () => {
  for (const brt of [true, false]) {
    const { mesh, halfWidth } = createShelter(brt);
    const bounds = new Box3().setFromObject(mesh, true);
    assert.ok(Math.abs(bounds.min.y) < 0.001);
    assert.ok(bounds.min.x >= -halfWidth - 0.05);
    assert.ok(bounds.max.x <= halfWidth + 0.05);
    assert.ok(mesh.geometry.getAttribute("color"));
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});
const { createBusModel, driveBus, disposeBus } = await import(
  "../src/lib/vehicles/tjBus.ts"
);

for (const cfg of TJ_VEHICLES) {
  test(
    cfg.id + " has grounded wheels, follows its hitbox and rolls toward -Z",
    () => {
      const bus = createBusModel(cfg);
      const bounds = new Box3().setFromObject(bus, true);
      const size = bounds.getSize(new Vector3());
      assert.ok(Math.abs(bounds.min.y) < 0.005);
      assert.ok(Math.abs(size.z - 2 * cfg.halfL) < 0.1);
      assert.ok(size.x < 2.6);
      const wheels = bus.children.filter((child) => child.name === "axle");
      assert.equal(wheels.length, cfg.id === "gandeng" ? 3 : 2);
      driveBus(bus, 0.04);
      const first = wheels[0].rotation.x;
      assert.ok(first < 0);
      driveBus(bus, 0.04);
      for (const wheel of wheels) assert.equal(wheel.rotation.x, first * 2);
      let disposed = 0;
      for (const child of bus.children)
        child.geometry.addEventListener("dispose", () => disposed++);
      disposeBus(bus);
      disposeBus(bus);
      assert.equal(disposed, bus.children.length);
    },
  );
  test(cfg.id + " map geometry is a single vertex-colored mesh", () => {
    const model = createBusModel(cfg, true);
    assert.equal(model.children.length, 1);
    const { geometry, material } = model.children[0];
    const vertices = geometry.getAttribute("position");
    assert.equal(geometry.getAttribute("color").count, vertices.count);
    assert.ok(vertices.array.every(Number.isFinite));
    assert.ok(vertices.count < 18000);
    geometry.dispose();
    material.dispose();
  });
}
