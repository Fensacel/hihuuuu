import * as THREE from "three";
import {
  MercatorCoordinate,
  type CustomLayerInterface,
  type Map as TransitMap,
} from "maplibre-gl";
import {
  createBusModel,
  createDoorLeaf,
  DOOR_HALF_WIDTH,
  halfLength,
} from "@/lib/vehicles/tjBus";
import {
  createShelter,
  lampGlow,
  streetLights,
} from "@/lib/vehicles/tjShelter";
import { createPlatformCrowd, createCabin, railPassengers } from "@/lib/vehicles/passengers";
import { crowdLevel, type Graphics, type Daylight } from "@/lib/mapSimulation";
import { updateInstances } from "@/lib/vehicles/vehicleParts";
import { commuterCar, overheadMast, overheadSpan, railDoor, railSection, stationSection } from "@/lib/vehicles/krlTrain";
import { carPose, type RailScene, type RailPoint, type RailFrame } from "@/lib/railScene";
import { boardingFrame, doorCenters, doorTravel } from "@/lib/boarding";
import type { StopPlacement } from "@/lib/busTelemetry";
import { getVehicleConfig, type VehicleId } from "@/lib/weave3d/gameConfig";
import type { SimulatedBus, ServiceType } from "@/types/tj";

type FleetItem = { bus: SimulatedBus; service: ServiceType; selected: boolean };
const railModels = {
  cab: () => commuterCar(true, -1), coach: () => commuterCar(false, -1),
  tail: () => commuterCar(true, 1), railDoor,
  mast: overheadMast, wire: overheadSpan,
  station: () => stationSection(), openStation: () => stationSection(true),
  rail: railSection, railCrowd: railPassengers,
};
const HIGH_FLOOR = 1.04,
  LOW_FLOOR = 0.49;
const sides = [-1, 1];

// Local east, up, south axes map to Mercator x, z, y respectively.
// Rotating a -Z nose by negative yaw sends a bearing of 90 degrees east.
export function attachFleetLayer(map: TransitMap) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const sun = new THREE.DirectionalLight(0xfff8ed, 2.12);
  sun.position.set(-5, 8, 4);
  const sky = new THREE.HemisphereLight(0xeaf6ff, 0xc4ccde, 1.87);
  scene.add(sun, sky);
  let hour = 12,
    light: Daylight = "siang",
    graphics: Graphics = "detail",
    raining = false;
  const platformLoad = (stop: StopPlacement) =>
    crowdLevel(hour, stop.connections, stop.terminal);
  const matrix = new THREE.Matrix4();
  const anchor = new THREE.Matrix4();
  const size = new THREE.Vector3();
  const local = new THREE.Matrix4();
  const docked = new Map<SimulatedBus, StopPlacement>();
  const arrivals = new Map<StopPlacement, SimulatedBus>();
  const serving = new Map<string, SimulatedBus>();
  const waitingOrigins = new WeakMap<StopPlacement, THREE.Matrix4>();
  let origin: MercatorCoordinate | undefined;
  let layoutChanged = true;
  let previousZoom = -1;
  let hadArrivals = false;
  const stationMeshes = new Set<THREE.InstancedMesh>();
  let rail: RailScene | undefined;
  let previousRail: RailScene | undefined;
  let train: RailFrame | undefined;
  let trainChanged = false;
  let crowd: ReturnType<typeof createPlatformCrowd> | undefined;
  const batches = new Map<
    | VehicleId
    | keyof typeof railModels
    | "platform"
    | "shelter"
    | "fadedPlatform"
    | "fadedShelter"
    | "openPlatform"
    | "openShelter"
    | "platformRoof"
    | "shelterRoof"
    | "highLeaf"
    | "lowLeaf"
    | "lightPool"
    | `poles-${boolean}-${boolean}`
    | `open-${string}`
    | `cabin-${string}`
    | "lowCoach",
    { mesh: THREE.InstancedMesh; dimension: number }
  >();
  const platforms: StopPlacement[] = [];
  const visible: FleetItem[] = [];
  function makeBatch(source: THREE.Mesh, dimension: number, capacity = 256) {
    const mesh = new THREE.InstancedMesh(
      source.geometry,
      source.material,
      capacity,
    );
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
    return { mesh, dimension };
  }
  let renderer: THREE.WebGLRenderer | undefined;
  let drewBuses = false;
  const lastPlatforms: StopPlacement[] = [];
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
      if (!renderer || (!visible.length && !platforms.length && !rail)) return;
      const current = MercatorCoordinate.fromLngLat(map.getCenter());
      // Keep stationary geometry in a stable local frame during camera follow.
      // Rebase after a kilometre to retain precision on long journeys.
      if (
        !origin ||
        Math.hypot(current.x - origin.x, current.y - origin.y) >
          1000 * current.meterInMercatorCoordinateUnits()
      ) {
        origin = current;
        layoutChanged = true;
      }
      const center = origin;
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
      const view = THREE.MathUtils.degToRad(map.getBearing());
      const tilt = map.getPitch();
      // In close-up all three models share a common local metre. Independent
      // icon scaling would otherwise separate the sill, the queue and the gate.
      const close = map.getZoom() >= (graphics === "hemat" ? 16.8 : 16);
      const localScale = Math.max(1, mpp * 5.2);
      docked.clear();
      arrivals.clear();
      serving.clear();
      for (const { bus, selected } of visible) {
        if (
          bus.motionStatus !== "Berhenti di halte" ||
          bus.dwellRemainingSec <= 0
        )
          continue;
        const key =
          bus.corridorCode + "/" + bus.direction + "/" + bus.lastStoppedIndex;
        if (selected || !serving.has(key)) serving.set(key, bus);
      }
      const rebuild =
        layoutChanged ||
        previousZoom !== map.getZoom() ||
        (!close && (hadArrivals || serving.size > 0));
      previousZoom = map.getZoom();
      hadArrivals = serving.size > 0;
      layoutChanged = false;
      if (close && platforms.length) crowd ??= createPlatformCrowd(scene);
      crowd?.begin();
      for (const { mesh } of batches.values())
        if (rebuild || !stationMeshes.has(mesh)) mesh.count = 0;
      for (const stop of platforms) {
        const waiting = serving.size
          ? serving.get(
              stop.corridorCode + "/" + stop.direction + "/" + stop.index,
            )
          : undefined;
        if (waiting) {
          docked.set(waiting, stop);
          arrivals.set(stop, waiting);
        }
        if (!rebuild) {
          if (close && !waiting)
            crowd?.add(
              stop,
              waitingOrigins.get(stop)!,
              0,
              stop.brt ? HIGH_FLOOR : LOW_FLOOR,
              platformLoad(stop),
            );
          continue;
        }
        const angle = THREE.MathUtils.degToRad(stop.bearing);
        const inFront = tilt > 28 && stop.side * Math.sin(angle - view) > 0.25;
        const obscuresBus = inFront && waiting;
        const roofKey = stop.brt ? "platformRoof" : "shelterRoof";
        const type = close
          ? stop.brt
            ? "openPlatform"
            : "openShelter"
          : stop.brt
            ? obscuresBus
              ? "fadedPlatform"
              : "platform"
            : obscuresBus
              ? "fadedShelter"
              : "shelter";
        let batch = batches.get(type);
        if (!batch) {
          const { mesh, halfWidth, cover } = createShelter(stop.brt, close);
          if (cover) {
            const roof = makeBatch(cover, halfWidth);
            stationMeshes.add(roof.mesh);
            batches.set(roofKey, roof);
          }
          if (obscuresBus && !close) {
            mesh.material.transparent = true;
            mesh.material.opacity = 0.32;
          }
          batch = makeBatch(mesh, halfWidth);
          stationMeshes.add(batch.mesh);
          batches.set(type, batch);
        }
        const { mesh, dimension: halfWidth } = batch;
        const pos = MercatorCoordinate.fromLngLat(stop.coordinate);
        const scale = close ? localScale : Math.max(1, mpp * 3.8);
        // Leave room for the wider selected bus at icon zooms. The boarding
        // edge stays beside the road as the camera rotates, even on return trips.
        const gap = close
          ? 1.55 * scale
          : Math.max(1.55, mpp * (stop.brt ? 8.5 : 13));
        const offset = stop.side * (halfWidth * scale + gap);
        matrix.makeRotationY(-angle + (stop.side < 0 ? Math.PI : 0));
        matrix.scale(size.setScalar(scale));
        matrix.setPosition(
          (pos.x - center.x) / unit + Math.cos(angle) * offset,
          0.1,
          (pos.y - center.y) / unit + Math.sin(angle) * offset,
        );
        mesh.setMatrixAt(mesh.count++, matrix);
        if (close) {
          const lit = light !== "siang" || raining;
          const lampKey = `poles-${stop.brt}-${lit}` as const;
          let poles = batches.get(lampKey);
          if (!poles) {
            poles = makeBatch(streetLights(stop.brt, lit), 0);
            batches.set(lampKey, poles);
            stationMeshes.add(poles.mesh);
          }
          poles.mesh.setMatrixAt(poles.mesh.count++, matrix);
          if (lit) {
            let pool = batches.get("lightPool");
            if (!pool) {
              pool = makeBatch(lampGlow(), 0, 1024);
              batches.set("lightPool", pool);
              stationMeshes.add(pool.mesh);
            }
            for (const s of sides) {
              const z = (stop.brt ? 7.76 : 4.13) * s;
              local
                .makeScale(3, 1, 3)
                .setPosition(halfWidth, 0.055, z)
                .premultiply(matrix);
              pool.mesh.setMatrixAt(pool.mesh.count++, local);
              local
                .makeScale(1.34, 1, 1.34)
                .setPosition(halfWidth - 1.2, 5.8, z)
                .premultiply(matrix);
              pool.mesh.setMatrixAt(pool.mesh.count++, local);
            }
          }
          const roof = batches.get(roofKey)!.mesh;
          roof.setMatrixAt(roof.count++, matrix);
          local.makeRotationY(-angle).scale(size.setScalar(scale));
          local.setPosition(
            (pos.x - center.x) / unit,
            0.1,
            (pos.y - center.y) / unit,
          );
          const pose = waitingOrigins.get(stop) ?? new THREE.Matrix4();
          pose.copy(local);
          waitingOrigins.set(stop, pose);
          if (!waiting)
            crowd?.add(
              stop,
              pose,
              0,
              stop.brt ? HIGH_FLOOR : LOW_FLOOR,
              platformLoad(stop),
            );
        }
      }
      if (close)
        for (const [stop, bus] of arrivals) {
          crowd?.add(
            stop,
            waitingOrigins.get(stop)!,
            bus.dwellRemainingSec,
            stop.brt ? HIGH_FLOOR : LOW_FLOOR,
            platformLoad(stop),
          );
        }
      crowd?.end();
      for (const { bus, service, selected } of visible) {
        const type =
          service === "Mikrotrans"
            ? "mikrotrans"
            : service === "Non-BRT"
              ? "metrotrans"
              : "classic";
        const stop = docked.get(bus);
        const brt = service === "BRT Utama";
        const floor = brt ? HIGH_FLOOR : LOW_FLOOR;
        const centers = doorCenters(brt);
        const openRoof =
          close &&
          (selected
            ? map.getZoom() >= 17
            : graphics !== "hemat" && map.getZoom() >= 19.5);
        const bodyType = type === "classic" && !brt ? "lowCoach" : type;
        const key = openRoof ? (`open-${bodyType}` as const) : bodyType;
        let batch = batches.get(key);
        if (!batch) {
          const cfg = getVehicleConfig(type);
          const source = createBusModel(cfg, true, undefined, {
            centers,
            floor,
            openRoof,
          }).children[0] as THREE.Mesh;
          batch = makeBatch(source, halfLength(cfg) * 2);
          batches.set(key, batch);
        }
        const { mesh, dimension: length } = batch;
        const pos = MercatorCoordinate.fromLngLat(bus.coordinate);
        const scale = close
          ? localScale
          : Math.max(1, (mpp * (selected ? 61 : 37)) / length);
        matrix.makeRotationY(
          -THREE.MathUtils.degToRad(stop?.bearing ?? bus.bearing),
        );
        matrix.scale(
          size.set(scale, type === "mikrotrans" ? scale * 0.84 : scale, scale),
        );
        matrix.setPosition(
          (pos.x - center.x) / unit,
          0.12,
          (pos.y - center.y) / unit,
        );
        mesh.setMatrixAt(mesh.count++, matrix);
        if (openRoof) {
          const load = crowdLevel(hour, 0, false);
          const cabinKey = `cabin-${bodyType}-${load}` as const;
          let cabin = batches.get(cabinKey);
          if (!cabin) {
            cabin = makeBatch(createCabin(length / 2, floor, brt, load), 0);
            batches.set(cabinKey, cabin);
          }
          cabin.mesh.setMatrixAt(cabin.mesh.count++, matrix);
        }
        const leafKey = brt ? "highLeaf" : "lowLeaf";
        let leaves = batches.get(leafKey);
        if (!leaves) {
          leaves = makeBatch(
            createDoorLeaf(floor),
            0,
            256 * centers.length * 4,
          );
          batches.set(leafKey, leaves);
        }
        const stage = stop && boardingFrame(bus.dwellRemainingSec, stop);
        for (const side of sides) {
          const slide = stage && stop ? doorTravel(side, stop.side, stage) : 0;
          for (const z of centers)
            for (const half of sides) {
              local
                .makeTranslation(
                  side * 1.31,
                  0,
                  z + half * DOOR_HALF_WIDTH * (0.5 + slide),
                )
                .premultiply(matrix);
              leaves.mesh.setMatrixAt(leaves.mesh.count++, local);
            }
        }
      }
      if (rail && train) {
        const add = (key: keyof typeof railModels, point: RailPoint, offset = 0, reverse = false) => {
          let batch = batches.get(key);
          if (!batch) {
            batch = makeBatch(railModels[key](), 0, key === "rail" || key === "wire" ? 56 : 18);
            batches.set(key, batch);
          }
          const pointWorld = MercatorCoordinate.fromLngLat(point.coordinate);
          const angle = THREE.MathUtils.degToRad(point.bearing);
          matrix.makeRotationY(-angle + (reverse ? Math.PI : 0));
          matrix.setPosition(
            (pointWorld.x - center.x) / unit + Math.cos(angle)*offset,
            0.16,
            (pointWorld.y - center.y) / unit + Math.sin(angle)*offset,
          );
          batch.mesh.setMatrixAt(batch.mesh.count++, matrix);
        };
        const { rails, platform } = rail.scenery(train.distance);
        rails.forEach((point, i) => {
          add("rail", point);
          add("wire", point);
          if (i % 5 === 0) add("mast", point);
        });
        platform.forEach((point, i) => {
          add(i < 2 || i >= 16 ? "openStation" : "station", point);
          if (i % (graphics === "hemat" ? 5 : 3) === 1) add("railCrowd", point);
        });
        let doors = batches.get("railDoor");
        if (!doors) {
          doors = makeBatch(railDoor(), 0, 64);
          batches.set("railDoor", doors);
        }
        for (let i=0; i<8; i++) {
          add(i === 0 ? "cab" : i === 7 ? "tail" : "coach", carPose(rail, i, train.distance), -2.06, i === 7);
          if (i === 7) matrix.multiply(local.makeRotationY(Math.PI));
          for (const z of [-6.87,-2.29,2.29,6.87]) for (const side of sides) {
            local.makeTranslation(-1.544, 0, z+side*(0.37+0.72*train.doors)).premultiply(matrix);
            doors.mesh.setMatrixAt(doors.mesh.count++, local);
          }
        }
      }
      for (const { mesh } of batches.values())
        if (rebuild || !stationMeshes.has(mesh)) updateInstances(mesh);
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
      stationMeshes.clear();
      crowd?.dispose();
      crowd = undefined;
      renderer?.dispose();
      renderer = undefined;
    },
  };
  map.addLayer(layer);
  return {
    conditions(wib: number, phase: Daylight, rain: boolean, quality: Graphics) {
      if (
        hour === wib &&
        light === phase &&
        rain === raining &&
        graphics === quality
      )
        return;
      hour = wib;
      light = phase;
      raining = rain;
      graphics = quality;
      layoutChanged = true;
      const night = phase === "malam",
        dusk = phase === "senja";
      sun.color.setHex(night ? 0x9dbfff : dusk ? 0xffaf66 : 0xfff8ed);
      sun.intensity = (night ? 1.35 : dusk ? 2.35 : 2.12) * (rain ? 0.72 : 1);
      sky.color.setHex(night ? 0xb2c9ff : dusk ? 0xffdfd0 : 0xeaf6ff);
      sky.intensity = night ? 1.23 : 1.87;
      map.triggerRepaint();
    },
    begin() {
      previousRail = rail;
      rail = undefined;
      visible.length = 0;
      platforms.length = 0;
    },
    addRail(value: RailScene, frame: RailFrame) {
      rail = value;
      trainChanged = train?.distance !== frame.distance || train?.doors !== frame.doors;
      train = frame;
    },
    addStop(stop: StopPlacement) {
      if (platforms.length < 256 && renderer) platforms.push(stop);
    },
    // The overview deduplicates shared shelters. Use the actual platform of
    // the arriving service, including its direction and boarding rules.
    serveStop(stop: StopPlacement) {
      const index = platforms.findIndex((s) => s.station === stop.station);
      if (index >= 0) platforms[index] = stop;
      else if (platforms.length < 256 && renderer) platforms.push(stop);
    },
    add(bus: SimulatedBus, service: ServiceType, selected: boolean) {
      if (visible.length >= 256 || !renderer) return false;
      visible.push({ bus, service, selected });
      return true;
    },
    end() {
      const changed =
        platforms.length !== lastPlatforms.length ||
        platforms.some((stop, i) => stop !== lastPlatforms[i]);
      if (changed) {
        layoutChanged = true;
        lastPlatforms.length = 0;
        lastPlatforms.push(...platforms);
      }
      if (visible.length || drewBuses || changed || rail !== previousRail ||
        (rail && trainChanged)) map.triggerRepaint();
      drewBuses = visible.length > 0;
    },
  };
}
