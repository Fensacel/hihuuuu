"use client";

import React from "react";
import {
  ArrowUpDown,
  ChevronLeft,
  Clock,
  GitBranch,
  ShieldAlert,
  Ticket,
} from "lucide-react";
import type { HubId, TransitItinerary } from "@/types/tj";
import { TJ_HUB_LIST } from "@/data/mockTjData";

interface TransitDetourPlannerProps {
  originHubId: HubId;
  destinationHubId: HubId;
  avoidIncidents: boolean;
  itinerary: TransitItinerary | null;
  onChangeOrigin: (hubId: HubId) => void;
  onChangeDestination: (hubId: HubId) => void;
  onSwap: () => void;
  onToggleAvoidIncidents: (value: boolean) => void;
  onClose: () => void;
}

export function TransitDetourPlanner({
  originHubId,
  destinationHubId,
  avoidIncidents,
  itinerary,
  onChangeOrigin,
  onChangeDestination,
  onSwap,
  onToggleAvoidIncidents,
  onClose,
}: TransitDetourPlannerProps) {
  return (
    <div className="space-y-3.5 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Kembali ke direktori rute"
            className="h-8 w-8 rounded-xl bg-white border border-zinc-200 flex items-center justify-center text-zinc-900 hover:bg-zinc-100 transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-sm font-bold text-zinc-950 tracking-tight">
              Perencana Rute Transit Intra-TJ
            </h2>
            <p className="text-[11px] text-zinc-500">
              Incident-Aware Multi-Hop Dijkstra (100% TransJakarta)
            </p>
          </div>
        </div>
      </div>

      {/* Origin / Destination Selector */}
      <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 space-y-2">
            <div>
              <label
                htmlFor="tj-origin-select"
                className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
              >
                Halte Asal (A)
              </label>
              <select
                id="tj-origin-select"
                value={originHubId}
                onChange={(e) => onChangeOrigin(e.target.value as HubId)}
                className="w-full rounded-xl bg-zinc-50 border border-zinc-300 px-2.5 py-2 text-xs font-semibold text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                {TJ_HUB_LIST.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.name} (Koridor {hub.corridors.join(", ")})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="tj-dest-select"
                className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
              >
                Halte Tujuan (B)
              </label>
              <select
                id="tj-dest-select"
                value={destinationHubId}
                onChange={(e) => onChangeDestination(e.target.value as HubId)}
                className="w-full rounded-xl bg-zinc-50 border border-zinc-300 px-2.5 py-2 text-xs font-semibold text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                {TJ_HUB_LIST.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.name} (Koridor {hub.corridors.join(", ")})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwap}
            title="Tukar asal dan tujuan"
            aria-label="Tukar asal dan tujuan"
            className="h-9 w-9 rounded-xl bg-zinc-100 hover:bg-zinc-950 hover:text-white border border-zinc-200 flex items-center justify-center text-zinc-800 transition shrink-0"
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>
        </div>

        {/* Avoid Incidents Toggle */}
        <label className="flex items-center justify-between pt-2 border-t border-zinc-100 cursor-pointer">
          <span className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
            <ShieldAlert className="w-3.5 h-3.5" />
            Hindari Titik Kendala (Aktif)
          </span>
          <input
            type="checkbox"
            checked={avoidIncidents}
            onChange={(e) => onToggleAvoidIncidents(e.target.checked)}
            className="h-4 w-4 accent-zinc-950 rounded cursor-pointer"
          />
        </label>
      </div>

      {/* Computed Itinerary Result */}
      {!itinerary ? (
        <div className="rounded-2xl bg-white/85 border border-zinc-200 p-5 text-center">
          <p className="text-xs font-semibold text-zinc-900">
            Pilih halte asal dan tujuan yang berbeda
          </p>
          <p className="text-[11px] text-zinc-500 mt-1">
            Sistem akan menghitung jalur TransJakarta tercepat dan paling aman dari insiden aktif.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Summary Obsidian Card */}
          <div className="glass-obsidian rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                {itinerary.legs.map((leg, idx) => (
                  <React.Fragment key={`${leg.corridorCode}-${idx}`}>
                    <span
                      className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg border border-white/20"
                      style={{
                        backgroundColor: leg.color,
                        color: leg.textColor,
                      }}
                    >
                      {leg.corridorCode}
                    </span>
                    {idx < itinerary.legs.length - 1 && (
                      <span className="text-zinc-400 text-xs">→</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
              <span className="font-mono text-sm font-bold text-white flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {itinerary.totalDurationMinutes} mnt
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-300 font-mono">
              <span>
                {itinerary.transferCount === 0
                  ? "Langsung (0 transit)"
                  : `${itinerary.transferCount}x Transit BRT`}
              </span>
              <span>{itinerary.totalDistanceKm} km</span>
            </div>

            <div className="flex items-center gap-1.5 pt-2 border-t border-white/15">
              <Ticket className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
              <span className="font-mono text-[11px] font-semibold text-white">
                Tetap {itinerary.fareLabel}
              </span>
            </div>

            {itinerary.avoidedIncidents.length > 0 && (
              <div className="rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-[11px] text-zinc-100">
                <span className="font-bold">Rute Memutar Aktif:</span>{" "}
                Berhasil menghindari {itinerary.avoidedIncidents.join(", ")}.
              </div>
            )}
          </div>

          {/* Step-by-step Legs */}
          <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3.5 space-y-3">
            {itinerary.legs.map((leg, idx) => {
              const transferAfter = itinerary.transfers[idx];
              return (
                <div key={`${leg.corridorCode}-${idx}`} className="space-y-2.5">
                  <div className="flex items-start gap-3">
                    <div
                      className="shrink-0 w-9 h-9 rounded-xl font-mono text-xs font-bold flex items-center justify-center border border-black/10"
                      style={{
                        backgroundColor: leg.color,
                        color: leg.textColor,
                      }}
                    >
                      {leg.corridorCode}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-zinc-950">
                          {leg.fromStopName} → {leg.toStopName}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-zinc-700 shrink-0">
                          {leg.durationMinutes} mnt
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        Koridor {leg.corridorCode} ({leg.corridorName}) ·{" "}
                        <span className="font-mono">
                          {leg.stopCount} segmen · {leg.distanceKm} km
                        </span>
                      </p>
                      <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-mono text-zinc-500">
                        <span
                          className={`inline-block w-5 h-0.5 ${
                            idx === 0 ? "" : "border-t-2 border-dashed"
                          }`}
                          style={
                            idx === 0
                              ? { backgroundColor: leg.color }
                              : { borderColor: leg.color }
                          }
                        />
                        <span>
                          {idx === 0
                            ? "Garis solid koridor di Peta 3D"
                            : "Garis putus-putus koridor di Peta 3D"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {transferAfter && (
                    <div className="ml-4 pl-4 border-l-2 border-dashed border-zinc-300 py-1.5">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-100 border border-zinc-300 text-[11px] font-semibold text-zinc-900">
                        <GitBranch className="w-3 h-3" />
                        <span>
                          TRANSIT · {transferAfter.stopName} (+5 mnt pindah peron)
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
