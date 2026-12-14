"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  MessageSquare,
  Radio,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type {
  BusCrewBroadcast,
  FollowUpStatus,
  SocialThread,
  ThreadCategory,
  TjCorridor,
} from "@/types/tj";
import { INITIAL_THREADS, TJ_CORRIDORS } from "@/data/mockTjData";
import {
  computeHypeScore,
  formatMinutesAgo,
  isThreadHype,
  resolveFollowUpStatus,
} from "@/lib/hypeEngine";
import {
  THREADS_UPDATED_EVENT,
  adminAddModeratorReply,
  adminDeleteThread,
  adminSetArchived,
  adminSetFollowUpStatus,
  adminSetIncidentResolved,
  isThreadCompleted,
  loadMergedThreads,
  saveAllThreads,
  subscribeThreadsRealtime,
} from "@/lib/threadStore";
import {
  CREW_BROADCAST_EVENT,
  OPERATIONAL_STATUS_META,
  clearBusCrewBroadcast,
  loadCrewBroadcasts,
  subscribeCrewBroadcastsRealtime,
} from "@/lib/crewStatusStore";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";

type LifecycleView = "active" | "completed" | "archived" | "all";

const FOLLOW_UP_STEPS: FollowUpStatus[] = [
  "Menunggu Respons",
  "Ramai Didukung",
  "Ditindaklanjuti",
  "Selesai",
];

const CATEGORY_FILTERS: Array<{ id: "all" | ThreadCategory; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "incident", label: "Kendala & Insiden" },
  { id: "critique", label: "Kritik" },
  { id: "suggestion", label: "Saran" },
  { id: "appreciation", label: "Kesan" },
];

export default function AdminDashboardPage() {
  const [threads, setThreads] = useState<SocialThread[]>(INITIAL_THREADS);
  const [corridors, setCorridors] = useState<TjCorridor[]>(TJ_CORRIDORS);
  const [crewBroadcasts, setCrewBroadcasts] = useState<
    Record<string, BusCrewBroadcast>
  >({});
  const [lifecycleView, setLifecycleView] = useState<LifecycleView>("active");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ThreadCategory>(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setThreads(loadMergedThreads());
    setCrewBroadcasts(loadCrewBroadcasts());

    const syncThreads = () => setThreads(loadMergedThreads());
    const syncCrew = () => setCrewBroadcasts(loadCrewBroadcasts());

    window.addEventListener("storage", syncThreads);
    window.addEventListener("storage", syncCrew);
    window.addEventListener(THREADS_UPDATED_EVENT, syncThreads);
    window.addEventListener(CREW_BROADCAST_EVENT, syncCrew);

    const unsubThreads = subscribeThreadsRealtime((cloudThreads) => {
      setThreads(cloudThreads);
    });
    const unsubCrew = subscribeCrewBroadcastsRealtime((cloudMap) => {
      setCrewBroadcasts(cloudMap);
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
      window.removeEventListener("storage", syncThreads);
      window.removeEventListener("storage", syncCrew);
      window.removeEventListener(THREADS_UPDATED_EVENT, syncThreads);
      window.removeEventListener(CREW_BROADCAST_EVENT, syncCrew);
      unsubThreads();
      unsubCrew();
    };
  }, []);

  const commitThreads = (next: SocialThread[], feedback?: string) => {
    setThreads(next);
    saveAllThreads(next);
    if (feedback) {
      setToast(feedback);
    }
  };

  const corridorColorMap = useMemo(() => {
    const map = new Map<string, { color: string; textColor: string }>();
    for (const c of corridors) {
      map.set(c.code, { color: c.color, textColor: c.textColor });
    }
    return map;
  }, [corridors]);

  const kpis = useMemo(() => {
    const activeIncidents = threads.filter(
      (t) => !t.archived && t.category === "incident" && t.status === "active"
    ).length;
    const pendingFeedback = threads.filter(
      (t) =>
        !t.archived &&
        t.category !== "incident" &&
        resolveFollowUpStatus(t) !== "Selesai"
    ).length;
    const completedOrArchived = threads.filter(
      (t) => t.archived || isThreadCompleted(t)
    ).length;
    const activeCrewHolds = Object.keys(crewBroadcasts).length;
    return {
      activeIncidents,
      pendingFeedback,
      completedOrArchived,
      activeCrewHolds,
    };
  }, [threads, crewBroadcasts]);

  const visibleThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads
      .filter((t) => {
        const completed = isThreadCompleted(t);
        if (lifecycleView === "active") {
          if (t.archived || completed) return false;
        } else if (lifecycleView === "completed") {
          if (t.archived || !completed) return false;
        } else if (lifecycleView === "archived") {
          if (!t.archived) return false;
        }

        if (categoryFilter !== "all" && t.category !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.content.toLowerCase().includes(q) ||
          t.corridorCode.toLowerCase().includes(q) ||
          (t.stopName?.toLowerCase().includes(q) ?? false) ||
          (t.busCode?.toLowerCase().includes(q) ?? false) ||
          t.authorName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => computeHypeScore(b) - computeHypeScore(a));
  }, [threads, lifecycleView, categoryFilter, searchQuery]);

  const activeCrewList = useMemo(
    () =>
      Object.values(crewBroadcasts).sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [crewBroadcasts]
  );

  const handleToggleResolveIncident = (thread: SocialThread) => {
    const nextResolved = thread.status !== "resolved";
    const next = adminSetIncidentResolved(threads, thread.id, nextResolved);
    commitThreads(
      next,
      nextResolved
        ? `Insiden K${thread.corridorCode} ditandai Sudah Lancar (Resmi). Pin peta & penalti detour otomatis dicabut.`
        : `Insiden K${thread.corridorCode} dibuka kembali sebagai Kendala Aktif.`
    );
  };

  const handleChangeFollowUp = (threadId: string, status: FollowUpStatus) => {
    const next = adminSetFollowUpStatus(threads, threadId, status);
    commitThreads(next, `Status tindak lanjut diperbarui ke "${status}".`);
  };

  const handleToggleArchive = (thread: SocialThread) => {
    const nextArchived = !thread.archived;
    const next = adminSetArchived(threads, thread.id, nextArchived);
    commitThreads(
      next,
      nextArchived
        ? "Utas dipindahkan ke Arsip (disembunyikan dari linimasa aktif)."
        : "Utas dipulihkan dari Arsip."
    );
  };

  const handleDelete = (thread: SocialThread) => {
    const next = adminDeleteThread(threads, thread.id);
    commitThreads(next, `Utas "${thread.title.slice(0, 42)}..." dihapus.`);
  };

  const handleSendModeratorReply = (e: React.FormEvent, threadId: string) => {
    e.preventDefault();
    const text = (replyDrafts[threadId] ?? "").trim();
    if (!text) return;
    const next = adminAddModeratorReply(threads, threadId, text);
    setReplyDrafts((prev) => ({ ...prev, [threadId]: "" }));
    commitThreads(
      next,
      "Balasan resmi berlabel Moderator berhasil dikirim ke utas penumpang."
    );
  };

  const handleResumeCrewBus = (busId: string, busCode: string) => {
    const nextMap = clearBusCrewBroadcast(busId);
    setCrewBroadcasts({ ...nextMap });
    setToast(`Armada ${busCode} dikembalikan ke Beroperasi Normal.`);
  };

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
          <div className="max-w-4xl mx-auto glass-surface rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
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
                    ADMIN &amp; MODERATOR COMMAND CENTER
                  </div>
                  <div className="text-[10px] text-zinc-500 font-medium truncate">
                    Moderasi Utas Dual-Track · Arsip Selesai · Sinkron Peta 3D
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Link
                href="/crew"
                className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 text-xs font-semibold hover:bg-zinc-50 transition"
              >
                Petugas
              </Link>
              <Link
                href="/profile"
                className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 text-xs font-semibold hover:bg-zinc-50 transition"
              >
                Profil
              </Link>
              <Link
                href="/?tab=feed"
                className="px-3 py-1.5 rounded-xl bg-zinc-950 text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-zinc-800 transition"
              >
                <span>Linimasa</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </header>

        <div className="max-w-4xl mx-auto px-4 pt-3 space-y-4">
          {/* Action Confirmation Toast */}
          {toast && (
            <div className="glass-obsidian rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-4 h-4 text-white shrink-0" />
                <p className="text-xs font-semibold text-white">{toast}</p>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Tutup notifikasi"
                className="h-7 w-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-zinc-300 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 4-Column Command Center KPI Bento */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div
              className={`rounded-2xl p-3.5 border ${
                kpis.activeIncidents > 0
                  ? "glass-obsidian text-white border-white/15"
                  : "glass-surface text-zinc-950"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    kpis.activeIncidents > 0 ? "text-zinc-300" : "text-zinc-500"
                  }`}
                >
                  Insiden Aktif
                </span>
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
              <div className="font-mono text-2xl font-extrabold mt-1">
                {kpis.activeIncidents}
              </div>
              <div
                className={`text-[11px] mt-0.5 ${
                  kpis.activeIncidents > 0 ? "text-zinc-300" : "text-zinc-500"
                }`}
              >
                Pin aktif di Peta 3D
              </div>
            </div>

            <div className="glass-surface rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-zinc-500">
                <span className="text-[10px] font-semibold uppercase tracking-wider">
                  Antrean Aspirasi
                </span>
                <MessageSquare className="w-3.5 h-3.5" />
              </div>
              <div className="font-mono text-2xl font-extrabold text-zinc-950 mt-1">
                {kpis.pendingFeedback}
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                Kritik / Saran / Kesan
              </div>
            </div>

            <Link
              href="/crew"
              className="glass-surface rounded-2xl p-3.5 hover:border-zinc-400 transition block"
            >
              <div className="flex items-center justify-between text-zinc-500">
                <span className="text-[10px] font-semibold uppercase tracking-wider">
                  Armada Khusus
                </span>
                <Radio className="w-3.5 h-3.5" />
              </div>
              <div className="font-mono text-2xl font-extrabold text-zinc-950 mt-1">
                {kpis.activeCrewHolds}
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                BBM / EV / Break / Trouble
              </div>
            </Link>

            <div className="glass-surface rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-zinc-500">
                <span className="text-[10px] font-semibold uppercase tracking-wider">
                  Selesai &amp; Arsip
                </span>
                <Archive className="w-3.5 h-3.5" />
              </div>
              <div className="font-mono text-2xl font-extrabold text-zinc-950 mt-1">
                {kpis.completedOrArchived}
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">
                Teratasi / Diarsipkan
              </div>
            </div>
          </section>

          {/* Moderation Queue Card */}
          <section className="glass-surface rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-base font-extrabold tracking-tight text-zinc-950">
                  Moderasi Utas &amp; Penanganan Laporan
                </h1>
                <p className="text-xs text-zinc-500">
                  Selesaikan kendala resmi, ubah status tindak lanjut, balas sebagai Moderator, atau arsipkan utas selesai.
                </p>
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari koridor, halte, bus..."
                  className="w-full rounded-xl bg-white border border-zinc-200 pl-8 pr-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            {/* Lifecycle Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-2xl bg-zinc-200/80">
              {(
                [
                  { id: "active", label: "Aktif & Antrean" },
                  { id: "completed", label: "Sudah Selesai" },
                  { id: "archived", label: "Arsip" },
                  { id: "all", label: "Semua Utas" },
                ] as Array<{ id: LifecycleView; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLifecycleView(tab.id)}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold transition ${
                    lifecycleView === tab.id
                      ? "glass-obsidian text-white"
                      : "text-zinc-700 hover:text-zinc-950"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Category Pills */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {CATEGORY_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCategoryFilter(f.id)}
                    className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-semibold transition ${
                      categoryFilter === f.id
                        ? "bg-zinc-950 text-white"
                        : "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[11px] text-zinc-500">
                {visibleThreads.length} utas ditampilkan
              </span>
            </div>

            {/* Moderation Cards List */}
            <div className="space-y-3">
              {visibleThreads.length === 0 ? (
                <div className="rounded-2xl bg-white/90 border border-zinc-200 p-8 text-center">
                  <p className="text-xs font-bold text-zinc-900">
                    Tidak ada utas di tampilan ini
                  </p>
                  <p className="text-[11px] text-zinc-500 mt-1">
                    Pindah tab (Aktif / Sudah Selesai / Arsip) atau ubah filter kategori.
                  </p>
                </div>
              ) : (
                visibleThreads.map((thread) => {
                  const hype = isThreadHype(thread);
                  const score = computeHypeScore(thread);
                  const followUp =
                    thread.category !== "incident"
                      ? resolveFollowUpStatus(thread)
                      : null;
                  const cColor = corridorColorMap.get(thread.corridorCode) ?? {
                    color: "#09090B",
                    textColor: "#FFFFFF",
                  };

                  return (
                    <article
                      key={thread.id}
                      className="rounded-2xl bg-white/95 border border-zinc-200 p-4 space-y-3 shadow-xs"
                    >
                      {/* Top Row: Corridor, Stop, Status Badges, Archive & Delete */}
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md border border-black/10"
                            style={{
                              backgroundColor: cColor.color,
                              color: cColor.textColor,
                            }}
                          >
                            K{thread.corridorCode}
                          </span>
                          {thread.stopName && (
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-800 border border-zinc-200">
                              {thread.stopName}
                            </span>
                          )}
                          {thread.busCode && (
                            <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-800 border border-zinc-200">
                              {thread.busCode}
                            </span>
                          )}
                          {hype && (
                            <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-zinc-950 text-white">
                              HYPE · {score}
                            </span>
                          )}
                          {thread.archived && (
                            <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-zinc-200 text-zinc-900 border border-zinc-400">
                              DIARSIPKAN
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleArchive(thread)}
                            className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                          >
                            {thread.archived ? (
                              <>
                                <ArchiveRestore className="w-3.5 h-3.5" />
                                <span>Pulihkan</span>
                              </>
                            ) : (
                              <>
                                <Archive className="w-3.5 h-3.5" />
                                <span>Arsipkan</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(thread)}
                            title="Hapus utas (spam/duplikat)"
                            aria-label="Hapus utas"
                            className="h-7 w-7 rounded-lg bg-zinc-100 hover:bg-zinc-950 hover:text-white text-zinc-600 flex items-center justify-center transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Content */}
                      <div>
                        <div className="text-[11px] text-zinc-500 flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-zinc-900">
                            {thread.authorName}
                          </span>
                          <span>{thread.authorHandle}</span>
                          <span>·</span>
                          <span className="font-mono">
                            {formatMinutesAgo(thread.minutesAgo)}
                          </span>
                          <span>·</span>
                          <span className="font-mono">
                            {thread.echoCount} Echo · {thread.upvotesCount} Upvote · {thread.comments.length} Balasan
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-zinc-950 mt-1">
                          {thread.title}
                        </h3>
                        <p className="text-xs text-zinc-700 leading-relaxed mt-0.5">
                          {thread.content}
                        </p>
                      </div>

                      {/* Track A vs Track B Admin Controls */}
                      {thread.category === "incident" ? (
                        <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="text-xs space-y-0.5">
                            <div className="font-bold text-zinc-950 flex items-center gap-1.5">
                              {thread.status === "resolved" ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    Status: Sudah Lancar{" "}
                                    {thread.resolvedByAdmin
                                      ? "(Diverifikasi Admin)"
                                      : "(Voting Penumpang)"}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="w-2 h-2 rounded-full bg-zinc-950 animate-ping" />
                                  <span>Status: Kendala Aktif (Pin Peta 3D Menyala)</span>
                                </>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-zinc-500">
                              Masih Terjadi ({thread.stillHappeningCount}) · Sudah Lancar ({thread.clearedCount})
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleResolveIncident(thread)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shrink-0 ${
                              thread.status === "resolved"
                                ? "bg-white border border-zinc-300 text-zinc-900 hover:bg-zinc-100"
                                : "bg-zinc-950 text-white hover:bg-zinc-800"
                            }`}
                          >
                            {thread.status === "resolved" ? (
                              <>
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Buka Kembali Kendala</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Tandai Sudah Lancar (Resmi)</span>
                              </>
                            )}
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-3 space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-zinc-600">
                              Progres Tindak Lanjut Aspirasi
                            </span>
                            <span className="font-mono font-bold text-zinc-950">
                              {followUp}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {FOLLOW_UP_STEPS.map((step) => {
                              const active = followUp === step;
                              return (
                                <button
                                  key={step}
                                  type="button"
                                  onClick={() =>
                                    handleChangeFollowUp(thread.id, step)
                                  }
                                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition ${
                                    active
                                      ? "bg-zinc-950 text-white border-zinc-950"
                                      : "bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100"
                                  }`}
                                >
                                  {step}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Official Moderator Reply Composer */}
                      <form
                        onSubmit={(e) => handleSendModeratorReply(e, thread.id)}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={replyDrafts[thread.id] ?? ""}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [thread.id]: e.target.value,
                            }))
                          }
                          placeholder="Tulis tanggapan resmi berlabel Moderator TJ..."
                          className="flex-1 rounded-xl bg-zinc-50 border border-zinc-300 px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                        />
                        <button
                          type="submit"
                          disabled={!(replyDrafts[thread.id] ?? "").trim()}
                          className="px-3.5 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 hover:bg-zinc-800 transition shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Balas Mod</span>
                        </button>
                      </form>
                    </article>
                  );
                })
              )}
            </div>
          </section>

          {/* Compact Crew Broadcasts Oversight Strip */}
          {activeCrewList.length > 0 && (
            <section className="glass-surface rounded-3xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold tracking-tight text-zinc-950">
                    Pantauan Status Armada Petugas (/crew)
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Admin dapat mengembalikan armada ke layanan normal bila petugas lupa menonaktifkan status khusus.
                  </p>
                </div>
                <Link
                  href="/crew"
                  className="text-xs font-bold text-zinc-950 hover:underline shrink-0"
                >
                  Buka /crew →
                </Link>
              </div>

              <div className="space-y-2">
                {activeCrewList.map((item) => (
                  <div
                    key={item.busId}
                    className="rounded-2xl bg-white/95 border border-zinc-200 px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap"
                  >
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-zinc-950 text-white">
                        K{item.corridorCode} · {item.busCode}
                      </span>
                      <span className="font-semibold text-zinc-900">
                        {OPERATIONAL_STATUS_META[item.status].label}
                      </span>
                      <span className="text-zinc-500">
                        ({item.crewRole} · {item.crewName})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleResumeCrewBus(item.busId, item.busCode)
                      }
                      className="px-3 py-1.5 rounded-xl bg-zinc-950 text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-zinc-800 transition"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Kembali Beroperasi</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
