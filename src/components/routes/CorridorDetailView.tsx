"use client";

import React from "react";
import {
  AlertTriangle,
  Bus,
  ChevronLeft,
  Clock,
  GitBranch,
  Radio,
} from "lucide-react";
import type { HubId, SocialThread, TjCorridor } from "@/types/tj";
import { FLEET_CODES_BY_CORRIDOR } from "@/data/mockTjData";
import { computeCorridorEffectiveStatus } from "@/lib/hypeEngine";

interface CorridorDetailViewProps {
  corridor: TjCorridor;
  threads: SocialThread[];
  onBack: () => void;
  onSelectBusById: (busId: string) => void;
  onOpenDetourForCorridor: (corridorCode: string, hubId?: HubId) => void;
  onSwitchCorridor: (code: string) => void;
}

export function CorridorDetailView({
  corridor,
  threads,
  onBack,
  onSelectBusById,
  onOpenDetourForCorridor,
  onSwitchCorridor,
}: CorridorDetailViewProps) {
  const effectiveStatus = computeCorridorEffectiveStatus(corridor, threads);
  const activeIncidents = threads.filter(
    (t) =>
      t.category === "incident" &&
      t.status === "active" &&
      t.corridorCode === corridor.code
  );
  const fleetCodes =
    FLEET_CODES_BY_CORRIDOR[corridor.code] ??
    Array.from({ length: Math.max(4, corridor.activeFleetCount) }, (_, i) => {
      const clean = corridor.code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
      return `TJ-${clean}${String(i + 1).padStart(2, "0")}`;
    });

  return (
    <div className="space-y-4 pb-6">
      {/* Header */}
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali ke daftar koridor"
          className="mt-0.5 h-8 w-8 rounded-xl bg-white border border-zinc-200 flex items-center justify-center text-zinc-900 hover:bg-zinc-100 active:scale-95 transition shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="font-mono text-xs font-bold px-2 py-0.5 rounded-lg border border-black/10"
              style={{
                backgroundColor: corridor.color,
                color: corridor.textColor,
              }}
            >
              Koridor {corridor.code}
            </span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-zinc-200/80 text-zinc-800">
              {corridor.serviceType}
            </span>
          </div>
          <h2 className="text-base font-bold text-zinc-950 tracking-tight mt-1">
            {corridor.name}
          </h2>
          <p className="text-xs text-zinc-500">via {corridor.via}</p>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-white/90 border border-zinc-200 p-2.5">
          <div className="text-[10px] text-zinc-500 font-medium">Headway</div>
          <div className="font-mono text-sm font-bold text-zinc-950 mt-0.5 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-zinc-500" />
            {corridor.headwayMinutes} mnt
          </div>
        </div>
        <div className="rounded-xl bg-white/90 border border-zinc-200 p-2.5">
          <div className="text-[10px] text-zinc-500 font-medium">Operasional</div>
          <div className="font-mono text-xs font-bold text-zinc-950 mt-1 truncate">
            {corridor.operatingHours.split(" ")[0]}–22:00
          </div>
        </div>
        <div className="rounded-xl bg-white/90 border border-zinc-200 p-2.5">
          <div className="text-[10px] text-zinc-500 font-medium">Status</div>
          <div className="text-xs font-bold text-zinc-950 mt-1">
            {effectiveStatus === "disrupted"
              ? "Ada Kendala"
              : effectiveStatus === "crowded"
                ? "Padat"
                : "Lancar"}
          </div>
        </div>
      </div>

      {/* Incident Detour Callout */}
      {activeIncidents.length > 0 && (
        <div className="glass-obsidian rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-white shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white">
                {activeIncidents[0].title}
              </div>
              <p className="text-[11px] text-zinc-300 mt-0.5 line-clamp-2">
                {activeIncidents[0].content}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenDetourForCorridor(corridor.code, activeIncidents[0].hubId)
            }
            className="w-full py-2 px-3 rounded-xl bg-white text-zinc-950 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-zinc-200 active:scale-[0.99] transition"
          >
            <GitBranch className="w-3.5 h-3.5" />
            Cari Rute Memutar / Transit
          </button>
        </div>
      )}

      {/* Active Fleet Quick-Pick Strip (Syncs with 3D Map) */}
      <div className="rounded-2xl bg-white/90 border border-zinc-200 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5" />
            Armada Aktif di Peta 3D ({fleetCodes.length})
          </span>
          <span className="text-[10px] text-zinc-500">
            Ketuk armada untuk Live Telemetry
          </span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {fleetCodes.slice(0, 6).map((busCode) => (
            <button
              key={busCode}
              type="button"
              onClick={() => onSelectBusById(`bus-${corridor.code}-${busCode}`)}
              className="shrink-0 px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-950 hover:text-white text-zinc-900 border border-zinc-200 font-mono text-[11px] font-semibold flex items-center gap-1.5 transition"
            >
              <Bus className="w-3 h-3" />
              {busCode}
            </button>
          ))}
        </div>
      </div>

      {/* Vertical Stop Sequence with Connected TJ Corridors */}
      <div className="rounded-2xl bg-white/90 border border-zinc-200 p-3.5">
        <h3 className="text-xs font-bold text-zinc-900 mb-3">
          Urutan Halte &amp; Simpul Integrasi BRT
        </h3>
        <div className="relative pl-5 space-y-3">
          <div className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-zinc-300" />
          {corridor.stops.map((stop, idx) => {
            const isTerminal = idx === 0 || idx === corridor.stops.length - 1;
            const hasIncident = activeIncidents.some(
              (inc) => inc.hubId && inc.hubId === stop.hubId
            );
            const otherCorridors = stop.connectedCorridors.filter(
              (c) => c !== corridor.code
            );

            return (
              <div key={stop.id} className="relative flex items-start justify-between gap-2">
                <span
                  className={`absolute -left-[18px] top-1 rounded-full border-2 ${
                    hasIncident
                      ? "w-3 h-3 bg-zinc-950 border-zinc-950 ring-2 ring-zinc-400"
                      : isTerminal
                        ? "w-3 h-3 bg-zinc-950 border-zinc-950"
                        : "w-2.5 h-2.5 bg-white border-zinc-900"
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-zinc-950">
                      {stop.name}
                    </span>
                    {hasIncident && (
                      <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-950 text-white">
                        KENDALA
                      </span>
                    )}
                  </div>
                  {otherCorridors.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap mt-1">
                      <span className="text-[10px] text-zinc-500">
                        Transit TJ:
                      </span>
                      {otherCorridors.map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => onSwitchCorridor(code)}
                          className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 hover:bg-zinc-950 hover:text-white text-zinc-800 border border-zinc-300 transition"
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                  #{idx + 1}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
