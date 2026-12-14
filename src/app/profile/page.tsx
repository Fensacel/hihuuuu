"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowBigUp,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Check,
  CheckCircle2,
  Flame,
  MessageCircle,
  PenLine,
  Radio,
  Repeat2,
  ShieldCheck,
  Trash2,
  UserPen,
} from "lucide-react";
import type {
  NewThreadDraft,
  SocialThread,
  ThreadCategory,
  TjCorridor,
  UserProfile,
} from "@/types/tj";
import { INITIAL_THREADS, TJ_CORRIDORS, TJ_HUBS } from "@/data/mockTjData";
import {
  computeHypeScore,
  formatMinutesAgo,
  isThreadHype,
  resolveFollowUpStatus,
} from "@/lib/hypeEngine";
import {
  DEFAULT_USER_OWNED_THREAD_IDS,
  DEFAULT_USER_PROFILE,
  getInitials,
  hydrateUserProfileFromFirestore,
  loadCustomUserThreads,
  loadUserProfile,
  saveCustomUserThreads,
  saveUserProfile,
} from "@/lib/userProfileStore";
import {
  THREADS_UPDATED_EVENT,
  adminDeleteThread,
  loadMergedThreads,
  prependThreadToStore,
  saveAllThreads,
  subscribeThreadsRealtime,
} from "@/lib/threadStore";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";
import { CreateThreadModal } from "@/components/modals/CreateThreadModal";

const HISTORY_FILTERS: Array<{ id: "all" | ThreadCategory; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "incident", label: "Kendala & Insiden" },
  { id: "critique", label: "Kritik" },
  { id: "suggestion", label: "Saran" },
  { id: "appreciation", label: "Kesan" },
];

export default function UserProfilePage() {
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [allThreads, setAllThreads] = useState<SocialThread[]>(INITIAL_THREADS);
  const [customThreadIds, setCustomThreadIds] = useState<string[]>([]);
  const [corridors, setCorridors] = useState<TjCorridor[]>(TJ_CORRIDORS);
  const [categoryFilter, setCategoryFilter] = useState<"all" | ThreadCategory>(
    "all"
  );
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(DEFAULT_USER_PROFILE.name);
  const [draftHandle, setDraftHandle] = useState(DEFAULT_USER_PROFILE.handle);
  const [draftRole, setDraftRole] = useState(DEFAULT_USER_PROFILE.roleTitle);
  const [draftCorridor, setDraftCorridor] = useState(
    DEFAULT_USER_PROFILE.primaryCorridor
  );
  const [modalOpen, setModalOpen] = useState(false);

  // Hydrate persisted profile, unified threads (with admin status updates!) & GTFS corridor colors
  useEffect(() => {
    const loadedProfile = loadUserProfile();
    setProfile(loadedProfile);
    setDraftName(loadedProfile.name);
    setDraftHandle(loadedProfile.handle);
    setDraftRole(loadedProfile.roleTitle);
    setDraftCorridor(loadedProfile.primaryCorridor);
    setAllThreads(loadMergedThreads());
    setCustomThreadIds(
      loadCustomUserThreads()
        .filter((t) => !t.isOfficialCrew)
        .map((t) => t.id)
    );

    void hydrateUserProfileFromFirestore().then((cloudProfile) => {
      setProfile(cloudProfile);
      setDraftName(cloudProfile.name);
      setDraftHandle(cloudProfile.handle);
      setDraftRole(cloudProfile.roleTitle);
      setDraftCorridor(cloudProfile.primaryCorridor);
    });

    const syncThreads = () => setAllThreads(loadMergedThreads());
    window.addEventListener("storage", syncThreads);
    window.addEventListener(THREADS_UPDATED_EVENT, syncThreads);

    const unsubThreads = subscribeThreadsRealtime((cloudThreads) => {
      setAllThreads(cloudThreads);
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
        // fallback cleanly to TJ_CORRIDORS
      });
    return () => {
      cancelled = true;
      window.removeEventListener("storage", syncThreads);
      window.removeEventListener(THREADS_UPDATED_EVENT, syncThreads);
      unsubThreads();
    };
  }, []);

  const corridorColorMap = useMemo(() => {
    const map = new Map<string, { color: string; textColor: string }>();
    for (const c of corridors) {
      map.set(c.code, { color: c.color, textColor: c.textColor });
    }
    return map;
  }, [corridors]);

  // Personal commuter threads reflecting live status updates from /admin
  const myThreads = useMemo(() => {
    const ownedSet = new Set([
      ...DEFAULT_USER_OWNED_THREAD_IDS,
      ...customThreadIds,
    ]);
    return allThreads
      .filter((t) => !t.isOfficialCrew && ownedSet.has(t.id))
      .map((t) => ({
        ...t,
        authorName: profile.name,
        authorHandle: profile.handle,
      }));
  }, [allThreads, customThreadIds, profile.name, profile.handle]);

  const filteredMyThreads = useMemo(() => {
    if (categoryFilter === "all") return myThreads;
    return myThreads.filter((t) => t.category === categoryFilter);
  }, [myThreads, categoryFilter]);

  const stats = useMemo(() => {
    const totalReports = myThreads.length;
    const totalImpact = myThreads.reduce(
      (sum, t) => sum + t.echoCount + t.upvotesCount,
      0
    );
    const hypeCount = myThreads.filter((t) => isThreadHype(t)).length;
    return {
      totalReports,
      totalImpact,
      hypeCount,
      liveGpsSessions: profile.liveGpsSessions,
      verificationsCount: profile.verificationsCount,
    };
  }, [myThreads, profile.liveGpsSessions, profile.verificationsCount]);

  const badges = useMemo(
    () => [
      {
        id: "badge-hype",
        title: "Pelopor Hype",
        description: "Laporan lapangan menembus status HYPE · RAMAI (>= 15)",
        unlocked: stats.hypeCount >= 1,
        progressLabel: `${Math.min(stats.hypeCount, 1)}/1 utas Hype`,
        progressPct: Math.min(100, (stats.hypeCount / 1) * 100),
        icon: Flame,
      },
      {
        id: "badge-gps",
        title: "Navigator Live GPS",
        description: "Berbagi posisi armada aktif via Crowdsourced GPS",
        unlocked: stats.liveGpsSessions >= 10,
        progressLabel: `${stats.liveGpsSessions}/10 sesi GPS`,
        progressPct: Math.min(100, (stats.liveGpsSessions / 10) * 100),
        icon: Radio,
      },
      {
        id: "badge-verify",
        title: "Penjaga Jalur BRT",
        description: "Verifikasi kondisi lapangan Masih Terjadi / Sudah Lancar",
        unlocked: stats.verificationsCount >= 15,
        progressLabel: `${stats.verificationsCount}/15 verifikasi`,
        progressPct: Math.min(100, (stats.verificationsCount / 15) * 100),
        icon: ShieldCheck,
      },
      {
        id: "badge-voice",
        title: "Suara Komunitas",
        description: "Meraih 100+ total Echo & Upvote dari komuter TJ",
        unlocked: stats.totalImpact >= 100,
        progressLabel: `${stats.totalImpact}/100 interaksi`,
        progressPct: Math.min(100, (stats.totalImpact / 100) * 100),
        icon: Award,
      },
    ],
    [stats]
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedHandle = draftHandle.trim().startsWith("@")
      ? draftHandle.trim()
      : `@${draftHandle.trim() || "komuter_tj"}`;
    const next: UserProfile = {
      ...profile,
      name: draftName.trim() || DEFAULT_USER_PROFILE.name,
      handle: normalizedHandle,
      roleTitle: draftRole.trim() || DEFAULT_USER_PROFILE.roleTitle,
      primaryCorridor: draftCorridor,
    };
    setProfile(next);
    saveUserProfile(next);
    setEditingProfile(false);
  };

  const handleCreateThread = (draft: NewThreadDraft) => {
    const hub = draft.hubId ? TJ_HUBS[draft.hubId] : undefined;
    const newThread: SocialThread = {
      id: `thr-user-${Date.now().toString(36)}`,
      category: draft.category,
      corridorCode: draft.corridorCode,
      hubId: draft.hubId,
      stopName: draft.stopName ?? hub?.name,
      busCode: draft.busCode,
      coordinate: draft.coordinate ?? hub?.coordinate,
      authorName: profile.name,
      authorHandle: profile.handle,
      title: draft.title,
      content: draft.content,
      minutesAgo: 0,
      echoCount: 1,
      upvotesCount: 1,
      stillHappeningCount: draft.category === "incident" ? 1 : 0,
      clearedCount: 0,
      status: draft.category === "incident" ? "active" : undefined,
      followUpStatus:
        draft.category !== "incident" ? "Menunggu Respons" : undefined,
      comments: [],
    };
    const nextAll = prependThreadToStore(newThread);
    setAllThreads(nextAll);
    const nextCustom = [newThread, ...loadCustomUserThreads()];
    saveCustomUserThreads(nextCustom);
    setCustomThreadIds((prev) => [newThread.id, ...prev]);
  };

  const handleDeleteCustomThread = (id: string) => {
    const nextAll = adminDeleteThread(allThreads, id);
    setAllThreads(nextAll);
    saveAllThreads(nextAll);
    const nextCustom = loadCustomUserThreads().filter((t) => t.id !== id);
    saveCustomUserThreads(nextCustom);
    setCustomThreadIds((prev) => prev.filter((x) => x !== id));
  };

  const primaryColor = corridorColorMap.get(profile.primaryCorridor) ?? {
    color: "#D62126",
    textColor: "#FFFFFF",
  };

  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-zinc-100 text-zinc-950">
      {/* Subtle monochrome dot grid background */}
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
                    TJ PULSE 3D
                  </div>
                  <div className="text-[10px] text-zinc-500 font-medium truncate">
                    Profil Komuter · 100% TransJakarta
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
                href="/crew"
                className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 text-xs font-semibold hover:bg-zinc-50 transition"
              >
                Petugas
              </Link>
              <Link
                href="/?tab=feed"
                className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-800 text-xs font-semibold hover:bg-zinc-50 transition"
              >
                Linimasa
              </Link>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="px-3 py-1.5 rounded-xl bg-zinc-950 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-zinc-800 active:scale-95 transition"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>Tulis Laporan</span>
              </button>
            </div>
          </div>
        </header>

        <div className="max-w-3xl mx-auto px-4 pt-3 space-y-4">
          {/* Hero Commuter Profile Card */}
          <section className="glass-surface rounded-3xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-zinc-950 text-white font-mono text-lg font-extrabold flex items-center justify-center shrink-0 shadow-md">
                  {getInitials(profile.name)}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-lg font-extrabold tracking-tight text-zinc-950">
                      {profile.name}
                    </h1>
                    <span className="font-mono text-xs text-zinc-500">
                      {profile.handle}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-950 text-white font-mono text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" />
                      KOMUTER TJ
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 font-medium">
                    {profile.roleTitle}
                  </p>
                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-zinc-200 text-[11px] font-semibold text-zinc-800">
                      <span>Koridor Utama:</span>
                      <span
                        className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded"
                        style={{
                          backgroundColor: primaryColor.color,
                          color: primaryColor.textColor,
                        }}
                      >
                        {profile.primaryCorridor}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-zinc-500">
                      {profile.joinedLabel}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className="self-start px-3 py-1.5 rounded-xl bg-white border border-zinc-300 hover:bg-zinc-950 hover:text-white hover:border-zinc-950 text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0"
              >
                <UserPen className="w-3.5 h-3.5" />
                <span>{editingProfile ? "Batal Edit" : "Edit Profil"}</span>
              </button>
            </div>

            {/* Inline Profile Editor */}
            {editingProfile && (
              <form
                onSubmit={handleSaveProfile}
                className="pt-4 border-t border-zinc-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Nama Komuter
                  </label>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-xl bg-white border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Handle
                  </label>
                  <input
                    type="text"
                    value={draftHandle}
                    onChange={(e) => setDraftHandle(e.target.value)}
                    className="w-full rounded-xl bg-white border border-zinc-300 px-3 py-2 font-mono text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Deskripsi Rute Harian
                  </label>
                  <input
                    type="text"
                    value={draftRole}
                    onChange={(e) => setDraftRole(e.target.value)}
                    className="w-full rounded-xl bg-white border border-zinc-300 px-3 py-2 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                    Koridor Utama
                  </label>
                  <select
                    value={draftCorridor}
                    onChange={(e) => setDraftCorridor(e.target.value)}
                    className="w-full rounded-xl bg-white border border-zinc-300 px-3 py-2 font-mono text-xs font-bold text-zinc-950"
                  >
                    {corridors.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.name} ({c.serviceType})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-zinc-800 transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Simpan Profil
                  </button>
                </div>
              </form>
            )}

            {/* 4-Column Contribution Stats Bento */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Laporan &amp; Utas
                </div>
                <div className="font-mono text-2xl font-extrabold text-zinc-950 mt-1">
                  {stats.totalReports}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  {stats.hypeCount} menembus HYPE
                </div>
              </div>

              <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Echo &amp; Upvote
                </div>
                <div className="font-mono text-2xl font-extrabold text-zinc-950 mt-1">
                  {stats.totalImpact}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  Total interaksi utas
                </div>
              </div>

              <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Sesi Live GPS
                </div>
                <div className="font-mono text-2xl font-extrabold text-zinc-950 mt-1">
                  {stats.liveGpsSessions}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  Berbagi lokasi bus
                </div>
              </div>

              <div className="rounded-2xl bg-white/95 border border-zinc-200 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Verifikasi Jalur
                </div>
                <div className="font-mono text-2xl font-extrabold text-zinc-950 mt-1">
                  {stats.verificationsCount}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  Voting kendala/lancar
                </div>
              </div>
            </div>
          </section>

          {/* Contributor Badges Section */}
          <section className="glass-surface rounded-3xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold tracking-tight text-zinc-950">
                  Lencana Kontributor Komuter
                </h2>
                <p className="text-xs text-zinc-500">
                  Terbuka otomatis dari kontribusi laporan Hype, Live GPS, dan verifikasi jalur TJ.
                </p>
              </div>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-zinc-950 text-white shrink-0">
                {badges.filter((b) => b.unlocked).length}/{badges.length} Aktif
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {badges.map((badge) => {
                const Icon = badge.icon;
                return (
                  <div
                    key={badge.id}
                    className={`rounded-2xl p-3.5 border transition ${
                      badge.unlocked
                        ? "glass-obsidian text-white border-white/15"
                        : "bg-white/90 text-zinc-900 border-zinc-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            badge.unlocked
                              ? "bg-white text-zinc-950"
                              : "bg-zinc-100 text-zinc-700 border border-zinc-200"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-xs font-bold tracking-tight">
                              {badge.title}
                            </h3>
                            {badge.unlocked && (
                              <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/15 text-white">
                                TERBUKA
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[11px] mt-0.5 leading-snug ${
                              badge.unlocked ? "text-zinc-300" : "text-zinc-500"
                            }`}
                          >
                            {badge.description}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span
                          className={
                            badge.unlocked ? "text-zinc-300" : "text-zinc-500"
                          }
                        >
                          {badge.progressLabel}
                        </span>
                        <span className="font-bold">
                          {Math.round(badge.progressPct)}%
                        </span>
                      </div>
                      <div
                        className={`h-1.5 rounded-full overflow-hidden ${
                          badge.unlocked ? "bg-white/20" : "bg-zinc-200"
                        }`}
                      >
                        <div
                          className={`h-full rounded-full ${
                            badge.unlocked ? "bg-white" : "bg-zinc-950"
                          }`}
                          style={{ width: `${badge.progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* My Reports & Threads History Section */}
          <section className="glass-surface rounded-3xl p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-sm font-extrabold tracking-tight text-zinc-950">
                  Riwayat Laporan &amp; Utas Saya
                </h2>
                <p className="text-xs text-zinc-500">
                  Seluruh laporan kendala, kritik, saran, dan kesan yang Anda kirimkan.
                </p>
              </div>
              <span className="font-mono text-xs text-zinc-500">
                {filteredMyThreads.length} utas
              </span>
            </div>

            {/* Category Filter Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {HISTORY_FILTERS.map((f) => {
                const active = categoryFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCategoryFilter(f.id)}
                    className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                      active
                        ? "bg-zinc-950 text-white"
                        : "bg-white/90 text-zinc-700 border border-zinc-200 hover:bg-white"
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Thread List */}
            <div className="space-y-2.5">
              {filteredMyThreads.length === 0 ? (
                <div className="rounded-2xl bg-white/90 border border-zinc-200 p-8 text-center space-y-2">
                  <p className="text-xs font-bold text-zinc-900">
                    Belum ada laporan di kategori ini
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Bantu komuter TransJakarta lain dengan membagikan kondisi halte atau armada terbaru.
                  </p>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="mt-1 px-3.5 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-zinc-800 transition"
                  >
                    <PenLine className="w-3.5 h-3.5" />
                    Tulis Laporan Pertama
                  </button>
                </div>
              ) : (
                filteredMyThreads.map((thread) => {
                  const isCustom = customThreadIds.includes(thread.id);
                  const hype = isThreadHype(thread);
                  const hypeScore = computeHypeScore(thread);
                  const followUpStatus =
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
                      className="rounded-2xl bg-white/95 border border-zinc-200 p-4 space-y-2.5 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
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
                          {thread.category === "incident" ? (
                            thread.status === "resolved" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-zinc-800 border border-zinc-300 text-[10px] font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                Sudah Lancar
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-950 text-white text-[10px] font-semibold">
                                <span className="relative flex h-1.5 w-1.5">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-white" />
                                </span>
                                Kendala Aktif
                              </span>
                            )
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-zinc-200 text-zinc-900 border border-zinc-400 text-[10px] font-semibold">
                              {followUpStatus}
                            </span>
                          )}
                          {hype && (
                            <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-zinc-950 text-white">
                              HYPE · {hypeScore}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono text-[10px] text-zinc-400">
                            {formatMinutesAgo(thread.minutesAgo)}
                          </span>
                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomThread(thread.id)}
                              title="Hapus laporan ini"
                              aria-label="Hapus laporan ini"
                              className="h-7 w-7 rounded-lg hover:bg-zinc-100 text-zinc-400 hover:text-zinc-950 flex items-center justify-center transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-zinc-950 leading-snug">
                          {thread.title}
                        </h3>
                        <p className="text-xs text-zinc-600 leading-relaxed mt-1">
                          {thread.content}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-600">
                          <span className="inline-flex items-center gap-1">
                            <Repeat2 className="w-3.5 h-3.5" />
                            {thread.echoCount} Echo
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ArrowBigUp className="w-3.5 h-3.5" />
                            {thread.upvotesCount}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle className="w-3.5 h-3.5" />
                            {thread.comments.length} balasan
                          </span>
                        </div>

                        <Link
                          href="/?tab=feed"
                          className="text-xs font-bold text-zinc-950 hover:underline inline-flex items-center gap-1"
                        >
                          <span>Buka di Linimasa</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>

      <CreateThreadModal
        open={modalOpen}
        corridors={corridors}
        initialCorridorCode={profile.primaryCorridor}
        onClose={() => setModalOpen(false)}
        onSubmit={handleCreateThread}
      />
    </main>
  );
}
