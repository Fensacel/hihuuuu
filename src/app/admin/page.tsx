"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CheckCircle2,
  LogOut,
  MessageSquare,
  Radio,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type {
  BusCrewBroadcast,
  FollowUpStatus,
  SocialThread,
  ThreadCategory,
  TjCorridor,
  UserProfile,
  UserRole,
} from "@/types/tj";
import { INITIAL_THREADS, TJ_CORRIDORS } from "@/data/mockTjData";
import {
  computeHypeScore,
  formatMinutesAgo,
  isThreadDanger,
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
  adminSetIncidentSeverity,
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
import { dispatchAppNotification } from "@/lib/notificationStore";
import {
  adminUpdateUserRoleInFirestore,
  getInitials,
  subscribeAllProfilesRealtime,
} from "@/lib/userProfileStore";
import { useAuth } from "@/lib/authContext";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";

type AdminSectionTab = "moderation" | "users";
type LifecycleView = "active" | "completed" | "archived" | "all";

const FOLLOW_UP_STEPS: FollowUpStatus[] = [
  "Menunggu Respons",
  "Ramai Didukung",
  "Ditindaklanjuti",
  "Selesai",
];

const CATEGORY_FILTERS: Array<{ id: "all" | ThreadCategory; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "incident", label: "Kendala" },
  { id: "lost_found", label: "Lost & Found" },
  { id: "critique", label: "Kritik" },
  { id: "suggestion", label: "Saran" },
  { id: "appreciation", label: "Kesan" },
];

function AdminDashboardContent() {
  const router = useRouter();
  const { profile, logout } = useAuth();

  const [sectionTab, setSectionTab] = useState<AdminSectionTab>("moderation");
  const [threads, setThreads] = useState<SocialThread[]>(INITIAL_THREADS);
  const [corridors, setCorridors] = useState<TjCorridor[]>(TJ_CORRIDORS);
  const [crewBroadcasts, setCrewBroadcasts] = useState<
    Record<string, BusCrewBroadcast>
  >({});
  const [registeredUsers, setRegisteredUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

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
      .catch(() => {});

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

  useEffect(() => {
    if (sectionTab !== "users") return;
    setLoadingUsers(true);
    const unsub = subscribeAllProfilesRealtime(
      (list) => {
        setRegisteredUsers(list);
        setLoadingUsers(false);
      },
      () => setLoadingUsers(false)
    );
    return () => unsub();
  }, [sectionTab]);

  const commitThreads = (next: SocialThread[], feedback?: string) => {
    setThreads(next);
    saveAllThreads(next);
    if (feedback) setToast(feedback);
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

  const handleToggleDangerIncident = (thread: SocialThread) => {
    const nextDanger = !isThreadDanger(thread);
    const next = adminSetIncidentSeverity(
      threads,
      thread.id,
      nextDanger ? "danger" : "normal"
    );
    if (nextDanger) {
      void dispatchAppNotification({
        targetUid: "ALL",
        type: "danger_alert",
        corridorCode: thread.corridorCode,
        title: `DANGER · Demo / Kerusuhan di Koridor ${thread.corridorCode}${thread.stopName ? ` (${thread.stopName})` : ""}`,
        body: `Command Center mengaktifkan peringatan DANGER untuk "${thread.title}". Harap hindari area ini.`,
        threadId: thread.id,
        hubId: thread.hubId,
        coordinate: thread.coordinate,
        actorName: "Command Center Tije",
      });
    }
    commitThreads(
      next,
      nextDanger
        ? `Status DANGER (Demo/Kerusuhan) diaktifkan di Peta 3D & Notifikasi untuk K${thread.corridorCode}.`
        : `Status DANGER pada K${thread.corridorCode} dinonaktifkan.`
    );
  };

  const handleToggleResolveIncident = (thread: SocialThread) => {
    const nextResolved = thread.status !== "resolved";
    const next = adminSetIncidentResolved(threads, thread.id, nextResolved);
    if (nextResolved) {
      void dispatchAppNotification({
        targetUid: "ALL",
        type: "incident_resolved",
        corridorCode: thread.corridorCode,
        title: `Resmi Lancar · Koridor ${thread.corridorCode}`,
        body: `Command Center TransJakarta menandai kendala "${thread.title}" telah selesai ditangani.`,
        threadId: thread.id,
        hubId: thread.hubId,
        coordinate: thread.coordinate,
        actorName: "Command Center Tije",
      });
    }
    commitThreads(
      next,
      nextResolved
        ? `Insiden K${thread.corridorCode} ditandai Sudah Lancar (Resmi) & notifikasi dikirim.`
        : `Insiden K${thread.corridorCode} dibuka kembali sebagai Kendala Aktif.`
    );
  };

  const handleChangeFollowUp = (threadId: string, status: FollowUpStatus) => {
    const target = threads.find((t) => t.id === threadId);
    const next = adminSetFollowUpStatus(threads, threadId, status);
    if (target?.authorUid) {
      void dispatchAppNotification({
        targetUid: target.authorUid,
        type: "admin_followup",
        corridorCode: target.corridorCode,
        title: `Laporanmu di K${target.corridorCode}: ${status}`,
        body: `Command Center TransJakarta memperbarui status utas "${target.title}" menjadi "${status}".`,
        threadId: target.id,
        actorName: "Command Center Tije",
      });
    }
    commitThreads(next, `Status tindak lanjut diperbarui ke "${status}".`);
  };

  const handleToggleArchive = (thread: SocialThread) => {
    const nextArchived = !thread.archived;
    const next = adminSetArchived(threads, thread.id, nextArchived);
    commitThreads(
      next,
      nextArchived ? "Utas dipindahkan ke Arsip." : "Utas dipulihkan dari Arsip."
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
    const target = threads.find((t) => t.id === threadId);
    const next = adminAddModeratorReply(
      threads,
      threadId,
      text,
      profile?.name ? `${profile.name} (Moderator)` : "Moderator Operasional TJ"
    );
    if (target?.authorUid) {
      void dispatchAppNotification({
        targetUid: target.authorUid,
        type: "admin_followup",
        corridorCode: target.corridorCode,
        title: `Balasan Resmi Command Center · K${target.corridorCode}`,
        body: text,
        threadId: target.id,
        actorName: "Command Center Tije",
      });
    }
    setReplyDrafts((prev) => ({ ...prev, [threadId]: "" }));
    commitThreads(next, "Balasan resmi Moderator berhasil dikirim + notifikasi ke pelapor.");
  };

  const handleResumeCrewBus = (busId: string, busCode: string) => {
    const nextMap = clearBusCrewBroadcast(busId);
    setCrewBroadcasts({ ...nextMap });
    setToast(`Armada ${busCode} dikembalikan ke Beroperasi Normal.`);
  };

  const handleChangeAccountRole = async (
    targetUid: string,
    nextRole: UserRole
  ) => {
    const ok = await adminUpdateUserRoleInFirestore(targetUid, nextRole);
    if (ok) {
      setRegisteredUsers((prev) =>
        prev.map((u) => (u.uid === targetUid ? { ...u, role: nextRole } : u))
      );
      setToast(`Role akun berhasil diperbarui menjadi "${nextRole}".`);
    }
  };

  return (
    <main className="h-[100dvh] w-full overflow-y-auto bg-[#F3F6FB] text-slate-900 pb-12">
      {/* Strictly Isolated TIJE Admin Header (ZERO links to /user or /crew!) */}
      <header className="sticky top-0 z-30 bg-[#0B2A66] text-white shadow-md">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TjPulseLogo size={34} className="shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold italic tracking-tight">
                  tije Command Center
                </span>
                <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#F58220] text-white">
                  PORTAL ADMIN
                </span>
              </div>
              <div className="text-[10px] text-blue-200 truncate">
                Moderasi Utas · Arsip Selesai · Manajemen Akun &amp; Role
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
                  {getInitials(profile?.name || "AD")}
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

      <div className="max-w-4xl mx-auto px-4 pt-4 space-y-4">
        {toast && (
          <div className="rounded-2xl bg-[#0E3C8C] text-white px-4 py-3 flex items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#F58220] shrink-0" />
              <p className="text-xs font-bold">{toast}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Tutup notifikasi"
              className="h-7 w-7 rounded-lg hover:bg-white/15 flex items-center justify-center text-blue-200 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 4-Column Command Center KPI Bento */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div
            className={`rounded-2xl p-3.5 border shadow-xs ${
              kpis.activeIncidents > 0
                ? "bg-[#F58220] text-white border-[#F58220]"
                : "bg-white text-slate-900 border-slate-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  kpis.activeIncidents > 0 ? "text-orange-50" : "text-slate-500"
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
                kpis.activeIncidents > 0 ? "text-orange-50" : "text-slate-500"
              }`}
            >
              Pin aktif di Peta 3D
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
            <div className="flex items-center justify-between text-[#0E3C8C]">
              <span className="text-[10px] font-bold uppercase tracking-wider">
                Antrean Aspirasi
              </span>
              <MessageSquare className="w-3.5 h-3.5" />
            </div>
            <div className="font-mono text-2xl font-extrabold text-[#0E3C8C] mt-1">
              {kpis.pendingFeedback}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Kritik / Saran / Kesan
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
            <div className="flex items-center justify-between text-[#0E3C8C]">
              <span className="text-[10px] font-bold uppercase tracking-wider">
                Armada Khusus
              </span>
              <Radio className="w-3.5 h-3.5" />
            </div>
            <div className="font-mono text-2xl font-extrabold text-slate-900 mt-1">
              {kpis.activeCrewHolds}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              BBM / EV / Break / Trouble
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[10px] font-bold uppercase tracking-wider">
                Selesai &amp; Arsip
              </span>
              <Archive className="w-3.5 h-3.5" />
            </div>
            <div className="font-mono text-2xl font-extrabold text-slate-900 mt-1">
              {kpis.completedOrArchived}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Teratasi / Diarsipkan
            </div>
          </div>
        </section>

        {/* Admin Primary Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => setSectionTab("moderation")}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
              sectionTab === "moderation"
                ? "bg-[#0E3C8C] text-white shadow-xs"
                : "text-slate-600 hover:bg-[#F3F6FB]"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Moderasi Utas &amp; Arsip</span>
          </button>
          <button
            type="button"
            onClick={() => setSectionTab("users")}
            className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition ${
              sectionTab === "users"
                ? "bg-[#0E3C8C] text-white shadow-xs"
                : "text-slate-600 hover:bg-[#F3F6FB]"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Manajemen Akun &amp; Role</span>
          </button>
        </div>

        {sectionTab === "users" ? (
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-[#0E3C8C]">
                Manajemen Akun Google &amp; Hak Akses (RBAC)
              </h2>
              <p className="text-xs text-slate-500">
                Ubah role akun secara langsung di Cloud Firestore (`user` hanya akses Penumpang, `crew` hanya akses Petugas, `admin` hanya akses Command Center).
              </p>
            </div>

            {loadingUsers ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Memuat daftar akun dari Firestore...
              </p>
            ) : registeredUsers.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Belum ada akun Google lain yang terdaftar.
              </p>
            ) : (
              <div className="space-y-2.5">
                {registeredUsers.map((u) => (
                  <div
                    key={u.uid}
                    className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {u.photoURL ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={u.photoURL}
                          alt={u.name}
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[#0E3C8C] text-white font-mono text-xs font-extrabold flex items-center justify-center shrink-0">
                          {getInitials(u.name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 truncate">
                          {u.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">
                          {u.email || u.handle}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {(["user", "crew", "admin"] as UserRole[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() =>
                            u.uid && handleChangeAccountRole(u.uid, r)
                          }
                          className={`px-2.5 py-1.5 rounded-xl font-mono text-[11px] font-bold uppercase transition ${
                            u.role === r
                              ? "bg-[#0E3C8C] text-white"
                              : "bg-white border border-slate-200 text-slate-600 hover:border-[#0E3C8C]"
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Moderation Queue Card */}
            <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-base font-extrabold tracking-tight text-[#0E3C8C]">
                    Moderasi Utas &amp; Penanganan Laporan
                  </h1>
                  <p className="text-xs text-slate-500">
                    Selesaikan kendala resmi, ubah status tindak lanjut, balas Moderator, atau arsipkan utas.
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#0E3C8C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari koridor, halte, bus..."
                    className="w-full rounded-xl bg-[#F3F6FB] border border-slate-200 pl-8 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0E3C8C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-2xl bg-[#EEF4FF]">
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
                        ? "bg-[#0E3C8C] text-white shadow-xs"
                        : "text-[#0E3C8C] hover:bg-white/70"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {CATEGORY_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCategoryFilter(f.id)}
                      className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-bold transition ${
                        categoryFilter === f.id
                          ? "bg-[#0E3C8C] text-white"
                          : "bg-[#F3F6FB] text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[11px] text-slate-500">
                  {visibleThreads.length} utas ditampilkan
                </span>
              </div>

              <div className="space-y-3">
                {visibleThreads.length === 0 ? (
                  <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-8 text-center">
                    <p className="text-xs font-bold text-slate-900">
                      Tidak ada utas di tampilan ini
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
                      color: "#0E3C8C",
                      textColor: "#FFFFFF",
                    };

                    return (
                      <article
                        key={thread.id}
                        className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-4 space-y-3"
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
                            {hype && (
                              <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#F58220] text-white">
                                HYPE · {score}
                              </span>
                            )}
                            {thread.archived && (
                              <span className="font-mono text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                                DIARSIPKAN
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(thread)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#0E3C8C] text-[#0E3C8C] text-[11px] font-bold inline-flex items-center gap-1 transition"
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
                              title="Hapus utas"
                              aria-label="Hapus utas"
                              className="h-7 w-7 rounded-lg bg-white border border-slate-200 hover:bg-red-600 hover:text-white hover:border-red-600 text-slate-500 flex items-center justify-center transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900">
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
                          <h3 className="text-sm font-extrabold text-slate-900 mt-1">
                            {thread.title}
                          </h3>
                          <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                            {thread.content}
                          </p>
                          {thread.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thread.imageUrl}
                              alt={thread.title}
                              loading="lazy"
                              className="mt-2.5 w-full max-w-md max-h-56 rounded-2xl object-cover border border-slate-200"
                            />
                          )}
                        </div>

                        {thread.category === "incident" ? (
                          <div className="rounded-xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="text-xs space-y-0.5">
                              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                {thread.status === "resolved" ? (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1BAC47]" />
                                    <span>
                                      Sudah Lancar{" "}
                                      {thread.resolvedByAdmin
                                        ? "(Diverifikasi Admin)"
                                        : "(Voting Penumpang)"}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="w-2 h-2 rounded-full bg-[#F58220] animate-ping" />
                                    <span>Kendala Aktif (Pin Peta 3D Menyala)</span>
                                  </>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500">
                                Masih Terjadi ({thread.stillHappeningCount}) · Sudah Lancar ({thread.clearedCount})
                              </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                              {thread.status !== "resolved" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleDangerIncident(thread)
                                  }
                                  className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition shrink-0 ${
                                    isThreadDanger(thread)
                                      ? "bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                                      : "bg-[#FEF2F2] border border-red-200 text-[#B91C1C] hover:bg-red-100"
                                  }`}
                                >
                                  <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] fill-[#FACC15]" />
                                  <span>
                                    {isThreadDanger(thread)
                                      ? "DANGER Aktif"
                                      : "Tandai DANGER"}
                                  </span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleToggleResolveIncident(thread)}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shrink-0 ${
                                  thread.status === "resolved"
                                    ? "bg-[#F3F6FB] border border-slate-200 text-slate-800 hover:bg-slate-200"
                                    : "bg-[#1BAC47] text-white hover:bg-[#158F3B]"
                                }`}
                              >
                                {thread.status === "resolved" ? (
                                  <>
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Buka Kembali</span>
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Tandai Sudah Lancar (Resmi)</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-slate-500">
                                Progres Tindak Lanjut
                              </span>
                              <span className="font-mono font-bold text-[#0E3C8C]">
                                {followUp}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                              {FOLLOW_UP_STEPS.map((step) => (
                                <button
                                  key={step}
                                  type="button"
                                  onClick={() =>
                                    handleChangeFollowUp(thread.id, step)
                                  }
                                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition ${
                                    followUp === step
                                      ? "bg-[#0E3C8C] text-white border-[#0E3C8C]"
                                      : "bg-[#F8FAFC] text-slate-600 border-slate-200 hover:border-[#0E3C8C]"
                                  }`}
                                >
                                  {step}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <form
                          onSubmit={(e) =>
                            handleSendModeratorReply(e, thread.id)
                          }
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
                            placeholder="Tulis tanggapan resmi berlabel Moderator Tije..."
                            className="flex-1 rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-[#0E3C8C]"
                          />
                          <button
                            type="submit"
                            disabled={!(replyDrafts[thread.id] ?? "").trim()}
                            className="px-3.5 py-2 rounded-xl bg-[#0E3C8C] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 hover:bg-[#0B2E6E] transition shrink-0"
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

            {/* Crew Broadcasts Oversight Strip */}
            {activeCrewList.length > 0 && (
              <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
                <div>
                  <h2 className="text-sm font-extrabold text-[#0E3C8C]">
                    Pantauan Status Armada Petugas
                  </h2>
                  <p className="text-xs text-slate-500">
                    Kembalikan armada ke layanan normal bila petugas lupa menonaktifkan status khusus.
                  </p>
                </div>

                <div className="space-y-2">
                  {activeCrewList.map((item) => (
                    <div
                      key={item.busId}
                      className="rounded-2xl bg-[#F8FAFC] border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap"
                    >
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-mono font-bold px-2 py-0.5 rounded-full bg-[#0E3C8C] text-white">
                          K{item.corridorCode} · {item.busCode}
                        </span>
                        <span className="font-bold text-slate-900">
                          {OPERATIONAL_STATUS_META[item.status].label}
                        </span>
                        <span className="text-slate-500">
                          ({item.crewRole} · {item.crewName})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleResumeCrewBus(item.busId, item.busCode)
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#0E3C8C] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#0B2E6E] transition"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Kembali Beroperasi</span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default function AdminDashboardPage() {
  return (
    <RoleGuard allowedRoles={["admin"]}>
      <AdminDashboardContent />
    </RoleGuard>
  );
}
