"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Compass,
  Gamepad2,
  GitBranch,
  Home,
  MessageSquareText,
  PenLine,
  Search,
  User,
  X,
} from "lucide-react";
import type {
  ActiveTab,
  BusCrewBroadcast,
  BusTelemetrySnapshot,
  HubId,
  LngLat,
  NewThreadDraft,
  ServiceType,
  SnapState,
  SocialThread,
  ThreadCategory,
  TjCorridor,
} from "@/types/tj";
import { INITIAL_THREADS, TJ_CORRIDORS, TJ_HUBS } from "@/data/mockTjData";
import {
  CREW_BROADCAST_EVENT,
  loadCrewBroadcasts,
  subscribeCrewBroadcastsRealtime,
} from "@/lib/crewStatusStore";
import {
  THREADS_UPDATED_EVENT,
  loadMergedThreads,
  saveAllThreads,
  subscribeThreadsRealtime,
  syncThreadToFirestore,
} from "@/lib/threadStore";
import {
  DEFAULT_USER_PROFILE,
  getInitials,
  incrementUserStat,
  loadCustomUserThreads,
  saveCustomUserThreads,
} from "@/lib/userProfileStore";
import {
  findBestTjRoute,
  getSuggestedDetourPair,
} from "@/lib/tjTransitRouter";
import { dispatchAppNotification } from "@/lib/notificationStore";
import { isDangerText } from "@/lib/hypeEngine";
import { useAuth } from "@/lib/authContext";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import {
  SpatialMap3D,
  type LiveGpsOverride,
} from "@/components/map/SpatialMap3D";
import { RouteDirectoryPanel } from "@/components/routes/RouteDirectoryPanel";
import { CorridorDetailView } from "@/components/routes/CorridorDetailView";
import { TransitDetourPlanner } from "@/components/routes/TransitDetourPlanner";
import { BusLiveDetailSheet } from "@/components/routes/BusLiveDetailSheet";
import { SocialFeedView } from "@/components/feed/SocialFeedView";
import { CreateThreadModal } from "@/components/modals/CreateThreadModal";

const SNAP_HEIGHT_CLASS: Record<SnapState, string> = {
  peek: "h-[20vh]",
  half: "h-[54vh]",
  full: "h-[88vh]",
};

function TjPulseWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, updateProfile } = useAuth();
  const activeProfile = profile ?? DEFAULT_USER_PROFILE;

  const tabParam = searchParams.get("tab");
  const activeTab: ActiveTab = tabParam === "feed" ? "feed" : "routes";

  const [snapState, setSnapState] = useState<SnapState>("half");
  const [searchQuery, setSearchQuery] = useState("");
  const [serviceFilter, setServiceFilter] = useState<"Semua" | ServiceType>(
    "Semua"
  );
  const [corridors, setCorridors] = useState<TjCorridor[]>(TJ_CORRIDORS);
  const [threads, setThreads] = useState<SocialThread[]>(INITIAL_THREADS);
  const [crewBroadcasts, setCrewBroadcasts] = useState<
    Record<string, BusCrewBroadcast>
  >({});

  // Sync threads & crew broadcasts in real time via Cloud Firestore
  useEffect(() => {
    setCrewBroadcasts(loadCrewBroadcasts());
    setThreads(loadMergedThreads());

    const syncBroadcasts = () => setCrewBroadcasts(loadCrewBroadcasts());
    const syncThreads = () => setThreads(loadMergedThreads());
    window.addEventListener("storage", syncBroadcasts);
    window.addEventListener("storage", syncThreads);
    window.addEventListener(CREW_BROADCAST_EVENT, syncBroadcasts);
    window.addEventListener(THREADS_UPDATED_EVENT, syncThreads);

    const unsubThreads = subscribeThreadsRealtime((cloudThreads) => {
      setThreads(cloudThreads);
    });
    const unsubCrew = subscribeCrewBroadcastsRealtime((cloudBroadcasts) => {
      setCrewBroadcasts(cloudBroadcasts);
    });

    return () => {
      window.removeEventListener("storage", syncBroadcasts);
      window.removeEventListener("storage", syncThreads);
      window.removeEventListener(CREW_BROADCAST_EVENT, syncBroadcasts);
      window.removeEventListener(THREADS_UPDATED_EVENT, syncThreads);
      unsubThreads();
      unsubCrew();
    };
  }, []);

  // Hydrate full 211-route official TransJakarta GTFS dataset on client mount
  useEffect(() => {
    let cancelled = false;
    fetch("/data/gtfs-corridors.json")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: TjCorridor[] | null) => {
        if (!cancelled && Array.isArray(data) && data.length > 0) {
          const normalized = data.map((c) => ({
            ...c,
            inboundCoordinates:
              c.inboundCoordinates && c.inboundCoordinates.length >= 2
                ? c.inboundCoordinates
                : [...c.outboundCoordinates].reverse(),
          }));
          setCorridors(normalized);
        }
      })
      .catch(() => {
        // fallback cleanly
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const [feedCategoryPreset, setFeedCategoryPreset] = useState<
    "all" | ThreadCategory
  >("all");

  // Map & Route Selection State
  const [selectedCorridorCode, setSelectedCorridorCode] = useState<
    string | null
  >(null);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [busTelemetry, setBusTelemetry] = useState<BusTelemetrySnapshot | null>(
    null
  );
  const [liveGpsOverride, setLiveGpsOverride] =
    useState<LiveGpsOverride | null>(null);
  const [recenterBusSeq, setRecenterBusSeq] = useState(0);
  const [focusRequest, setFocusRequest] = useState<{
    coord: LngLat;
    zoom?: number;
    seq: number;
  } | null>(null);

  // Transit Detour Planner State ("TJari Rute")
  const [showDetourPlanner, setShowDetourPlanner] = useState(false);
  const [detourSourceCorridor, setDetourSourceCorridor] = useState<
    string | null
  >(null);
  const [originHubId, setOriginHubId] = useState<string>("HUB_BLOK_M");
  const [destinationHubId, setDestinationHubId] =
    useState<string>("HUB_BALAI_KOTA");
  const [avoidIncidents, setAvoidIncidents] = useState(true);

  // Create Thread Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [modalPrefill, setModalPrefill] = useState<{
    corridorCode: string;
    busCode: string;
    category: ThreadCategory;
  }>({
    corridorCode: "1",
    busCode: "",
    category: "incident",
  });

  // Deep-link query support
  const queryCorridor = searchParams.get("corridor");
  const queryBus = searchParams.get("bus");
  useEffect(() => {
    if (queryCorridor) {
      setSelectedCorridorCode(queryCorridor);
    }
    if (queryBus) {
      setShowDetourPlanner(false);
      setSelectedBusId(queryBus);
      setSnapState("half");
    }
  }, [queryCorridor, queryBus]);

  const dragStartYRef = useRef<number | null>(null);

  const setActiveTab = useCallback(
    (tab: ActiveTab) => {
      router.replace(`/?tab=${tab}`, { scroll: false });
    },
    [router]
  );

  const liveThreads = useMemo(
    () => threads.filter((t) => !t.archived),
    [threads]
  );

  const activeItinerary = useMemo(() => {
    if (!showDetourPlanner) return null;
    return findBestTjRoute(
      corridors,
      liveThreads,
      originHubId,
      destinationHubId,
      avoidIncidents
    );
  }, [
    showDetourPlanner,
    corridors,
    liveThreads,
    originHubId,
    destinationHubId,
    avoidIncidents,
  ]);

  const normalItinerary = useMemo(() => {
    if (!showDetourPlanner) return null;
    return findBestTjRoute(
      corridors,
      liveThreads,
      originHubId,
      destinationHubId,
      false
    );
  }, [showDetourPlanner, corridors, liveThreads, originHubId, destinationHubId]);

  const selectedCorridor = useMemo(
    () => corridors.find((c) => c.code === selectedCorridorCode) ?? null,
    [corridors, selectedCorridorCode]
  );

  const handleSelectCorridor = useCallback(
    (code: string | null) => {
      setSelectedBusId(null);
      setBusTelemetry(null);
      setShowDetourPlanner(false);
      setSelectedCorridorCode(code);
      if (code) {
        setActiveTab("routes");
      }
    },
    [setActiveTab]
  );

  const handleSelectBus = useCallback(
    (busId: string | null, corridorCode?: string) => {
      if (busId) {
        if (corridorCode) {
          setSelectedCorridorCode(corridorCode);
        }
        setShowDetourPlanner(false);
        setSelectedBusId(busId);
        setSnapState("half");
      } else {
        setSelectedBusId(null);
        setBusTelemetry(null);
      }
    },
    []
  );

  const handleViewOnMap = useCallback((coord: LngLat, corridorCode: string) => {
    setSelectedCorridorCode(corridorCode);
    setSnapState("half");
    setFocusRequest((prev) => ({
      coord,
      zoom: 15.3,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleOpenDetourForIncident = useCallback(
    (corridorCode: string, hubId?: HubId, coordinate?: LngLat) => {
      const pair = getSuggestedDetourPair(
        corridorCode,
        hubId,
        coordinate,
        corridors
      );
      setOriginHubId(pair.originHubId);
      setDestinationHubId(pair.destinationHubId);
      setDetourSourceCorridor(corridorCode);
      setAvoidIncidents(true);
      setSelectedCorridorCode(null);
      setSelectedBusId(null);
      setBusTelemetry(null);
      setShowDetourPlanner(true);
      setActiveTab("routes");
      setSnapState("half");
    },
    [corridors, setActiveTab]
  );

  const handleSelectIncidentPin = useCallback(
    (thread: SocialThread) => {
      setSelectedBusId(null);
      setBusTelemetry(null);
      setShowDetourPlanner(false);
      setFeedCategoryPreset("incident");
      setActiveTab("feed");
      setSnapState("half");
      if (thread.coordinate) {
        setFocusRequest((prev) => ({
          coord: thread.coordinate!,
          zoom: 15.2,
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    },
    [setActiveTab]
  );

  const handleCreateThread = useCallback(
    (draft: NewThreadDraft) => {
      const hub = draft.hubId ? TJ_HUBS[draft.hubId] : undefined;
      const newThread: SocialThread = {
        id: `thr-user-${Date.now().toString(36)}`,
        category: draft.category,
        corridorCode: draft.corridorCode,
        hubId: draft.hubId,
        stopName: draft.stopName ?? hub?.name,
        busCode: draft.busCode,
        coordinate: draft.coordinate ?? hub?.coordinate,
        authorName: activeProfile.name,
        authorHandle: activeProfile.handle,
        authorUid: activeProfile.uid,
        authorPhotoURL: activeProfile.photoURL,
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
      setThreads((prev) => {
        const next = [newThread, ...prev];
        saveAllThreads(next);
        return next;
      });
      void syncThreadToFirestore(newThread);
      const existingCustom = loadCustomUserThreads();
      saveCustomUserThreads([newThread, ...existingCustom]);
      if (newThread.category === "incident") {
        const isDanger = newThread.severity === "danger";
        void dispatchAppNotification({
          targetUid: "ALL",
          type: isDanger ? "danger_alert" : "hype_incident",
          corridorCode: newThread.corridorCode,
          title: isDanger
            ? `DANGER · Demo / Kerusuhan di Koridor ${newThread.corridorCode}${newThread.stopName ? ` (${newThread.stopName})` : ""}`
            : `Kendala Baru · Koridor ${newThread.corridorCode}${newThread.stopName ? ` (${newThread.stopName})` : ""}`,
          body: `${newThread.title} — ${newThread.content}`,
          threadId: newThread.id,
          hubId: newThread.hubId,
          coordinate: newThread.coordinate,
          actorName: activeProfile.name,
        });
      } else if (newThread.category === "lost_found") {
        const isFound = newThread.lostFoundType === "found";
        void dispatchAppNotification({
          targetUid: "ALL",
          type: "lost_found_alert",
          corridorCode: newThread.corridorCode,
          title: isFound
            ? `Lost & Found · Barang Ditemukan di K${newThread.corridorCode}`
            : `Lost & Found · Barang Hilang di K${newThread.corridorCode}`,
          body: `${newThread.title}${newThread.busCode ? ` (${newThread.busCode})` : ""}`,
          threadId: newThread.id,
          hubId: newThread.hubId,
          coordinate: newThread.coordinate,
          actorName: activeProfile.name,
        });
      }
      setActiveTab("feed");
    },
    [
      setActiveTab,
      activeProfile.handle,
      activeProfile.name,
      activeProfile.photoURL,
      activeProfile.uid,
    ]
  );

  const handleEcho = useCallback((threadId: string) => {
    setThreads((prev) => {
      let updated: SocialThread | null = null;
      const next = prev.map((t) => {
        if (t.id !== threadId) return t;
        updated = {
          ...t,
          userEchoed: !t.userEchoed,
          echoCount: t.userEchoed
            ? Math.max(0, t.echoCount - 1)
            : t.echoCount + 1,
        };
        return updated;
      });
      saveAllThreads(next);
      if (updated) {
        void syncThreadToFirestore(updated);
        const echoedThread = updated as SocialThread;
        if (echoedThread.userEchoed && echoedThread.authorUid) {
          void dispatchAppNotification({
            targetUid: echoedThread.authorUid,
            type: "thread_echo",
            corridorCode: echoedThread.corridorCode,
            title: `${activeProfile.name} meng-Echo kabarmu di Koridor ${echoedThread.corridorCode}`,
            body: `"${echoedThread.title}" kini dikonfirmasi ${echoedThread.echoCount} penumpang.`,
            threadId: echoedThread.id,
            actorName: activeProfile.name,
          });
        }
      }
      return next;
    });
  }, [activeProfile.name]);

  const handleUpvote = useCallback((threadId: string) => {
    setThreads((prev) => {
      let updated: SocialThread | null = null;
      const next = prev.map((t) => {
        if (t.id !== threadId) return t;
        updated = {
          ...t,
          userUpvoted: !t.userUpvoted,
          upvotesCount: t.userUpvoted
            ? Math.max(0, t.upvotesCount - 1)
            : t.upvotesCount + 1,
        };
        return updated;
      });
      saveAllThreads(next);
      if (updated) {
        void syncThreadToFirestore(updated);
        const echoedThread = updated as SocialThread;
        if (echoedThread.userEchoed && echoedThread.authorUid) {
          void dispatchAppNotification({
            targetUid: echoedThread.authorUid,
            type: "thread_echo",
            corridorCode: echoedThread.corridorCode,
            title: `${activeProfile.name} meng-Echo kabarmu di Koridor ${echoedThread.corridorCode}`,
            body: `"${echoedThread.title}" kini dikonfirmasi ${echoedThread.echoCount} penumpang.`,
            threadId: echoedThread.id,
            actorName: activeProfile.name,
          });
        }
      }
      return next;
    });
  }, [activeProfile.name]);

  const handleVoteStillHappening = useCallback(
    (threadId: string) => {
      updateProfile(incrementUserStat("verificationsCount", activeProfile));
      setThreads((prev) => {
        let updated: SocialThread | null = null;
        const next = prev.map((t) => {
          if (t.id !== threadId) return t;
          const nextStill = t.stillHappeningCount + 1;
          updated = {
            ...t,
            stillHappeningCount: nextStill,
            userVotedStill: true,
            status: (t.clearedCount > nextStill ? "resolved" : "active") as
              | "resolved"
              | "active",
          };
          return updated;
        });
        saveAllThreads(next);
        if (updated) {
          void syncThreadToFirestore(updated);
          const resolvedThread = updated as SocialThread;
          if (resolvedThread.status === "resolved") {
            void dispatchAppNotification({
              targetUid: "ALL",
              type: "incident_resolved",
              corridorCode: resolvedThread.corridorCode,
              title: `Sudah Lancar · Koridor ${resolvedThread.corridorCode}`,
              body: `Kendala "${resolvedThread.title}" diverifikasi sudah lancar oleh Sahabat Tije. Jalur kembali normal.`,
              threadId: resolvedThread.id,
              hubId: resolvedThread.hubId,
              coordinate: resolvedThread.coordinate,
              actorName: activeProfile.name,
            });
          }
        }
        return next;
      });
    },
    [activeProfile, updateProfile]
  );

  const handleVoteCleared = useCallback(
    (threadId: string) => {
      updateProfile(incrementUserStat("verificationsCount", activeProfile));
      setThreads((prev) => {
        let updated: SocialThread | null = null;
        const next = prev.map((t) => {
          if (t.id !== threadId) return t;
          const nextCleared = t.clearedCount + 1;
          updated = {
            ...t,
            clearedCount: nextCleared,
            userVotedCleared: true,
            status: (nextCleared > t.stillHappeningCount
              ? "resolved"
              : "active") as "resolved" | "active",
          };
          return updated;
        });
        saveAllThreads(next);
        if (updated) {
          void syncThreadToFirestore(updated);
          const resolvedThread = updated as SocialThread;
          if (resolvedThread.status === "resolved") {
            void dispatchAppNotification({
              targetUid: "ALL",
              type: "incident_resolved",
              corridorCode: resolvedThread.corridorCode,
              title: `Sudah Lancar · Koridor ${resolvedThread.corridorCode}`,
              body: `Kendala "${resolvedThread.title}" diverifikasi sudah lancar oleh Sahabat Tije. Jalur kembali normal.`,
              threadId: resolvedThread.id,
              hubId: resolvedThread.hubId,
              coordinate: resolvedThread.coordinate,
              actorName: activeProfile.name,
            });
          }
        }
        return next;
      });
    },
    [activeProfile, updateProfile]
  );

  const handleAddComment = useCallback(
    (threadId: string, content: string) => {
      setThreads((prev) => {
        let updated: SocialThread | null = null;
        const next = prev.map((t) => {
          if (t.id !== threadId) return t;
          updated = {
            ...t,
            comments: [
              ...t.comments,
              {
                id: `cmt-${Date.now().toString(36)}`,
                authorName: activeProfile.name,
                authorHandle: activeProfile.handle,
                content,
                minutesAgo: 0,
                upvotesCount: 1,
              },
            ],
          };
          return updated;
        });
        saveAllThreads(next);
        if (updated) {
          void syncThreadToFirestore(updated);
          const repliedThread = updated as SocialThread;
          if (repliedThread.authorUid) {
            void dispatchAppNotification({
              targetUid: repliedThread.authorUid,
              type: "thread_reply",
              corridorCode: repliedThread.corridorCode,
              title: `${activeProfile.name} membalas utasmu (K${repliedThread.corridorCode})`,
              body: content,
              threadId: repliedThread.id,
              actorName: activeProfile.name,
            });
          }
        }
        return next;
      });
    },
    [activeProfile.handle, activeProfile.name]
  );

  const handleUpdateLiveGps = useCallback(
    (override: LiveGpsOverride | null) => {
      setLiveGpsOverride((prev) => {
        if (!prev && override) {
          updateProfile(incrementUserStat("liveGpsSessions", activeProfile));
        }
        return override;
      });
    },
    [activeProfile, updateProfile]
  );

  const cycleSnapState = () => {
    setSnapState((prev) =>
      prev === "peek" ? "half" : prev === "half" ? "full" : "peek"
    );
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    dragStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (dragStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? dragStartYRef.current;
    const deltaY = endY - dragStartYRef.current;
    dragStartYRef.current = null;

    if (deltaY < -35) {
      setSnapState((prev) => (prev === "peek" ? "half" : "full"));
    } else if (deltaY > 35) {
      setSnapState((prev) => (prev === "full" ? "half" : "peek"));
    }
  };

  const firstName = activeProfile.name.split(" ")[0] || "Sahabat";

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#F3F6FB]">
      {/* Full-Bleed 3D / 2D Spatial Map */}
      <SpatialMap3D
        corridors={corridors}
        threads={liveThreads}
        crewBroadcasts={crewBroadcasts}
        serviceFilter={serviceFilter}
        selectedCorridorCode={selectedCorridorCode}
        selectedBusId={selectedBusId}
        activeItinerary={activeItinerary}
        snapState={snapState}
        liveGpsOverride={liveGpsOverride}
        focusRequest={focusRequest}
        recenterBusSeq={recenterBusSeq}
        onSelectCorridor={handleSelectCorridor}
        onSelectBus={handleSelectBus}
        onTelemetryUpdate={setBusTelemetry}
        onSelectIncident={handleSelectIncidentPin}
        onClearItinerary={() => setShowDetourPlanner(false)}
      />

      {/* Top Official TIJE Brand Bar (User Portal ONLY — zero crew/admin buttons!) */}
      <header className="fixed top-3 left-3.5 right-3.5 md:right-auto md:w-[440px] md:left-5 z-40 glass-surface rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <TjPulseLogo size={34} className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold italic tracking-tight text-[#0E3C8C]">
                tije
              </span>
              <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#EEF4FF] text-[#0E3C8C] border border-[#0E3C8C]/15 shrink-0">
                JakLingko
              </span>
            </div>
            <p className="text-[10px] text-slate-500 font-medium truncate">
              TransJakarta · Peta 3D &amp; Sahabat Tije
            </p>
          </div>
        </div>

        {/* Right Actions: Mode Game + Real-Time Notification Bell + User Profile Avatar */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/game"
            title="Mode Game: TJ WEAVE 3D"
            aria-label="Mainkan TJ WEAVE 3D"
            className="h-9 w-9 rounded-full bg-[#FFF3E6] hover:bg-[#F58220] text-[#F58220] hover:text-white border border-[#F58220]/30 flex items-center justify-center transition shrink-0"
          >
            <Gamepad2 className="w-4 h-4" />
          </Link>

          <NotificationCenter
            profile={activeProfile}
            corridors={corridors}
            onUpdateProfile={updateProfile}
            onOpenIncidentMap={handleViewOnMap}
            onOpenDetour={handleOpenDetourForIncident}
            onOpenFeed={() => {
              setSelectedBusId(null);
              setBusTelemetry(null);
              setActiveTab("feed");
              setSnapState("half");
            }}
            onSelectCorridor={(code) => handleSelectCorridor(code)}
          />

          <Link
            href="/profile"
            title={`Akun ${activeProfile.name}`}
            aria-label="Buka halaman akun pengguna"
            className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full bg-[#F3F6FB] hover:bg-[#EEF4FF] border border-slate-200 transition shrink-0"
          >
            {activeProfile.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activeProfile.photoURL}
                alt={activeProfile.name}
                className="w-7 h-7 rounded-full object-cover border border-[#0E3C8C]/20"
              />
            ) : (
              <span className="w-7 h-7 rounded-full bg-[#0E3C8C] text-white font-mono text-[10px] font-extrabold flex items-center justify-center">
                {getInitials(activeProfile.name)}
              </span>
            )}
            <span className="text-xs font-bold text-[#0E3C8C] max-w-[82px] truncate hidden sm:inline">
              {firstName}
            </span>
          </Link>
        </div>
      </header>

      {/* Mobile Draggable Bottom-Sheet (< md) -> Desktop Floating Left TIJE App Panel (>= md) */}
      <section
        aria-label="Panel Navigasi Tije TransJakarta"
        className={`fixed bottom-0 left-0 right-0 z-30 bg-white/97 backdrop-blur-xl border border-slate-200/90 shadow-[0_12px_40px_rgba(14,60,140,0.14)] rounded-t-3xl flex flex-col overflow-hidden transition-[height] duration-300 ease-out ${SNAP_HEIGHT_CLASS[snapState]} md:fixed md:left-5 md:top-[76px] md:bottom-5 md:right-auto md:w-[440px] md:h-auto md:rounded-3xl`}
      >
        {/* Mobile Drag Handle Bar */}
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={cycleSnapState}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") cycleSnapState();
          }}
          aria-label="Ubah tinggi panel"
          className="md:hidden w-full pt-2.5 pb-1.5 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing shrink-0"
        >
          <span className="w-10 h-1 rounded-full bg-slate-300" />
        </div>

        {/* Official TIJE Greeting + Search Header (matches reference "Halo ratih, Mau pergi ke mana hari ini?") */}
        <div className="px-4 pt-1 md:pt-4 pb-3 space-y-2.5 border-b border-slate-100 shrink-0">
          {!selectedBusId && !showDetourPlanner && !selectedCorridor && (
            <div className="space-y-0.5">
              <div className="text-sm font-extrabold text-[#0E3C8C]">
                Halo <span className="text-[#F58220]">{firstName},</span>
              </div>
              <h1 className="text-base font-extrabold text-[#0E3C8C] tracking-tight leading-snug">
                Mau pergi ke mana hari ini?
              </h1>
            </div>
          )}

          {/* Clean TIJE Search Bar */}
          {!selectedBusId && (
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === "routes"
                    ? "Cari Harmoni, Blok M, Koridor 1..."
                    : "Cari kabar lapangan, koridor, atau kode bus..."
                }
                className="w-full rounded-2xl bg-[#F3F6FB] border border-slate-200 pl-3.5 pr-10 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0E3C8C] focus:bg-white transition"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0E3C8C]"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <Search className="w-4 h-4 text-[#0E3C8C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              )}
            </div>
          )}
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto px-4 pt-3 no-scrollbar bg-[#F8FAFD]">
          {selectedBusId && busTelemetry ? (
            <BusLiveDetailSheet
              telemetry={busTelemetry}
              liveGpsOverride={liveGpsOverride}
              onUpdateLiveGps={handleUpdateLiveGps}
              onRecenterBus={() => setRecenterBusSeq((s) => s + 1)}
              onOpenReportForBus={(corridorCode, busCode, prefillIncident) => {
                setModalPrefill({
                  corridorCode,
                  busCode,
                  category: prefillIncident ? "incident" : "critique",
                });
                setModalOpen(true);
              }}
            />
          ) : activeTab === "routes" ? (
            showDetourPlanner ? (
              <TransitDetourPlanner
                corridors={corridors}
                originHubId={originHubId}
                destinationHubId={destinationHubId}
                avoidIncidents={avoidIncidents}
                disruptedCorridorCode={detourSourceCorridor}
                itinerary={activeItinerary}
                normalItinerary={normalItinerary}
                onChangeOrigin={setOriginHubId}
                onChangeDestination={setDestinationHubId}
                onSwap={() => {
                  setOriginHubId(destinationHubId);
                  setDestinationHubId(originHubId);
                }}
                onToggleAvoidIncidents={setAvoidIncidents}
                onFocusPoint={(coord) =>
                  setFocusRequest((prev) => ({
                    coord,
                    zoom: 15.5,
                    seq: (prev?.seq ?? 0) + 1,
                  }))
                }
                onClose={() => {
                  setShowDetourPlanner(false);
                  setDetourSourceCorridor(null);
                }}
              />
            ) : selectedCorridor ? (
              <CorridorDetailView
                corridor={selectedCorridor}
                threads={liveThreads}
                onBack={() => setSelectedCorridorCode(null)}
                onSelectBusById={(busId) => handleSelectBus(busId)}
                onOpenDetourForCorridor={handleOpenDetourForIncident}
                onSwitchCorridor={(code) => handleSelectCorridor(code)}
              />
            ) : (
              <RouteDirectoryPanel
                corridors={corridors}
                threads={liveThreads}
                searchQuery={searchQuery}
                serviceFilter={serviceFilter}
                onChangeServiceFilter={setServiceFilter}
                selectedCorridorCode={selectedCorridorCode}
                onSelectCorridor={(code) => handleSelectCorridor(code)}
                onOpenDetourPlanner={() => {
                  setDetourSourceCorridor(null);
                  setSelectedCorridorCode(null);
                  setShowDetourPlanner(true);
                  setSnapState("half");
                }}
                onJumpToFeedIncidents={() => {
                  setFeedCategoryPreset("incident");
                  setActiveTab("feed");
                }}
              />
            )
          ) : (
            <SocialFeedView
              corridors={corridors}
              threads={threads}
              searchQuery={searchQuery}
              initialCategoryFilter={feedCategoryPreset}
              onSubmitDraft={handleCreateThread}
              onOpenFullModal={() => {
                setModalPrefill({
                  corridorCode: selectedCorridorCode ?? "1",
                  busCode: "",
                  category: "incident",
                });
                setModalOpen(true);
              }}
              onEcho={handleEcho}
              onUpvote={handleUpvote}
              onVoteStillHappening={handleVoteStillHappening}
              onVoteCleared={handleVoteCleared}
              onAddComment={handleAddComment}
              onViewOnMap={handleViewOnMap}
              onOpenDetour={handleOpenDetourForIncident}
            />
          )}
        </div>

        {/* Official TIJE Bottom Navigation Bar with Center Orange Floating CTA */}
        <nav
          aria-label="Navigasi Utama Tije"
          className="relative bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-5 items-center shrink-0"
        >
          <button
            type="button"
            onClick={() => {
              setSelectedBusId(null);
              setBusTelemetry(null);
              setShowDetourPlanner(false);
              setActiveTab("routes");
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition ${
              activeTab === "routes" && !showDetourPlanner
                ? "text-[#0E3C8C]"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <Home className="w-4 h-4" />
            <span className="text-[10px] font-bold">Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedBusId(null);
              setBusTelemetry(null);
              setSelectedCorridorCode(null);
              setShowDetourPlanner(true);
              setActiveTab("routes");
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition ${
              activeTab === "routes" && showDetourPlanner
                ? "text-[#0E3C8C]"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <GitBranch className="w-4 h-4" />
            <span className="text-[10px] font-bold">TJari Rute</span>
          </button>

          {/* Center Iconic TIJE Orange Circular Action Button */}
          <div className="flex flex-col items-center justify-center -mt-5">
            <button
              type="button"
              onClick={() => {
                setModalPrefill({
                  corridorCode: selectedCorridorCode ?? "1",
                  busCode: busTelemetry?.busCode ?? "",
                  category: "incident",
                });
                setModalOpen(true);
              }}
              aria-label="Lapor kabar lapangan"
              className="w-12 h-12 rounded-full bg-[#F58220] hover:bg-[#E07112] text-white flex items-center justify-center shadow-[0_6px_18px_rgba(245,130,32,0.45)] border-4 border-white active:scale-95 transition"
            >
              <PenLine className="w-5 h-5" />
            </button>
            <span className="text-[9px] font-extrabold text-[#F58220] mt-0.5">
              Lapor
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedBusId(null);
              setBusTelemetry(null);
              setActiveTab("feed");
            }}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition ${
              activeTab === "feed"
                ? "text-[#0E3C8C]"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <MessageSquareText className="w-4 h-4" />
            <span className="text-[10px] font-bold">Sahabat Tije</span>
          </button>

          <Link
            href="/profile"
            className="flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl text-slate-400 hover:text-[#0E3C8C] transition"
          >
            {activeProfile.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activeProfile.photoURL}
                alt={activeProfile.name}
                className="w-4 h-4 rounded-full object-cover"
              />
            ) : (
              <User className="w-4 h-4" />
            )}
            <span className="text-[10px] font-bold">Akun</span>
          </Link>
        </nav>
      </section>

      {/* Report / Thread Creation Modal */}
      <CreateThreadModal
        open={modalOpen}
        corridors={corridors}
        initialCorridorCode={modalPrefill.corridorCode}
        initialBusCode={modalPrefill.busCode}
        initialCategory={modalPrefill.category}
        onClose={() => setModalOpen(false)}
        onSubmit={handleCreateThread}
      />

      {/* Hidden icon reference to keep unused-import clean */}
      <span className="sr-only">
        <Compass className="w-0 h-0" />
      </span>
    </main>
  );
}

export default function HomePage() {
  return (
    <RoleGuard allowedRoles={["user"]}>
      <Suspense fallback={null}>
        <TjPulseWorkspace />
      </Suspense>
    </RoleGuard>
  );
}
