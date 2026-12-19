"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  GitBranch,
  Map,
  Smartphone,
  X,
} from "lucide-react";
import type { HubId } from "@/types/tj";
import { TJ_HUB_LIST } from "@/data/mockTjData";
import { findBestTjRoute } from "@/lib/tjTransitRouter";
import {
  GAME_CORE_CORRIDORS,
  getGameSimulationThreads,
} from "@/lib/pramusapaGameEngine";

interface OfficerPhoneModalProps {
  open: boolean;
  incidentActive: boolean;
  onClose: () => void;
}

/**
 * HP Dinas Petugas (Mini TJ PULSE):
 * Lets players check the 6 core TransJakarta corridors, active HYPE incident alerts,
 * and run the live Dijkstra router to "nyontek" optimal routes before answering passengers!
 */
export function OfficerPhoneModal({
  open,
  incidentActive,
  onClose,
}: OfficerPhoneModalProps) {
  const [tab, setTab] = useState<"lookup" | "corridors">("lookup");
  const [origin, setOrigin] = useState<HubId>("HUB_BLOK_M");
  const [dest, setDest] = useState<HubId>("HUB_BALAI_KOTA");

  const itinerary = useMemo(() => {
    const threads = getGameSimulationThreads(incidentActive);
    return findBestTjRoute(
      GAME_CORE_CORRIDORS,
      threads,
      origin,
      dest,
      incidentActive
    );
  }, [origin, dest, incidentActive]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="HP Dinas Petugas TJ PULSE"
    >
      {/* Realistic Compact Smartphone Frame */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[340px] max-h-[84dvh] rounded-[2.2rem] bg-slate-900 p-2.5 shadow-[0_24px_70px_rgba(0,0,0,0.65)] border-4 border-slate-700 flex flex-col"
      >
        {/* Top Phone Speaker Notch */}
        <div className="w-20 h-1.5 rounded-full bg-slate-700 mx-auto mb-2 shrink-0" />

        {/* Screen */}
        <div className="flex-1 rounded-[1.6rem] bg-[#F3F6FB] overflow-hidden flex flex-col">
          {/* Mini TJ PULSE Header */}
          <div className="bg-[#0E3C8C] text-white px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#F58220]" />
              <div>
                <div className="text-xs font-extrabold italic tracking-tight leading-none">
                  tije · HP DINAS
                </div>
                <div className="text-[9px] text-blue-200 font-mono mt-0.5">
                  MINI TJ PULSE · DIJKSTRA ROUTER
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup HP Dinas"
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Active HYPE Incident Alert */}
          {incidentActive && (
            <div className="bg-[#DC2626] text-white px-3.5 py-2.5 flex items-start gap-2 shrink-0">
              <AlertTriangle className="w-4 h-4 text-[#DC2626] fill-[#FACC15] shrink-0 mt-0.5 animate-pulse" />
              <div className="text-[10px] leading-snug">
                <div className="font-mono font-extrabold tracking-wide">
                  HYPE · KENDALA DARURAT AKTIF!
                </div>
                <p className="text-red-100 mt-0.5">
                  Koridor 1 &amp; 6B macet/mogok di <strong>Dukuh Atas</strong>.
                  Arahkan penumpang menuju Balai Kota lewat rute memutar!
                </p>
              </div>
            </div>
          )}

          {/* Mode Tabs */}
          <div className="p-2 bg-white border-b border-slate-200 grid grid-cols-2 gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setTab("lookup")}
              className={`py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition ${
                tab === "lookup"
                  ? "bg-[#0E3C8C] text-white"
                  : "bg-[#F3F6FB] text-slate-600"
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              Cek Rute Cepat
            </button>
            <button
              type="button"
              onClick={() => setTab("corridors")}
              className={`py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition ${
                tab === "corridors"
                  ? "bg-[#0E3C8C] text-white"
                  : "bg-[#F3F6FB] text-slate-600"
              }`}
            >
              <Map className="w-3.5 h-3.5" />6 Koridor Inti
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {tab === "lookup" ? (
              <>
                <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2">
                  <div>
                    <label className="block text-[9px] font-bold uppercase text-slate-400 mb-0.5">
                      Halte Asal Penumpang
                    </label>
                    <select
                      value={origin}
                      onChange={(e) => setOrigin(e.target.value as HubId)}
                      className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                    >
                      {TJ_HUB_LIST.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[9px] font-bold uppercase text-slate-400 mb-0.5">
                      Halte Tujuan
                    </label>
                    <select
                      value={dest}
                      onChange={(e) => setDest(e.target.value as HubId)}
                      className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                    >
                      {TJ_HUB_LIST.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {!itinerary ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-4 text-center text-[11px] text-slate-500">
                    Pilih halte asal dan tujuan yang berbeda.
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#0E3C8C] text-white p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-[#F58220] text-white">
                        {incidentActive && itinerary.avoidedIncidents.length > 0
                          ? "RUTE MEMUTAR AMAN"
                          : "REKOMENDASI RESMI"}
                      </span>
                      <span className="font-mono text-xs font-extrabold">
                        ~{itinerary.totalDurationMinutes} mnt
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {itinerary.legs.map((leg, i) => (
                        <React.Fragment key={`${leg.corridorCode}-${i}`}>
                          <span
                            className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-full border border-white/25"
                            style={{
                              backgroundColor: leg.color,
                              color: leg.textColor,
                            }}
                          >
                            K{leg.corridorCode}
                          </span>
                          {i < itinerary.legs.length - 1 && (
                            <ArrowRight className="w-3 h-3 text-blue-200" />
                          )}
                        </React.Fragment>
                      ))}
                    </div>

                    <div className="space-y-1.5 text-[11px] pt-1 border-t border-white/15">
                      {itinerary.legs.map((leg, i) => (
                        <div key={i} className="text-blue-50 leading-snug">
                          <strong className="text-white font-mono">
                            {i + 1}. K{leg.corridorCode}:
                          </strong>{" "}
                          {leg.fromStopName} → {leg.toStopName}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2">
                {GAME_CORE_CORRIDORS.map((c) => {
                  const disrupted = incidentActive && (c.code === "1" || c.code === "6B");
                  return (
                    <div
                      key={c.code}
                      className={`rounded-2xl bg-white border p-2.5 space-y-1.5 ${
                        disrupted ? "border-red-300 bg-red-50/40" : "border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: c.color, color: c.textColor }}
                          >
                            {c.code}
                          </span>
                          <span className="text-xs font-extrabold text-slate-900">
                            {c.name}
                          </span>
                        </div>
                        {disrupted && (
                          <span className="font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-red-600 text-white">
                            KENDALA
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 leading-relaxed">
                        {c.stops.map((s) => s.name).join(" → ")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
