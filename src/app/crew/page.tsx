"use client";

import { allStops } from "@/lib/transitGraph";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BatteryCharging,
  Bus,
  CheckCircle2,
  Clock,
  Coffee,
  Fuel,
  LogOut,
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
import { getInitials } from "@/lib/userProfileStore";
import { dispatchAppNotification } from "@/lib/notificationStore";
import { useAuth } from "@/lib/authContext";
import { RoleGuard } from "@/components/auth/RoleGuard";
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

function CrewConsoleContent() {
  const router = useRouter();
  const { profile, logout } = useAuth();

  const [corridors, setCorridors] = useState<TjCorridor[]>(TJ_CORRIDORS);
  const [broadcasts, setBroadcasts] = useState<
    Record<string, BusCrewBroadcast>
  >({});

  const [crewRole, setCrewRole] = useState<CrewRole>("Pramudi");
  const [crewName, setCrewName] = useState(profile?.name || "Petugas Tije");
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
  const [sending, setSending] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.name) setCrewName(profile.name);
  }, [profile?.name]);

  useEffect(() => {
    setBroadcasts(loadCrewBroadcasts());

    const sync = () => setBroadcasts(loadCrewBroadcasts());
    window.addEventListener("storage", sync);
    window.addEventListener(CREW_BROADCAST_EVENT, sync);

    const unsubCrew = subscribeCrewBroadcastsRealtime((cloudMap) => {
      setBroadcasts(cloudMap);
    });

    let cancelled = false;
    fetch("/data/gtfs-corridors.json?v=2")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TjCorridor[] | null) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          setCorridors(data);
        }
      })
      .catch(() => {});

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
    () => selectedCorridor ? allStops(selectedCorridor) : [],
    [selectedCorridor]
  );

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
      setSelectedStopId("");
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

  const handleBroadcastSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const busId = `bus-${corridorCode}-${busCode}`;
    const now = new Date();
    const clockWib = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta", hour: "2-digit", minute:"2-digit",
    }).format(now);

    const payload: BusCrewBroadcast = {
      busId,
      busCode,
      corridorCode,
      status: selectedStatus,
      crewRole,
      crewName: crewName.trim() || "Petugas Tije",
      estimatedMinutes: selectedStatus === "operating" ? 0 : estimatedMinutes,
      batteryPercent:
        selectedStatus === "charging_ev" ? batteryPercent : undefined,
      note: note.trim() || OPERATIONAL_STATUS_META[selectedStatus].defaultNote,
      updatedClockWib: clockWib,
      updatedAtMs: now.getTime(),
    };

    if (sending) return;
    setSending(true);
    setFeedbackToast("Menunggu konfirmasi server…");
    const nextMap = await setBusCrewBroadcast(payload);
    setSending(false);
    if (!nextMap) {
      setFeedbackToast("Siaran gagal disimpan. Periksa koneksi dan coba lagi.");
      return;
    }
    setBroadcasts({ ...nextMap });

    if (alsoPublishFeed && selectedStatus !== "operating") {
      const chosenStop = corridorStops.find((s) => s.id === selectedStopId);
      publishCrewBroadcastThread(payload, chosenStop);
    }

    const meta = OPERATIONAL_STATUS_META[selectedStatus];
    if (selectedStatus !== "operating") {
      const chosenStop = corridorStops.find((s) => s.id === selectedStopId);
      void dispatchAppNotification({
        targetUid: "ALL",
        type: "crew_alert",
        corridorCode,
        title: `Info Petugas K${corridorCode} · ${busCode}: ${meta.label}`,
        body: `${payload.note ?? meta.defaultNote}${payload.estimatedMinutes ? ` (Estimasi ±${payload.estimatedMinutes} mnt)` : ""}`,
        hubId: chosenStop?.hubId,
        coordinate: chosenStop?.coordinate,
        actorName: `${payload.crewName} (${payload.crewRole})`,
      });
    }

    setFeedbackToast(
      selectedStatus === "operating"
        ? `Armada ${busCode} (Koridor ${corridorCode}) kembali beroperasi normal.`
        : `Status "${meta.label}" untuk ${busCode} (Koridor ${corridorCode}) sudah tersimpan di server.`
    );
  };

  const handleResumeNormal = async (targetBusId: string, targetBusCode: string) => {
    const nextMap = await clearBusCrewBroadcast(targetBusId);
    if (!nextMap) return setFeedbackToast("Gagal memulihkan status bus di server.");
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
    <main className="h-[100dvh] w-full overflow-y-auto bg-[#F3F6FB] text-slate-900 pb-12">
      {/* Strictly Isolated TIJE Crew Header (ZERO links to /user or /admin!) */}
      <header className="sticky top-0 z-30 bg-[#0E3C8C] text-white shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TjPulseLogo size={34} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold italic tracking-tight">
                  tije Crew
                </span>
                <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#F58220] text-white">
                  PORTAL PETUGAS
                </span>
              </div>
              <div className="text-[10px] text-blue-200 truncate">
                Khusus Pramudi &amp; Pramugara (PLB) · Live Firestore
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 border border-white/15">
              {profile?.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.photoURL}
                  alt={profile.name}
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-[#F58220] text-white font-mono text-[10px] font-bold flex items-center justify-center">
                  {getInitials(profile?.name || "CR")}
                </span>
              )}
              <span className="text-xs font-bold max-w-[110px] truncate">
                {profile?.name}
              </span>
            </div>

            <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace("/login");
              }}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
        {feedbackToast && (
          <div className="rounded-2xl bg-[#0E3C8C] text-white px-4 py-3 flex items-center gap-2.5 shadow-md">
            <CheckCircle2 className="w-4 h-4 text-[#F58220] shrink-0" />
            <p className="text-xs font-bold">{feedbackToast}</p>
          </div>
        )}

        {/* Crew Broadcast Console */}
        <form
          onSubmit={handleBroadcastSubmit}
          className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-5"
        >
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EEF4FF] text-[#0E3C8C] font-mono text-[10px] font-bold">
              <ShieldCheck className="w-3 h-3" />
              OPERASIONAL ARMADA TRANSJAKARTA
            </div>
            <h1 className="text-lg font-extrabold tracking-tight text-[#0E3C8C] mt-1.5">
              Siarkan Status Armada ke Penumpang
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Perbarui status bus secara real-time saat isi BBM/BBG, ngecas EV, istirahat, atau trouble.
            </p>
          </div>

          <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-3">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E3C8C]">
              1. Tugas Petugas &amp; Armada
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Peran Petugas
                </label>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white border border-slate-200">
                  {(["Pramudi", "Pramugara (PLB)"] as CrewRole[]).map(
                    (role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setCrewRole(role)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                          crewRole === role
                            ? "bg-[#0E3C8C] text-white"
                            : "text-slate-600 hover:text-[#0E3C8C]"
                        }`}
                      >
                        {role}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Nama Petugas
                </label>
                <input
                  type="text"
                  value={crewName}
                  onChange={(e) => setCrewName(e.target.value)}
                  className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0E3C8C]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Koridor TransJakarta
                </label>
                <select
                  value={corridorCode}
                  onChange={(e) => setCorridorCode(e.target.value)}
                  className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 font-mono text-xs font-bold text-slate-900"
                >
                  {corridors.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name} ({c.serviceType})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Kode Lambung Armada
                </label>
                <select
                  value={busCode}
                  onChange={(e) => setBusCode(e.target.value)}
                  className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 font-mono text-xs font-bold text-[#0E3C8C]"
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

          <div className="space-y-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E3C8C] px-1">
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
                    className={`text-left rounded-2xl p-3.5 border-2 transition flex items-start gap-3 active:scale-[0.99] ${
                      active
                        ? "bg-[#0E3C8C] text-white border-[#0E3C8C] shadow-sm"
                        : "bg-white text-slate-900 border-slate-200 hover:border-[#0E3C8C]/40"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? "bg-[#F58220] text-white"
                          : "bg-[#EEF4FF] text-[#0E3C8C]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold">{opt.label}</div>
                      <p
                        className={`text-[11px] mt-0.5 leading-snug ${
                          active ? "text-blue-100" : "text-slate-500"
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

          {selectedStatus !== "operating" && (
            <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-3.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E3C8C] flex items-center gap-1.5">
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
                          ? "bg-[#0E3C8C] text-white"
                          : "bg-white border border-slate-200 text-slate-600 hover:border-[#0E3C8C]"
                      }`}
                    >
                      {min} mnt
                    </button>
                  ))}
                </div>
              </div>

              {selectedStatus === "charging_ev" && (
                <div className="space-y-1.5 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <BatteryCharging className="w-3.5 h-3.5 text-[#0E3C8C]" />
                      Kapasitas Baterai EV Saat Ini
                    </span>
                    <span className="font-mono font-extrabold text-[#0E3C8C]">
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
                    className="w-full accent-[#0E3C8C] cursor-pointer"
                  />
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Pesan Singkat untuk Penumpang
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0E3C8C] resize-none"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs font-bold text-slate-800">
                    Terbitkan juga sebagai Kabar Resmi di Sahabat Tije
                  </span>
                  <input
                    type="checkbox"
                    checked={alsoPublishFeed}
                    onChange={(e) => setAlsoPublishFeed(e.target.checked)}
                    className="h-4 w-4 accent-[#0E3C8C] rounded cursor-pointer"
                  />
                </label>

                {alsoPublishFeed && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Lokasi Halte Terdekat (Rute {corridorCode})
                    </label>
                    <select
                      required={selectedStatus==="trouble"}
                      value={selectedStopId}
                      onChange={(e) => setSelectedStopId(e.target.value)}
                      className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="">{selectedStatus==="trouble" ? "Pilih halte terdekat" : "Umum / Sepanjang Jalur"}</option>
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
            disabled={sending}
            className="w-full py-3 px-4 rounded-2xl bg-[#F58220] hover:bg-[#E07112] text-white text-xs font-extrabold flex items-center justify-center gap-2 active:scale-[0.99] transition shadow-md"
          >
            <Radio className="w-4 h-4" />
            <span>{sending ? "Mengirim…" : "Siarkan Status Armada Sekarang"}</span>
          </button>
        </form>

        {/* Active Broadcasts Monitor */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-[#0E3C8C]">
                Armada Berstatus Khusus Saat Ini
              </h2>
              <p className="text-xs text-slate-500">
                Armada di bawah otomatis tampil berhenti + badge status di peta penumpang.
              </p>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-[#0E3C8C] text-white shrink-0">
              {activeBroadcastList.length} Aktif
            </span>
          </div>

          {activeBroadcastList.length === 0 ? (
            <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-6 text-center">
              <p className="text-xs font-bold text-slate-900">
                Semua armada sedang beroperasi normal
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeBroadcastList.map((item) => {
                const meta = OPERATIONAL_STATUS_META[item.status];
                const cColor = corridorColorMap.get(item.corridorCode) ?? {
                  color: "#0E3C8C",
                  textColor: "#FFFFFF",
                };
                return (
                  <div
                    key={item.busId}
                    className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: cColor.color,
                            color: cColor.textColor,
                          }}
                        >
                          K{item.corridorCode}
                        </span>
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-white text-[#0E3C8C] border border-slate-200">
                          {item.busCode}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F58220] text-white font-mono text-[10px] font-bold">
                          {meta.label}
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-500">
                        {item.updatedClockWib} WIB · {item.crewRole} ({item.crewName})
                      </span>
                    </div>

                    {item.note && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {item.note}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 flex-wrap">
                      <div className="font-mono text-[11px] text-slate-600">
                        {item.estimatedMinutes
                          ? `Estimasi ±${item.estimatedMinutes} mnt`
                          : ""}
                        {item.batteryPercent !== undefined
                          ? ` · Baterai ${item.batteryPercent}%`
                          : ""}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleResumeNormal(item.busId, item.busCode)
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#0E3C8C] hover:bg-[#0B2E6E] text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Kembali Beroperasi</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function CrewConsolePage() {
  return (
    <RoleGuard allowedRoles={["crew"]}>
      <CrewConsoleContent />
    </RoleGuard>
  );
}
