import * as THREE from "three";
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type Map as TransitMap,
} from "maplibre-gl";
import { createBusModel, halfLength } from "@/lib/vehicles/tjBus";
import { getVehicleConfig, type VehicleId } from "@/lib/weave3d/gameConfig";
import type { SimulatedBus, ServiceType } from "@/types/tj";

type FleetItem = { bus: SimulatedBus; service: ServiceType; selected: boolean };

// Local east, up, south axes map to Mercator x, z, y respectively.
// Rotating a -Z nose by negative yaw sends a bearing of 90 degrees east.
export function attachFleetLayer(map: TransitMap) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const sun = new THREE.DirectionalLight(0xfff8ed, 2.12);
  sun.position.set(-5, 8, 4);
  scene.add(sun, new THREE.HemisphereLight(0xeaf6ff, 0xc4ccde, 1.87));
  const matrix = new THREE.Matrix4();
  const anchor = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const batches = new Map<
    VehicleId,
    { mesh: THREE.InstancedMesh; length: number }
  >();
  const visible: FleetItem[] = [];
  let renderer: THREE.WebGLRenderer | undefined;
  let drawn = false;
  const layer: CustomLayerInterface = {
    id: "tj-bus-models",
    type: "custom",
    renderingMode: "3d",
    onAdd(_, gl) {
      renderer = new THREE.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
      });
      renderer.autoClear = false;
    },
    render(gl, options) {
      if (!renderer || !visible.length) return;
      const center = MercatorCoordinate.fromLngLat(map.getCenter());
      const unit = center.meterInMercatorCoordinateUnits();
      anchor.set(
        unit,
        0,
        0,
        center.x,
        0,
        0,
        unit,
        center.y,
        0,
        unit,
        0,
        0,
        0,
        0,
        0,
        1,
      );
      camera.projectionMatrix
        .fromArray(options.defaultProjectionData.mainMatrix)
        .multiply(anchor);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      const mpp = 1 / (512 * 2 ** map.getZoom() * unit);
      for (const { mesh } of batches.values()) mesh.count = 0;
      for (const { bus, service, selected } of visible) {
        const type =
          service === "Mikrotrans"
            ? "mikrotrans"
            : service === "Non-BRT"
              ? "metrotrans"
              : "classic";
        let batch = batches.get(type);
        if (!batch) {
          const cfg = getVehicleConfig(type);
          const source = createBusModel(cfg, true).children[0] as THREE.Mesh;
          const mesh = new THREE.InstancedMesh(
            source.geometry,
            source.material,
            256,
          );
          mesh.frustumCulled = false;
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          mesh.count = 0;
          scene.add(mesh);
          batch = { mesh, length: halfLength(cfg) * 2 };
          batches.set(type, batch);
        }
        const { mesh, length } = batch;
        const pos = MercatorCoordinate.fromLngLat(bus.coordinate);
        const scale = Math.max(1, (mpp * (selected ? 61 : 37)) / length);
        matrix.makeRotationY(-THREE.MathUtils.degToRad(bus.bearing));
        matrix.scale(
          size.set(scale, type === "mikrotrans" ? scale * 0.84 : scale, scale),
        );
        matrix.setPosition(
          (pos.x - center.x) / unit,
          0.12,
          (pos.y - center.y) / unit,
        );
        mesh.setMatrixAt(mesh.count++, matrix);
      }
      for (const { mesh } of batches.values())
        mesh.instanceMatrix.needsUpdate = true;
      renderer.resetState();
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      renderer.render(scene, camera);
      renderer.resetState();
    },
    onRemove() {
      for (const { mesh } of batches.values()) {
        mesh.dispose();
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }
      batches.clear();
      renderer?.dispose();
      renderer = undefined;
    },
  };
  map.addLayer(layer);
  return {
    begin() {
      visible.length = 0;
    },
    add(bus: SimulatedBus, service: ServiceType, selected: boolean) {
      if (visible.length >= 256 || !renderer) return false;
      visible.push({ bus, service, selected });
      return true;
    },
    end() {
      if (visible.length || drawn) map.triggerRepaint();
      drawn = visible.length > 0;
    },
  };
}
