"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowBigUp,
  ArrowLeft,
  ArrowUpRight,
  Award,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Flame,
  Gamepad2,
  LogOut,
  MessageCircle,
  PenLine,
  Plus,
  Radio,
  Repeat2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPen,
  X,
} from "lucide-react";
import type {
  NewThreadDraft,
  NotificationPreferences,
  SocialThread,
  ThreadCategory,
  TjCorridor,
  UserProfile,
} from "@/types/tj";
import { INITIAL_THREADS, TJ_CORRIDORS, TJ_HUBS } from "@/data/mockTjData";
import {
  computeHypeScore,
  formatMinutesAgo,
  isDangerText,
  isThreadHype,
  resolveFollowUpStatus,
} from "@/lib/hypeEngine";
import {
  DEFAULT_USER_PROFILE,
  getInitials,
  loadCustomUserThreads,
  saveCustomUserThreads,
} from "@/lib/userProfileStore";
import {
  THREADS_UPDATED_EVENT,
  adminDeleteThread,
  loadMergedThreads,
  prependThreadToStore,
  saveAllThreads,
  subscribeThreadsRealtime,
} from "@/lib/threadStore";
import {
  dispatchAppNotification,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  resolveNotificationPrefs,
  showBrowserOsNotification,
} from "@/lib/notificationStore";
import { useAuth } from "@/lib/authContext";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";
import { CreateThreadModal } from "@/components/modals/CreateThreadModal";
import { PwaInstallCard } from "@/components/pwa/PwaInstallPrompt";

const HISTORY_FILTERS: Array<{ id: "all" | ThreadCategory; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "incident", label: "Kendala" },
  { id: "lost_found", label: "Lost & Found" },
  { id: "critique", label: "Kritik" },
  { id: "suggestion", label: "Saran" },
  { id: "appreciation", label: "Kesan" },
];

function UserProfileContent() {
  const router = useRouter();
  const { profile: authProfile, updateProfile, logout } = useAuth();
  const profile = authProfile ?? DEFAULT_USER_PROFILE;

  const [allThreads, setAllThreads] = useState<SocialThread[]>(INITIAL_THREADS);
  const [corridors, setCorridors] = useState<TjCorridor[]>(TJ_CORRIDORS);
  const [categoryFilter, setCategoryFilter] = useState<"all" | ThreadCategory>(
    "all"
  );
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftHandle, setDraftHandle] = useState(profile.handle);
  const [draftRole, setDraftRole] = useState(profile.roleTitle);
  const [draftCorridor, setDraftCorridor] = useState(profile.primaryCorridor);
  const [modalOpen, setModalOpen] = useState(false);
  const [addWatchCorridor, setAddWatchCorridor] = useState("1");
  const [browserPerm, setBrowserPerm] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);

  const notifPrefs = useMemo(
    () =>
      resolveNotificationPrefs(profile.notificationPrefs, profile.primaryCorridor),
    [profile.notificationPrefs, profile.primaryCorridor]
  );

  useEffect(() => {
    setBrowserPerm(getBrowserNotificationPermission());
  }, []);

  const updateNotifPrefs = (patch: Partial<NotificationPreferences>) => {
    const nextPrefs: NotificationPreferences = {
      ...notifPrefs,
      ...patch,
    };
    updateProfile({
      ...profile,
      notificationPrefs: nextPrefs,
    });
  };

  const handleToggleBrowserPush = async () => {
    if (notifPrefs.browserPushEnabled) {
      updateNotifPrefs({ browserPushEnabled: false });
      setNotifFeedback("Notifikasi popup browser dimatikan (in-app tetap aktif).");
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    if (perm === "granted") {
      updateNotifPrefs({ enabled: true, browserPushEnabled: true });
      showBrowserOsNotification(
        "Notifikasi Tije Aktif!",
        "Kamu akan langsung menerima kabar HYPE & balasan utas TransJakarta."
      );
      setNotifFeedback("Popup notifikasi browser/HP berhasil diaktifkan.");
    } else {
      setNotifFeedback(
        "Izin notifikasi browser belum diberikan. Aktifkan izin notifikasi di pengaturan browser."
      );
    }
  };

  const handleAddWatchedCorridor = () => {
    if (!addWatchCorridor) return;
    if (notifPrefs.watchedCorridors.includes(addWatchCorridor)) return;
    if (notifPrefs.watchedCorridors.length >= 25) return;
    updateNotifPrefs({
      watchedCorridors: [...notifPrefs.watchedCorridors, addWatchCorridor],
    });
  };

  const handleRemoveWatchedCorridor = (code: string) => {
    if (notifPrefs.watchedCorridors.length <= 1) return;
    updateNotifPrefs({
      watchedCorridors: notifPrefs.watchedCorridors.filter((c) => c !== code),
    });
  };

  const handleSendTestNotif = async () => {
    const code = notifPrefs.watchedCorridors[0] ?? profile.primaryCorridor ?? "1";
    const created = await dispatchAppNotification({
      targetUid: profile.uid ?? "guest-local",
      type: "hype_incident",
      corridorCode: code,
      title: `Tes Notifikasi · Koridor ${code}`,
      body: `Pengaturan notifikasi Sahabat Tije aktif untuk ${notifPrefs.watchedCorridors.length} koridor pantauan.`,
      actorName: "Tije Realtime",
      forceTestId: true,
    });
    if (created && browserPerm === "granted" && notifPrefs.browserPushEnabled) {
      showBrowserOsNotification(created.title, created.body, created.id);
    }
    setNotifFeedback(
      `Tes notifikasi untuk Koridor ${code} terkirim! Cek ikon lonceng di Beranda.`
    );
  };

  useEffect(() => {
    setDraftName(profile.name);
    setDraftHandle(profile.handle);
    setDraftRole(profile.roleTitle);
    setDraftCorridor(profile.primaryCorridor);
  }, [profile]);

  useEffect(() => {
    setAllThreads(loadMergedThreads());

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
      .catch(() => {});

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

  // Strict per-user authored threads (matched by Firebase Auth UID)
  const myThreads = useMemo(() => {
    if (!profile.uid) return [];
    return allThreads.filter(
      (t) => !t.isOfficialCrew && t.authorUid === profile.uid
    );
  }, [allThreads, profile.uid]);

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
        title: "Sahabat Tije Aktif",
        description: "Meraih 50+ total Echo & Upvote dari komuter TJ",
        unlocked: stats.totalImpact >= 50,
        progressLabel: `${stats.totalImpact}/50 interaksi`,
        progressPct: Math.min(100, (stats.totalImpact / 50) * 100),
        icon: Award,
      },
    ],
    [stats]
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedHandle = draftHandle.trim().startsWith("@")
      ? draftHandle.trim()
      : `@${draftHandle.trim() || "sahabat_tije"}`;
    const next: UserProfile = {
      ...profile,
      name: draftName.trim() || profile.name,
      handle: normalizedHandle,
      roleTitle: draftRole.trim() || profile.roleTitle,
      primaryCorridor: draftCorridor,
    };
    updateProfile(next);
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
      authorUid: profile.uid,
      authorPhotoURL: profile.photoURL,
      title: draft.title,
      content: draft.content,
      minutesAgo: 0,
      echoCount: 1,
      upvotesCount: 1,
      stillHappeningCount: draft.category === "incident" ? 1 : 0,
      clearedCount: 0,
      status: draft.category === "incident" ? "active" : undefined,
      severity:
        draft.category === "incident"
          ? draft.severity === "danger" ||
            isDangerText(`${draft.title} ${draft.content}`)
            ? "danger"
            : "normal"
          : undefined,
      lostFoundType:
        draft.category === "lost_found"
          ? draft.lostFoundType ?? "lost"
          : undefined,
      imageUrl: draft.imageUrl,
      followUpStatus:
        draft.category !== "incident" ? "Menunggu Respons" : undefined,
      comments: [],
    };
    const nextAll = prependThreadToStore(newThread);
    setAllThreads(nextAll);
    const nextCustom = [newThread, ...loadCustomUserThreads()];
    saveCustomUserThreads(nextCustom);
  };

  const handleDeleteOwnThread = (id: string) => {
    const nextAll = adminDeleteThread(allThreads, id);
    setAllThreads(nextAll);
    saveAllThreads(nextAll);
    const nextCustom = loadCustomUserThreads().filter((t) => t.id !== id);
    saveCustomUserThreads(nextCustom);
  };

  const primaryColor = corridorColorMap.get(profile.primaryCorridor) ?? {
    color: "#D62126",
    textColor: "#FFFFFF",
  };

  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-[#F3F6FB] text-slate-900 pb-12">
      {/* Official TIJE Deep Blue Header (User Portal ONLY — zero crew/admin links!) */}
      <header className="sticky top-0 z-30 bg-[#0E3C8C] text-white shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 transition shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Beranda</span>
            </Link>
            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <TjPulseLogo size={28} className="shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold tracking-tight truncate">
                  Akun Sahabat Tije
                </div>
                <div className="text-[10px] text-blue-200 truncate">
                  Profil Pribadi · Tersinkron Google &amp; Firestore
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-[#F58220] hover:bg-[#E07112] text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>Tulis Laporan</span>
            </button>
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
        {/* Per-User Google Profile Card */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              {profile.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.photoURL}
                  alt={profile.name}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-[#0E3C8C]/20 shadow-sm shrink-0"
                />
              ) : (
                <div className="w-16 h-16 rounded-2xl bg-[#0E3C8C] text-white font-mono text-lg font-extrabold flex items-center justify-center shrink-0 shadow-sm">
                  {getInitials(profile.name)}
                </div>
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg font-extrabold tracking-tight text-[#0E3C8C]">
                    {profile.name}
                  </h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF4FF] text-[#0E3C8C] font-mono text-[10px] font-bold">
                    <ShieldCheck className="w-3 h-3" />
                    SAHABAT TIJE
                  </span>
                </div>
                <div className="text-xs text-slate-500 font-mono truncate">
                  {profile.handle}
                  {profile.email ? ` · ${profile.email}` : ""}
                </div>
                <p className="text-xs text-slate-600 font-medium">
                  {profile.roleTitle}
                </p>
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F3F6FB] border border-slate-200 text-[11px] font-semibold text-slate-800">
                    <span>Koridor Utama:</span>
                    <span
                      className="font-mono text-[10px] font-bold px-1.5 py-0.2 rounded-full"
                      style={{
                        backgroundColor: primaryColor.color,
                        color: primaryColor.textColor,
                      }}
                    >
                      {profile.primaryCorridor}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {profile.joinedLabel}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setEditingProfile((v) => !v)}
              className="self-start px-3 py-1.5 rounded-xl bg-[#EEF4FF] hover:bg-[#0E3C8C] hover:text-white text-[#0E3C8C] text-xs font-bold inline-flex items-center gap-1.5 transition shrink-0"
            >
              <UserPen className="w-3.5 h-3.5" />
              <span>{editingProfile ? "Batal Edit" : "Edit Profil"}</span>
            </button>
          </div>

          {/* Inline Profile Editor */}
          {editingProfile && (
            <form
              onSubmit={handleSaveProfile}
              className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Nama Komuter
                </label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0E3C8C]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Handle
                </label>
                <input
                  type="text"
                  value={draftHandle}
                  onChange={(e) => setDraftHandle(e.target.value)}
                  className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none focus:border-[#0E3C8C]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Deskripsi Rute Harian
                </label>
                <input
                  type="text"
                  value={draftRole}
                  onChange={(e) => setDraftRole(e.target.value)}
                  className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0E3C8C]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Koridor Utama
                </label>
                <select
                  value={draftCorridor}
                  onChange={(e) => setDraftCorridor(e.target.value)}
                  className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 px-3 py-2 font-mono text-xs font-bold text-slate-900"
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
                  className="px-4 py-2 rounded-xl bg-[#0E3C8C] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#0B2E6E] transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  Simpan Perubahan
                </button>
              </div>
            </form>
          )}

          {/* 4-Column Contribution Stats Bento */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            <div className="rounded-2xl bg-[#EEF4FF] border border-[#0E3C8C]/15 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#0E3C8C]">
                Laporan Saya
              </div>
              <div className="font-mono text-2xl font-extrabold text-[#0E3C8C] mt-1">
                {stats.totalReports}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {stats.hypeCount} menembus HYPE
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFF3E8] border border-[#F58220]/20 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#C2410C]">
                Echo &amp; Upvote
              </div>
              <div className="font-mono text-2xl font-extrabold text-[#F58220] mt-1">
                {stats.totalImpact}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Total interaksi
              </div>
            </div>

            <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Sesi Live GPS
              </div>
              <div className="font-mono text-2xl font-extrabold text-slate-900 mt-1">
                {stats.liveGpsSessions}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Berbagi lokasi bus
              </div>
            </div>

            <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Verifikasi Jalur
              </div>
              <div className="font-mono text-2xl font-extrabold text-slate-900 mt-1">
                {stats.verificationsCount}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Voting kendala/lancar
              </div>
            </div>
          </div>
        </section>

        {/* Mode Game: TJ WEAVE 3D Card */}
        <section className="rounded-3xl bg-gradient-to-r from-[#0E3C8C] to-[#1954B8] text-white p-5 shadow-md flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#F58220] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-extrabold tracking-tight">
                  Mode Game: TJ WEAVE 3D
                </h2>
                <span className="font-mono text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-[#FACC15] text-slate-950">
                  3D DIE-CAST · 5 LAJUR
                </span>
              </div>
              <p className="text-xs text-blue-100 mt-0.5">
                Kemudikan Bus TransJakarta 3D di 5 lajur Jakarta, kejar Near-Miss Combo &amp; Boost menuju Gerbang Halte Kota!
              </p>
            </div>
          </div>
          <Link
            href="/game"
            className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-[#EAB308] text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition shrink-0"
          >
            <Gamepad2 className="w-4 h-4" />
            <span>Main Sekarang</span>
          </Link>
        </section>

        {/* PWA Install Card */}
        <PwaInstallCard />

        {/* Notification Preferences & Watched Corridors */}
        <section
          id="notifikasi"
          className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-[#EEF4FF] text-[#0E3C8C] flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold tracking-tight text-[#0E3C8C]">
                  Notifikasi &amp; Koridor Pantauan
                </h2>
                <p className="text-xs text-slate-500">
                  Pilih koridor &amp; jenis kabar real-time yang ingin kamu terima (anti-spam).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSendTestNotif()}
              className="px-3 py-1.5 rounded-full bg-[#EEF4FF] hover:bg-[#0E3C8C] hover:text-white text-[#0E3C8C] text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Kirim Tes Notif</span>
            </button>
          </div>

          {notifFeedback && (
            <div className="rounded-xl bg-[#EEF4FF] border border-[#0E3C8C]/20 px-3 py-2 text-xs font-semibold text-[#0E3C8C] flex items-center justify-between gap-2">
              <span>{notifFeedback}</span>
              <button
                type="button"
                onClick={() => setNotifFeedback(null)}
                aria-label="Tutup pesan"
                className="text-slate-400 hover:text-[#0E3C8C]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Category Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#F58220]" />
                  Popup Notifikasi Browser / HP
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {browserPerm === "granted"
                    ? "Izin browser aktif"
                    : browserPerm === "denied"
                      ? "Izin diblokir di browser"
                      : "Aktifkan popup OS real-time"}
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.browserPushEnabled && browserPerm === "granted"}
                onChange={() => void handleToggleBrowserPush()}
                className="h-4 w-4 accent-[#0E3C8C] cursor-pointer shrink-0"
              />
            </label>

            <label className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-extrabold text-slate-900">
                  Kendala HYPE &amp; Jalur Lancar
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Kabar macet/mogok di koridor pantauan.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.hypeAlerts}
                onChange={(e) =>
                  updateNotifPrefs({ hypeAlerts: e.target.checked })
                }
                className="h-4 w-4 accent-[#0E3C8C] cursor-pointer shrink-0"
              />
            </label>

            <label className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-extrabold text-slate-900">
                  Echo &amp; Balasan Utas Saya
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Saat penumpang lain mengonfirmasi/membalas.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.threadInteractions}
                onChange={(e) =>
                  updateNotifPrefs({ threadInteractions: e.target.checked })
                }
                className="h-4 w-4 accent-[#0E3C8C] cursor-pointer shrink-0"
              />
            </label>

            <label className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3 flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-extrabold text-slate-900">
                  Info Petugas &amp; Command Center
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Status BBM/EV/trouble &amp; balasan resmi admin.
                </p>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.crewAndAdminUpdates}
                onChange={(e) =>
                  updateNotifPrefs({ crewAndAdminUpdates: e.target.checked })
                }
                className="h-4 w-4 accent-[#0E3C8C] cursor-pointer shrink-0"
              />
            </label>
          </div>

          {/* Watched Corridors Picker */}
          <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0E3C8C]">
                Koridor Pantauan ({notifPrefs.watchedCorridors.length})
              </span>
              <span className="text-[10px] text-slate-400">
                Tersimpan otomatis ke akun Google Anda
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {notifPrefs.watchedCorridors.map((code) => {
                const palette = corridorColorMap.get(code);
                return (
                  <span
                    key={code}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full font-mono text-[11px] font-extrabold shadow-xs"
                    style={{
                      backgroundColor: palette?.color ?? "#0E3C8C",
                      color: palette?.textColor ?? "#FFFFFF",
                    }}
                  >
                    <span>K{code}</span>
                    {notifPrefs.watchedCorridors.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveWatchedCorridor(code)}
                        aria-label={`Hapus pantauan Koridor ${code}`}
                        className="w-4 h-4 rounded-full bg-black/20 hover:bg-black/35 flex items-center justify-center"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <select
                value={addWatchCorridor}
                onChange={(e) => setAddWatchCorridor(e.target.value)}
                aria-label="Pilih koridor untuk dipantau"
                className="flex-1 rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0E3C8C]"
              >
                {corridors.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name} ({c.serviceType})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddWatchedCorridor}
                className="px-3 py-2 rounded-xl bg-[#0E3C8C] hover:bg-[#0B2E6E] text-white text-xs font-bold inline-flex items-center gap-1 transition shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Pantau</span>
              </button>
            </div>
          </div>
        </section>

        {/* Contributor Badges */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-[#0E3C8C]">
                Lencana Kontributor Sahabat Tije
              </h2>
              <p className="text-xs text-slate-500">
                Terbuka otomatis dari laporan, sesi Live GPS, dan verifikasi jalur Anda.
              </p>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-full bg-[#0E3C8C] text-white shrink-0">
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
                      ? "bg-[#0E3C8C] text-white border-[#0E3C8C]"
                      : "bg-[#F8FAFC] text-slate-900 border-slate-200"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        badge.unlocked
                          ? "bg-[#F58220] text-white"
                          : "bg-white text-[#0E3C8C] border border-slate-200"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-xs font-extrabold">{badge.title}</h3>
                        {badge.unlocked && (
                          <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/15 text-white">
                            TERBUKA
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[11px] mt-0.5 leading-snug ${
                          badge.unlocked ? "text-blue-100" : "text-slate-500"
                        }`}
                      >
                        {badge.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span
                        className={
                          badge.unlocked ? "text-blue-200" : "text-slate-500"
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
                        badge.unlocked ? "bg-white/20" : "bg-slate-200"
                      }`}
                    >
                      <div
                        className={`h-full rounded-full ${
                          badge.unlocked ? "bg-[#F58220]" : "bg-[#0E3C8C]"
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

        {/* Per-User Authored Reports History */}
        <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold tracking-tight text-[#0E3C8C]">
                Riwayat Laporan &amp; Utas Saya
              </h2>
              <p className="text-xs text-slate-500">
                Hanya menampilkan laporan yang dikirim oleh akun Google Anda ({profile.email}).
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500">
              {filteredMyThreads.length} utas
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {HISTORY_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategoryFilter(f.id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition ${
                  categoryFilter === f.id
                    ? "bg-[#0E3C8C] text-white"
                    : "bg-[#F3F6FB] text-slate-600 hover:bg-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {filteredMyThreads.length === 0 ? (
              <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-8 text-center space-y-2">
                <p className="text-xs font-bold text-slate-900">
                  Belum ada laporan dari akun Anda di kategori ini
                </p>
                <p className="text-[11px] text-slate-500">
                  Kirim kabar halte atau armada untuk membantu sesama Sahabat Tije.
                </p>
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="mt-1 px-4 py-2 rounded-xl bg-[#F58220] hover:bg-[#E07112] text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  Tulis Laporan Pertama
                </button>
              </div>
            ) : (
              filteredMyThreads.map((thread) => {
                const hype = isThreadHype(thread);
                const hypeScore = computeHypeScore(thread);
                const followUpStatus =
                  thread.category !== "incident"
                    ? resolveFollowUpStatus(thread)
                    : null;
                const cColor = corridorColorMap.get(thread.corridorCode) ?? {
                  color: "#0E3C8C",
                  textColor: "#FFFFFF",
                };

                return (
                  <article
                    key={thread.id}
                    className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-black/10"
                          style={{
                            backgroundColor: cColor.color,
                            color: cColor.textColor,
                          }}
                        >
                          K{thread.corridorCode}
                        </span>
                        {thread.stopName && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white text-slate-800 border border-slate-200">
                            {thread.stopName}
                          </span>
                        )}
                        {thread.busCode && (
                          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#EEF4FF] text-[#0E3C8C]">
                            {thread.busCode}
                          </span>
                        )}
                        {thread.category === "incident" ? (
                          thread.status === "resolved" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              Sudah Lancar
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[#F58220] text-white text-[10px] font-bold">
                              Kendala Aktif
                            </span>
                          )
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-[#EEF4FF] text-[#0E3C8C] text-[10px] font-bold">
                            {followUpStatus}
                          </span>
                        )}
                        {hype && (
                          <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#0E3C8C] text-white">
                            HYPE · {hypeScore}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="font-mono text-[10px] text-slate-400">
                          {formatMinutesAgo(thread.minutesAgo)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteOwnThread(thread.id)}
                          title="Hapus laporan ini"
                          aria-label="Hapus laporan ini"
                          className="h-7 w-7 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                        {thread.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed mt-1">
                        {thread.content}
                      </p>
                      {thread.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={thread.imageUrl}
                          alt={thread.title}
                          loading="lazy"
                          className="mt-2.5 w-full max-h-52 rounded-2xl object-cover border border-slate-200"
                        />
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-3 font-mono text-[11px] text-slate-500">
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
                        className="text-xs font-extrabold text-[#0E3C8C] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Buka di Sahabat Tije</span>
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

export default function UserProfilePage() {
  return (
    <RoleGuard allowedRoles={["user"]}>
      <UserProfileContent />
    </RoleGuard>
  );
}
