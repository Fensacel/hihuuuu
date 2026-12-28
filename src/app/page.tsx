"use client";

import { isFirebaseConfigured } from "@/lib/firebaseClient";
import { useThreadFeed } from "@/lib/useThreadFeed";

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
import { forServiceDay } from "@/lib/transitGraph";
import { TJ_HUBS } from "@/data/mockTjData";
import {
  CREW_BROADCAST_EVENT,
  loadCrewBroadcasts,
  subscribeCrewBroadcastsRealtime,
} from "@/lib/crewStatusStore";
import { saveAllThreads, syncThreadToFirestore } from "@/lib/threadStore";
import {
  DEFAULT_USER_PROFILE,
  getInitials,
  incrementUserStat,
  loadCustomUserThreads,
  saveCustomUserThreads,
} from "@/lib/userProfileStore";
import { planTransitJourney, getSuggestedDetourPair } from "@/lib/tjTransitRouter";
import { railCorridors, type PlannerMode } from "@/lib/krl";
import { prepareRailScene, type RailScene } from "@/lib/railScene";
import { RailRidePanel } from "@/components/routes/RailRidePanel";
import railData from "@/data/krl.json";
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

const rail = railCorridors(railData);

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
    "Semua",
  );
  const [corridors, setCorridors] = useState<TjCorridor[]>([]);
  const [serviceDay, setServiceDay] = useState(0);
  useEffect(() => {
    const refresh = () =>
      setServiceDay(Math.floor((Date.now() + 7 * 3600000) / 86400000));
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => window.clearInterval(timer);
  }, []);
  const servicesToday = useMemo(
    () => forServiceDay(corridors, new Date(serviceDay * 86400000)),
    [corridors, serviceDay],
  );
  const [routeError, setRouteError] = useState(false);
  const { threads, more, loadMore, fresh } = useThreadFeed();
  const [crewBroadcasts, setCrewBroadcasts] = useState<
    Record<string, BusCrewBroadcast>
  >({});

  // Sync threads & crew broadcasts in real time via Cloud Firestore
  useEffect(() => {
    setCrewBroadcasts(loadCrewBroadcasts());

    const syncBroadcasts = () => setCrewBroadcasts(loadCrewBroadcasts());
    window.addEventListener("storage", syncBroadcasts);
    window.addEventListener(CREW_BROADCAST_EVENT, syncBroadcasts);

    const unsubCrew = subscribeCrewBroadcastsRealtime((cloudBroadcasts) => {
      setCrewBroadcasts(cloudBroadcasts);
    });

    return () => {
      window.removeEventListener("storage", syncBroadcasts);
      window.removeEventListener(CREW_BROADCAST_EVENT, syncBroadcasts);
      unsubCrew();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/data/gtfs-corridors.json?v=2", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("GTFS unavailable");
        const data: TjCorridor[] = await res.json();
        if (!data.length || !data.every((c) => Array.isArray(c.inboundStops))) {
          throw new Error("Outdated GTFS data");
        }
        if (!controller.signal.aborted) setCorridors(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setRouteError(true);
      });
    return () => controller.abort();
  }, []);

  const [feedCategoryPreset, setFeedCategoryPreset] = useState<
    "all" | ThreadCategory
  >("all");

  // Map & Route Selection State
  const [tripSelection, setTripSelection] = useState("outbound");
  const [selectedCorridorCode, setSelectedCorridorCode] = useState<
    string | null
  >(null);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [busTelemetry, setBusTelemetry] = useState<BusTelemetrySnapshot | null>(
    null,
  );
  const [liveGpsOverride, setLiveGpsOverride] =
    useState<LiveGpsOverride | null>(null);
  const [recenterBusSeq, setRecenterBusSeq] = useState(0);
  const [focusRequest, setFocusRequest] = useState<{
    preview?: RailScene;
    routeId?: string;
    coord: LngLat;
    zoom?: number;
    seq: number;
  } | null>(null);

  // Transit Detour Planner State ("TJari Rute")
  const [showDetourPlanner, setShowDetourPlanner] = useState(false);
  const [originHubId, setOriginHubId] = useState<string>("HUB_BLOK_M");
  const [destinationHubId, setDestinationHubId] =
    useState<string>("HUB_BALAI_KOTA");
  const [avoidIncidents, setAvoidIncidents] = useState(true);
  const [mode, setMode] = useState<PlannerMode>("TJ");
  const network = useMemo(() => mode === "TJ" ? servicesToday
    : mode === "KRL" ? rail : [...servicesToday, ...rail], [mode, servicesToday]);

  function changeMode(next: PlannerMode) {
    setMode(next);
    const compatible = (id: string) =>
      next === "TJ + KRL" || (next === "KRL") === id.startsWith("KRL:");
    if (!compatible(originHubId)) setOriginHubId("");
    if (!compatible(destinationHubId)) setDestinationHubId("");
  }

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
    [router],
  );

  const liveThreads = useMemo(
    () => threads.filter((t) => !t.archived),
    [threads],
  );

  const journey = useMemo(() => {
    if (!showDetourPlanner) return null;
    return planTransitJourney(
      network,
      liveThreads,
      originHubId,
      destinationHubId,
      avoidIncidents,
    );
  }, [
    showDetourPlanner,
    network,
    liveThreads,
    originHubId,
    destinationHubId,
    avoidIncidents,
  ]);
  const activeItinerary = journey?.itinerary ?? null;
  const railPreview = activeItinerary && focusRequest?.routeId === activeItinerary.id
    ? focusRequest.preview : undefined;
  function leaveRailPreview() {
    setFocusRequest(null);
    setSnapState("half");
  }
  useEffect(() => {
    if (focusRequest?.preview && focusRequest.routeId !== activeItinerary?.id) {
      setFocusRequest(null);
      setSnapState("half");
    }
  }, [activeItinerary?.id, focusRequest]);

  const selectedCorridor = useMemo(
    () => corridors.find((c) => c.code === selectedCorridorCode) ?? null,
    [corridors, selectedCorridorCode],
  );

  const handleSelectCorridor = useCallback(
    (code: string | null) => {
      setSelectedBusId(null);
      setBusTelemetry(null);
      setShowDetourPlanner(false);
      setTripSelection("outbound");
      setSelectedCorridorCode(code);
      if (code) {
        setActiveTab("routes");
      }
    },
    [setActiveTab],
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
    [],
  );

  const handleViewOnMap = useCallback((coord: LngLat, corridorCode: string) => {
    setTripSelection("outbound");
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
        servicesToday.some((c) => c.code === corridorCode)
          ? servicesToday
          : corridors,
      );
      setMode((current) => current === "KRL" ? "TJ + KRL" : current);
      setOriginHubId(pair.originHubId);
      setDestinationHubId(pair.destinationHubId);
      setAvoidIncidents(true);
      setSelectedCorridorCode(null);
      setSelectedBusId(null);
      setBusTelemetry(null);
      setShowDetourPlanner(true);
      setActiveTab("routes");
      setSnapState("half");
    },
    [corridors, servicesToday, setActiveTab],
  );

  const handleSelectIncidentPin = useCallback(
    (thread: SocialThread) => {
      setSelectedBusId(null);
      setBusTelemetry(null);
      setShowDetourPlanner(false);
      setFeedCategoryPreset("incident");
      setSearchQuery("");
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
    [setActiveTab],
  );

  const handleCreateThread = useCallback(
    async (draft: NewThreadDraft) => {
      const hub = draft.hubId ? TJ_HUBS[draft.hubId] : undefined;
      const newThread: SocialThread = {
        id: `thr-user-${crypto.randomUUID()}`,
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
        createdAtMs: Date.now(),
        minutesAgo: 0,
        echoCount: 0,
        upvotesCount: 0,
        stillHappeningCount: draft.category === "incident" ? 1 : 0,
        clearedCount: 0,
        status: draft.category === "incident" ? "active" : undefined,
        severity:
          draft.category === "incident"
            ? draft.severity ?? (isDangerText(`${draft.title}. ${draft.content}`) ? "danger" : "normal")
            : undefined,
        lostFoundType:
          draft.category === "lost_found"
            ? (draft.lostFoundType ?? "lost")
            : undefined,
        imageUrl: draft.imageUrl,
        followUpStatus:
          draft.category !== "incident" ? "Menunggu Respons" : undefined,
        comments: [],
      };
      if (!(await syncThreadToFirestore(newThread))) {
        setSyncWarning(
          "Laporan belum tersimpan. Periksa koneksi dan kirim ulang.",
        );
        return;
      }
      setSyncWarning("");
      if (!isFirebaseConfigured()) saveAllThreads([newThread, ...threads]);
      const existingCustom = loadCustomUserThreads();
      saveCustomUserThreads([newThread, ...existingCustom]);
      if (newThread.category === "incident") {
        const isDanger = newThread.severity === "danger";
        void dispatchAppNotification({
          targetUid: "ALL",
          type: isDanger ? "danger_alert" : "hype_incident",
          corridorCode: newThread.corridorCode,
          title: isDanger
            ? `DANGER · Bahaya di Koridor ${newThread.corridorCode}${newThread.stopName ? ` (${newThread.stopName})` : ""}`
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
      threads,
      activeProfile.handle,
      activeProfile.name,
      activeProfile.photoURL,
      activeProfile.uid,
    ],
  );

  const [syncWarning, setSyncWarning] = useState("");
  const pendingThreads = useRef(new Set<string>());
  const editThread = async (
    id: string,
    change: (t: SocialThread) => SocialThread,
  ) => {
    const before = threads.find((t) => t.id === id);
    if (!before || pendingThreads.current.has(id)) return;
    pendingThreads.current.add(id);
    const updated = change(before);
    const saved = await syncThreadToFirestore(updated, before);
    pendingThreads.current.delete(id);
    if (!saved) {
      setSyncWarning(
        "Gagal menyimpan perubahan. Periksa koneksi dan coba lagi.",
      );
      return;
    }
    setSyncWarning("");
    if (!isFirebaseConfigured())
      saveAllThreads(threads.map((t) => (t.id === id ? updated : t)));
    return saved;
  };

  const handleEcho = async (id: string) => {
    const saved = await editThread(id, (t) => ({
      ...t,
      userEchoed: !t.userEchoed,
      echoCount: Math.max(0, t.echoCount + (t.userEchoed ? -1 : 1)),
    }));
    if (saved?.authorUid && !threads.find((t) => t.id === id)?.userEchoed) {
      void dispatchAppNotification({
        targetUid: saved.authorUid,
        type: "thread_echo",
        corridorCode: saved.corridorCode,
        title:
          activeProfile.name +
          " meng-Echo kabarmu di Koridor " +
          saved.corridorCode,
        body:
          saved.title + " kini dikonfirmasi " + saved.echoCount + " penumpang.",
        threadId: id,
        actorName: activeProfile.name,
      });
    }
  };
  const handleUpvote = (id: string) =>
    editThread(id, (t) => ({
      ...t,
      userUpvoted: !t.userUpvoted,
      upvotesCount: Math.max(0, t.upvotesCount + (t.userUpvoted ? -1 : 1)),
    }));

  const vote = async (id: string, cleared: boolean) => {
    const saved = await editThread(id, (t) => {
      const stillHappeningCount = t.stillHappeningCount + (cleared ? 0 : 1);
      const clearedCount = t.clearedCount + (cleared ? 1 : 0);
      return {
        ...t,
        stillHappeningCount,
        clearedCount,
        userVotedStill: !cleared,
        userVotedCleared: cleared,
        status:
          t.resolvedByAdmin || clearedCount > stillHappeningCount
            ? "resolved"
            : "active",
      };
    });
    if (!saved) return;
    updateProfile(incrementUserStat("verificationsCount", activeProfile));
    if (
      saved.status === "resolved" &&
      cleared &&
      threads.find((t) => t.id === id)?.status === "active"
    ) {
      void dispatchAppNotification({
        targetUid: "ALL",
        type: "incident_resolved",
        corridorCode: saved.corridorCode,
        title: "Sudah Lancar · Koridor " + saved.corridorCode,
        body:
          "Kendala " +
          saved.title +
          " dilaporkan sudah lancar oleh Sahabat Tije.",
        threadId: id,
        hubId: saved.hubId,
        coordinate: saved.coordinate,
        actorName: activeProfile.name,
      });
    }
  };

  const handleAddComment = async (id: string, content: string) => {
    const saved = await editThread(id, (t) => ({
      ...t,
      comments: [
        ...t.comments,
        {
          id: "cmt-" + crypto.randomUUID(),
          authorName: activeProfile.name,
          authorHandle: activeProfile.handle,
          content,
          minutesAgo: 0,
          createdAtMs: Date.now(),
          upvotesCount: 1,
        },
      ],
    }));
    if (saved?.authorUid)
      void dispatchAppNotification({
        targetUid: saved.authorUid,
        type: "thread_reply",
        corridorCode: saved.corridorCode,
        title:
          activeProfile.name + " membalas utasmu (K" + saved.corridorCode + ")",
        body: content,
        threadId: id,
        actorName: activeProfile.name,
      });
  };

  useEffect(() => {
    setLiveGpsOverride(null);
  }, [selectedBusId]);

  const handleUpdateLiveGps = useCallback(
    (override: LiveGpsOverride | null) => {
      if (
        override?.mode === "real" &&
        !override.userCoord &&
        liveGpsOverride?.mode !== "real"
      ) {
        updateProfile(incrementUserStat("liveGpsSessions", activeProfile));
      }
      setLiveGpsOverride(override);
    },
    [activeProfile, liveGpsOverride, updateProfile],
  );

  const cycleSnapState = () => {
    setSnapState((prev) =>
      prev === "peek" ? "half" : prev === "half" ? "full" : "peek",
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
      {syncWarning && (
        <button
          role="alert"
          onClick={() => setSyncWarning("")}
          className="fixed z-[100] inset-x-4 top-20 rounded-xl bg-amber-100 text-amber-950 p-3"
        >
          {syncWarning}
        </button>
      )}
      {/* Full-Bleed 3D / 2D Spatial Map */}
      <SpatialMap3D
        corridors={corridors}
        threads={liveThreads}
        crewBroadcasts={crewBroadcasts}
        serviceFilter={serviceFilter}
        selectedCorridorCode={selectedCorridorCode}
        tripSelection={
          selectedBusId && busTelemetry?.id === selectedBusId
            ? busTelemetry.direction
            : tripSelection
        }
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
        onClearItinerary={() => {
          if (railPreview) leaveRailPreview();
          else setShowDetourPlanner(false);
        }}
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
        <div hidden={!!railPreview} className="px-4 pt-1 md:pt-4 pb-3 space-y-2.5 border-b border-slate-100 shrink-0">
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
        <div key={railPreview ? "rail" : "panel"} className="flex-1 overflow-y-auto px-4 pt-3 no-scrollbar bg-[#F8FAFD]">
          {selectedBusId && busTelemetry?.id === selectedBusId ? (
            <BusLiveDetailSheet
              key={busTelemetry.id}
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
            !corridors.length ? (
              <div className="p-5 text-sm text-slate-700" role="status">
                {routeError
                  ? "Data rute belum tersedia. Periksa koneksi dan muat ulang halaman."
                  : "Memuat rute dan halte…"}
              </div>
            ) : railPreview ? (
              <RailRidePanel scene={railPreview} close={leaveRailPreview} recenter={() => {
                if (railPreview.ride) railPreview.ride.follow = true;
                const focus = railPreview.camera(railPreview.frame(Date.now()).distance);
                setFocusRequest(request => request && ({
                  ...request, coord: focus.coordinate, seq: request.seq + 1,
                }));
              }} />
            ) : showDetourPlanner ? (
              <TransitDetourPlanner
                corridors={network}
                mode={mode}
                onMode={changeMode}
                blockedBy={journey?.blockedBy ?? []}
                reportsFresh={fresh}
                originHubId={originHubId}
                destinationHubId={destinationHubId}
                avoidIncidents={avoidIncidents}
                itinerary={activeItinerary}
                onRailFocus={(focus) => {
                  const preview = prepareRailScene(focus);
                  setSnapState("peek");
                  setFocusRequest((prev) => ({
                    preview, routeId: activeItinerary?.id,
                    coord: preview.focus.coordinate,
                    zoom: preview.ride ? 19.75 : 20.45,
                    seq: (prev?.seq ?? 0) + 1,
                  }));
                }}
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
                }}
              />
            ) : selectedCorridor ? (
              <CorridorDetailView
                key={selectedCorridor.code}
                corridor={selectedCorridor}
                tripSelection={tripSelection}
                onTripChange={setTripSelection}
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
                  changeMode("TJ + KRL");
                  setSelectedCorridorCode(null);
                  setShowDetourPlanner(true);
                  setSnapState("half");
                }}
                onJumpToFeedIncidents={() => {
                  setSearchQuery("");
                  setFeedCategoryPreset("incident");
                  setActiveTab("feed");
                }}
              />
            )
          ) : (
            <>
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
                onVoteStillHappening={(id) => vote(id, false)}
                onVoteCleared={(id) => vote(id, true)}
                onAddComment={handleAddComment}
                onViewOnMap={handleViewOnMap}
                onOpenDetour={handleOpenDetourForIncident}
              />
              {more && (
                <button
                  className="w-full p-4 text-sm font-bold text-blue-900"
                  onClick={loadMore}
                >
                  Muat lebih banyak laporan
                </button>
              )}
            </>
          )}
        </div>

        {/* Official TIJE Bottom Navigation Bar with Center Orange Floating CTA */}
        <nav
          aria-label="Navigasi Utama Tije"
          hidden={!!railPreview}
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
