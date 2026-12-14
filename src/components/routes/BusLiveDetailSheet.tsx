"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  BatteryCharging,
  Bell,
  BellRing,
  Bus,
  Coffee,
  Crosshair,
  Fuel,
  MessageSquarePlus,
  Navigation,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type { BusTelemetrySnapshot, LngLat } from "@/types/tj";
import { checkGeofenceAlarm } from "@/lib/liveGpsEngine";
import { OPERATIONAL_STATUS_META } from "@/lib/crewStatusStore";
import type { LiveGpsOverride } from "@/components/map/SpatialMap3D";

interface BusLiveDetailSheetProps {
  telemetry: BusTelemetrySnapshot;
  liveGpsOverride: LiveGpsOverride | null;
  onUpdateLiveGps: (override: LiveGpsOverride | null) => void;
  onRecenterBus: () => void;
  onOpenReportForBus: (
    corridorCode: string,
    busCode: string,
    prefillIncident?: boolean
  ) => void;
}

export function BusLiveDetailSheet({
  telemetry,
  liveGpsOverride,
  onUpdateLiveGps,
  onRecenterBus,
  onOpenReportForBus,
}: BusLiveDetailSheetProps) {
  const [alarmStopId, setAlarmStopId] = useState<string | null>(null);
  const [alarmToastText, setAlarmToastText] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);

  const isLiveThisBus = liveGpsOverride?.busId === telemetry.id;
  const isDemoMode = isLiveThisBus && liveGpsOverride?.mode === "demo";
  const isRealGps = isLiveThisBus && liveGpsOverride?.mode === "real";
  const isStalledSim = Boolean(isLiveThisBus && liveGpsOverride?.isStalled);

  // Real browser geolocation watchPosition when "Saya di Armada Ini" is active
  useEffect(() => {
    if (!isRealGps) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError(
        "Geolocation browser tidak tersedia. Gunakan Mode Demo GPS."
      );
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGeoError(null);
        const userCoord: LngLat = [pos.coords.longitude, pos.coords.latitude];
        onUpdateLiveGps({
          busId: telemetry.id,
          mode: "real",
          isStalled: isStalledSim,
          userCoord,
          contributors: 1,
        });
      },
      () => {
        setGeoError(
          "Izin lokasi ditolak — beralih otomatis ke Mode Demo GPS."
        );
        onUpdateLiveGps({
          busId: telemetry.id,
          mode: "demo",
          isStalled: isStalledSim,
          contributors: 3,
        });
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 8000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRealGps, telemetry.id]);

  // Geofencing Alarm (< 450m) check against selected stop
  useEffect(() => {
    if (!alarmStopId) return;
    const stop = telemetry.orderedStops.find((s) => s.id === alarmStopId);
    if (!stop) return;
    const { triggered, distanceMeters } = checkGeofenceAlarm(
      telemetry.coordinate,
      stop.coordinate,
      450
    );
    if (triggered) {
      setAlarmToastText(
        `Mendekati Halte ${stop.name} (${distanceMeters}m < 450m). Bersiap turun!`
      );
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([200, 100, 200]);
      }
    }
  }, [alarmStopId, telemetry.coordinate, telemetry.orderedStops]);

  const handleToggleRealGps = () => {
    setGeoError(null);
    if (isRealGps) {
      onUpdateLiveGps(null);
    } else {
      onUpdateLiveGps({
        busId: telemetry.id,
        mode: "real",
        isStalled: false,
        contributors: 1,
      });
    }
  };

  const handleToggleDemoGps = () => {
    setGeoError(null);
    if (isDemoMode) {
      onUpdateLiveGps(null);
    } else {
      onUpdateLiveGps({
        busId: telemetry.id,
        mode: "demo",
        isStalled: false,
        contributors: 3,
      });
    }
  };

  const handleToggleStallSim = () => {
    setGeoError(null);
    if (isStalledSim) {
      onUpdateLiveGps({
        busId: telemetry.id,
        mode: isRealGps ? "real" : "demo",
        isStalled: false,
        contributors: liveGpsOverride?.contributors ?? 3,
      });
    } else {
      onUpdateLiveGps({
        busId: telemetry.id,
        mode: "demo",
        isStalled: true,
        contributors: 4,
      });
    }
  };

  return (
    <div className="space-y-3.5 pb-16">
      {/* Geofencing Obsidian Alert Toast */}
      {alarmToastText && (
        <div className="glass-obsidian rounded-2xl p-3 flex items-start justify-between gap-2.5 border border-white/25">
          <div className="flex items-start gap-2">
            <BellRing className="w-4 h-4 text-white shrink-0 mt-0.5 animate-bounce" />
            <div>
              <div className="text-xs font-bold text-white">
                Alarm Turun Aktif (&lt; 450m)
              </div>
              <p className="text-[11px] text-zinc-300 mt-0.5">
                {alarmToastText}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setAlarmToastText(null);
              setAlarmStopId(null);
            }}
            className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-white text-zinc-950 shrink-0"
          >
            Matikan
          </button>
        </div>
      )}

      {/* Header */}
      <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-zinc-950 text-white flex items-center justify-center shrink-0">
              <Bus className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-zinc-950">
                  Transjakarta
                </span>
                <span className="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-zinc-950 text-white">
                  {telemetry.corridorCode}
                </span>
                <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-800 border border-zinc-300">
                  {telemetry.busCode}
                </span>
              </div>
              <p className="text-xs text-zinc-600 mt-0.5">
                {telemetry.directionLabel}
              </p>
            </div>
          </div>
        </div>

        {/* Source & Delay Badges */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-zinc-100">
          {telemetry.dataSource === "live_gps" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-950 text-white font-mono text-[10px] font-bold">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
              </span>
              LIVE GPS · {telemetry.crowdContributors} Penumpang
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white text-zinc-800 border border-zinc-300 font-mono text-[10px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
              Estimasi Jadwal
            </span>
          )}

          <span
            className={`font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full ${
              telemetry.delayMinutes > 0
                ? "bg-zinc-200 text-zinc-950 border border-zinc-400"
                : "bg-zinc-100 text-zinc-700"
            }`}
          >
            {telemetry.delayMinutes > 0
              ? `+${telemetry.delayMinutes} mnt telat`
              : "Sesuai jadwal"}
          </span>
        </div>
      </div>

      {/* Official Crew Operational Broadcast Card (BBM / EV / Break / Trouble) */}
      {telemetry.crewBroadcast &&
        telemetry.crewBroadcast.status !== "operating" && (
          <div className="glass-obsidian rounded-2xl p-3.5 space-y-2 border border-white/20">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-zinc-950">
                <ShieldCheck className="w-3 h-3" />
                INFO RESMI {telemetry.crewBroadcast.crewRole.toUpperCase()}
              </span>
              <span className="font-mono text-[10px] text-zinc-300">
                {telemetry.crewBroadcast.updatedClockWib} WIB
              </span>
            </div>

            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0 mt-0.5">
                {telemetry.crewBroadcast.status === "charging_ev" ? (
                  <BatteryCharging className="w-4 h-4 text-white" />
                ) : telemetry.crewBroadcast.status === "refueling" ? (
                  <Fuel className="w-4 h-4 text-white" />
                ) : telemetry.crewBroadcast.status === "break" ? (
                  <Coffee className="w-4 h-4 text-white" />
                ) : (
                  <Wrench className="w-4 h-4 text-white" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                  <span>
                    {OPERATIONAL_STATUS_META[telemetry.crewBroadcast.status].label}
                  </span>
                  {telemetry.crewBroadcast.batteryPercent !== undefined && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/15">
                      Baterai {telemetry.crewBroadcast.batteryPercent}%
                    </span>
                  )}
                  {telemetry.crewBroadcast.estimatedMinutes ? (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/15">
                      ±{telemetry.crewBroadcast.estimatedMinutes} mnt
                    </span>
                  ) : null}
                </div>
                {telemetry.crewBroadcast.note && (
                  <p className="text-[11px] text-zinc-300 mt-1 leading-relaxed">
                    {telemetry.crewBroadcast.note}
                  </p>
                )}
                <p className="text-[10px] text-zinc-400 mt-1.5 font-mono">
                  Petugas: {telemetry.crewBroadcast.crewName} · Penumpang dapat menunggu armada berikutnya.
                </p>
              </div>
            </div>
          </div>
        )}

      {/* 3-Column Live Telemetry Block */}
      <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3.5">
        <div className="grid grid-cols-3 gap-2 items-center">
          {/* Left: Previous Stop */}
          <div className="text-left min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Sebelumnya
            </div>
            <div className="text-xs font-bold text-zinc-950 truncate mt-0.5">
              {telemetry.prevStopName}
            </div>
            <div className="font-mono text-[11px] text-zinc-500 mt-0.5">
              {telemetry.prevStopTime} WIB
            </div>
          </div>

          {/* Center: Speed & Segment Progress */}
          <div className="text-center px-1">
            <div className="font-mono text-2xl font-extrabold text-zinc-950 leading-none">
              {telemetry.speedKmh}
              <span className="text-[10px] font-semibold text-zinc-500 ml-0.5">
                km/jam
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-zinc-200 overflow-hidden mt-2">
              <div
                className="h-full bg-zinc-950 rounded-full transition-all duration-300"
                style={{ width: `${Math.round(telemetry.segmentProgress * 100)}%` }}
              />
            </div>
            <div className="text-[10px] font-semibold text-zinc-700 mt-1 truncate">
              {telemetry.motionStatus}
            </div>
            <div className="font-mono text-[10px] text-zinc-500">
              {telemetry.remainingKm.toFixed(2)} km lagi
            </div>
          </div>

          {/* Right: Next Stop */}
          <div className="text-right min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Berikutnya
            </div>
            <div className="text-xs font-bold text-zinc-950 truncate mt-0.5">
              {telemetry.nextStopName}
            </div>
            <div className="font-mono text-[11px] text-zinc-700 font-semibold mt-0.5">
              {telemetry.motionStatus === "Berhenti di halte"
                ? "Sedang berhenti"
                : `${telemetry.nextStopEtaTime} (${telemetry.nextStopEtaMinutes} mnt)`}
            </div>
          </div>
        </div>
      </div>

      {/* Stalled Traffic Auto-Prompt Banner (< 5 km/jam) */}
      {telemetry.isStalled && (
        <div className="glass-obsidian rounded-2xl p-3.5 space-y-2">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-white shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-white">
                Armada terdeteksi tertahan (&lt; 5 km/jam)
              </div>
              <p className="text-[11px] text-zinc-300 mt-0.5">
                Bantu penumpang lain di Koridor {telemetry.corridorCode} dengan mengirim kabar lapangan ke Linimasa Hype.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenReportForBus(
                telemetry.corridorCode,
                telemetry.busCode,
                true
              )
            }
            className="w-full py-2 px-3 rounded-xl bg-white text-zinc-950 text-xs font-bold hover:bg-zinc-200 transition"
          >
            Kirim ke Linimasa Hype →
          </button>
        </div>
      )}

      {/* Crowdsourced GPS Mode Controls (ala 168Railway) */}
      <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-zinc-900 flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5" />
            Crowdsourced Live GPS
          </span>
          <span className="font-mono text-[10px] text-zinc-500">
            Snap-to-Polyline
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={handleToggleRealGps}
            className={`px-2 py-2 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-1 border transition ${
              isRealGps
                ? "bg-zinc-950 text-white border-zinc-950"
                : "bg-zinc-50 text-zinc-900 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span className="leading-tight text-center">Saya di Bus Ini</span>
          </button>

          <button
            type="button"
            onClick={handleToggleDemoGps}
            className={`px-2 py-2 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-1 border transition ${
              isDemoMode
                ? "bg-zinc-950 text-white border-zinc-950"
                : "bg-zinc-50 text-zinc-900 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span className="leading-tight text-center">Mode Demo GPS</span>
          </button>

          <button
            type="button"
            onClick={handleToggleStallSim}
            className={`px-2 py-2 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-1 border transition ${
              isStalledSim
                ? "bg-zinc-950 text-white border-zinc-950"
                : "bg-zinc-50 text-zinc-900 border-zinc-200 hover:bg-zinc-100"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span className="leading-tight text-center">Simulasi Tertahan</span>
          </button>
        </div>

        {geoError && (
          <p className="text-[11px] text-zinc-600 bg-zinc-100 rounded-lg px-2.5 py-1.5">
            {geoError}
          </p>
        )}
      </div>

      {/* Quick Report Shortcut */}
      <button
        type="button"
        onClick={() =>
          onOpenReportForBus(telemetry.corridorCode, telemetry.busCode, false)
        }
        className="w-full rounded-2xl bg-zinc-100 hover:bg-zinc-200/80 border border-zinc-300 px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition"
      >
        <span className="text-xs font-semibold text-zinc-900">
          Ada kendala AC/padat/mogok di{" "}
          <span className="font-mono font-bold">{telemetry.busCode}</span>? Tulis kabar lapangan →
        </span>
        <MessageSquarePlus className="w-4 h-4 text-zinc-700 shrink-0" />
      </button>

      {/* Vertical Stop Timeline with Geofencing Alarm (< 450m) */}
      <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3.5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-bold text-zinc-900">
            Timeline Halte &amp; Alarm Turun (&lt;450m)
          </h3>
          <span className="text-[10px] text-zinc-500">
            Ketuk halte untuk pasang alarm
          </span>
        </div>

        <div className="relative pl-5 space-y-2.5">
          <div className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-zinc-200" />
          {telemetry.orderedStops.map((stop, idx) => {
            const passed = idx <= telemetry.currentStopIndex;
            const isNext = idx === telemetry.currentStopIndex + 1;
            const isAlarm = alarmStopId === stop.id;
            const { distanceMeters } = checkGeofenceAlarm(
              telemetry.coordinate,
              stop.coordinate,
              450
            );

            return (
              <button
                key={stop.id}
                type="button"
                onClick={() => {
                  if (isAlarm) {
                    setAlarmStopId(null);
                    setAlarmToastText(null);
                  } else {
                    setAlarmStopId(stop.id);
                    if (distanceMeters <= 450) {
                      setAlarmToastText(
                        `Mendekati Halte ${stop.name} (${distanceMeters}m < 450m). Bersiap turun!`
                      );
                    }
                  }
                }}
                className={`relative w-full text-left flex items-center justify-between gap-2 py-1 px-2 rounded-xl transition ${
                  isAlarm
                    ? "bg-zinc-950 text-white"
                    : isNext
                      ? "bg-zinc-100 text-zinc-950"
                      : "hover:bg-zinc-50 text-zinc-700"
                }`}
              >
                <span
                  className={`absolute -left-[18px] top-1/2 -translate-y-1/2 rounded-full border-2 ${
                    isAlarm
                      ? "w-3 h-3 bg-zinc-950 border-white ring-2 ring-zinc-950"
                      : passed
                        ? "w-2.5 h-2.5 bg-zinc-950 border-zinc-950"
                        : "w-2.5 h-2.5 bg-white border-zinc-400"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {stop.name}
                  </div>
                  <div
                    className={`font-mono text-[10px] ${
                      isAlarm ? "text-zinc-300" : "text-zinc-500"
                    }`}
                  >
                    {passed
                      ? "Sudah dilewati"
                      : `${(distanceMeters / 1000).toFixed(2)} km`}
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-1">
                  {isAlarm ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold">
                      <BellRing className="w-3.5 h-3.5" />
                      ALARM
                    </span>
                  ) : (
                    <Bell className="w-3.5 h-3.5 opacity-40" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sticky Footer */}
      <div className="sticky bottom-0 left-0 right-0 pt-2 pb-1 bg-gradient-to-t from-white/95 via-white/90 to-transparent">
        <div className="rounded-2xl bg-white/95 border border-zinc-200 px-3 py-2 flex items-center justify-between gap-2 shadow-sm">
          <div className="font-mono text-[11px] text-zinc-600">
            <span className="text-zinc-400">Berangkat</span>{" "}
            <span className="font-bold text-zinc-950">
              {telemetry.departureTime}
            </span>
          </div>

          <button
            type="button"
            onClick={onRecenterBus}
            className="px-3 py-1.5 rounded-full bg-zinc-950 text-white text-[11px] font-semibold flex items-center gap-1.5 hover:bg-zinc-800 active:scale-95 transition"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Posisi terkini
          </button>

          <div className="font-mono text-[11px] text-zinc-600">
            <span className="text-zinc-400">Tiba</span>{" "}
            <span className="font-bold text-zinc-950">
              {telemetry.arrivalTime}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
