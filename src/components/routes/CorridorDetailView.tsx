"use client";

import { returnStops, selectTrip } from "@/lib/transitGraph";

import {
  AlertTriangle,
  ArrowLeftRight,
  Bus,
  ChevronLeft,
  Clock,
  GitBranch,
  Radio,
} from "lucide-react";
import type { HubId, LngLat, SocialThread, TjCorridor } from "@/types/tj";
import { FLEET_CODES_BY_CORRIDOR } from "@/data/mockTjData";
import { computeCorridorEffectiveStatus } from "@/lib/hypeEngine";

interface CorridorDetailViewProps {
  corridor: TjCorridor;
  tripSelection: string;
  onTripChange: (id: string) => void;
  threads: SocialThread[];
  onBack: () => void;
  onSelectBusById: (busId: string) => void;
  onOpenDetourForCorridor: (
    corridorCode: string,
    hubId?: HubId,
    coordinate?: LngLat,
  ) => void;
  onSwitchCorridor: (code: string) => void;
}

/**
 * Modeled directly after the official TIJE route detail screen:
 * Solid TIJE Deep Blue (#0E3C8C) top banner with corridor pill, route name,
 * and direction flip button, followed by the colored vertical stop timeline.
 */
export function CorridorDetailView({
  corridor,
  tripSelection,
  onTripChange,
  threads,
  onBack,
  onSelectBusById,
  onOpenDetourForCorridor,
  onSwitchCorridor,
}: CorridorDetailViewProps) {
  const reversed = tripSelection === "inbound";

  const effectiveStatus = computeCorridorEffectiveStatus(corridor, threads);
  const activeIncidents = threads.filter(
    (t) =>
      t.category === "incident" &&
      t.status === "active" &&
      t.corridorCode === corridor.code,
  );
  const fleetCodes =
    FLEET_CODES_BY_CORRIDOR[corridor.code] ??
    Array.from({ length: Math.max(4, corridor.activeFleetCount) }, (_, i) => {
      const clean = corridor.code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
      return `TJ-${clean}${String(i + 1).padStart(2, "0")}`;
    });

  const hasReturn = returnStops(corridor).length > 1;
  const trip = selectTrip(corridor, tripSelection);
  const { stops: displayStops, headsign } = trip;
  const days = trip.calendar?.weekdays
    .split("")
    .flatMap((enabled, i) =>
      enabled === "1"
        ? [["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"][i]]
        : [],
    );
  const buses = hasReturn
    ? reversed
      ? fleetCodes.slice(Math.ceil(fleetCodes.length / 2))
      : fleetCodes.slice(0, Math.ceil(fleetCodes.length / 2))
    : fleetCodes;

  return (
    <div className="space-y-3.5 pb-6">
      {/* Official TIJE Deep Blue Route Banner */}
      <div className="rounded-2xl bg-[#0E3C8C] text-white p-3.5 shadow-md space-y-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali ke daftar koridor"
              className="mt-0.5 h-8 w-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white active:scale-95 transition shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-full border border-white/25"
                  style={{
                    backgroundColor: corridor.color,
                    color: corridor.textColor,
                  }}
                >
                  {corridor.code}
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/15 text-blue-100">
                  {corridor.serviceType}
                </span>
              </div>
              <h2 className="text-sm font-extrabold text-white tracking-tight mt-1.5 leading-snug">
                {displayStops[0].name} – {displayStops.at(-1)?.name}
              </h2>
              <p className="text-[11px] text-blue-200 mt-0.5">
                {headsign ? "Arah " + headsign : corridor.via}
                {!hasReturn && " · Satu arah"}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!hasReturn || trip.variant}
            hidden={!hasReturn || trip.variant}
            onClick={() => onTripChange(reversed ? "outbound" : "inbound")}
            title="Balik arah rute"
            aria-label="Balik arah rute"
            className="h-8 w-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0 transition"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        {Boolean(corridor.variants?.length) && (
          <select
            aria-label="Pilih variasi perjalanan"
            value={tripSelection}
            onChange={(e) => onTripChange(e.target.value)}
            className="w-full rounded-lg bg-white text-slate-900 text-xs p-2"
          >
            <option value="outbound">
              Utama · {corridor.outboundHeadsign}
            </option>
            {hasReturn && (
              <option value="inbound">
                Utama · {corridor.inboundHeadsign}
              </option>
            )}
            {corridor.variants?.map((v) => (
              <option key={v.tripId} value={v.tripId}>
                {v.tripId} · {v.headsign}
              </option>
            ))}
          </select>
        )}
        {days && (
          <p className="text-[11px] text-blue-100">
            {days.length === 7 ? "Setiap hari" : days.join(", ")} · Jadwal GTFS
            (WIB)
          </p>
        )}
        {/* Compact Metrics Row */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-[11px]">
          <div>
            <div className="text-blue-200 text-[10px]">Headway</div>
            <div className="font-mono font-bold flex items-center gap-1 mt-0.5">
              <Clock className="w-3 h-3" />
              {trip.headwayMinutes ? trip.headwayMinutes + " mnt" : "—"}
            </div>
          </div>
          <div>
            <div className="text-blue-200 text-[10px]">Operasional</div>
            <div className="font-mono font-bold mt-0.5">{trip.hours}</div>
          </div>
          <div>
            <div className="text-blue-200 text-[10px]">Kondisi</div>
            <div className="font-bold mt-0.5">
              {effectiveStatus === "disrupted"
                ? "Ada Kendala"
                : effectiveStatus === "crowded"
                  ? "Padat"
                  : "Lancar"}
            </div>
          </div>
        </div>
      </div>

      {/* Incident Detour Callout */}
      {activeIncidents.length > 0 && (
        <div className="rounded-2xl bg-[#FFF3E8] border border-[#F58220]/40 p-3.5 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#F58220] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold text-slate-900">
                {activeIncidents[0].title}
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                {activeIncidents[0].content}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenDetourForCorridor(
                corridor.code,
                activeIncidents[0].hubId,
                activeIncidents[0].coordinate,
              )
            }
            className="w-full py-2 px-3 rounded-xl bg-[#F58220] hover:bg-[#E07112] text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.99] transition shadow-xs"
          >
            <GitBranch className="w-3.5 h-3.5" />
            TJari Rute Memutar / Transit
          </button>
        </div>
      )}

      {!trip.variant && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-[#0E3C8C] flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-[#F58220]" />
              Simulasi armada ({buses.length})
            </span>
            <span className="text-[10px] text-slate-400">
              Ketuk bus untuk lacak
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {buses.map((busCode) => (
              <button
                key={busCode}
                type="button"
                onClick={() =>
                  onSelectBusById(`bus-${corridor.code}-${busCode}`)
                }
                className="shrink-0 px-2.5 py-1.5 rounded-xl bg-[#EEF4FF] hover:bg-[#0E3C8C] hover:text-white text-[#0E3C8C] border border-[#0E3C8C]/20 font-mono text-[11px] font-bold flex items-center gap-1.5 transition"
              >
                <Bus className="w-3 h-3" />
                {busCode}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Colored Vertical Stop Sequence (TIJE Style) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4">
        <h3 className="text-xs font-extrabold text-[#0E3C8C] mb-3">
          Daftar Halte ({displayStops.length})
        </h3>
        <div className="relative pl-6 space-y-3.5">
          <div
            className="absolute left-[7px] top-2 bottom-2 w-1 rounded-full"
            style={{ backgroundColor: corridor.color }}
          />
          {displayStops.map((stop, idx) => {
            const isTerminal = idx === 0 || idx === displayStops.length - 1;
            const hasIncident = activeIncidents.some(
              (inc) => inc.hubId && inc.hubId === stop.hubId,
            );
            const otherCorridors = stop.connectedCorridors.filter(
              (c) => c !== corridor.code,
            );

            return (
              <div
                key={stop.id}
                className="relative flex items-start justify-between gap-2"
              >
                <span
                  className="absolute -left-[22px] top-0.5 rounded-full border-2 bg-white"
                  style={{
                    width: isTerminal || hasIncident ? "14px" : "11px",
                    height: isTerminal || hasIncident ? "14px" : "11px",
                    borderColor: hasIncident ? "#F58220" : corridor.color,
                    backgroundColor: isTerminal
                      ? corridor.color
                      : hasIncident
                        ? "#F58220"
                        : "#FFFFFF",
                  }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`text-xs ${
                        isTerminal
                          ? "font-extrabold text-[#0E3C8C]"
                          : "font-semibold text-slate-800"
                      }`}
                    >
                      {stop.name}
                    </span>
                    {hasIncident && (
                      <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#F58220] text-white">
                        KENDALA
                      </span>
                    )}
                  </div>
                  {otherCorridors.length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap mt-1">
                      <span className="text-[10px] text-slate-400">
                        Transit:
                      </span>
                      {otherCorridors.map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => onSwitchCorridor(code)}
                          className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#EEF4FF] hover:bg-[#0E3C8C] hover:text-white text-[#0E3C8C] border border-[#0E3C8C]/20 transition"
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <span className="font-mono text-[10px] text-slate-400 shrink-0">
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
