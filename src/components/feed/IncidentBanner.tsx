"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, GitBranch, MapPin } from "lucide-react";
import type { HubId, LngLat, SocialThread } from "@/types/tj";
import { computeHypeScore, isThreadHype } from "@/lib/hypeEngine";

interface IncidentBannerProps {
  incidents: SocialThread[];
  onViewOnMap: (coord: LngLat, corridorCode: string) => void;
  onOpenDetour: (
    corridorCode: string,
    hubId?: HubId,
    coordinate?: LngLat
  ) => void;
}

export function IncidentBanner({
  incidents,
  onViewOnMap,
  onOpenDetour,
}: IncidentBannerProps) {
  const [expanded, setExpanded] = useState(false);

  if (incidents.length === 0) return null;

  const top = incidents[0];
  const topIsHype = isThreadHype(top);

  return (
    <div className="rounded-2xl bg-[#0E3C8C] text-white overflow-hidden shadow-md border border-[#1954B8]/40 transition-all">
      {/* Compact 1-Row Default Header */}
      <div className="px-3 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left"
        >
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F58220] opacity-90" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-[#F58220]" />
          </span>

          <span className="font-mono text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-[#F58220] text-white shrink-0">
            {topIsHype ? "HYPE" : `K${top.corridorCode}`}
          </span>

          <span className="text-xs font-bold text-white truncate">
            K{top.corridorCode} · {top.stopName ?? "Kendala"}: {top.title}
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {top.coordinate && (
            <button
              type="button"
              onClick={() => onViewOnMap(top.coordinate!, top.corridorCode)}
              title="Lihat di Peta"
              className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white flex items-center gap-1 transition"
            >
              <MapPin className="w-3 h-3" />
              <span className="hidden sm:inline">Peta</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              onOpenDetour(top.corridorCode, top.hubId, top.coordinate)
            }
            className="px-2 py-1 rounded-lg bg-white text-[#0E3C8C] hover:bg-blue-50 text-[10px] font-extrabold flex items-center gap-1 transition"
          >
            <GitBranch className="w-3 h-3" />
            <span>Rute Memutar</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Tutup detail kendala" : "Lihat semua kendala"}
            className="h-6 w-6 rounded-lg hover:bg-white/15 flex items-center justify-center text-blue-200 transition"
          >
            {expanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded List of Escalated Incidents */}
      {expanded && (
        <div className="border-t border-white/15 divide-y divide-white/10">
          {incidents.map((inc) => (
            <div key={inc.id} className="px-3 py-2.5 space-y-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-[#0E3C8C]">
                    Koridor {inc.corridorCode}
                  </span>
                  {isThreadHype(inc) && (
                    <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#F58220] text-white">
                      HYPE · {computeHypeScore(inc)}
                    </span>
                  )}
                  {inc.busCode && (
                    <span className="font-mono text-[10px] text-blue-200">
                      {inc.busCode}
                    </span>
                  )}
                </div>
                <p className="text-xs font-bold text-white mt-1">{inc.title}</p>
                <p className="text-[11px] text-blue-100 mt-0.5 line-clamp-2">
                  {inc.content}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {inc.coordinate && (
                  <button
                    type="button"
                    onClick={() => onViewOnMap(inc.coordinate!, inc.corridorCode)}
                    className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white flex items-center gap-1 transition"
                  >
                    <MapPin className="w-3 h-3" />
                    Lihat Peta
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onOpenDetour(inc.corridorCode, inc.hubId, inc.coordinate)
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#F58220] text-white hover:bg-[#E07112] text-[11px] font-extrabold flex items-center gap-1 transition"
                >
                  <GitBranch className="w-3 h-3" />
                  TJari Rute Memutar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
