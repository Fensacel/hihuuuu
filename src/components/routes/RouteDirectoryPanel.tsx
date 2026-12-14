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
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#F58220] text-white text-[10px] font-bold">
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
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FFF3E8] text-[#B45309] border border-[#F58220]/30 text-[10px] font-bold">
        <span className="w-1.5 h-1.5 rounded-full bg-[#F58220]" />
        Padat
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#10B981]/30 text-[10px] font-bold">
      <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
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
      {/* 3-Column TIJE Quick Action Bento */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-[#EEF4FF] border border-[#0E3C8C]/15 p-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#0E3C8C]">
            <Bus className="w-4 h-4" />
            <span className="font-mono text-[9px] font-bold uppercase tracking-wider bg-white px-1.5 py-0.5 rounded-md">
              GTFS
            </span>
          </div>
          <div className="mt-2">
            <div className="font-mono text-lg font-extrabold text-[#0E3C8C] leading-none">
              {corridors.length}
            </div>
            <div className="text-[11px] text-slate-600 font-semibold mt-0.5">
              Rute Tije
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onJumpToFeedIncidents}
          className={`rounded-2xl p-2.5 flex flex-col justify-between text-left transition active:scale-[0.98] ${
            activeIncidentCount > 0
              ? "bg-[#F58220] text-white shadow-sm"
              : "bg-white text-slate-900 border border-slate-200"
          }`}
        >
          <div className="flex items-center justify-between">
            <AlertTriangle className="w-4 h-4" />
            {activeIncidentCount > 0 && (
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
              </span>
            )}
          </div>
          <div className="mt-2">
            <div className="font-mono text-lg font-extrabold leading-none">
              {activeIncidentCount}
            </div>
            <div
              className={`text-[11px] font-semibold mt-0.5 ${
                activeIncidentCount > 0 ? "text-orange-50" : "text-slate-600"
              }`}
            >
              Info Kendala
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenDetourPlanner}
          className="rounded-2xl bg-[#0E3C8C] text-white p-2.5 flex flex-col justify-between text-left hover:bg-[#0B2E6E] transition active:scale-[0.98] shadow-sm"
        >
          <div className="flex items-center justify-between text-blue-100">
            <GitBranch className="w-4 h-4" />
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
          <div className="mt-2">
            <div className="text-xs font-extrabold leading-tight">
              TJari Rute
            </div>
            <div className="text-[10px] text-blue-200 mt-0.5">
              Rute &amp; Transit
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
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition ${
                active
                  ? "bg-[#0E3C8C] text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-[#0E3C8C]/40 hover:text-[#0E3C8C]"
              }`}
            >
              {filter}
            </button>
          );
        })}
      </div>

      {/* Section Title like TIJE "Rute & Halte" */}
      <div className="flex items-center justify-between px-0.5">
        <span className="text-xs font-extrabold text-[#0E3C8C]">
          Rute TransJakarta ({filteredCorridors.length})
        </span>
        <span className="text-[10px] font-medium text-slate-400">
          Ketuk rute untuk lihat halte &amp; bus
        </span>
      </div>

      {/* Corridor List */}
      <div className="space-y-2">
        {filteredCorridors.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-center">
            <p className="text-xs font-bold text-slate-900">
              Tidak ada rute TransJakarta yang cocok
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Coba cari nama halte lain atau ubah filter layanan di atas.
            </p>
          </div>
        ) : (
          <>
            {(showAllRows
              ? filteredCorridors
              : filteredCorridors.slice(0, 36)
            ).map((corridor) => {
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
                      ? "bg-[#EEF4FF] text-slate-900 border-[#0E3C8C] shadow-sm"
                      : "bg-white text-slate-900 border-slate-200/90 hover:border-[#0E3C8C]/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className="shrink-0 min-w-10 px-2 h-10 rounded-full font-mono text-xs font-extrabold flex items-center justify-center border border-black/10 shadow-xs"
                        style={{
                          backgroundColor: corridor.color,
                          color: corridor.textColor,
                        }}
                      >
                        {corridor.code}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold tracking-tight text-slate-900 truncate">
                          {corridor.name}
                        </h3>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {corridor.serviceType} · via {corridor.via}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <StatusBadge status={effectiveStatus} />
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <div className="flex items-center gap-3 font-mono">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#0E3C8C]" />
                        {corridor.headwayMinutes} mnt
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#0E3C8C]" />
                        {corridor.stops.length} halte
                      </span>
                      <span>{corridor.activeFleetCount} armada</span>
                    </div>
                    <ChevronRight className="w-4 h-4 shrink-0 text-[#0E3C8C]/60" />
                  </div>
                </button>
              );
            })}
            {!showAllRows && filteredCorridors.length > 36 && (
              <button
                type="button"
                onClick={() => setShowAllRows(true)}
                className="w-full py-2.5 px-4 rounded-2xl bg-[#0E3C8C] text-white text-xs font-bold hover:bg-[#0B2E6E] transition"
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
