"use client";

import React from "react";
import { Box, Bus, Compass, Minus, Plus } from "lucide-react";

interface MapControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetCamera: () => void;
  show3DBuildings: boolean;
  onToggle3D: () => void;
  showAllFleet: boolean;
  onToggleAllFleet: () => void;
}

export function MapControls({
  onZoomIn,
  onZoomOut,
  onResetCamera,
  show3DBuildings,
  onToggle3D,
  showAllFleet,
  onToggleAllFleet,
}: MapControlsProps) {
  return (
    <div
      className="fixed right-3.5 top-[25vh] -translate-y-1/2 md:top-auto md:bottom-6 md:translate-y-0 z-20 flex flex-col gap-2"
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
      </div>
    </div>
  );
}
