"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bus,
  ChevronRight,
  Clock,
  GitBranch,
  MapPin,
} from "lucide-react";
import type {
  CorridorStatus,
  ServiceType,
  SocialThread,
  TjCorridor,
} from "@/types/tj";
import { computeCorridorEffectiveStatus } from "@/lib/hypeEngine";

const SERVICE_FILTERS: Array<"Semua" | ServiceType> = [
  "Semua",
  "BRT Utama",
  "Transjabodetabek",
  "Non-BRT",
  "Mikrotrans",
  "AMARI 24J",
];

interface RouteDirectoryPanelProps {
  corridors: TjCorridor[];
  threads: SocialThread[];
  searchQuery: string;
  serviceFilter: "Semua" | ServiceType;
  onChangeServiceFilter: (filter: "Semua" | ServiceType) => void;
  selectedCorridorCode: string | null;
  onSelectCorridor: (code: string) => void;
  onOpenDetourPlanner: () => void;
  onJumpToFeedIncidents: () => void;
}

function StatusBadge({ status }: { status: CorridorStatus }) {
  if (status === "disrupted") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-950 text-white text-[10px] font-semibold">
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
        </span>
        Ada Kendala
      </span>
    );
  }
  if (status === "crowded") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-200 text-zinc-900 border border-zinc-400 text-[10px] font-semibold">
        <span className="w-2 h-2 rounded-full border border-zinc-700 flex items-center justify-center">
          <span className="w-1 h-1 rounded-full bg-zinc-800" />
        </span>
        Padat
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white text-zinc-800 border border-zinc-300 text-[10px] font-semibold">
      <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
      Lancar
    </span>
  );
}

export function RouteDirectoryPanel({
  corridors,
  threads,
  searchQuery,
  serviceFilter,
  onChangeServiceFilter,
  selectedCorridorCode,
  onSelectCorridor,
  onOpenDetourPlanner,
  onJumpToFeedIncidents,
}: RouteDirectoryPanelProps) {
  const [showAllRows, setShowAllRows] = useState(false);

  const activeIncidentCount = useMemo(
    () =>
      threads.filter((t) => t.category === "incident" && t.status === "active")
        .length,
    [threads]
  );

  const filteredCorridors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return corridors.filter((c) => {
      if (serviceFilter === "AMARI 24J") {
        if (!c.operatingHours.includes("AMARI")) return false;
      } else if (serviceFilter !== "Semua" && c.serviceType !== serviceFilter) {
        return false;
      }

      if (!q) return true;
      const inCode = c.code.toLowerCase().includes(q);
      const inName = c.name.toLowerCase().includes(q);
      const inVia = c.via.toLowerCase().includes(q);
      const inStops = c.stops.some((s) => s.name.toLowerCase().includes(q));
      return inCode || inName || inVia || inStops;
    });
  }, [corridors, searchQuery, serviceFilter]);

  return (
    <div className="space-y-3.5 pb-6">
      {/* Sub-header Context */}
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-[11px] font-medium text-zinc-600 leading-snug">
          Jaringan Resmi:{" "}
          <span className="text-zinc-950 font-semibold">
            GTFS TransJakarta ({corridors.length} Rute Aktif)
          </span>{" "}
          · 100% TransJakarta
        </p>
      </div>

      {/* 3-Column Bento Summary */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-white/90 border border-zinc-200/90 p-2.5 flex flex-col justify-between shadow-xs">
          <div className="flex items-center justify-between text-zinc-500">
            <Bus className="w-3.5 h-3.5" />
            <span className="font-mono text-[10px] uppercase tracking-wider">
              TJ
            </span>
          </div>
          <div className="mt-2">
            <div className="font-mono text-lg font-bold text-zinc-950 leading-none">
              {corridors.length}
            </div>
            <div className="text-[11px] text-zinc-600 font-medium mt-0.5">
              Koridor Aktif
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onJumpToFeedIncidents}
          className={`rounded-2xl p-2.5 flex flex-col justify-between text-left transition active:scale-[0.98] ${
            activeIncidentCount > 0
              ? "bg-zinc-950 text-white border border-zinc-800 shadow-sm"
              : "bg-white/90 text-zinc-900 border border-zinc-200/90"
          }`}
        >
          <div className="flex items-center justify-between">
            <AlertTriangle className="w-3.5 h-3.5" />
            {activeIncidentCount > 0 && (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
              </span>
            )}
          </div>
          <div className="mt-2">
            <div className="font-mono text-lg font-bold leading-none">
              {activeIncidentCount}
            </div>
            <div
              className={`text-[11px] font-medium mt-0.5 ${
                activeIncidentCount > 0 ? "text-zinc-300" : "text-zinc-600"
              }`}
            >
              Kendala Aktif
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenDetourPlanner}
          className="rounded-2xl bg-white/95 border border-zinc-300 p-2.5 flex flex-col justify-between text-left hover:bg-zinc-950 hover:text-white hover:border-zinc-950 group transition active:scale-[0.98]"
        >
          <div className="flex items-center justify-between text-zinc-700 group-hover:text-zinc-200">
            <GitBranch className="w-3.5 h-3.5" />
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
          <div className="mt-2">
            <div className="text-xs font-bold leading-tight">Rute Transit</div>
            <div className="text-[10px] text-zinc-500 group-hover:text-zinc-300 mt-0.5">
              Detour BRT
            </div>
          </div>
        </button>
      </div>

      {/* Horizontal Service Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {SERVICE_FILTERS.map((filter) => {
          const active = serviceFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              onClick={() => {
                onChangeServiceFilter(filter);
                setShowAllRows(false);
              }}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                active
                  ? "bg-zinc-950 text-white shadow-xs"
                  : "bg-white/80 text-zinc-700 border border-zinc-200 hover:bg-white"
              }`}
            >
              {filter}
            </button>
          );
        })}
      </div>

      {/* Corridor List */}
      <div className="space-y-2">
        {filteredCorridors.length === 0 ? (
          <div className="rounded-2xl bg-white/80 border border-zinc-200 p-6 text-center">
            <p className="text-xs font-semibold text-zinc-900">
              Tidak ada koridor TransJakarta yang cocok
            </p>
            <p className="text-[11px] text-zinc-500 mt-1">
              Coba kata kunci halte lain atau ubah filter layanan di atas.
            </p>
          </div>
        ) : (
          <>
            {(showAllRows ? filteredCorridors : filteredCorridors.slice(0, 36)).map((corridor) => {
              const effectiveStatus = computeCorridorEffectiveStatus(
                corridor,
                threads
              );
              const isSelected = selectedCorridorCode === corridor.code;
              return (
                <button
                  key={corridor.code}
                  type="button"
                  onClick={() => onSelectCorridor(corridor.code)}
                  className={`w-full text-left rounded-2xl p-3.5 transition active:scale-[0.99] border ${
                    isSelected
                      ? "bg-zinc-950 text-white border-zinc-950 shadow-md"
                      : "bg-white/90 text-zinc-950 border-zinc-200/90 hover:border-zinc-400 hover:bg-white"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="shrink-0 min-w-10 px-2 h-10 rounded-xl font-mono text-xs font-bold flex items-center justify-center border border-black/10 shadow-xs"
                        style={{
                          backgroundColor: corridor.color,
                          color: corridor.textColor,
                        }}
                      >
                        {corridor.code}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm font-bold tracking-tight truncate">
                            {corridor.name}
                          </h3>
                        </div>
                        <p
                          className={`text-[11px] truncate mt-0.5 ${
                            isSelected ? "text-zinc-300" : "text-zinc-500"
                          }`}
                        >
                          {corridor.serviceType} · via {corridor.via}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <StatusBadge status={effectiveStatus} />
                    </div>
                  </div>

                  <div
                    className={`mt-3 pt-2.5 border-t flex items-center justify-between text-[11px] ${
                      isSelected
                        ? "border-white/15 text-zinc-300"
                        : "border-zinc-100 text-zinc-600"
                    }`}
                  >
                    <div className="flex items-center gap-3 font-mono">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {corridor.headwayMinutes} mnt
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {corridor.stops.length} halte
                      </span>
                      <span>{corridor.activeFleetCount} armada</span>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 opacity-60" />
                  </div>
                </button>
              );
            })}
            {!showAllRows && filteredCorridors.length > 36 && (
              <button
                type="button"
                onClick={() => setShowAllRows(true)}
                className="w-full py-2.5 px-4 rounded-2xl bg-zinc-950 text-white text-xs font-bold hover:bg-zinc-800 transition"
              >
                Tampilkan semua ({filteredCorridors.length} rute TransJakarta)
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
