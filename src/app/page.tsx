"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Map,
  MessageSquareText,
  PenLine,
  Radio,
  Search,
  ShieldCheck,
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
  UserProfile,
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
import { getEscalatedIncidents } from "@/lib/hypeEngine";
import {
  DEFAULT_USER_PROFILE,
  getInitials,
  hydrateUserProfileFromFirestore,
  incrementUserStat,
  loadCustomUserThreads,
  loadUserProfile,
  saveCustomUserThreads,
} from "@/lib/userProfileStore";
import {
  findBestTjRoute,
  getSuggestedDetourPair,
} from "@/lib/tjTransitRouter";
import { TjPulseLogo } from "@/components/navigation/TjPulseLogo";
import {
  SpatialMap3D,
  type LiveGpsOverride,
} from "@/components/map/SpatialMap3D";
import { RouteDirectoryPanel } from "@/components/routes/RouteDirectoryPanel";
import { CorridorDetailView } from "@/components/routes/CorridorDetailView";
import { TransitDetourPlanner } from "@/components/routes/TransitDetourPlanner";
import { BusLiveDetailSheet } from "@/components/routes/BusLiveDetailSheet";
import { IncidentBanner } from "@/components/feed/IncidentBanner";
import { SocialFeedView } from "@/components/feed/SocialFeedView";
import { CreateThreadModal } from "@/components/modals/CreateThreadModal";

const SNAP_HEIGHT_CLASS: Record<SnapState, string> = {
  peek: "h-[16vh]",
  half: "h-[50vh]",
  full: "h-[88vh]",
};

function TjPulseWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();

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
  const [userProfile, setUserProfile] =
    useState<UserProfile>(DEFAULT_USER_PROFILE);

  // Hydrate persisted commuter profile, unified threads & live crew broadcasts + real-time Cloud Firestore sync
  useEffect(() => {
    setUserProfile(loadUserProfile());
    setCrewBroadcasts(loadCrewBroadcasts());
    setThreads(loadMergedThreads());

    void hydrateUserProfileFromFirestore().then((cloudProfile) => {
      setUserProfile(cloudProfile);
    });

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

  // Hydrate full 241-route official TransJakarta GTFS dataset on client mount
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
        // Fallback smoothly to initial 6 core corridors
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

  // Transit Detour Planner State
  const [showDetourPlanner, setShowDetourPlanner] = useState(false);
  const [originHubId, setOriginHubId] = useState<HubId>("HUB_BLOK_M");
  const [destinationHubId, setDestinationHubId] =
    useState<HubId>("HUB_BALAI_KOTA");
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

  // Deep-link support from /crew ("Lihat di Peta -> /?corridor=1&bus=bus-1-TJ-0412")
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

  // Touch drag tracking for mobile bottom-sheet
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

  // Reactive escalated incidents for Obsidian Incident Banner
  const escalatedIncidents = useMemo(
    () => getEscalatedIncidents(liveThreads),
    [liveThreads]
  );

  // Reactive Dijkstra itinerary (recomputes automatically when threads or corridors change!)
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

  const selectedCorridor = useMemo(
    () => corridors.find((c) => c.code === selectedCorridorCode) ?? null,
    [corridors, selectedCorridorCode]
  );

  // Handlers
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
    (corridorCode: string, hubId?: HubId) => {
      const pair = getSuggestedDetourPair(corridorCode, hubId);
      setOriginHubId(pair.originHubId);
      setDestinationHubId(pair.destinationHubId);
      setAvoidIncidents(true);
      setSelectedBusId(null);
      setBusTelemetry(null);
      setShowDetourPlanner(true);
      setActiveTab("routes");
      setSnapState("half");
    },
    [setActiveTab]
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
        authorName: userProfile.name,
        authorHandle: userProfile.handle,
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
      setThreads((prev) => {
        const next = [newThread, ...prev];
        saveAllThreads(next);
        return next;
      });
      void syncThreadToFirestore(newThread);
      const existingCustom = loadCustomUserThreads();
      saveCustomUserThreads([newThread, ...existingCustom]);
      setActiveTab("feed");
    },
    [setActiveTab, userProfile.handle, userProfile.name]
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
      if (updated) void syncThreadToFirestore(updated);
      return next;
    });
  }, []);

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
      if (updated) void syncThreadToFirestore(updated);
      return next;
    });
  }, []);

  const handleVoteStillHappening = useCallback((threadId: string) => {
    setUserProfile(incrementUserStat("verificationsCount"));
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
      if (updated) void syncThreadToFirestore(updated);
      return next;
    });
  }, []);

  const handleVoteCleared = useCallback((threadId: string) => {
    setUserProfile(incrementUserStat("verificationsCount"));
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
      if (updated) void syncThreadToFirestore(updated);
      return next;
    });
  }, []);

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
                authorName: userProfile.name,
                authorHandle: userProfile.handle,
                content,
                minutesAgo: 0,
                upvotesCount: 1,
              },
            ],
          };
          return updated;
        });
        saveAllThreads(next);
        if (updated) void syncThreadToFirestore(updated);
        return next;
      });
    },
    [userProfile.handle, userProfile.name]
  );

  const handleUpdateLiveGps = useCallback(
    (override: LiveGpsOverride | null) => {
      setLiveGpsOverride((prev) => {
        if (!prev && override) {
          setUserProfile(incrementUserStat("liveGpsSessions"));
        }
        return override;
      });
    },
    []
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

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-zinc-100">
      {/* Full-Bleed 3D White-Clay Spatial Map */}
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

      {/* Top Floating Monochrome Glass Brand Bar */}
      <header className="fixed top-3 left-3.5 right-3.5 md:right-auto md:w-[440px] md:left-5 z-30 glass-surface rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <TjPulseLogo size={34} className="shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-extrabold tracking-tight text-zinc-950 truncate">
                TJ PULSE 3D
              </h1>
              <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-950 text-white shrink-0">
                100% TJ
              </span>
            </div>
            <p className="text-[10px] text-zinc-500 font-medium truncate">
              Armada 3D · Transit Detour · Linimasa Hype
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/admin"
            title="Dashboard Admin & Moderator"
            aria-label="Buka dashboard admin"
            className="h-8 w-8 rounded-xl bg-white border border-zinc-300 text-zinc-900 inline-flex items-center justify-center hover:bg-zinc-950 hover:text-white hover:border-zinc-950 active:scale-95 transition shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </Link>

          <Link
            href="/crew"
            title="Panel Petugas Armada (Pramudi & Pramugara)"
            aria-label="Buka panel petugas armada"
            className="h-8 px-2.5 rounded-xl bg-white border border-zinc-300 text-zinc-900 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-zinc-950 hover:text-white hover:border-zinc-950 active:scale-95 transition shrink-0"
          >
            <Radio className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Petugas</span>
          </Link>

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
            className="px-3 py-1.5 rounded-xl bg-zinc-950 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-zinc-800 active:scale-95 transition shrink-0"
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>Lapor</span>
          </button>

          <Link
            href="/profile"
            title={`Profil Komuter (${userProfile.name})`}
            aria-label="Buka halaman profil komuter"
            className="h-8 w-8 rounded-xl bg-white border border-zinc-300 text-zinc-950 font-mono text-[11px] font-extrabold flex items-center justify-center hover:bg-zinc-950 hover:text-white hover:border-zinc-950 active:scale-95 transition shrink-0"
          >
            {getInitials(userProfile.name)}
          </Link>
        </div>
      </header>

      {/* Mobile Draggable Bottom-Sheet (< md) -> Desktop Floating Left Glass Panel (>= md) */}
      <section
        aria-label="Panel Navigasi & Linimasa TJ Pulse"
        className={`fixed bottom-0 left-0 right-0 z-30 glass-surface rounded-t-3xl flex flex-col transition-[height] duration-300 ease-out ${SNAP_HEIGHT_CLASS[snapState]} md:fixed md:left-5 md:top-20 md:bottom-5 md:right-auto md:w-[440px] md:h-auto md:rounded-3xl`}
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
          <span className="w-10 h-1 rounded-full bg-zinc-400/80" />
        </div>

        {/* Sticky Sheet Header (Banner + Search + Segmented Control) */}
        <div className="px-3.5 pt-1 md:pt-3.5 pb-2.5 space-y-2.5 border-b border-zinc-200/70 shrink-0">
          {escalatedIncidents.length > 0 && (
            <IncidentBanner
              incidents={escalatedIncidents}
              onViewOnMap={handleViewOnMap}
              onOpenDetour={handleOpenDetourForIncident}
            />
          )}

          {/* Global Search Bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === "routes"
                  ? "Cari koridor, halte BRT, atau jalur TJ..."
                  : "Cari kabar lapangan, koridor, atau kode bus..."
              }
              className="w-full rounded-xl bg-white/90 border border-zinc-200 pl-8 pr-8 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Bersihkan pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-900"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Pill Segmented Control (?tab=routes vs ?tab=feed) */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-zinc-200/75">
            <button
              type="button"
              onClick={() => {
                setActiveTab("routes");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                activeTab === "routes"
                  ? "glass-obsidian text-white"
                  : "text-zinc-700 hover:text-zinc-950"
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              Info &amp; Rute TJ
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedBusId(null);
                setBusTelemetry(null);
                setActiveTab("feed");
              }}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                activeTab === "feed"
                  ? "glass-obsidian text-white"
                  : "text-zinc-700 hover:text-zinc-950"
              }`}
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              Linimasa &amp; Kabar
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto px-3.5 pt-3 no-scrollbar">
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
                originHubId={originHubId}
                destinationHubId={destinationHubId}
                avoidIncidents={avoidIncidents}
                itinerary={activeItinerary}
                onChangeOrigin={setOriginHubId}
                onChangeDestination={setDestinationHubId}
                onSwap={() => {
                  setOriginHubId(destinationHubId);
                  setDestinationHubId(originHubId);
                }}
                onToggleAvoidIncidents={setAvoidIncidents}
                onClose={() => setShowDetourPlanner(false)}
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
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <TjPulseWorkspace />
    </Suspense>
  );
}
