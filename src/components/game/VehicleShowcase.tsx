"use client";

import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Rotate3D } from "lucide-react";
import * as THREE from "three";
import { createBusModel, disposeBus } from "@/lib/vehicles/tjBus";
import {
  TJ_VEHICLES,
  getVehicleConfig,
  type VehicleId,
} from "@/lib/weave3d/gameConfig";

export function VehicleShowcase({
  id,
  onPreview,
}: {
  id: VehicleId;
  onPreview: (id: VehicleId) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const show = useRef<(id: VehicleId) => void>(() => {});
  const vehicle = getVehicleConfig(id);
  const step = (direction: number) => {
    const index = TJ_VEHICLES.findIndex((v) => v.id === id);
    onPreview(
      TJ_VEHICLES[(index + direction + TJ_VEHICLES.length) % TJ_VEHICLES.length]
        .id,
    );
  };
  useEffect(() => {
    const surface = canvas.current!;
    const renderer = new THREE.WebGLRenderer({
      canvas: surface,
      antialias: true,
      alpha: true,
    });
    renderer.setPixelRatio(2);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-4, 4, 2, -2, 0.1, 50);
    const key = new THREE.DirectionalLight(0xfff6e8, 2.28);
    key.position.set(4, 9, -4);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.normalBias = 0.014;
    key.shadow.bias = -0.0004;
    const rim = new THREE.DirectionalLight(0xbde8ff, 1.8);
    rim.position.set(-3, 3, 4);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.ShadowMaterial({ opacity: 0.26 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(
      floor,
      key,
      rim,
      new THREE.HemisphereLight(0xf4fcff, 0xbbcee8, 1.57),
    );
    let model: THREE.Group | undefined;
    let yaw = 1.06;
    let drag: number | undefined;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const w = surface.clientWidth,
        h = surface.clientHeight;
      if (!w || !h || !model) return;
      const aspect = w / h;
      const radius = Math.max(
        1.97 + model.userData.span * 0.205,
        (model.userData.span + 0.83) / aspect,
      );
      camera.left = -aspect * radius;
      camera.right = aspect * radius;
      camera.top = radius;
      camera.bottom = -radius;
      camera.position.set(Math.sin(yaw) * 12, 5.4, -Math.cos(yaw) * 12);
      camera.lookAt(0, 0.85, 0);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const invalidate = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const resize = new ResizeObserver(() => {
      renderer.setSize(surface.clientWidth, surface.clientHeight, false);
      invalidate();
    });
    resize.observe(surface);
    show.current = (next) => {
      if (model) {
        scene.remove(model);
        disposeBus(model);
      }
      const cfg = getVehicleConfig(next);
      model = createBusModel(cfg);
      model.userData.span = Math.hypot(cfg.halfL, cfg.halfW);
      scene.add(model);
      invalidate();
    };
    surface.onpointerdown = (e) => {
      surface.setPointerCapture(e.pointerId);
      drag = e.clientX;
    };
    surface.onpointermove = (e) => {
      if (drag === undefined) return;
      yaw += (e.clientX - drag) * 0.016;
      drag = e.clientX;
      invalidate();
    };
    surface.onlostpointercapture = () => {
      drag = undefined;
    };
    surface.onkeydown = (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        yaw += e.key === "ArrowLeft" ? -0.24 : 0.24;
        invalidate();
      }
    };
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      surface.onpointerdown =
        surface.onpointermove =
        surface.onlostpointercapture =
        surface.onkeydown =
          null;
      if (model) disposeBus(model);
      floor.material.dispose();
      floor.geometry.dispose();
      key.shadow.dispose();
      renderer.dispose();
    };
  }, []);
  useEffect(() => show.current(id), [id]);

  return (
    <section className="relative mx-4 mt-2 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-b from-slate-200 via-slate-50 to-slate-200 ring-1 ring-inset ring-slate-300/60">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label={"Putar " + vehicle.name + " dengan geser atau tombol panah"}
        className="block h-[clamp(120px,21dvh,190px)] w-full cursor-grab touch-pan-y active:cursor-grabbing"
      />
      <div className="pointer-events-none absolute left-3 top-2 flex items-center gap-1 text-[10px] font-bold text-slate-600">
        <Rotate3D size={15} /> Geser untuk memutar
      </div>
      <div
        aria-live="polite"
        className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-[11px] font-extrabold text-slate-800"
      >
        {vehicle.name}
      </div>
      {[-1, 1].map((dir) => (
        <button
          type="button"
          key={dir}
          aria-label={dir < 0 ? "Armada sebelumnya" : "Armada berikutnya"}
          onClick={() => step(dir)}
          className={
            "absolute top-1/2 grid max-md:hidden [@media(pointer:coarse)]:hidden size-8 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-slate-800 shadow-sm hover:bg-white " +
            (dir < 0 ? "left-1.5" : "right-1.5")
          }
        >
          {dir < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
        </button>
      ))}
    </section>
  );
}
