"use client";

import { useEffect, useRef, useState } from "react";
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
    prefillIncident?: boolean,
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

  const fired = useRef<string | null>(null);
  const isLiveThisBus = liveGpsOverride?.busId === telemetry.id;
  const isDemoMode = isLiveThisBus && liveGpsOverride?.mode === "demo";
  const isRealGps = isLiveThisBus && liveGpsOverride?.mode === "real";
  const isStalledSim = Boolean(isLiveThisBus && liveGpsOverride?.isStalled);
  const boarding = telemetry.dwellSeconds > 0;
  const terminal = telemetry.currentStopIndex === telemetry.orderedStops.length - 1;

  useEffect(() => {
    if (!isRealGps) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onUpdateLiveGps(null);
      setGeoError("Geolocation browser tidak tersedia. Gunakan Mode Demo GPS.");
      return;
    }

    let active = true;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!active) return;
        if (pos.coords.accuracy > 150) {
          setGeoError("Akurasi GPS rendah. Menunggu posisi yang lebih akurat.");
          onUpdateLiveGps({
            busId: telemetry.id,
            mode: "real",
            isStalled: false,
          });
          return;
        }
        setGeoError(null);
        const userCoord: LngLat = [pos.coords.longitude, pos.coords.latitude];
        onUpdateLiveGps({
          busId: telemetry.id,
          mode: "real",
          isStalled: isStalledSim,
          userCoord,
          speedKmh: pos.coords.speed == null ? undefined : Math.max(0, pos.coords.speed * 3.6),
          timestamp: pos.timestamp,
        });
      },
      () => {
        if (!active) return;
        setGeoError("GPS belum tersedia. Periksa izin dan koneksi lokasi.");
        onUpdateLiveGps(null);
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 8000 },
    );

    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRealGps, telemetry.id]);

  useEffect(() => {
    if (!isRealGps) {
      fired.current = null;
      setAlarmStopId(null);
      setAlarmToastText(null);
    }
  }, [isRealGps]);

  useEffect(() => {
    if (
      telemetry.fixTimestamp !== liveGpsOverride?.timestamp ||
      !alarmStopId ||
      fired.current === alarmStopId ||
      telemetry.dataSource !== "live_gps" ||
      !isRealGps ||
      !liveGpsOverride?.userCoord
    )
      return;
    const stop = telemetry.orderedStops.find((s) => s.id === alarmStopId);
    if (!stop) return;
    const { triggered, distanceMeters } = checkGeofenceAlarm(
      liveGpsOverride.userCoord,
      stop.coordinate,
      450,
    );
    if (triggered) {
      fired.current = alarmStopId;
      setAlarmToastText(
        `Mendekati Halte ${stop.name} (${distanceMeters} m). Bersiap turun!`,
      );
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([200, 100, 200]);
      }
    }
  }, [
    alarmStopId,
    isRealGps,
    liveGpsOverride,
    telemetry.dataSource,
    telemetry.fixTimestamp,
    telemetry.orderedStops,
  ]);

  const handleToggleRealGps = () => {
    setGeoError(null);
    if (isRealGps) {
      onUpdateLiveGps(null);
    } else {
      onUpdateLiveGps({
        busId: telemetry.id,
        mode: "real",
        isStalled: false,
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
      });
    } else {
      onUpdateLiveGps({
        busId: telemetry.id,
        mode: "demo",
        isStalled: true,
      });
    }
  };

  return (
    <div className="space-y-3.5 pb-16">
      {/* Geofencing Alert Toast */}
      {alarmToastText && (
        <div className="rounded-2xl bg-[#F58220] text-white p-3 flex items-start justify-between gap-2.5 shadow-md">
          <div className="flex items-start gap-2">
            <BellRing className="w-4 h-4 text-white shrink-0 mt-0.5 animate-bounce" />
            <div>
              <div className="text-xs font-extrabold">
                Alarm turun · radius 450 m
              </div>
              <p className="text-[11px] text-orange-50 mt-0.5">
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
            className="text-[10px] font-bold px-2 py-1 rounded-lg bg-white text-[#0E3C8C] shrink-0"
          >
            Matikan
          </button>
        </div>
      )}

      {/* TIJE Blue Bus Header */}
      <div className="rounded-2xl bg-[#0E3C8C] text-white p-3.5 space-y-2.5 shadow-md">
        <div className="flex items-start gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
            <Bus className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-extrabold">TransJakarta</span>
              <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-full bg-[#F58220] text-white">
                K{telemetry.corridorCode}
              </span>
              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-white/15 text-white">
                {telemetry.busCode}
              </span>
            </div>
            <p className="text-xs text-blue-100 mt-0.5">
              {telemetry.directionLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-white/15">
          {telemetry.dataSource === "live_gps" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F58220] text-white font-mono text-[10px] font-bold">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
              </span>
              GPS perangkat Anda
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-blue-50 font-mono text-[10px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-200" />
              {isDemoMode
                ? "Demo GPS"
                : isRealGps
                  ? "Simulasi · menunggu GPS di rute"
                  : "Simulasi armada"}
            </span>
          )}

          <span
            className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded-full ${
              telemetry.delayMinutes > 0
                ? "bg-white text-[#F58220]"
                : "bg-white/15 text-white"
            }`}
          >
            {telemetry.delayMinutes > 0
              ? `+${telemetry.delayMinutes} mnt telat`
              : "Sesuai jadwal"}
          </span>
        </div>
      </div>

      {/* Official Crew Operational Broadcast Card */}
      {telemetry.crewBroadcast &&
        telemetry.crewBroadcast.status !== "operating" && (
          <div className="rounded-2xl bg-[#FFF3E8] border border-[#F58220]/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#F58220] text-white">
                <ShieldCheck className="w-3 h-3" />
                INFO RESMI {telemetry.crewBroadcast.crewRole.toUpperCase()}
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                {telemetry.crewBroadcast.updatedClockWib} WIB
              </span>
            </div>

            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#0E3C8C] text-white flex items-center justify-center shrink-0 mt-0.5">
                {telemetry.crewBroadcast.status === "charging_ev" ? (
                  <BatteryCharging className="w-4 h-4" />
                ) : telemetry.crewBroadcast.status === "refueling" ? (
                  <Fuel className="w-4 h-4" />
                ) : telemetry.crewBroadcast.status === "break" ? (
                  <Coffee className="w-4 h-4" />
                ) : (
                  <Wrench className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5 flex-wrap">
                  <span>
                    {
                      OPERATIONAL_STATUS_META[telemetry.crewBroadcast.status]
                        .label
                    }
                  </span>
                  {telemetry.crewBroadcast.batteryPercent !== undefined && (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white text-[#0E3C8C] border border-slate-200">
                      Baterai {telemetry.crewBroadcast.batteryPercent}%
                    </span>
                  )}
                  {telemetry.crewBroadcast.estimatedMinutes ? (
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white text-[#0E3C8C] border border-slate-200">
                      ±{telemetry.crewBroadcast.estimatedMinutes} mnt
                    </span>
                  ) : null}
                </div>
                {telemetry.crewBroadcast.note && (
                  <p className="text-[11px] text-slate-700 mt-1 leading-relaxed">
                    {telemetry.crewBroadcast.note}
                  </p>
                )}
                <p className="text-[10px] text-slate-500 mt-1.5 font-mono">
                  Petugas: {telemetry.crewBroadcast.crewName}
                </p>
              </div>
            </div>
          </div>
        )}

      {/* 3-Column Live Telemetry Block */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5 shadow-xs">
        <div className="grid grid-cols-3 gap-2 items-center">
          <div className="text-left min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {boarding ? "Di halte" : "Sebelumnya"}
            </div>
            <div className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
              {telemetry.prevStopName}
            </div>
            <div className="font-mono text-[11px] text-slate-500 mt-0.5">
              {telemetry.prevStopTime} WIB
            </div>
          </div>

          <div className="text-center px-1">
            <div className="font-mono text-2xl font-extrabold text-[#0E3C8C] leading-none">
              {telemetry.speedKmh}
              <span className="text-[10px] font-semibold text-slate-500 ml-0.5">
                km/jam
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mt-2">
              <div
                className="h-full bg-[#0E3C8C] rounded-full transition-all duration-300"
                style={{
                  width: `${Math.round(telemetry.segmentProgress * 100)}%`,
                }}
              />
            </div>
            <div className="text-[10px] font-bold text-[#0E3C8C] mt-1 truncate">
              {telemetry.motionStatus}
            </div>
            <div className="font-mono text-[10px] text-slate-500">
              {boarding ? `${telemetry.dwellSeconds} dtk` : `${telemetry.remainingKm.toFixed(2)} km lagi`}
            </div>
          </div>

          <div className="text-right min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {terminal ? "Tujuan" : "Berikutnya"}
            </div>
            <div className="text-xs font-extrabold text-slate-900 truncate mt-0.5">
              {telemetry.nextStopName}
            </div>
            <div className="font-mono text-[11px] text-[#0E3C8C] font-bold mt-0.5">
              {terminal
                ? "Sudah tiba"
                : `${telemetry.nextStopEtaTime} (${telemetry.nextStopEtaMinutes} mnt)`}
            </div>
          </div>
        </div>
      </div>

      {/* Stalled Traffic Auto-Prompt Banner */}
      {telemetry.isStalled && (
        <div className="rounded-2xl bg-[#F58220] text-white p-3.5 space-y-2 shadow-sm">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-white shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-extrabold">
                Armada terdeteksi tertahan (&lt; 5 km/jam)
              </div>
              <p className="text-[11px] text-orange-50 mt-0.5">
                Bantu penumpang lain di Koridor {telemetry.corridorCode} dengan
                mengirim kabar lapangan ke Sahabat Tije.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onOpenReportForBus(
                telemetry.corridorCode,
                telemetry.busCode,
                true,
              )
            }
            className="w-full py-2 px-3 rounded-xl bg-white text-[#0E3C8C] text-xs font-extrabold hover:bg-blue-50 transition"
          >
            Kirim ke Sahabat Tije →
          </button>
        </div>
      )}

      {/* Crowdsourced GPS Mode Controls */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-[#0E3C8C] flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[#F58220]" />
            Lokasi penumpang
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            Kecepatan dan waktu simulasi
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={handleToggleRealGps}
            className={`px-2 py-2 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 border transition ${
              isRealGps
                ? "bg-[#0E3C8C] text-white border-[#0E3C8C]"
                : "bg-[#F3F6FB] text-slate-800 border-slate-200 hover:border-[#0E3C8C]"
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span className="leading-tight text-center">Saya di Bus Ini</span>
          </button>

          <button
            type="button"
            onClick={handleToggleDemoGps}
            className={`px-2 py-2 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 border transition ${
              isDemoMode
                ? "bg-[#0E3C8C] text-white border-[#0E3C8C]"
                : "bg-[#F3F6FB] text-slate-800 border-slate-200 hover:border-[#0E3C8C]"
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span className="leading-tight text-center">Mode Demo GPS</span>
          </button>

          <button
            type="button"
            onClick={handleToggleStallSim}
            className={`px-2 py-2 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 border transition ${
              isStalledSim
                ? "bg-[#F58220] text-white border-[#F58220]"
                : "bg-[#F3F6FB] text-slate-800 border-slate-200 hover:border-[#F58220]"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span className="leading-tight text-center">Simulasi Tertahan</span>
          </button>
        </div>

        {geoError && (
          <p className="text-[11px] text-slate-600 bg-[#F3F6FB] rounded-lg px-2.5 py-1.5">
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
        className="w-full rounded-2xl bg-[#EEF4FF] hover:bg-[#E0ECFF] border border-[#0E3C8C]/20 px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition"
      >
        <span className="text-xs font-bold text-[#0E3C8C]">
          Ada kendala di{" "}
          <span className="font-mono font-extrabold">{telemetry.busCode}</span>?
          Tulis kabar Sahabat Tije →
        </span>
        <MessageSquarePlus className="w-4 h-4 text-[#0E3C8C] shrink-0" />
      </button>

      {/* Vertical Stop Timeline with Geofencing Alarm */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-extrabold text-[#0E3C8C]">
            Halte dan alarm turun (450 m)
          </h3>
          <span className="text-[10px] text-slate-400">
            {telemetry.dataSource === "live_gps"
              ? "Ketuk halte untuk alarm"
              : "Aktifkan GPS untuk alarm"}
          </span>
        </div>

        <div className="relative pl-5 space-y-2.5">
          <div className="absolute left-[7px] top-2 bottom-2 w-0.5 bg-slate-200" />
          {telemetry.orderedStops.map((stop, idx) => {
            const here = boarding && idx === telemetry.currentStopIndex;
            const passed = !here && idx <= telemetry.currentStopIndex;
            const isNext = idx === telemetry.currentStopIndex + 1;
            const isAlarm = alarmStopId === stop.id;
            const { distanceMeters } = checkGeofenceAlarm(
              telemetry.coordinate,
              stop.coordinate,
              450,
            );

            return (
              <button
                key={stop.id}
                type="button"
                disabled={!isAlarm && telemetry.dataSource !== "live_gps"}
                onClick={() => {
                  fired.current = null;
                  setAlarmToastText(null);
                  setAlarmStopId(isAlarm ? null : stop.id);
                }}
                className={`relative w-full text-left flex items-center justify-between gap-2 py-1.5 px-2.5 rounded-xl transition ${
                  isAlarm
                    ? "bg-[#0E3C8C] text-white"
                    : here
                      ? "bg-emerald-50 text-emerald-800"
                    : isNext
                      ? "bg-[#EEF4FF] text-[#0E3C8C]"
                      : "hover:bg-slate-50 text-slate-700"
                }`}
              >
                <span
                  className={`absolute -left-[18px] top-1/2 -translate-y-1/2 rounded-full border-2 ${
                    isAlarm
                      ? "w-3 h-3 bg-[#F58220] border-white ring-2 ring-[#0E3C8C]"
                      : passed
                        ? "w-2.5 h-2.5 bg-[#0E3C8C] border-[#0E3C8C]"
                        : "w-2.5 h-2.5 bg-white border-slate-400"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{stop.name}</div>
                  <div
                    className={`font-mono text-[10px] ${
                      isAlarm ? "text-blue-200" : "text-slate-400"
                    }`}
                  >
                    {here ? "Bus di halte ini" : passed
                      ? "Sudah dilewati"
                      : `${(distanceMeters / 1000).toFixed(2)} km`}
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-1">
                  {isAlarm ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#FFD19E]">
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
      <div className="sticky bottom-0 left-0 right-0 pt-2 pb-1 bg-gradient-to-t from-white via-white/95 to-transparent">
        <div className="rounded-2xl bg-white border border-slate-200 px-3 py-2 flex items-center justify-between gap-2 shadow-sm">
          <div className="font-mono text-[11px] text-slate-500">
            <span>Est. berangkat</span>{" "}
            <span className="font-bold text-slate-900">
              {telemetry.departureTime}
            </span>
          </div>

          <button
            type="button"
            onClick={onRecenterBus}
            className="px-3 py-1.5 rounded-full bg-[#0E3C8C] text-white text-[11px] font-bold flex items-center gap-1.5 hover:bg-[#0B2E6E] active:scale-95 transition"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Posisi terkini
          </button>

          <div className="font-mono text-[11px] text-slate-500">
            <span>Est. tiba</span>{" "}
            <span className="font-bold text-slate-900">
              {telemetry.arrivalTime}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
