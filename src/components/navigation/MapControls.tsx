"use client";

import {
  Box,
  Bus,
  Compass,
  Minus,
  Plus,
  SlidersHorizontal,
  CloudRain,
  Clapperboard,
  X,
  Clock,
  Sun,
  Sunset,
  Moon,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import type { Graphics, MapOptions } from "@/lib/mapSimulation";

interface MapControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
  show3DBuildings: boolean;
  onToggle3D: () => void;
  showAllFleet: boolean;
  onToggleAllFleet: () => void;
  options: MapOptions;
  onOptions: (next: MapOptions) => void;
  graphics: Graphics;
  hour: number;
}

export function MapControls({
  onZoomIn,
  onZoomOut,
  onResetCamera,
  show3DBuildings,
  onToggle3D,
  showAllFleet,
  onToggleAllFleet,
  options,
  onOptions,
  graphics,
  hour,
}: MapControlsProps) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      className="fixed right-3.5 top-[max(74px,calc(25dvh-113px))] md:top-auto md:bottom-6 z-20 flex flex-col gap-2 max-md:[@media(max-height:730px)]:flex-row"
      aria-label="Kontrol Peta 3D"
    >
      {/* Zoom Group */}
      <div className="glass-surface rounded-2xl p-1 flex flex-col gap-0.5">
        <button
          type="button"
          onClick={onZoomIn}
          title="Perbesar peta"
          aria-label="Perbesar peta"
          className="h-9 w-9 rounded-xl flex items-center justify-center text-[#0E3C8C] hover:bg-[#EEF4FF] active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
        </button>
        <div className="h-px w-6 mx-auto bg-slate-200" />
        <button
          type="button"
          onClick={onZoomOut}
          title="Perkecil peta"
          aria-label="Perkecil peta"
          className="h-9 w-9 rounded-xl flex items-center justify-center text-[#0E3C8C] hover:bg-[#EEF4FF] active:scale-95 transition"
        >
          <Minus className="w-4 h-4" />
        </button>
      </div>

      {/* Spatial Modes Group */}
      <div className="glass-surface rounded-2xl p-1 flex flex-col gap-1">
        <button
          type="button"
          onClick={onToggle3D}
          title={
            show3DBuildings
              ? "Beralih ke Tampilan 2D (Dari Atas)"
              : "Beralih ke Tampilan 3D"
          }
          aria-label={
            show3DBuildings ? "Beralih ke 2D dari atas" : "Beralih ke 3D"
          }
          aria-pressed={show3DBuildings}
          className={`h-9 w-9 rounded-xl flex flex-col items-center justify-center transition active:scale-95 ${
            show3DBuildings
              ? "bg-[#0E3C8C] text-white shadow-sm"
              : "bg-white text-[#0E3C8C] border border-slate-200 hover:bg-[#EEF4FF]"
          }`}
        >
          <Box className="w-3.5 h-3.5" />
          <span className="font-mono text-[8px] font-bold leading-none mt-0.5">
            {show3DBuildings ? "3D" : "2D"}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleAllFleet}
          title={
            showAllFleet
              ? "Tampilkan armada koridor aktif saja"
              : "Tampilkan semua armada TJ"
          }
          aria-label="Toggle Semua Armada"
          aria-pressed={showAllFleet}
          className={`h-9 w-9 rounded-xl flex items-center justify-center transition active:scale-95 ${
            showAllFleet
              ? "bg-[#F58220] text-white shadow-sm"
              : "text-[#0E3C8C] hover:bg-[#EEF4FF]"
          }`}
        >
          <Bus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onResetCamera}
          title="Reset sudut kamera & utara"
          aria-label="Reset kamera"
          className="h-9 w-9 rounded-xl flex items-center justify-center text-[#0E3C8C] hover:bg-[#EEF4FF] active:scale-95 transition"
        >
          <Compass className="w-4 h-4" />
        </button>
        <div ref={panel}>
          <button
            type="button"
            title="Suasana peta"
            aria-label="Suasana peta"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className={`h-9 w-9 rounded-xl flex items-center justify-center ${open ? "bg-[#0E3C8C] text-white" : "text-[#0E3C8C] hover:bg-blue-50"}`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          {open && (
            <section
              aria-label="Pengaturan simulasi"
              className="absolute right-[52px] -top-[74px] md:top-auto md:bottom-0 w-[min(278px,calc(100vw-82px))] max-h-[calc(46dvh-110px)] md:max-h-[65dvh] overflow-y-auto rounded-2xl bg-white p-3.5 text-slate-800 shadow-xl ring-1 ring-slate-200 max-md:[@media(max-height:730px)]:top-0 max-md:[@media(max-height:730px)]:max-h-[calc(46dvh-80px)]"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm">Suasana peta</h3>
                <button
                  type="button"
                  aria-label="Tutup pengaturan"
                  className="p-1"
                  onClick={() => setOpen(false)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1">
                {(
                  [
                    ["auto", "WIB", Clock],
                    ["siang", "Siang", Sun],
                    ["senja", "Senja", Sunset],
                    ["malam", "Malam", Moon],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={options.light === id}
                    onClick={() => onOptions({ ...options, light: id })}
                    className={`flex flex-col items-center gap-1.5 py-2 rounded-xl font-bold text-[10px] ${options.light === id ? "bg-[#0E3C8C] text-white" : "bg-slate-100 text-slate-600"}`}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
              </div>
              {(
                [
                  ["rain", "Simulasi hujan", CloudRain],
                  ["cinema", "Kamera saat tiba", Clapperboard],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  type="button"
                  key={id}
                  role="switch"
                  aria-checked={options[id]}
                  onClick={() => onOptions({ ...options, [id]: !options[id] })}
                  className="flex items-center gap-2 w-full text-xs font-semibold py-3 border-b border-slate-100"
                >
                  <Icon size={16} className="text-[#0E3C8C]" />
                  {label}
                  <span
                    className={`ml-auto flex p-[3px] rounded-full w-8 ${options[id] ? "justify-end bg-[#0E3C8C]" : "bg-slate-300"}`}
                  >
                    <span className="bg-white rounded-full size-3.5" />
                  </span>
                </button>
              ))}
              <p className="text-[11px] text-slate-500 mt-2">
                Grafis otomatis · {graphics}
                {(hour >= 6 && hour < 10) || (hour >= 16 && hour < 20)
                  ? " · Jam sibuk"
                  : ""}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
