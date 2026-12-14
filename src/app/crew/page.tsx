"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  BatteryCharging,
  Bus,
  CheckCircle2,
  Clock,
  Coffee,
  Fuel,
  Radio,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import type {
  BusCrewBroadcast,
  BusOperationalStatus,
  CrewRole,
  TjCorridor,
} from "@/types/tj";
import { FLEET_CODES_BY_CORRIDOR, TJ_CORRIDORS } from "@/data/mockTjData";
import {
  CREW_BROADCAST_EVENT,
  OPERATIONAL_STATUS_META,
  clearBusCrewBroadcast,
  getFleetCodesForCorridor,
  loadCrewBroadcasts,
  publishCrewBroadcastThread,
  setBusCrewBroadcast,
  subscribeCrewBroadcastsRealtime,
} from "@/lib/crewStatusStore";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";

const STATUS_OPTIONS: Array<{
  status: BusOperationalStatus;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    status: "operating",
    label: "Beroperasi Normal",
    sublabel: "Armada melaju melayani rute seperti biasa",
    icon: Bus,
  },
  {
    status: "refueling",
    label: "Isi BBM / BBG",
    sublabel: "Sedang mengisi bahan bakar operasional",
    icon: Fuel,
  },
  {
    status: "charging_ev",
    label: "Sedang Ngecas (EV)",
    sublabel: "Bus listrik mengisi daya baterai",
    icon: BatteryCharging,
  },
  {
    status: "break",
    label: "Istirahat / Break Sebentar",
    sublabel: "Pergantian shift atau istirahat pramudi",
    icon: Coffee,
  },
  {
    status: "trouble",
    label: "Armada Trouble / Gangguan",
    sublabel: "Kendala teknis — menunggu unit pengganti",
    icon: Wrench,
  },
];

const DURATION_PRESETS = [5, 10, 15, 20, 30];

export default function CrewConsolePage() {
  const [corridors, setCorridors] = useState<TjCorridor[]>(TJ_CORRIDORS);
  const [broadcasts, setBroadcasts] = useState<
    Record<string, BusCrewBroadcast>
  >({});

  // Crew Assignment Form State
  const [crewRole, setCrewRole] = useState<CrewRole>("Pramudi");
  const [crewName, setCrewName] = useState("Budi Santoso");
  const [corridorCode, setCorridorCode] = useState("1");
  const [busCode, setBusCode] = useState("TJ-0412");
  const [selectedStatus, setSelectedStatus] =
    useState<BusOperationalStatus>("charging_ev");
  const [estimatedMinutes, setEstimatedMinutes] = useState<number>(20);
  const [batteryPercent, setBatteryPercent] = useState<number>(42);
  const [note, setNote] = useState(
    OPERATIONAL_STATUS_META.charging_ev.defaultNote
  );
  const [alsoPublishFeed, setAlsoPublishFeed] = useState<boolean>(true);
  const [selectedStopId, setSelectedStopId] = useState<string>("");
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  // Hydrate GTFS routes + persisted broadcasts after mount
  useEffect(() => {
    setBroadcasts(loadCrewBroadcasts());

    const sync = () => setBroadcasts(loadCrewBroadcasts());
    window.addEventListener("storage", sync);
    window.addEventListener(CREW_BROADCAST_EVENT, sync);

    const unsubCrew = subscribeCrewBroadcastsRealtime((cloudMap) => {
      setBroadcasts(cloudMap);
    });

    let cancelled = false;
    fetch("/data/gtfs-corridors.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TjCorridor[] | null) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setCorridors(data);
        }
      })
      .catch(() => {
        // fallback cleanly
      });

    return () => {
      cancelled = true;
      window.removeEventListener("storage", sync);
      window.removeEventListener(CREW_BROADCAST_EVENT, sync);
      unsubCrew();
    };
  }, []);

  const selectedCorridor = useMemo(
    () => corridors.find((c) => c.code === corridorCode) ?? corridors[0],
    [corridors, corridorCode]
  );

  const fleetCodes = useMemo(
    () =>
      getFleetCodesForCorridor(
        corridorCode,
        FLEET_CODES_BY_CORRIDOR,
        selectedCorridor?.activeFleetCount ?? 6
      ),
    [corridorCode, selectedCorridor]
  );

  const corridorStops = useMemo(
    () => selectedCorridor?.stops ?? [],
    [selectedCorridor]
  );

  // Keep busCode & stop selection valid when corridor changes
  useEffect(() => {
    if (!fleetCodes.includes(busCode) && fleetCodes.length > 0) {
      setBusCode(fleetCodes[0]);
    }
  }, [fleetCodes, busCode]);

  useEffect(() => {
    if (corridorStops.length === 0) {
      setSelectedStopId("");
      return;
    }
    if (!corridorStops.some((s) => s.id === selectedStopId)) {
      setSelectedStopId(corridorStops[0].id);
    }
  }, [corridorStops, selectedStopId]);

  const handleSelectStatus = (nextStatus: BusOperationalStatus) => {
    setSelectedStatus(nextStatus);
    const meta = OPERATIONAL_STATUS_META[nextStatus];
    setEstimatedMinutes(meta.defaultMinutes);
    setNote(meta.defaultNote);
    if (nextStatus === "trouble") {
      setAlsoPublishFeed(true);
    } else if (nextStatus === "operating") {
      setAlsoPublishFeed(false);
    }
  };

  const handleBroadcastSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const busId = `bus-${corridorCode}-${busCode}`;
    const now = new Date();
    const clockWib = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}`;

    const payload: BusCrewBroadcast = {
      busId,
      busCode,
      corridorCode,
      status: selectedStatus,
      crewRole,
      crewName: crewName.trim() || "Petugas TJ",
      estimatedMinutes:
        selectedStatus === "operating" ? 0 : estimatedMinutes,
      batteryPercent:
        selectedStatus === "charging_ev" ? batteryPercent : undefined,
      note: note.trim() || OPERATIONAL_STATUS_META[selectedStatus].defaultNote,
      updatedClockWib: clockWib,
      updatedAtMs: now.getTime(),
    };

    const nextMap = setBusCrewBroadcast(payload);
    setBroadcasts({ ...nextMap });

    if (alsoPublishFeed && selectedStatus !== "operating") {
      const chosenStop = corridorStops.find((s) => s.id === selectedStopId);
      publishCrewBroadcastThread(payload, chosenStop);
    }

    const meta = OPERATIONAL_STATUS_META[selectedStatus];
    setFeedbackToast(
      selectedStatus === "operating"
        ? `Armada ${busCode} (Koridor ${corridorCode}) kembali beroperasi normal di Peta 3D.`
        : `Status "${meta.label}" untuk ${busCode} (Koridor ${corridorCode}) berhasil disiarkan ke Peta 3D${
            alsoPublishFeed ? " & Linimasa Resmi Penumpang" : ""
          }.`
    );
  };

  const handleResumeNormal = (targetBusId: string, targetBusCode: string) => {
    const nextMap = clearBusCrewBroadcast(targetBusId);
    setBroadcasts({ ...nextMap });
    setFeedbackToast(
      `Armada ${targetBusCode} dikembalikan ke status Beroperasi Normal.`
    );
  };

  const activeBroadcastList = useMemo(
    () =>
      Object.values(broadcasts).sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [broadcasts]
  );

  const corridorColorMap = useMemo(() => {
    const map = new Map<string, { color: string; textColor: string }>();
    for (const c of corridors) {
      map.set(c.code, { color: c.color, textColor: c.textColor });
    }
    return map;
  }, [corridors]);

  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-zinc-100 text-zinc-950">
      <div
        className="min-h-full pb-12"
        style={{
          backgroundImage:
            "radial-gradient(rgba(9, 9, 11, 0.08) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      >
        {/* Top Sticky Glass Navbar */}
        <header className="sticky top-0 z-30 px-4 pt-3 pb-2">
          <div className="max-w-3xl mx-auto glass-surface rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link
                href="/"
                className="h-9 px-3 rounded-xl bg-zinc-950 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-zinc-800 active:scale-95 transition shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Peta 3D</span>
              </Link>
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <TjPulseLogo size={28} className="shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold tracking-tight text-zinc-950 truncate">
                    PANEL PETUGAS ARMADA
                  </div>
                  <div className="text-[10px] text-zinc-500 font-medium truncate">
                    Pramudi &amp; Pramugara (PLB) · 100% TransJakarta
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/admin"
                className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 text-xs font-semibold hover:bg-zinc-50 transition"
              >
                Admin
              </Link>
              <Link
                href="/?tab=feed"
                className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 text-xs font-semibold hover:bg-zinc-50 transition"
              >
                Linimasa
              </Link>
              <Link
                href="/profile"
                className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 text-xs font-semibold hover:bg-zinc-50 transition"
              >
                Profil
              </Link>
            </div>
          </div>
        </header>

        <div className="max-w-3xl mx-auto px-4 pt-3 space-y-4">
          {/* Confirmation Toast */}
          {feedbackToast && (
            <div className="glass-obsidian rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-white shrink-0" />
                <p className="text-xs font-semibold text-white">
                  {feedbackToast}
                </p>
              </div>
              <Link
                href={`/?corridor=${encodeURIComponent(
                  corridorCode
                )}&bus=${encodeURIComponent(`bus-${corridorCode}-${busCode}`)}`}
                className="px-3 py-1.5 rounded-xl bg-white text-zinc-950 text-[11px] font-bold shrink-0 hover:bg-zinc-200 transition"
              >
                Lihat di Peta →
              </Link>
            </div>
          )}

          {/* Hero Crew Broadcast Console */}
          <form
            onSubmit={handleBroadcastSubmit}
            className="glass-surface rounded-3xl p-5 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-950 text-white font-mono text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" />
                  MODE PETUGAS RESMI TJ
                </div>
                <h1 className="text-lg font-extrabold tracking-tight text-zinc-950 mt-1.5">
                  Siarkan Status Operasional Armada
                </h1>
                <p className="text-xs text-zinc-600 mt-0.5">
                  Beri tahu penumpang secara real-time saat bus sedang isi BBM/BBG, ngecas EV, istirahat sebentar, atau mengalami kendala teknis.
                </p>
              </div>
            </div>

            {/* Step 1: Crew Identity & Bus Assignment */}
            <div className="rounded-2xl bg-white/95 border border-zinc-200 p-4 space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                1. Identitas Petugas &amp; Armada Bertugas
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Peran Petugas
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 border border-zinc-200">
                    {(["Pramudi", "Pramugara (PLB)"] as CrewRole[]).map(
                      (role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => setCrewRole(role)}
                          className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                            crewRole === role
                              ? "bg-zinc-950 text-white shadow-xs"
                              : "text-zinc-700 hover:text-zinc-950"
                          }`}
                        >
                          {role}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Nama Petugas
                  </label>
                  <input
                    type="text"
                    value={crewName}
                    onChange={(e) => setCrewName(e.target.value)}
                    placeholder="Nama Pramudi / Pramugara"
                    className="w-full rounded-xl bg-zinc-50 border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Koridor TransJakarta
                  </label>
                  <select
                    value={corridorCode}
                    onChange={(e) => setCorridorCode(e.target.value)}
                    className="w-full rounded-xl bg-zinc-50 border border-zinc-300 px-3 py-2 font-mono text-xs font-bold text-zinc-950 focus:outline-none focus:border-zinc-950"
                  >
                    {corridors.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name} ({c.serviceType})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Kode Lambung Armada
                  </label>
                  <select
                    value={busCode}
                    onChange={(e) => setBusCode(e.target.value)}
                    className="w-full rounded-xl bg-zinc-50 border border-zinc-300 px-3 py-2 font-mono text-xs font-bold text-zinc-950 focus:outline-none focus:border-zinc-950"
                  >
                    {fleetCodes.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Step 2: 1-Tap Operational Status Selector */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 px-1">
                2. Pilih Status Operasional (1-Tap)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {STATUS_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedStatus === opt.status;
                  return (
                    <button
                      key={opt.status}
                      type="button"
                      onClick={() => handleSelectStatus(opt.status)}
                      className={`text-left rounded-2xl p-3.5 border transition flex items-start gap-3 active:scale-[0.99] ${
                        active
                          ? "glass-obsidian text-white border-white/20"
                          : "bg-white/95 text-zinc-950 border-zinc-200 hover:border-zinc-400"
                      }`}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? "bg-white text-zinc-950"
                            : "bg-zinc-100 text-zinc-800 border border-zinc-200"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold tracking-tight">
                          {opt.label}
                        </div>
                        <p
                          className={`text-[11px] mt-0.5 leading-snug ${
                            active ? "text-zinc-300" : "text-zinc-500"
                          }`}
                        >
                          {opt.sublabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Duration, EV Battery & Passenger Note */}
            {selectedStatus !== "operating" && (
              <div className="rounded-2xl bg-white/95 border border-zinc-200 p-4 space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Estimasi Durasi
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {DURATION_PRESETS.map((min) => (
                      <button
                        key={min}
                        type="button"
                        onClick={() => setEstimatedMinutes(min)}
                        className={`px-2.5 py-1 rounded-full font-mono text-[11px] font-bold transition ${
                          estimatedMinutes === min
                            ? "bg-zinc-950 text-white"
                            : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200"
                        }`}
                      >
                        {min} mnt
                      </button>
                    ))}
                  </div>
                </div>

                {selectedStatus === "charging_ev" && (
                  <div className="space-y-1.5 pt-1 border-t border-zinc-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-800 flex items-center gap-1.5">
                        <BatteryCharging className="w-3.5 h-3.5" />
                        Kapasitas Baterai EV Saat Ini
                      </span>
                      <span className="font-mono font-bold text-zinc-950">
                        {batteryPercent}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={95}
                      step={5}
                      value={batteryPercent}
                      onChange={(e) => setBatteryPercent(Number(e.target.value))}
                      className="w-full accent-zinc-950 cursor-pointer"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Pesan Singkat untuk Penumpang
                  </label>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full rounded-xl bg-zinc-50 border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950 resize-none"
                  />
                </div>

                <div className="pt-2 border-t border-zinc-100 space-y-2.5">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-xs font-semibold text-zinc-900">
                      Terbitkan juga sebagai Kabar Resmi Petugas di Linimasa
                    </span>
                    <input
                      type="checkbox"
                      checked={alsoPublishFeed}
                      onChange={(e) => setAlsoPublishFeed(e.target.checked)}
                      className="h-4 w-4 accent-zinc-950 rounded cursor-pointer"
                    />
                  </label>

                  {alsoPublishFeed && (
                    <div>
                      <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                        Lokasi Halte Terdekat (Rute {corridorCode})
                      </label>
                      <select
                        value={selectedStopId}
                        onChange={(e) => setSelectedStopId(e.target.value)}
                        className="w-full rounded-xl bg-zinc-50 border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-950"
                      >
                        <option value="">Umum / Sepanjang Jalur</option>
                        {corridorStops.map((stop, idx) => (
                          <option key={stop.id} value={stop.id}>
                            #{idx + 1} · {stop.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 px-4 rounded-2xl bg-zinc-950 text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 active:scale-[0.99] transition shadow-md"
            >
              <Radio className="w-4 h-4" />
              <span>Siarkan Status ke Peta 3D &amp; Penumpang</span>
            </button>
          </form>

          {/* Active Broadcasts Monitor */}
          <section className="glass-surface rounded-3xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold tracking-tight text-zinc-950">
                  Armada Berstatus Khusus Saat Ini
                </h2>
                <p className="text-xs text-zinc-500">
                  Armada di bawah otomatis berhenti di Peta 3D dan menampilkan info resmi ke penumpang.
                </p>
              </div>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-zinc-950 text-white shrink-0">
                {activeBroadcastList.length} Aktif
              </span>
            </div>

            {activeBroadcastList.length === 0 ? (
              <div className="rounded-2xl bg-white/90 border border-zinc-200 p-6 text-center">
                <p className="text-xs font-bold text-zinc-900">
                  Semua armada sedang beroperasi normal
                </p>
                <p className="text-[11px] text-zinc-500 mt-1">
                  Gunakan formulir di atas saat armada mengisi BBM, ngecas EV, istirahat, atau mengalami kendala.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeBroadcastList.map((item) => {
                  const meta = OPERATIONAL_STATUS_META[item.status];
                  const cColor = corridorColorMap.get(item.corridorCode) ?? {
                    color: "#09090B",
                    textColor: "#FFFFFF",
                  };
                  return (
                    <div
                      key={item.busId}
                      className="rounded-2xl bg-white/95 border border-zinc-200 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border border-black/10"
                            style={{
                              backgroundColor: cColor.color,
                              color: cColor.textColor,
                            }}
                          >
                            K{item.corridorCode}
                          </span>
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-900 border border-zinc-200">
                            {item.busCode}
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-950 text-white font-mono text-[10px] font-bold">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                            </span>
                            {meta.label}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-zinc-500">
                          {item.updatedClockWib} WIB · {item.crewRole} ({item.crewName})
                        </span>
                      </div>

                      {item.note && (
                        <p className="text-xs text-zinc-700 leading-relaxed">
                          {item.note}
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 flex-wrap">
                        <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-600">
                          {item.estimatedMinutes ? (
                            <span>Estimasi ±{item.estimatedMinutes} mnt</span>
                          ) : null}
                          {item.batteryPercent !== undefined ? (
                            <span>· Baterai {item.batteryPercent}%</span>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/?corridor=${encodeURIComponent(
                              item.corridorCode
                            )}&bus=${encodeURIComponent(item.busId)}`}
                            className="px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-[11px] font-bold inline-flex items-center gap-1 transition"
                          >
                            <span>Lihat di Peta</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </Link>
                          <button
                            type="button"
                            onClick={() =>
                              handleResumeNormal(item.busId, item.busCode)
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Kembali Beroperasi</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
