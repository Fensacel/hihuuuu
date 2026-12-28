"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Footprints,
  MapPin,
  Search,
  ShieldAlert,
  Ticket,
  TrainFront,
  X,
} from "lucide-react";
import type {
  LngLat,
  TjCorridor,
  TransitItinerary,
  TransitStopOption,
} from "@/types/tj";
import { buildTransitStopCatalog } from "@/lib/tjTransitRouter";
import type { PlannerMode } from "@/lib/krl";
import railData from "@/data/krl.json";
import { DANGER_RADIUS_METERS } from "@/lib/hypeEngine";
import { RailDepartures } from "./RailDepartures";
import type { RailFocus } from "@/lib/railScene";

function formatFeedDate(day: string) {
  return [day.slice(6), day.slice(4, 6), day.slice(0, 4)].join("/");
}

interface TransitDetourPlannerProps {
  mode: PlannerMode;
  onMode: (mode: PlannerMode) => void;
  blockedBy: string[];
  reportsFresh: boolean;
  corridors: TjCorridor[];
  originHubId: string;
  destinationHubId: string;
  avoidIncidents: boolean;
  itinerary: TransitItinerary | null;
  onChangeOrigin: (stopId: string) => void;
  onChangeDestination: (stopId: string) => void;
  onSwap: () => void;
  onToggleAvoidIncidents: (value: boolean) => void;
  onFocusPoint?: (coord: LngLat) => void;
  onRailFocus: (focus: RailFocus) => void;
  onClose: () => void;
}

interface StopSearchPickerProps {
  id: string;
  label: string;
  placeholder: string;
  selectedId: string;
  stops: TransitStopOption[];
  corridorColorMap: Map<string, { color: string; textColor: string }>;
  dotColorClass: string;
  onSelect: (stopId: string) => void;
}

function StopSearchPicker({
  id,
  label,
  placeholder,
  selectedId,
  stops,
  corridorColorMap,
  dotColorClass,
  onSelect,
}: StopSearchPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedStop = useMemo(
    () => stops.find((s) => s.id === selectedId) ?? null,
    [stops, selectedId],
  );

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(ev.target as Node)
      ) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const filteredStops = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^stasiun\s+/, "");
    if (!q) {
      // Show popular hubs + major BRT interchanges first (top 30) so 1-tap selection is fast
      return stops.slice(0, 35);
    }

    const exactMatches: TransitStopOption[] = [];
    const prefixMatches: TransitStopOption[] = [];
    const containsMatches: TransitStopOption[] = [];
    const corridorMatches: TransitStopOption[] = [];

    for (const stop of stops) {
      const nameLower = stop.name.toLowerCase();
      if (nameLower === q || stop.id.toLowerCase() === "krl:" + q) {
        exactMatches.push(stop);
      } else if (nameLower.startsWith(q)) {
        prefixMatches.push(stop);
      } else if (nameLower.includes(q)) {
        containsMatches.push(stop);
      } else if (
        stop.corridors.some(
          (c) => c.toLowerCase() === q || c.toLowerCase().includes(q),
        )
      ) {
        corridorMatches.push(stop);
      }
    }

    return [
      ...exactMatches,
      ...prefixMatches,
      ...containsMatches,
      ...corridorMatches,
    ].slice(0, 40);
  }, [stops, query]);

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-2">
        <span
          className={`w-3.5 h-3.5 rounded-full border-[3px] bg-white shrink-0 ${dotColorClass}`}
        />

        {!open ? (
          <button
            id={id}
            type="button"
            onClick={() => {
              setOpen(true);
              setQuery("");
              setTimeout(() => inputRef.current?.focus(), 20);
            }}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl bg-[#F3F6FB] hover:bg-[#EEF4FF] border border-slate-200 hover:border-[#0E3C8C]/40 px-2.5 py-2 text-left transition"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">
                  {label}
                </span>
                <span className="text-xs font-extrabold text-slate-900 truncate">
                  {selectedStop?.name ?? "Pilih lokasi…"}
                </span>
              </div>
              {selectedStop && selectedStop.corridors.length > 0 && (
                <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                  {selectedStop.corridors.slice(0, 4).map((code) => {
                    const palette = corridorColorMap.get(code);
                    return (
                      <span
                        key={code}
                        className="font-mono text-[9px] font-bold px-1.5 py-0 rounded"
                        style={{
                          backgroundColor: palette?.color ?? "#0E3C8C",
                          color: palette?.textColor ?? "#FFFFFF",
                        }}
                      >
                        {code}
                      </span>
                    );
                  })}
                  {selectedStop.corridors.length > 4 && (
                    <span className="font-mono text-[9px] font-bold text-slate-400">
                      +{selectedStop.corridors.length - 4}
                    </span>
                  )}
                </div>
              )}
            </div>
            <Search className="w-3.5 h-3.5 text-[#0E3C8C] shrink-0" />
          </button>
        ) : (
          <div className="flex-1 min-w-0 relative">
            <input
              ref={inputRef}
              id={id}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full rounded-xl bg-white border-2 border-[#0E3C8C] pl-2.5 pr-8 py-2 text-xs font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal focus:outline-none shadow-xs"
            />
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setQuery("");
              }}
              aria-label="Tutup pencarian lokasi"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0E3C8C]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Floating Searchable Halte Dropdown */}
      {open && (
        <div className="absolute left-5 right-0 top-full mt-1.5 z-50 rounded-2xl bg-white border border-slate-200 shadow-[0_14px_36px_rgba(14,60,140,0.18)] overflow-hidden">
          <div className="px-3 py-1.5 bg-[#EEF4FF] border-b border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold text-[#0E3C8C] uppercase tracking-wider">
              {query.trim()
                ? `Hasil pencarian (${filteredStops.length})`
                : "Pilihan lokasi"}
            </span>
            <span className="font-mono text-[10px] font-bold text-slate-500">
              {stops.length.toLocaleString("id-ID")} lokasi
            </span>
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {filteredStops.length === 0 ? (
              <div className="p-4 text-center">
                <p className="text-xs font-bold text-slate-700">
                  Lokasi &ldquo;{query}&rdquo; tidak ditemukan
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Periksa pilihan moda, lalu ketik nama halte atau stasiun.
                </p>
              </div>
            ) : (
              filteredStops.map((stop) => {
                const isSelected = stop.id === selectedId;
                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => {
                      onSelect(stop.id);
                      setOpen(false);
                      setQuery("");
                    }}
                    className={`w-full px-3 py-2 text-left transition flex items-start justify-between gap-2 ${
                      isSelected ? "bg-[#EEF4FF]" : "hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {stop.name}
                        </span>
                        {stop.isBrt ? (
                          <span className="font-mono text-[9px] font-bold px-1.5 py-0 rounded bg-[#EEF4FF] text-[#0E3C8C] shrink-0">
                            BRT
                          </span>
                        ) : (
                          <span className="font-mono text-[9px] font-semibold px-1.5 py-0 rounded bg-slate-100 text-slate-500 shrink-0">
                            {stop.serviceTypes[0] ?? "TJ"}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 mt-1 flex-wrap">
                        {stop.corridors.slice(0, 5).map((code) => {
                          const palette = corridorColorMap.get(code);
                          return (
                            <span
                              key={code}
                              className="font-mono text-[9px] font-bold px-1.5 py-0 rounded"
                              style={{
                                backgroundColor: palette?.color ?? "#0E3C8C",
                                color: palette?.textColor ?? "#FFFFFF",
                              }}
                            >
                              {code}
                            </span>
                          );
                        })}
                        {stop.corridors.length > 5 && (
                          <span className="font-mono text-[9px] font-bold text-slate-400">
                            +{stop.corridors.length - 5}
                          </span>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 text-[#0E3C8C] shrink-0 mt-0.5" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Modeled after the official TIJE "TJari Rute" & "Direction" screens:
 * Searchable ALL-GTFS-stop Origin (Orange) & Destination (Green) inputs,
 * Recommended card with inline route pills + IDR 3.500, and step-by-step directions.
 */
export function TransitDetourPlanner({
  mode, onMode, blockedBy, reportsFresh,
  corridors,
  originHubId,
  destinationHubId,
  avoidIncidents,
  itinerary,
  onChangeOrigin,
  onChangeDestination,
  onSwap,
  onToggleAvoidIncidents,
  onFocusPoint,
  onRailFocus,
  onClose,
}: TransitDetourPlannerProps) {
  const [expandedLegs, setExpandedLegs] = useState<Record<number, boolean>>({});

  const allStops = useMemo(
    () => buildTransitStopCatalog(corridors),
    [corridors],
  );

  const corridorColorMap = useMemo(() => {
    const map = new Map<string, { color: string; textColor: string }>();
    for (const c of corridors) {
      map.set(c.code, { color: c.color, textColor: c.textColor });
    }
    return map;
  }, [corridors]);

  const toggleLegStops = (idx: number) => {
    setExpandedLegs((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <div className="space-y-3.5 pb-6">
      {/* TIJE "TJari Rute" Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Kembali ke beranda"
            className="h-8 w-8 rounded-xl bg-[#EEF4FF] text-[#0E3C8C] flex items-center justify-center hover:bg-[#0E3C8C] hover:text-white transition shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-sm font-extrabold text-[#0E3C8C] tracking-tight">
              TJari Rute
            </h2>
            <p className="text-[11px] text-slate-500">
              {mode === "TJ" ? "Halte TransJakarta" : mode === "KRL" ? "Stasiun KRL Jabodetabek" : "Halte TJ dan stasiun KRL"} · {allStops.length.toLocaleString("id-ID")} lokasi
            </p>
          </div>
        </div>
      </div>

      {blockedBy.length > 0 && (
        <div role="alert" className="rounded-2xl bg-red-50 border border-red-300 p-4 text-red-900 space-y-2 text-xs">
          <strong className="flex items-center gap-2"><AlertTriangle className="w-6 h-6 shrink-0 fill-red-600 text-white" />
            Rute ditahan karena laporan bahaya</strong>
          <p>{blockedBy.join(" · ")}</p>
          <p>Belum ditemukan jalur yang menghindari area ini. Pilih titik lain di luar area atau tunda perjalanan.</p>
        </div>
      )}
      <div role="group" aria-label="Moda perjalanan" className="grid grid-cols-3 rounded-xl bg-slate-200/70 p-1 gap-1">
        {(["TJ", "TJ + KRL", "KRL"] as const).map((value) => (
          <button type="button" key={value} aria-pressed={mode === value} onClick={() => onMode(value)}
            className={`flex items-center justify-center gap-1 rounded-lg text-[11px] font-bold py-2 ${value === mode ? "bg-[#0E3C8C] text-white shadow-sm" : "text-slate-600 hover:bg-white/80"}`}>
            {value !== "TJ" && <TrainFront className="w-3.5 h-3.5" />}{value}
          </button>
        ))}
      </div>
      {mode !== "TJ" && (
        <div className="text-[11px] leading-relaxed text-slate-600">
          <strong className="text-[#0E3C8C]">5 lin KRL · {Object.keys(railData.stations).length} stasiun.</strong>{" "}
          Pilih asal dan tujuan untuk melihat jadwal dan simulasi 3D.
          {" "}Rel © <a className="underline" href="/krl-sources.txt" target="_blank" rel="noreferrer">OpenStreetMap dan kontributor</a>.
          <details>
            <summary className="cursor-pointer text-[#0E3C8C] font-bold">Cakupan dan sumber data</summary>
            Bogor dan cabang Nambo, Cikarang via Manggarai atau Kemayoran,
            Rangkasbitung, Tangerang, Tanjung Priok. Urutan stasiun dan median waktu antartitik
            diolah dari layanan reguler ({formatFeedDate(railData.start)}–{formatFeedDate(railData.end)}).{" "}
            <a className="underline" href="https://github.com/open-krl/pipeline" target="_blank" rel="noreferrer">{railData.attribution}</a>{" "}
            <a className="underline" href={railData.license} target="_blank" rel="noreferrer">CC BY 4.0</a>
          </details>
        </div>
      )}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2.5 shadow-xs">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0 space-y-2">
            <StopSearchPicker
              id="tj-origin-select"
              label="Asal"
              placeholder={mode === "TJ" ? "Cari halte asal" : mode === "KRL" ? "Cari stasiun asal" : "Cari halte atau stasiun asal"}
              selectedId={originHubId}
              stops={allStops}
              corridorColorMap={corridorColorMap}
              dotColorClass="border-[#F58220]"
              onSelect={onChangeOrigin}
            />

            <StopSearchPicker
              id="tj-dest-select"
              label="Tujuan"
              placeholder={mode === "TJ" ? "Cari halte tujuan" : mode === "KRL" ? "Cari stasiun tujuan" : "Cari halte atau stasiun tujuan"}
              selectedId={destinationHubId}
              stops={allStops}
              corridorColorMap={corridorColorMap}
              dotColorClass="border-[#1BAC47]"
              onSelect={onChangeDestination}
            />
          </div>

          <button
            type="button"
            onClick={onSwap}
            title="Tukar asal dan tujuan"
            aria-label="Tukar asal dan tujuan"
            className="h-9 w-9 rounded-xl bg-[#EEF4FF] hover:bg-[#0E3C8C] hover:text-white text-[#0E3C8C] flex items-center justify-center transition shrink-0"
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>
        </div>

        {/* Avoid Incidents Toggle */}
        <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 cursor-pointer">
          <div className="min-w-0">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#0E3C8C]">
              <ShieldAlert className="w-3.5 h-3.5 text-[#F58220] shrink-0" />
              Hindari juga kendala umum
            </span>
            <p className="text-[10px] text-slate-500 mt-0.5">
              Zona merah ±{DANGER_RADIUS_METERS} m selalu dihindari. Radius ini perkiraan.
            </p>
          </div>
          <input
            type="checkbox"
            checked={avoidIncidents}
            onChange={(e) => onToggleAvoidIncidents(e.target.checked)}
            className="h-4 w-4 accent-[#0E3C8C] rounded cursor-pointer shrink-0"
          />
        </label>
      </div>

      <p role="status" className={reportsFresh ? "text-[11px] text-slate-600" : "rounded-xl bg-amber-50 text-amber-950 p-2.5 text-[11px]"}>
        {reportsFresh ? "Laporan komunitas dapat belum lengkap." : "Laporan terbaru belum terkonfirmasi. Hanya data yang tersedia di perangkat yang diperiksa."}{" "}
        Ikuti arahan petugas. Kondisi di lapangan bisa berubah.
      </p>
      {blockedBy.length ? null : !itinerary ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-5 text-center">
          <p className="text-xs font-bold text-slate-900">
            {!originHubId || !destinationHubId || originHubId === destinationHubId
              ? "Pilih asal dan tujuan yang berbeda"
              : "Belum ditemukan rute yang menghubungkan kedua lokasi"}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {mode === "KRL" ? "Coba Bogor ke Jakarta Kota atau Bekasi ke Sudirman." : "Pilih lokasi lain atau ubah moda perjalanan."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {itinerary.legs.some((leg) => leg.railStops) && (
            <RailDepartures key={itinerary.id} itinerary={itinerary} preview={onRailFocus} />
          )}
          <div className="rounded-2xl bg-[#0E3C8C] text-white p-4 space-y-3 shadow-md">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1.5">
                {itinerary.remainingIncidents.length ? (
                  <span className="text-[10px] font-bold rounded-full bg-amber-100 text-amber-950 px-2 py-1">ADA KENDALA</span>
                ) : itinerary.isDetour ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F58220] text-white font-mono text-[10px] font-bold">
                    RUTE ALTERNATIF
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-white font-mono text-[10px] font-bold">
                    ESTIMASI RUTE
                  </span>
                )}

                {/* Inline Corridor Chain (like TIJE Recommended row) */}
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  {itinerary.legs.map((leg, idx) => (
                    <React.Fragment key={`${leg.corridorCode}-${idx}`}>
                      <span
                        className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-full border border-white/25 shadow-xs"
                        style={{
                          backgroundColor: leg.color,
                          color: leg.textColor,
                        }}
                      >
                        {leg.serviceType === "Mikrotrans" || leg.serviceType === "KRL"
                          ? leg.corridorCode
                          : `K${leg.corridorCode}`}
                      </span>
                      {idx < itinerary.legs.length - 1 && (
                        <span className="text-blue-200 text-xs font-bold">
                          →
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="font-mono text-xl font-extrabold text-white leading-none flex items-center justify-end gap-1">
                  <Clock className="w-4 h-4 text-blue-200" />
                  <span>{itinerary.totalDurationMinutes}</span>
                  <span className="text-xs font-semibold text-blue-200">
                    mnt
                  </span>
                </div>
                <div className="font-mono text-[11px] text-blue-200 mt-1">
                  {itinerary.transferCount === 0
                    ? "Langsung · 0 pindah"
                    : `${itinerary.transferCount}x transit`}{" "}
                  · {itinerary.totalDistanceKm} km
                </div>
              </div>
            </div>

            {itinerary.isDetour && (
              <p className="rounded-xl bg-white/10 p-2.5 text-xs">
                Rute alternatif ini menghindari{" "}
                {itinerary.avoidedIncidents.join(", ")}.
              </p>
            )}
            {itinerary.remainingIncidents.length > 0 && (
              <div
                role="status"
                className="rounded-xl bg-amber-50 text-amber-950 p-2.5 text-xs"
              >
                <AlertTriangle className="inline w-4 h-4 mr-1" />
                Masih ada laporan aktif di jalur ini —{" "}
                {itinerary.remainingIncidents.join(", ")}.
              </div>
            )}
            {itinerary.legs.some((leg) => leg.approximate) && (
              <p className="text-xs text-amber-100">
                Sebagian garis dan jarak di peta adalah perkiraan antartitik.
                Jalur rel dan akses jalan kaki sebenarnya dapat berbeda.
              </p>
            )}
            <p className="text-[11px] text-blue-100">
              Estimasi belum termasuk waktu tunggu. Periksa jam layanan, arah
              perjalanan dan akses pejalan kaki sebelum berangkat.
            </p>

            {/* Fare & Legend Row */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/15 text-[11px] flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-mono font-bold text-white">
                <Ticket className="w-3.5 h-3.5 text-[#F58220] shrink-0" />
                {itinerary.fareLabel}
              </span>
              <span className="text-[10px] text-blue-200">
                Utuh = awal · Putus-putus = lanjutan
              </span>
            </div>
          </div>

          {/* TIJE "Direction" Numbered Step-by-Step Guide */}
          <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-[#0E3C8C] uppercase tracking-wider">
                Panduan perjalanan
              </h3>
              <span className="text-[10px] text-slate-400">
                Urutan 1 → {itinerary.legs.length}
              </span>
            </div>

            {/* Start Anchor */}
            <div className="flex items-center gap-2.5 pb-1">
              <span className="w-6 h-6 rounded-full bg-[#F58220] text-white font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0">
                A
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Berangkat dari
                </div>
                <div className="text-xs font-extrabold text-slate-900">
                  {itinerary.originName}
                </div>
              </div>
            </div>

            {itinerary.startWalk && (
              <p className="text-xs text-slate-700">
                Jalan kaki menuju {itinerary.legs[0].fromStopName} (±
                {itinerary.startWalk.meters} m garis lurus).
              </p>
            )}
            <div className="space-y-2.5">
              {itinerary.legs.map((leg, idx) => {
                const transferAfter = itinerary.transfers[idx];
                const nextLeg = itinerary.legs[idx + 1];
                const isExpanded = Boolean(expandedLegs[idx]);
                const intermediateStops =
                  leg.stopNames.length > 2 ? leg.stopNames.slice(1, -1) : [];

                return (
                  <div
                    key={`${leg.corridorCode}-${idx}`}
                    className="space-y-2.5"
                  >
                    <div
                      className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3 space-y-2"
                      style={{
                        borderLeftWidth: "4px",
                        borderLeftColor: leg.color,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0E3C8C] text-white">
                            LANGKAH {idx + 1}
                          </span>
                          <span
                            className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-full border border-black/10"
                            style={{
                              backgroundColor: leg.color,
                              color: leg.textColor,
                            }}
                          >
                            {leg.serviceType === "Mikrotrans" || leg.serviceType === "KRL"
                              ? leg.corridorCode
                              : `Koridor ${leg.corridorCode}`}
                          </span>
                          <span className="text-[11px] font-bold text-slate-700">
                            ({leg.directionHeadsign})
                          </span>
                        </div>
                        <span className="font-mono text-xs font-extrabold text-[#0E3C8C] shrink-0">
                          ±{leg.durationMinutes} mnt
                        </span>
                      </div>

                      {leg.variant && (
                        <p className="text-xs text-amber-900 font-medium">
                          Variasi layanan {leg.variant}. Pastikan bus melewati
                          halte tujuan.
                        </p>
                      )}
                      <div className="space-y-1.5 text-xs pt-0.5">
                        <div className="flex items-baseline gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 w-12 shrink-0">
                            Naik
                          </span>
                          <span className="font-bold text-slate-900">
                            {leg.fromStopName}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 w-12 shrink-0">
                            Turun
                          </span>
                          <span className="font-bold text-slate-900">
                            {leg.toStopName}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 flex-wrap">
                        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-600">
                          <span
                            className={`inline-block w-4 h-0.5 ${
                              idx === 0 ? "" : "border-t-2 border-dashed"
                            }`}
                            style={
                              idx === 0
                                ? { backgroundColor: leg.color }
                                : { borderColor: leg.color }
                            }
                          />
                          <span>
                            {leg.stopCount} {leg.serviceType === "KRL" ? "stasiun" : "halte"} · {leg.distanceKm} km ·{" "}
                            {leg.serviceType}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {intermediateStops.length > 0 && (
                            <button
                              type="button"
                              onClick={() => toggleLegStops(idx)}
                              className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#0E3C8C] text-[10px] font-bold text-[#0E3C8C] inline-flex items-center gap-1 transition"
                            >
                              <span>
                                {isExpanded
                                  ? "Sembunyikan"
                                  : `Lihat ${intermediateStops.length} ${leg.serviceType === "KRL" ? "stasiun" : "halte"}`}
                              </span>
                              {isExpanded ? (
                                <ChevronUp className="w-3 h-3" />
                              ) : (
                                <ChevronDown className="w-3 h-3" />
                              )}
                            </button>
                          )}

                          {onFocusPoint && leg.coordinates[0] && (
                            <button
                              type="button"
                              onClick={() => onFocusPoint(leg.coordinates[0])}
                              className="px-2 py-1 rounded-lg bg-[#EEF4FF] hover:bg-[#0E3C8C] hover:text-white text-[10px] font-bold text-[#0E3C8C] inline-flex items-center gap-1 transition"
                            >
                              <MapPin className="w-3 h-3" />
                              <span>Peta</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && intermediateStops.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/70 pl-3">
                          <div className="relative pl-4 space-y-1.5 border-l-2 border-slate-300">
                            {intermediateStops.map((sName, sIdx) => (
                              <div
                                key={`${sName}-${sIdx}`}
                                className="relative text-[11px] text-slate-700 font-medium"
                              >
                                <span
                                  className="absolute -left-[21px] top-1.5 w-2 h-2 rounded-full bg-white border-2"
                                  style={{ borderColor: leg.color }}
                                />
                                {leg.railStops ? (
                                  <button type="button" className="text-[#0E3C8C] font-semibold py-1" onClick={() => onRailFocus({leg, station: sIdx + 1})}>
                                    {sName} · 3D
                                  </button>
                                ) : sName}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {transferAfter && (
                      <div className="rounded-2xl bg-[#EEF4FF] border border-[#0E3C8C]/25 text-slate-900 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0E3C8C]">
                            <ArrowRightLeft className="w-3.5 h-3.5 text-[#F58220] shrink-0" />
                            {transferAfter.toStopName
                              ? `Jalan kaki dari ${transferAfter.stopName} → ${transferAfter.toStopName}`
                              : transferAfter.fromCorridor === transferAfter.toCorridor
                                ? `Ganti kereta arah sebaliknya di ${transferAfter.stopName}`
                                : `Transit di ${transferAfter.stopName}`}
                          </span>
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0E3C8C] text-white shrink-0">
                            {transferAfter.walkMeters
                              ? `±${transferAfter.walkMeters}m`
                              : "+5 mnt"}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed flex items-start gap-1.5">
                          <Footprints className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0E3C8C]" />
                          <span>
                            Turun dari{" "}
                            <strong className="text-slate-900">
                              {transferAfter.fromCorridor}
                            </strong>
                            {transferAfter.toStopName
                              ? `, jalan kaki ±${transferAfter.walkMeters} m (garis lurus) menuju ${transferAfter.toStopName} untuk naik `
                              : ", lanjut naik "}
                            <strong className="text-slate-900">
                              {transferAfter.toCorridor}
                              {nextLeg ? ` (${nextLeg.directionHeadsign})` : ""}
                            </strong>
                            .
                          </span>
                        </p>
                        {transferAfter.walk &&
                          !transferAfter.officialTransfer && (
                            <p className="text-[11px] text-amber-900">
                              Perpindahan diperkirakan dari jarak antartitik.
                              Pastikan akses jalan kaki tersedia.
                            </p>
                          )}
                        {onFocusPoint && (
                          <button
                            type="button"
                            onClick={() =>
                              onFocusPoint(transferAfter.coordinate)
                            }
                            className="mt-1 px-2.5 py-1 rounded-lg bg-[#0E3C8C] hover:bg-[#0B2E6E] text-[10px] font-bold text-white inline-flex items-center gap-1 transition"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Fokus Titik Transit di Peta</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {itinerary.endWalk && (
              <p className="text-xs text-slate-700">
                Jalan kaki menuju {itinerary.destinationName} (±
                {itinerary.endWalk.meters} m garis lurus).
              </p>
            )}
            {/* Destination Anchor */}
            <div className="flex items-center gap-2.5 pt-2 border-t border-slate-200/80">
              <span className="w-6 h-6 rounded-full bg-[#1BAC47] text-white font-mono text-[11px] font-extrabold flex items-center justify-center shrink-0">
                B
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Sampai Tujuan
                </div>
                <div className="text-xs font-extrabold text-slate-900">
                  {itinerary.destinationName}
                </div>
              </div>
              <span className="font-mono text-xs font-extrabold text-[#0E3C8C]">
                Total ~{itinerary.totalDurationMinutes} mnt
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
