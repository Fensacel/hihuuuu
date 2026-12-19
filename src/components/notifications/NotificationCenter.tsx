"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  MessageCircle,
  PackageSearch,
  Radio,
  Repeat2,
  Settings,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AppNotification,
  HubId,
  LngLat,
  NotificationPreferences,
  NotificationType,
  TjCorridor,
  UserProfile,
} from "@/types/tj";
import {
  dispatchAppNotification,
  formatNotificationAge,
  getBrowserNotificationPermission,
  isNotificationReadByUser,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  matchesUserNotificationPrefs,
  requestBrowserNotificationPermission,
  resolveNotificationPrefs,
  showBrowserOsNotification,
  subscribeNotificationsRealtime,
} from "@/lib/notificationStore";

interface NotificationCenterProps {
  profile: UserProfile;
  corridors: TjCorridor[];
  onUpdateProfile: (profile: UserProfile) => void;
  onOpenIncidentMap: (coord: LngLat, corridorCode: string) => void;
  onOpenDetour: (corridorCode: string, hubId?: HubId, coord?: LngLat) => void;
  onOpenFeed: () => void;
  onSelectCorridor: (corridorCode: string) => void;
}

function getNotifMeta(type: NotificationType) {
  switch (type) {
    case "danger_alert":
      return {
        label: "DANGER · DARURAT",
        badgeBg: "bg-[#DC2626] text-white",
        icon: AlertTriangle,
        iconBg: "bg-[#FEF2F2] text-[#DC2626]",
      };
    case "lost_found_alert":
      return {
        label: "Lost & Found",
        badgeBg: "bg-[#F58220] text-white",
        icon: PackageSearch,
        iconBg: "bg-[#FFF7ED] text-[#C2410C]",
      };
    case "hype_incident":
      return {
        label: "Kendala HYPE",
        badgeBg: "bg-[#F58220] text-white",
        icon: AlertTriangle,
        iconBg: "bg-[#FFF3E6] text-[#F58220]",
      };
    case "crew_alert":
      return {
        label: "Info Petugas",
        badgeBg: "bg-[#0E3C8C] text-white",
        icon: Radio,
        iconBg: "bg-[#EEF4FF] text-[#0E3C8C]",
      };
    case "admin_followup":
      return {
        label: "Command Center",
        badgeBg: "bg-[#0E3C8C] text-white",
        icon: ShieldCheck,
        iconBg: "bg-[#EEF4FF] text-[#0E3C8C]",
      };
    case "thread_echo":
      return {
        label: "Echo Utas",
        badgeBg: "bg-[#EEF4FF] text-[#0E3C8C]",
        icon: Repeat2,
        iconBg: "bg-[#EEF4FF] text-[#0E3C8C]",
      };
    case "thread_reply":
      return {
        label: "Balasan Baru",
        badgeBg: "bg-[#EEF4FF] text-[#0E3C8C]",
        icon: MessageCircle,
        iconBg: "bg-[#EEF4FF] text-[#0E3C8C]",
      };
    case "incident_resolved":
      return {
        label: "Sudah Lancar",
        badgeBg: "bg-[#1BAC47] text-white",
        icon: CheckCircle2,
        iconBg: "bg-[#E9F9EE] text-[#1BAC47]",
      };
  }
}

export function NotificationCenter({
  profile,
  corridors,
  onUpdateProfile,
  onOpenIncidentMap,
  onOpenDetour,
  onOpenFeed,
  onSelectCorridor,
}: NotificationCenterProps) {
  const uid = profile.uid ?? "guest-local";
  const prefs: NotificationPreferences = useMemo(
    () => resolveNotificationPrefs(profile.notificationPrefs, profile.primaryCorridor),
    [profile.notificationPrefs, profile.primaryCorridor]
  );

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "alerts" | "mine">("all");
  const [rawNotifications, setRawNotifications] = useState<AppNotification[]>([]);
  const [browserPerm, setBrowserPerm] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [toastNotif, setToastNotif] = useState<AppNotification | null>(null);
  const [mounted, setMounted] = useState(false);

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
    setBrowserPerm(getBrowserNotificationPermission());
  }, []);

  // Close popover on outside click (handles portal drawer + trigger button)
  useEffect(() => {
    if (!open) return;
    const onDown = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Real-time Firestore + localStorage notification stream
  useEffect(() => {
    const unsub = subscribeNotificationsRealtime(uid, (items) => {
      setRawNotifications(items);
    });
    return () => unsub();
  }, [uid]);

  const relevantNotifications = useMemo(() => {
    return rawNotifications.filter((n) =>
      matchesUserNotificationPrefs(n, uid, prefs)
    );
  }, [rawNotifications, uid, prefs]);

  // Detect brand-new incoming notifications -> show Live Toast + Browser OS Notification!
  useEffect(() => {
    if (!initializedRef.current) {
      if (relevantNotifications.length > 0) {
        for (const n of relevantNotifications) seenIdsRef.current.add(n.id);
        initializedRef.current = true;
      }
      return;
    }

    const newlyArrived = relevantNotifications.filter(
      (n) => !seenIdsRef.current.has(n.id) && !isNotificationReadByUser(n, uid)
    );

    if (newlyArrived.length > 0) {
      for (const n of newlyArrived) seenIdsRef.current.add(n.id);
      const latest = newlyArrived[0];
      setToastNotif(latest);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => setToastNotif(null), 6500);

      if (prefs.browserPushEnabled && browserPerm === "granted") {
        showBrowserOsNotification(latest.title, latest.body, latest.id);
      }
    }
  }, [relevantNotifications, uid, prefs.browserPushEnabled, browserPerm]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const unreadCount = useMemo(
    () =>
      relevantNotifications.filter((n) => !isNotificationReadByUser(n, uid))
        .length,
    [relevantNotifications, uid]
  );

  const visibleNotifications = useMemo(() => {
    if (filter === "alerts") {
      return relevantNotifications.filter(
        (n) =>
          n.type === "danger_alert" ||
          n.type === "lost_found_alert" ||
          n.type === "hype_incident" ||
          n.type === "crew_alert" ||
          n.type === "incident_resolved"
      );
    }
    if (filter === "mine") {
      return relevantNotifications.filter(
        (n) =>
          n.targetUid === uid ||
          n.type === "thread_echo" ||
          n.type === "thread_reply" ||
          n.type === "admin_followup"
      );
    }
    return relevantNotifications;
  }, [relevantNotifications, filter, uid]);

  const corridorColorMap = useMemo(() => {
    const map = new Map<string, { color: string; textColor: string }>();
    for (const c of corridors) {
      map.set(c.code, { color: c.color, textColor: c.textColor });
    }
    return map;
  }, [corridors]);

  const handleEnableBrowserPush = async () => {
    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    if (perm === "granted") {
      onUpdateProfile({
        ...profile,
        notificationPrefs: {
          ...prefs,
          enabled: true,
          browserPushEnabled: true,
        },
      });
      showBrowserOsNotification(
        "Notifikasi Tije Aktif!",
        `Kamu akan menerima kabar HYPE & armada untuk Koridor ${prefs.watchedCorridors.slice(0, 4).join(", ")}.`,
        "tije-welcome-notif"
      );
    }
  };

  const handleSendTestNotification = async () => {
    const code = prefs.watchedCorridors[0] ?? profile.primaryCorridor ?? "1";
    const created = await dispatchAppNotification({
      targetUid: uid,
      type: "hype_incident",
      corridorCode: code,
      title: `Tes Notifikasi · Koridor ${code} Terpantau`,
      body: `Sistem notifikasi real-time Tije aktif! Kamu akan langsung dikabari jika Koridor ${code} mengalami kendala HYPE atau utasmu ditanggapi.`,
      actorName: "Tije Realtime",
      forceTestId: true,
    });
    if (created && browserPerm === "granted") {
      showBrowserOsNotification(created.title, created.body, created.id);
    }
  };

  const handleClickNotification = (notif: AppNotification) => {
    void markNotificationAsRead(notif.id, uid);
    setOpen(false);
    setToastNotif(null);

    if (
      (notif.type === "danger_alert" || notif.type === "hype_incident") &&
      notif.coordinate
    ) {
      onOpenIncidentMap(notif.coordinate, notif.corridorCode);
      return;
    }
    if (notif.type === "crew_alert") {
      onSelectCorridor(notif.corridorCode);
      return;
    }
    onOpenFeed();
  };

  return (
    <>
      {/* Bell Button in Official TIJE Header */}
      <div className="relative">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
          title="Notifikasi Tije"
          className={`relative h-9 w-9 rounded-full flex items-center justify-center border transition ${
            open
              ? "bg-[#0E3C8C] text-white border-[#0E3C8C]"
              : "bg-[#F3F6FB] hover:bg-[#EEF4FF] text-[#0E3C8C] border-slate-200"
          }`}
        >
          {unreadCount > 0 ? (
            <BellRing className="w-4 h-4" />
          ) : (
            <Bell className="w-4 h-4" />
          )}
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F58220] text-white font-mono text-[10px] font-extrabold flex items-center justify-center border-2 border-white shadow-xs">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* Portal-mounted Notification Drawer (escapes header backdrop-blur stacking context) */}
      {mounted &&
        open &&
        createPortal(
          <>
            {/* Subtle click-away backdrop */}
            <div
              onClick={() => setOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 z-[55] bg-[#0B224B]/20 backdrop-blur-[1px]"
            />
            <div
              ref={popoverRef}
              className="fixed top-[74px] left-3 right-3 md:left-5 md:right-auto md:w-[440px] max-h-[76vh] z-[60] rounded-3xl bg-white border border-slate-200 shadow-[0_20px_54px_rgba(14,60,140,0.28)] flex flex-col overflow-hidden"
            >
            {/* Drawer Header */}
            <div className="bg-[#0E3C8C] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing className="w-4 h-4 text-[#F58220] shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-xs font-extrabold tracking-tight">
                    Notifikasi Tije
                  </h3>
                  <p className="text-[10px] text-blue-200 truncate">
                    Pantau Koridor:{" "}
                    {prefs.watchedCorridors.slice(0, 5).join(", ")}
                    {prefs.watchedCorridors.length > 5
                      ? ` +${prefs.watchedCorridors.length - 5}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void markAllNotificationsAsRead(relevantNotifications, uid)
                    }
                    title="Tandai semua dibaca"
                    className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white inline-flex items-center gap-1 transition"
                  >
                    <CheckCheck className="w-3 h-3" />
                    <span>Dibaca</span>
                  </button>
                )}
                <Link
                  href="/profile#notifikasi"
                  onClick={() => setOpen(false)}
                  title="Pengaturan Notifikasi"
                  aria-label="Pengaturan Notifikasi"
                  className="h-7 w-7 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
                >
                  <Settings className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Tutup notifikasi"
                  className="h-7 w-7 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Browser Push Permission Banner + Quick Test */}
            <div className="px-3.5 py-2.5 bg-[#EEF4FF] border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
              {browserPerm === "granted" ? (
                <>
                  <div className="text-[11px] text-[#0E3C8C] font-semibold flex items-center gap-1.5 min-w-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#1BAC47] shrink-0" />
                    <span className="truncate">Notifikasi Browser/HP Aktif</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendTestNotification}
                    className="px-2.5 py-1 rounded-full bg-white hover:bg-[#0E3C8C] hover:text-white border border-[#0E3C8C]/25 text-[10px] font-extrabold text-[#0E3C8C] inline-flex items-center gap-1 transition shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Tes Notif</span>
                  </button>
                </>
              ) : browserPerm === "denied" ? (
                <div className="flex items-center justify-between gap-2 w-full">
                  <span className="text-[10px] text-slate-600">
                    Izin notif browser diblokir — tetap aktif di dalam aplikasi.
                  </span>
                  <button
                    type="button"
                    onClick={handleSendTestNotification}
                    className="px-2.5 py-1 rounded-full bg-white border border-slate-300 text-[10px] font-bold text-[#0E3C8C] shrink-0"
                  >
                    Tes In-App
                  </button>
                </div>
              ) : (
                <>
                  <div className="min-w-0">
                    <div className="text-[11px] font-extrabold text-[#0E3C8C]">
                      Aktifkan Popup Notifikasi
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Dapat kabar kendala HYPE &amp; balasan secara real-time.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleEnableBrowserPush}
                    className="px-2.5 py-1.5 rounded-full bg-[#F58220] hover:bg-[#E07112] text-white text-[10px] font-extrabold transition shrink-0"
                  >
                    Aktifkan
                  </button>
                </>
              )}
            </div>

            {/* Filter Strip */}
            <div className="px-3.5 py-2 bg-white border-b border-slate-100 flex items-center gap-1.5 shrink-0">
              {(
                [
                  { id: "all", label: "Semua" },
                  { id: "alerts", label: "Kendala & Armada" },
                  { id: "mine", label: "Utas Saya" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                    filter === tab.id
                      ? "bg-[#0E3C8C] text-white"
                      : "bg-[#F3F6FB] text-slate-600 hover:bg-[#EEF4FF] hover:text-[#0E3C8C]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Notification List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 bg-[#F8FAFD]">
              {visibleNotifications.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <Bell className="w-6 h-6 text-slate-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-700">
                    Belum ada notifikasi di kategori ini
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Kabar HYPE koridor pantauan, Echo, balasan, dan update petugas akan muncul otomatis di sini.
                  </p>
                  <button
                    type="button"
                    onClick={handleSendTestNotification}
                    className="mt-1 px-3 py-1.5 rounded-full bg-[#EEF4FF] hover:bg-[#0E3C8C] hover:text-white text-[11px] font-bold text-[#0E3C8C] transition"
                  >
                    Kirim Simulasi Notifikasi
                  </button>
                </div>
              ) : (
                visibleNotifications.map((notif) => {
                  const isRead = isNotificationReadByUser(notif, uid);
                  const meta = getNotifMeta(notif.type);
                  const Icon = meta.icon;
                  const palette = corridorColorMap.get(notif.corridorCode);

                  return (
                    <div
                      key={notif.id}
                      onClick={() => handleClickNotification(notif)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          handleClickNotification(notif);
                        }
                      }}
                      className={`p-3.5 text-left transition cursor-pointer flex items-start gap-2.5 ${
                        isRead
                          ? "bg-white hover:bg-[#F8FAFD]"
                          : "bg-[#F0F6FF] hover:bg-[#E5F0FF]"
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.iconBg}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="font-mono text-[10px] font-extrabold px-1.5 py-0 rounded"
                              style={{
                                backgroundColor: palette?.color ?? "#0E3C8C",
                                color: palette?.textColor ?? "#FFFFFF",
                              }}
                            >
                              K{notif.corridorCode}
                            </span>
                            <span
                              className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${meta.badgeBg}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-400">
                            {formatNotificationAge(notif.createdAtMs)}
                          </span>
                        </div>

                        <div className="text-xs font-extrabold text-slate-900 leading-snug">
                          {notif.title}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                          {notif.body}
                        </p>

                        {(notif.type === "hype_incident" ||
                          notif.type === "danger_alert") && (
                          <div className="pt-1 flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void markNotificationAsRead(notif.id, uid);
                                setOpen(false);
                                onOpenDetour(
                                  notif.corridorCode,
                                  notif.hubId,
                                  notif.coordinate
                                );
                              }}
                              className={`px-2.5 py-1 rounded-full text-white text-[10px] font-bold transition ${
                                notif.type === "danger_alert"
                                  ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                                  : "bg-[#0E3C8C] hover:bg-[#0B2E6E]"
                              }`}
                            >
                              {notif.type === "danger_alert"
                                ? "Hindari Area DANGER →"
                                : "Cari Rute Memutar →"}
                            </button>
                          </div>
                        )}
                      </div>

                      {!isRead && (
                        <span className="w-2 h-2 rounded-full bg-[#F58220] shrink-0 mt-2" />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
          </>,
          document.body
        )}

      {/* Portal-mounted Live Incoming Toast Banner */}
      {mounted &&
        toastNotif &&
        createPortal(
          <div className="fixed top-[74px] right-3.5 left-3.5 md:left-auto md:w-[370px] z-[70]">
            <div
              onClick={() => handleClickNotification(toastNotif)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  handleClickNotification(toastNotif);
                }
              }}
              className={`rounded-2xl text-white p-3.5 border border-white/20 flex items-start gap-3 cursor-pointer transition ${
                toastNotif.type === "danger_alert"
                  ? "bg-[#B91C1C] hover:bg-[#991B1B] shadow-[0_14px_38px_rgba(220,38,38,0.45)]"
                  : "bg-[#0E3C8C] hover:bg-[#0B2E6E] shadow-[0_14px_38px_rgba(14,60,140,0.35)]"
              }`}
            >
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  toastNotif.type === "danger_alert"
                    ? "bg-[#FACC15] text-[#DC2626]"
                    : "bg-[#F58220] text-white"
                }`}
              >
                {toastNotif.type === "danger_alert" ? (
                  <AlertTriangle className="w-4 h-4 fill-[#FACC15] text-[#DC2626]" />
                ) : (
                  <BellRing className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono text-[10px] font-extrabold uppercase tracking-wider ${
                      toastNotif.type === "danger_alert"
                        ? "text-[#FEF08A]"
                        : "text-[#FFD19E]"
                    }`}
                  >
                    {toastNotif.type === "danger_alert"
                      ? `DANGER · DEMO / KERUSUHAN · K${toastNotif.corridorCode}`
                      : `NOTIFIKASI BARU · K${toastNotif.corridorCode}`}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setToastNotif(null);
                    }}
                    aria-label="Tutup popup notifikasi"
                    className="text-blue-200 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="text-xs font-extrabold text-white mt-0.5 leading-snug">
                  {toastNotif.title}
                </div>
                <p className="text-[11px] text-blue-100 mt-0.5 line-clamp-2 leading-relaxed">
                  {toastNotif.body}
                </p>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
