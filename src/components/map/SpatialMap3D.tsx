"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  addDirectionArrows,
  addStopNames,
  tintBaseMap,
  lightBaseMap,
} from "./transitStyle";
import { MapRain } from "./MapRain";
import * as maplibregl from "maplibre-gl";
import { ChevronLeft, Crosshair, Layers, X } from "lucide-react";
import type {
  BusCrewBroadcast,
  BusTelemetrySnapshot,
  LngLat,
  ServiceType,
  SimulatedBus,
  SnapState,
  SocialThread,
  TjCorridor,
  TransitItinerary,
} from "@/types/tj";
import {
  advanceSimulatedBus,
  prepareCorridor,
  stopPlacements,
  telemetryForBus,
  type StopPlacement,
} from "@/lib/busTelemetry";
import { selectTrip } from "@/lib/transitGraph";
import type { RailScene } from "@/lib/railScene";
import { boardingFrame } from "@/lib/boarding";
import {
  AdaptiveGraphics,
  followingLimit,
  initialDistance,
  pixelRatio,
  daylight,
  jakartaHour,
  type Graphics,
  type MapOptions,
} from "@/lib/mapSimulation";
import { FLEET_CODES_BY_CORRIDOR, TJ_HUBS } from "@/data/mockTjData";
import { OPERATIONAL_STATUS_META } from "@/lib/crewStatusStore";
import { dangerBoundary, isThreadDanger } from "@/lib/hypeEngine";
import { interpolateAngle, samplePolylineAtDistance } from "@/lib/geoPolyline";
import {
  hasLiveFix,
  computeDelayMinutes,
  snapCoordinateToRoute,
} from "@/lib/liveGpsEngine";
import { MapControls } from "@/components/navigation/MapControls";

const INITIAL_CENTER: LngLat = [106.823, -6.208];
const INITIAL_ZOOM = 13.8;
const INITIAL_PITCH = 52;
const INITIAL_BEARING = -15;
const BUS_VISIBLE_MIN_ZOOM = 13.8;
const OVERVIEW_STOP_ZOOM = 15.5;

function trackingOffset(
  map: maplibregl.Map,
  snap: SnapState,
): [number, number] {
  const { clientWidth: w, clientHeight: h } = map.getCanvas();
  if (w >= 768) return [198, 0];
  return [-29, Math.round(51 - h * (snap === "peek" ? 0.1 : 0.27))];
}

function matchesOverview(
  c: TjCorridor,
  filter: SpatialMap3DProps["serviceFilter"],
) {
  if (filter === "Semua")
    return (
      c.serviceType === "BRT Utama" || c.serviceType === "Transjabodetabek"
    );
  if (filter === "AMARI 24J") return c.operatingHours.includes("AMARI");
  return c.serviceType === filter;
}

export interface LiveGpsOverride {
  busId: string;
  mode: "demo" | "real";
  isStalled: boolean;
  userCoord?: LngLat;
  speedKmh?: number;
  timestamp?: number;
}

interface SpatialMap3DProps {
  corridors: TjCorridor[];
  threads: SocialThread[];
  crewBroadcasts: Record<string, BusCrewBroadcast>;
  serviceFilter: "Semua" | ServiceType;
  selectedCorridorCode: string | null;
  tripSelection: string;
  selectedBusId: string | null;
  activeItinerary: TransitItinerary | null;
  snapState: SnapState;
  liveGpsOverride: LiveGpsOverride | null;
  focusRequest: {
    preview?: RailScene;
    routeId?: string;
    coord: LngLat;
    zoom?: number;
    seq: number;
  } | null;
  recenterBusSeq: number;
  onSelectCorridor: (code: string | null) => void;
  onSelectBus: (busId: string | null, corridorCode?: string) => void;
  onTelemetryUpdate: (snapshot: BusTelemetrySnapshot | null) => void;
  onSelectIncident: (thread: SocialThread) => void;
  onClearItinerary: () => void;
}

function createBusMarkerElement(
  corridorCode: string,
  color = "#09090B",
  textColor = "#FFFFFF",
): {
  root: HTMLDivElement;
  body: HTMLDivElement;
  ring: HTMLDivElement;
  badge: HTMLDivElement;
} {
  const root = document.createElement("div");
  root.className =
    "relative flex items-center justify-center cursor-pointer select-none";
  root.style.width = "34px";
  root.style.height = "34px";
  root.style.zIndex = "10";

  // Pulsing Selection Ring (hidden unless selected)
  const ring = document.createElement("div");
  ring.className =
    "tj-selection-ring pointer-events-none absolute left-1/2 top-1/2 w-11 h-11 rounded-full border-2 hidden";
  ring.style.borderColor = color;
  ring.style.backgroundColor = `${color}22`;
  root.appendChild(ring);

  // Rotatable Bus Chassis (Official Corridor Color)
  const body = document.createElement("div");
  body.className =
    "relative w-4 h-7 rounded-[5px] border-[1.5px] border-white shadow-[0_3px_10px_rgba(0,0,0,0.35)] flex flex-col items-center justify-between py-0.5 transition-transform duration-75";
  body.style.backgroundColor = color;
  body.innerHTML = `
    <span class="w-2.5 h-1.5 rounded-[2px] bg-white/95 block"></span>
    <span class="w-1.5 h-1 rounded-full bg-white/70 block"></span>
  `;
  root.appendChild(body);

  // Upright Corridor Code Pill (always rotate(0deg), Official Corridor Color)
  const badge = document.createElement("div");
  badge.className =
    "pointer-events-none absolute -top-3.5 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded-full border border-white/90 font-mono text-[9px] font-bold leading-tight shadow-sm whitespace-nowrap";
  badge.style.transform = "rotate(0deg)";
  badge.style.backgroundColor = color;
  badge.style.color = textColor;
  badge.textContent = corridorCode;
  root.appendChild(badge);

  return { root, body, ring, badge };
}

function createIncidentMarkerElement(thread: SocialThread): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  const danger = isThreadDanger(thread);

  if (danger) {
    el.className =
      "group relative flex flex-col items-center cursor-pointer select-none hover:scale-105 transition";
    el.style.zIndex = "40";

    const stopShort = (thread.stopName ?? "Bahaya").toUpperCase();
    el.innerHTML = `
      <div class="relative flex items-center justify-center">
        <span class="motion-safe:animate-ping absolute inline-flex h-11 w-11 rounded-full bg-red-600/45"></span>
        <span class="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-red-600/15 border border-red-500/60 shadow-[0_6px_22px_rgba(220,38,38,0.48)]">
          <svg width="36" height="36" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M14 2.5L26 23.5H2L14 2.5Z" fill="#DC2626" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M14 10V16.2" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="14" cy="20" r="1.5" fill="#FFFFFF"/>
          </svg>
        </span>
      </div>
      <div class="mt-0.5 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DC2626] text-white border border-white/90 shadow-[0_6px_18px_rgba(220,38,38,0.5)]">
        <span class="font-mono text-[9px] font-extrabold tracking-wide whitespace-nowrap"></span>
      </div>
    `;
    const label = `DANGER · K${thread.corridorCode} · ${stopShort}`;
    el.lastElementChild!.firstElementChild!.textContent = label;
    el.setAttribute("aria-label", label);
    return el;
  }

  el.className =
    "group relative flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0E3C8C] text-white border border-white/60 shadow-[0_6px_20px_rgba(14,60,140,0.35)] cursor-pointer select-none hover:scale-105 transition";
  el.style.zIndex = "30";

  const label = `K${thread.corridorCode} · ${(thread.stopName ?? "Kendala").toUpperCase()}`;
  el.innerHTML = `
    <span class="relative flex h-2.5 w-2.5 shrink-0">
      <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F58220] opacity-90"></span>
      <span class="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#F58220]"></span>
    </span>
    <span class="font-mono text-[9px] font-bold tracking-tight whitespace-nowrap"></span>
  `;
  el.lastElementChild!.textContent = label;
  return el;
}

function createTransitEndpointElement(
  badgeText: string,
  subtitle: string,
): HTMLDivElement {
  const badgeBg = badgeText === "A" ? "bg-[#F58220]" : "bg-[#1BAC47]";
  const el = document.createElement("div");
  el.className =
    "flex items-center gap-1.5 px-2 py-1 rounded-full bg-white text-slate-900 border-2 border-[#0E3C8C] shadow-[0_6px_18px_rgba(14,60,140,0.22)] select-none";
  el.style.zIndex = "30";
  el.innerHTML = `
    <span class="w-4 h-4 rounded-full ${badgeBg} text-white font-mono text-[10px] font-bold flex items-center justify-center">${badgeText}</span>
    <span class="text-[10px] font-bold tracking-tight whitespace-nowrap">${subtitle}</span>
  `;
  return el;
}

function createTransferMarkerElement(stopName: string): HTMLDivElement {
  const el = document.createElement("div");
  el.className =
    "flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0E3C8C] text-white border-2 border-white shadow-[0_8px_22px_rgba(14,60,140,0.35)] select-none";
  el.style.zIndex = "30";
  el.innerHTML = `
    <span class="w-3.5 h-3.5 rounded-full border-2 border-white bg-[#F58220] flex items-center justify-center shrink-0">
      <span class="w-1.5 h-1.5 rounded-full bg-white"></span>
    </span>
    <span class="font-mono text-[9px] font-bold tracking-tight whitespace-nowrap">TRANSIT · ${stopName.toUpperCase()}</span>
  `;
  return el;
}

export function SpatialMap3D({
  corridors,
  threads,
  crewBroadcasts,
  serviceFilter,
  selectedCorridorCode,
  selectedBusId,
  tripSelection,
  activeItinerary,
  snapState,
  liveGpsOverride,
  focusRequest,
  recenterBusSeq,
  onSelectCorridor,
  onSelectBus,
  onTelemetryUpdate,
  onSelectIncident,
  onClearItinerary,
}: SpatialMap3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isMapLoadedRef = useRef(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const railRef = useRef<RailScene | undefined>(undefined);
  const [railName, setRailName] = useState("");
  const lastBusClickTsRef = useRef(0);
  const flyToUntilRef = useRef(0);

  const [show3DBuildings, setShow3DBuildings] = useState(true);
  const [graphics, setGraphics] = useState<Graphics>("seimbang");
  const [options, setOptions] = useState<MapOptions>({
    light: "auto",
    rain: false,
    cinema: true,
  });
  const [hour, setHour] = useState(12);
  const phase = options.light === "auto" ? daylight(hour) : options.light;
  const conditions = useRef({
    hour,
    phase,
    options,
    show3DBuildings,
    snapState,
  });
  const originalLayers = useRef<maplibregl.LayerSpecification[]>([]);
  useEffect(() => {
    const sync = () => setHour(jakartaHour(Date.now()));
    sync();
    const timer = window.setInterval(sync, 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    conditions.current = { hour, phase, options, show3DBuildings, snapState };
  }, [hour, phase, options, show3DBuildings, snapState]);
  useEffect(() => {
    if (mapLoaded && mapRef.current)
      lightBaseMap(mapRef.current, originalLayers.current, phase, options.rain);
  }, [mapLoaded, phase, options.rain]);
  const [showAllFleet, setShowAllFleet] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(INITIAL_ZOOM);
  const [autoFollow, setAutoFollow] = useState(true);

  // Refs synced from props for zero-thrashing 60fps RAF loop
  const selectionRef = useRef(tripSelection);
  const selectedCorridorRef = useRef<string | null>(selectedCorridorCode);
  const serviceFilterRef = useRef<"Semua" | ServiceType>(serviceFilter);
  const selectedBusIdRef = useRef<string | null>(selectedBusId);
  const showAllFleetRef = useRef<boolean>(showAllFleet);
  const autoFollowRef = useRef<boolean>(autoFollow);
  const liveGpsOverrideRef = useRef<LiveGpsOverride | null>(liveGpsOverride);
  const crewBroadcastsRef =
    useRef<Record<string, BusCrewBroadcast>>(crewBroadcasts);
  const onSelectBusRef = useRef(onSelectBus);
  const onSelectCorridorRef = useRef(onSelectCorridor);
  const onTelemetryUpdateRef = useRef(onTelemetryUpdate);

  useEffect(() => {
    selectedCorridorRef.current = selectedCorridorCode;
    selectionRef.current = tripSelection;
  }, [selectedCorridorCode, tripSelection]);
  useEffect(() => {
    serviceFilterRef.current = serviceFilter;
  }, [serviceFilter]);
  useEffect(() => {
    selectedBusIdRef.current = selectedBusId;
    if (selectedBusId) {
      setAutoFollow(true);
      autoFollowRef.current = true;
    }
  }, [selectedBusId]);
  useEffect(() => {
    showAllFleetRef.current = showAllFleet;
  }, [showAllFleet]);
  useEffect(() => {
    autoFollowRef.current = autoFollow;
  }, [autoFollow]);
  useEffect(() => {
    liveGpsOverrideRef.current = liveGpsOverride;
  }, [liveGpsOverride]);
  useEffect(() => {
    crewBroadcastsRef.current = crewBroadcasts;
    const selId = selectedBusIdRef.current;
    if (selId) {
      const selBus = busesRef.current.find((b) => b.id === selId);
      if (selBus) {
        onTelemetryUpdateRef.current(buildTelemetrySnapshot(selBus));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [crewBroadcasts]);

  useEffect(() => {
    onSelectBusRef.current = onSelectBus;
    onSelectCorridorRef.current = onSelectCorridor;
    onTelemetryUpdateRef.current = onTelemetryUpdate;
  }, [onSelectBus, onSelectCorridor, onTelemetryUpdate]);

  const preparedMap = useMemo(
    () => new Map(corridors.map((c) => [c.code, prepareCorridor(c)])),
    [corridors],
  );

  const platformsRef = useRef<StopPlacement[]>([]);
  const nearbyStopsRef = useRef<StopPlacement[]>([]);
  const preparedMapRef = useRef(preparedMap);
  useEffect(() => {
    preparedMapRef.current = preparedMap;
  }, [preparedMap]);

  // Deterministic initial fleet stored in ref (zero React state thrashing)
  const busesRef = useRef<SimulatedBus[]>([]);
  const fleetsByCode = useRef(new Map<string, SimulatedBus[]>());
  const busMarkersRef = useRef<
    Map<
      string,
      {
        marker: maplibregl.Marker;
        root: HTMLDivElement;
        body: HTMLDivElement;
        ring: HTMLDivElement;
        badge: HTMLDivElement;
      }
    >
  >(new Map());
  const incidentMarkersRef = useRef<maplibregl.Marker[]>([]);
  const itineraryMarkersRef = useRef<maplibregl.Marker[]>([]);

  const ensureFleetForCorridor = (code: string) => {
    const prep = preparedMapRef.current.get(code);
    if (!prep) return;
    if (fleetsByCode.current.has(code)) return;
    const fleet: SimulatedBus[] = [];

    const clean = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    const fleetCodes =
      FLEET_CODES_BY_CORRIDOR[code] ??
      Array.from(
        { length: Math.max(4, prep.corridor.activeFleetCount) },
        (_, i) => `TJ-${clean}${String(i + 1).padStart(2, "0")}`,
      );
    const half =
      prep.inbound.length > 1
        ? Math.ceil(fleetCodes.length / 2)
        : fleetCodes.length;

    fleetCodes.forEach((busCode, idx) => {
      const isOutbound = idx < half;
      const direction = isOutbound ? "outbound" : "inbound";
      const dirIdx = isOutbound ? idx : idx - half;
      const dirCount = isOutbound ? half : fleetCodes.length - half;
      const totalLen = isOutbound ? prep.outLen : prep.inLen;
      const startDist = initialDistance(dirIdx, dirCount, totalLen);
      const coords = isOutbound ? prep.outbound : prep.inbound;
      const cum = isOutbound ? prep.outCum : prep.inCum;
      const sampled = samplePolylineAtDistance(
        coords,
        cum,
        startDist,
        18,
        prep.laneOffsetMeters,
      );
      const baseSpeed =
        prep.corridor.serviceType === "BRT Utama"
          ? 28 + ((idx * 3) % 8)
          : 22 + ((idx * 3) % 7);

      fleet.push({
        id: `bus-${code}-${busCode}`,
        busCode,
        corridorCode: code,
        direction,
        distanceMeters: startDist,
        speedKmh: baseSpeed,
        baseSpeedKmh: baseSpeed,
        bearing: sampled.bearing,
        coordinate: sampled.coordinate,
        dataSource: "simulation",
        crowdContributors: 0,
        delayMinutes: 0,
        motionStatus: "Melaju stabil",
        isStalled: false,
        dwellRemainingSec: 0,
        lastStoppedIndex: -1,
      });
    });
    fleetsByCode.current.set(code, fleet);
    busesRef.current.push(...fleet);
  };

  useEffect(() => {
    for (const code of ["1", "6A", "6B", "9", "13", "B25"]) {
      ensureFleetForCorridor(code);
    }
    if (selectedCorridorCode) {
      ensureFleetForCorridor(selectedCorridorCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCorridorCode, preparedMap]);

  // Helper to build BusTelemetrySnapshot for selectedBusId (called every 500ms)
  const buildTelemetrySnapshot = (
    bus: SimulatedBus,
  ): BusTelemetrySnapshot | null => {
    const prep = preparedMapRef.current.get(bus.corridorCode);
    if (!prep) return null;

    const snapshot = telemetryForBus(
      bus,
      prep,
      crewBroadcastsRef.current[bus.id] ?? null,
      Date.now(),
    );
    if (bus.dataSource === "live_gps")
      snapshot.fixTimestamp = liveGpsOverrideRef.current?.timestamp;
    return snapshot;
  };

  // Initialize MapLibre instance + 60fps animation loop
  useEffect(() => {
    if (!containerRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
    const quality = new AdaptiveGraphics(
      navigator.hardwareConcurrency || 4,
      (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    );
    setGraphics(quality.level);

    const map = new maplibregl.Map({
      container: containerRef.current,
      pixelRatio: pixelRatio(quality.level, window.devicePixelRatio),
      style: "https://tiles.openfreemap.org/styles/positron",
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      pitch: INITIAL_PITCH,
      bearing: INITIAL_BEARING,
      attributionControl: { compact: true },
    });

    mapRef.current = map;

    let fleetLayer:
      | ReturnType<typeof import("./busFleetLayer").attachFleetLayer>
      | undefined;
    let requestedModels = false;
    let showingPlatforms = false;
    let disposed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let lastFrame = lastTime;
    let lastTelemetrySync = 0;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let shot:
      | { id: string; zoom: number; pitch: number; bearing: number }
      | undefined;
    const cancelShot = () => {
      shot = undefined;
      autoFollowRef.current = false;
      setAutoFollow(false);
    };
    map.on("movestart", (event) => {
      if (event.originalEvent && shot) cancelShot();
    });

    const updateBusRotationsForMapBearing = () => {
      const mapBearing = map.getBearing();
      for (const bus of busesRef.current) {
        const entry = busMarkersRef.current.get(bus.id);
        if (!entry) continue;
        const visualAngle = bus.bearing - mapBearing;
        entry.body.style.transform = `rotate(${visualAngle.toFixed(1)}deg)`;
      }
    };

    map.on("zoom", () => {
      setCurrentZoom(map.getZoom());
    });

    map.on("rotate", updateBusRotationsForMapBearing);

    map.on("dragstart", () => {
      if (railRef.current?.ride) railRef.current.ride.follow = false;
      if (autoFollowRef.current) {
        autoFollowRef.current = false;
        setAutoFollow(false);
      }
    });

    map.on("load", () => {
      if (!map || !map.isStyleLoaded()) return;
      isMapLoadedRef.current = true;
      setMapLoaded(true);

      try {
        const styleLayers = map.getStyle().layers ?? [];
        originalLayers.current = styleLayers;
        tintBaseMap(map, styleLayers);

        const sources = map.getStyle().sources ?? {};
        const vectorSourceId = Object.keys(sources).find(
          (k) => sources[k].type === "vector",
        );
        if (vectorSourceId && !map.getLayer("tj-3d-buildings")) {
          const labelLayer = styleLayers.find(
            (l: maplibregl.LayerSpecification) =>
              l.type === "symbol" && l.layout && "text-field" in l.layout,
          );
          map.addLayer(
            {
              id: "tj-3d-buildings",
              source: vectorSourceId,
              "source-layer": "building",
              type: "fill-extrusion",
              minzoom: 13.5,
              paint: {
                "fill-extrusion-color": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  13.5,
                  "#e0e8f1",
                  17,
                  "#fbfaf7",
                ],
                "fill-extrusion-height": [
                  "coalesce",
                  ["get", "render_height"],
                  ["get", "height"],
                  14,
                ],
                "fill-extrusion-base": [
                  "coalesce",
                  ["get", "render_min_height"],
                  0,
                ],
                "fill-extrusion-opacity": [
                  "interpolate",
                  ["linear"],
                  ["zoom"],
                  13.5,
                  0,
                  15.5,
                  0.78,
                ],
              },
            },
            labelLayer?.id,
          );
        }

        // Corridor polylines source (draw both tracks when dual-track so inbound & outbound match roads)
        const corridorFeatures = corridors.map((c) => ({
          type: "Feature" as const,
          properties: {
            code: c.code,
            name: c.name,
            color: c.color,
          },
          geometry:
            c.isDualTrackGeometry && c.inboundCoordinates.length >= 2
              ? {
                  type: "MultiLineString" as const,
                  coordinates: [c.outboundCoordinates, c.inboundCoordinates],
                }
              : {
                  type: "LineString" as const,
                  coordinates: c.outboundCoordinates,
                },
        }));

        map.addSource("tj-corridors", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: corridorFeatures,
          },
        });

        map.addLayer({
          id: "tj-corridors-casing",
          type: "line",
          source: "tj-corridors",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#FFFFFF",
            "line-width": 6.5,
            "line-opacity": 0.92,
          },
        });

        map.addLayer({
          id: "tj-corridors-line",
          type: "line",
          source: "tj-corridors",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["coalesce", ["get", "color"], "#18181B"],
            "line-width": 3.4,
            "line-opacity": 0.92,
          },
        });

        // Dedicated top-priority layer for the actively selected corridor so overlapping shared roads never cover it
        map.addSource("tj-corridor-active", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "tj-corridor-active-casing",
          type: "line",
          source: "tj-corridor-active",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#FFFFFF",
            "line-width": ["interpolate", ["linear"], ["zoom"], 11, 6, 16, 12],
            "line-opacity": 0.98,
          },
        });
        map.addLayer({
          id: "tj-corridor-active-line",
          type: "line",
          source: "tj-corridor-active",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["coalesce", ["get", "color"], "#09090B"],
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              11,
              3.5,
              16,
              7.5,
            ],
            "line-opacity": 1,
          },
        });

        addDirectionArrows(map);

        // Interactive corridor click & hover
        map.on("mouseenter", "tj-corridors-line", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "tj-corridors-line", () => {
          map.getCanvas().style.cursor = "";
        });
        map.on(
          "click",
          "tj-corridors-line",
          (e: maplibregl.MapLayerMouseEvent) => {
            // Ignore corridor line clicks right after clicking a bus marker sitting on top of the line
            if (performance.now() - lastBusClickTsRef.current < 350) return;
            const feature = e.features?.[0];
            const code = feature?.properties?.code as string | undefined;
            if (code) {
              onSelectCorridorRef.current(code);
            }
          },
        );

        // Stops source (for active corridor)
        map.addSource("tj-stops", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "tj-stops-circle",
          type: "circle",
          source: "tj-stops",
          paint: {
            "circle-radius": ["case", ["get", "terminal"], 7, 4.5],
            "circle-color": "#FFFFFF",
            "circle-stroke-color": "#09090B",
            "circle-stroke-width": 2.2,
          },
        });

        addStopNames(map, styleLayers);

        map.addSource("tj-walks", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "tj-walks-line",
          type: "line",
          source: "tj-walks",
          paint: {
            "line-color": "#475569",
            "line-width": 3,
            "line-dasharray": [1, 1.5],
          },
        });

        map.addSource("danger-zones", {
          type: "geojson", data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "danger-fill", type: "fill", source: "danger-zones",
          paint: { "fill-color": "#DC2626", "fill-opacity": 0.13 },
        });
        map.addLayer({
          id: "danger-outline", type: "line", source: "danger-zones",
          paint: { "line-color": "#DC2626", "line-dasharray": [3, 2], "line-width": 2 },
        });

        map.addSource("krl-stations", {
          type: "geojson", data: { type: "FeatureCollection", features: [] },
        });
        // Multi-leg itinerary sources (Leg 1 solid, Leg 2/3 dashed)
        map.addSource("tj-itinerary-leg1", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "tj-itinerary-leg1-casing",
          type: "line",
          source: "tj-itinerary-leg1",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#FFFFFF",
            "line-width": 9,
            "line-opacity": 0.96,
          },
        });
        map.addLayer({
          id: "tj-itinerary-leg1-line",
          type: "line",
          source: "tj-itinerary-leg1",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["coalesce", ["get", "color"], "#09090B"],
            "line-width": 5.5,
            "line-opacity": 1,
          },
        });

        map.addSource("tj-itinerary-leg2", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "tj-itinerary-leg2-casing",
          type: "line",
          source: "tj-itinerary-leg2",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#FFFFFF",
            "line-width": 8.5,
            "line-opacity": 0.96,
          },
        });
        map.addLayer({
          id: "tj-itinerary-leg2-line",
          type: "line",
          source: "tj-itinerary-leg2",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ["coalesce", ["get", "color"], "#18181B"],
            "line-width": 5,
            "line-dasharray": [2.5, 1.5],
            "line-opacity": 1,
          },
        });
        map.addLayer({
          id: "krl-stations", type: "circle", source: "krl-stations",
          paint: {
            "circle-color": "#ffffff", "circle-stroke-color": ["get", "color"],
            "circle-stroke-width": 2,
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 2, 14, 5],
          },
        });
        if (map.getStyle().glyphs) map.addLayer({
          id: "krl-station-names", type: "symbol", source: "krl-stations", minzoom: 11,
          layout: {
            "text-field": ["get", "name"], "text-size": 12,
            "text-anchor": "top", "text-offset": [0, 0.85],
            "text-font": ["Noto Sans Regular"],
          },
          paint: { "text-color": "#142e51", "text-halo-width": 2, "text-halo-color": "#fff" },
        });
      } catch {
        // Defensive catch if style is mid-transition
      }

      // Start single 60fps animation loop
      let lastFix: LiveGpsOverride | null = null;
      let followedDistance = -1;
      let followedScene: RailScene | undefined;
      let snapped: ReturnType<typeof snapCoordinateToRoute> | null = null;
      const tick = (now: number) => {
        const interval = now - lastFrame;
        lastFrame = now;
        const zoom = map.getZoom();
        const activeCode = selectedCorridorRef.current;
        const selBusId = selectedBusIdRef.current;
        const allFleet = showAllFleetRef.current;
        const shouldShowBuses =
          zoom >= BUS_VISIBLE_MIN_ZOOM &&
          (Boolean(activeCode) || allFleet || Boolean(selBusId));
        const previousQuality = quality.level;
        if (shouldShowBuses || map.isMoving()) quality.sample(interval);
        if (previousQuality !== quality.level) {
          map.setPixelRatio(pixelRatio(quality.level, window.devicePixelRatio));
          setGraphics(quality.level);
        }
        // Keep the simulation advancing when zoomed out, without doing
        // invisible fleet and DOM work at the screen's full refresh rate.
        const minimumInterval =
          !railRef.current?.ride && !shouldShowBuses && !busMarkersRef.current.size
            ? 80
            : quality.level === "hemat"
              ? 32
              : quality.level === "seimbang"
                ? 21
                : 0;
        if (now - lastTime < minimumInterval) {
          rafId = requestAnimationFrame(tick);
          return;
        }
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;
        const mapBearing = map.getBearing();
        const bounds = map.getBounds();
        const sw = bounds.getSouthWest();
        const ne = bounds.getNorthEast();
        const padLng = (ne.lng - sw.lng) * 0.1;
        const padLat = (ne.lat - sw.lat) * 0.1;
        const minLng = sw.lng - padLng;
        const maxLng = ne.lng + padLng;
        const minLat = sw.lat - padLat;
        const maxLat = ne.lat + padLat;

        const gpsOverride = liveGpsOverrideRef.current;

        const tilted = map.getPitch() > 10;
        const preview = railRef.current;
        const frame = preview?.ride?.unavailable ? undefined : preview?.frame(Date.now());
        const ride = preview?.ride;
        if (preview && frame && ride?.follow && tilted && zoom >= 15.5 && !map.isMoving() &&
            (followedScene !== preview || followedDistance !== frame.distance)) {
          const target = preview.camera(frame.distance);
          if (!reduceMotion.matches || followedScene !== preview ||
              Math.abs(followedDistance-frame.distance) > 60) {
            map.easeTo({
              center: target.coordinate, bearing: target.bearing + 150,
              offset: trackingOffset(map, conditions.current.snapState), duration: 0,
            });
            followedScene = preview;
            followedDistance = frame.distance;
          }
        }
        const showRail = preview && frame && tilted && zoom >= 15.5 &&
          preview.near(map.getCenter().toArray(), frame.distance);
        const useModels = shouldShowBuses && zoom >= 14.5 && tilted;
        const browseStops =
          !activeCode &&
          tilted &&
          zoom >= OVERVIEW_STOP_ZOOM &&
          nearbyStopsRef.current.length > 0;
        if ((useModels || browseStops || showRail) && !requestedModels) {
          requestedModels = true;
          import("./busFleetLayer")
            .then(({ attachFleetLayer }) => {
              if (!disposed) fleetLayer = attachFleetLayer(map);
            })
            .catch(() => {
              // Keep the clickable 2D marker when the optional renderer is unavailable.
            });
        }
        fleetLayer?.begin();
        if (showRail && fleetLayer) fleetLayer.addRail(preview, frame);
        const environment = conditions.current;
        fleetLayer?.conditions(
          environment.hour,
          environment.phase,
          environment.options.rain,
          quality.level,
        );
        if (browseStops && fleetLayer) {
          for (const stop of nearbyStopsRef.current) fleetLayer.addStop(stop);
        }
        const showPlatforms = Boolean(
          useModels && fleetLayer && platformsRef.current.length,
        );
        if (
          showingPlatforms !== showPlatforms &&
          map.getLayer("tj-stops-circle")
        ) {
          showingPlatforms = showPlatforms;
          map.setLayoutProperty(
            "tj-stops-circle",
            "visibility",
            showPlatforms ? "none" : "visible",
          );
          if (map.getLayer("tj-stop-names")) {
            map.setLayoutProperty(
              "tj-stop-names",
              "text-radial-offset",
              showPlatforms ? 2.3 : 1.05,
            );
          }
        }
        if (useModels && fleetLayer) {
          for (const platform of platformsRef.current) {
            const [lng, lat] = platform.coordinate;
            if (
              lng >= minLng &&
              lng <= maxLng &&
              lat >= minLat &&
              lat <= maxLat
            ) {
              fleetLayer.addStop(platform);
            }
          }
        }

        // Each corridor follows its own directed fleet.
        const buses = busesRef.current;
        for (let i = 0; i < buses.length; i++) {
          const bus = buses[i];
          const prep = preparedMapRef.current.get(bus.corridorCode);
          if (!prep) continue;

          const isOut = bus.direction === "outbound";
          const previousDistance = bus.distanceMeters;
          const coords = isOut ? prep.outbound : prep.inbound;
          const cum = isOut ? prep.outCum : prep.inCum;

          const fix =
            gpsOverride?.busId === bus.id && selBusId === bus.id
              ? gpsOverride
              : null;
          if (fix && fix !== lastFix) {
            lastFix = fix;
            snapped =
              fix.mode === "real" && fix.userCoord
                ? snapCoordinateToRoute(fix.userCoord, coords, cum)
                : null;
          }
          const live =
            fix?.mode === "real" &&
            snapped &&
            hasLiveFix(snapped.offsetMeters, fix.timestamp ?? 0, Date.now());
          bus.dataSource = live
            ? "live_gps"
            : fix?.mode === "demo"
              ? "demo"
              : "simulation";
          bus.crowdContributors = live ? 1 : 0;
          bus.isStalled = fix?.mode === "demo" && fix.isStalled;

          // Realistic per-halte stop & dwell behavior + Official Crew Status Override (BBM / EV / Break / Trouble)
          const crewInfo = crewBroadcastsRef.current[bus.id];
          const hasCrewHold = Boolean(
            crewInfo && crewInfo.status !== "operating",
          );
          if (live && snapped) {
            // A measured position takes precedence over simulated stop timers.
            bus.distanceMeters = snapped.distanceMeters;
            bus.dwellRemainingSec = 0;
            bus.lastStoppedIndex = -1;
            bus.speedKmh = fix.speedKmh ?? bus.speedKmh;
            bus.motionStatus = "Melaju stabil";
          } else if (!hasCrewHold) {
            let limit = bus.isStalled ? 2.5 : bus.baseSpeedKmh;
            if (bus.dwellRemainingSec <= dt + 1e-8) {
              limit = Math.min(
                limit,
                followingLimit(
                  bus,
                  fleetsByCode.current.get(bus.corridorCode) ?? [],
                  isOut ? prep.outLen : prep.inLen,
                  prep.inbound.length > 1,
                  dt,
                ),
              );
            }
            advanceSimulatedBus(bus, prep, dt, limit);
          }
          if (hasCrewHold && crewInfo) {
            bus.speedKmh = 0;
            bus.motionStatus =
              OPERATIONAL_STATUS_META[crewInfo.status].motionStatus;
          }
          const scheduledStop =
            bus.motionStatus === "Berhenti di halte" ||
            bus.motionStatus === "Mendekati halte" ||
            bus.motionStatus === "Menambah kecepatan";
          bus.delayMinutes = computeDelayMinutes(
            bus.baseSpeedKmh,
            scheduledStop || hasCrewHold ? bus.baseSpeedKmh : bus.speedKmh,
            bus.isStalled,
            0,
          );

          const nextIsOut = bus.direction === "outbound";
          const moved =
            previousDistance !== bus.distanceMeters || isOut !== nextIsOut;
          if (moved) {
            const sampled = samplePolylineAtDistance(
              nextIsOut ? prep.outbound : prep.inbound,
              nextIsOut ? prep.outCum : prep.inCum,
              bus.distanceMeters,
              18,
              prep.laneOffsetMeters,
            );
            bus.coordinate = sampled.coordinate;
            bus.bearing =
              bus.dwellRemainingSec > 0 || nextIsOut !== isOut
                ? sampled.bearing
                : interpolateAngle(
                    bus.bearing,
                    sampled.bearing,
                    Math.min(1, dt * 8),
                  );
          }

          // Route-triggered activation + Zoom LOD + Viewport Culling
          const activeServiceFilter = serviceFilterRef.current;
          const matchesServiceFilter =
            activeServiceFilter === "Semua"
              ? true
              : activeServiceFilter === "AMARI 24J"
                ? prep.corridor.operatingHours.includes("AMARI")
                : prep.corridor.serviceType === activeServiceFilter;
          const matchesFilter =
            (allFleet && matchesServiceFilter) ||
            (bus.corridorCode === activeCode &&
              bus.direction === selectionRef.current) ||
            bus.id === selBusId;
          const inViewport =
            bus.coordinate[0] >= minLng &&
            bus.coordinate[0] <= maxLng &&
            bus.coordinate[1] >= minLat &&
            bus.coordinate[1] <= maxLat;

          const visible = shouldShowBuses && matchesFilter && inViewport;
          const existing = busMarkersRef.current.get(bus.id);

          if (visible) {
            if (!existing) {
              const { root, body, ring, badge } = createBusMarkerElement(
                bus.corridorCode,
                prep.corridor.color,
                prep.corridor.textColor,
              );
              const stopCanvasEvent = (ev: Event) => {
                ev.stopPropagation();
              };
              root.addEventListener("pointerdown", stopCanvasEvent);
              root.addEventListener("mousedown", stopCanvasEvent);
              root.addEventListener("click", (ev) => {
                ev.stopPropagation();
                ev.preventDefault();
                lastBusClickTsRef.current = performance.now();
                onSelectBusRef.current(bus.id, bus.corridorCode);
              });
              const marker = new maplibregl.Marker({
                element: root,
                anchor: "center",
              })
                .setLngLat(bus.coordinate)
                .addTo(map);
              busMarkersRef.current.set(bus.id, {
                marker,
                root,
                body,
                ring,
                badge,
              });
            }

            const entry = busMarkersRef.current.get(bus.id)!;
            if (existing && moved) entry.marker.setLngLat(bus.coordinate);
            const platform =
              bus.motionStatus === "Berhenti di halte"
                ? stopPlacements(prep, bus.direction)[bus.lastStoppedIndex]
                : undefined;
            if (platform && useModels && allFleet && !activeCode) {
              fleetLayer?.serveStop(platform);
            }
            if (!existing || moved) {
              const visualAngle = bus.bearing - mapBearing;
              entry.body.style.transform = `rotate(${visualAngle.toFixed(1)}deg)`;
            }

            // Reflect Official Crew Broadcast tag on marker badge (e.g., "1 · CAS EV", "1 · BBM", "1 · BREAK", "1 · TROUBLE")
            if (hasCrewHold && crewInfo) {
              const shortTag =
                OPERATIONAL_STATUS_META[crewInfo.status].shortTag;
              const nextLabel = shortTag
                ? `${bus.corridorCode} · ${shortTag}`
                : bus.corridorCode;
              if (entry.badge.textContent !== nextLabel) {
                entry.badge.textContent = nextLabel;
                entry.badge.style.backgroundColor = "#09090B";
                entry.badge.style.color = "#FFFFFF";
              }
            } else if (platform) {
              const frame = boardingFrame(bus.dwellRemainingSec, platform);
              const activity =
                selBusId !== bus.id
                  ? ""
                  : frame.open < 1 && bus.dwellRemainingSec < 1
                    ? "Tutup pintu · "
                    : frame.open < 1
                      ? "Buka pintu · "
                      : platform.dropoff && frame.off < 1
                        ? "Turun · "
                        : platform.pickup && frame.on < 1
                          ? "Naik · "
                          : "";
              const label =
                bus.corridorCode +
                " · " +
                activity +
                Math.ceil(bus.dwellRemainingSec) +
                " dtk";
              if (entry.badge.textContent !== label) {
                entry.badge.textContent = label;
                entry.badge.style.backgroundColor = "#006952";
                entry.badge.style.color = "#FFFFFF";
              }
            } else if (entry.badge.textContent !== bus.corridorCode) {
              entry.badge.textContent = bus.corridorCode;
              entry.badge.style.backgroundColor = prep.corridor.color;
              entry.badge.style.color = prep.corridor.textColor;
            }

            const isSelected = bus.id === selBusId;
            const modeled =
              useModels &&
              fleetLayer?.add(bus, prep.corridor.serviceType, isSelected);
            entry.body.style.visibility = modeled ? "hidden" : "visible";
            entry.badge.style.top = modeled
              ? isSelected
                ? "-35px"
                : "-21px"
              : "";
            entry.root.style.zIndex = isSelected ? "20" : "10";
            if (isSelected) {
              entry.ring.classList.remove("hidden");
            } else {
              entry.ring.classList.add("hidden");
            }
          } else if (existing) {
            existing.marker.remove();
            busMarkersRef.current.delete(bus.id);
          }
        }

        fleetLayer?.end();

        // Only borrow the camera when tracking a selected simulated bus.
        // A drag, wheel or pinch hands control back immediately.
        const tracked = selBusId
          ? buses.find((b) => b.id === selBusId)
          : undefined;
        const cinema =
          environment.options.cinema &&
          environment.show3DBuildings &&
          (environment.snapState !== "full" ||
            map.getCanvas().clientWidth >= 768) &&
          autoFollowRef.current &&
          !reduceMotion.matches &&
          useModels;
        const arriving =
          tracked?.motionStatus === "Berhenti di halte" &&
          tracked.dataSource !== "live_gps";
        if (shot && (!cinema || !arriving || shot.id !== selBusId)) {
          if (
            tracked &&
            shot.id === selBusId &&
            environment.show3DBuildings &&
            autoFollowRef.current
          ) {
            map.easeTo({
              center: tracked.coordinate,
              offset: trackingOffset(map, environment.snapState),
              zoom: shot.zoom,
              bearing: shot.bearing,
              pitch: shot.pitch,
              duration: reduceMotion.matches ? 0 : 850,
            });
            flyToUntilRef.current = now + 900;
          }
          shot = undefined;
        }
        if (
          !shot &&
          cinema &&
          tracked &&
          arriving &&
          tracked.dwellRemainingSec > 2.4 &&
          now >= flyToUntilRef.current &&
          !map.isMoving()
        ) {
          const prep = preparedMapRef.current.get(tracked.corridorCode);
          const platform =
            prep &&
            stopPlacements(prep, tracked.direction)[tracked.lastStoppedIndex];
          if (platform) {
            shot = {
              id: tracked.id,
              zoom,
              bearing: mapBearing,
              pitch: map.getPitch(),
            };
            const width = map.getCanvas().clientWidth;
            const available = width - (width < 768 ? 90 : 560);
            map.easeTo({
              center: tracked.coordinate,
              zoom: Math.min(
                20.8,
                20.1 + Math.log2(Math.max(200, available) / 300),
              ),
              pitch: 54,
              bearing: platform.bearing - 74 * platform.side,
              offset: trackingOffset(map, environment.snapState),
              duration: 950,
            });
          }
        }
        // Sync telemetry to React state ONLY every 500ms for selectedBusId
        if (selBusId && now - lastTelemetrySync >= 500) {
          lastTelemetrySync = now;
          const selBus = tracked;
          if (selBus) {
            const snapshot = buildTelemetrySnapshot(selBus);
            onTelemetryUpdateRef.current(snapshot);
            const offset = trackingOffset(map, environment.snapState);
            const projected = map.project(selBus.coordinate);
            const canvas = map.getCanvas();
            if (
              !shot &&
              autoFollowRef.current &&
              now >= flyToUntilRef.current &&
              Math.hypot(
                projected.x - canvas.clientWidth / 2 - offset[0],
                projected.y - canvas.clientHeight / 2 - offset[1],
              ) > 0.5
            ) {
              map.easeTo({
                center: selBus.coordinate,
                offset,
                duration: 450,
                easing: (t: number) => t,
              });
            }
          }
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      isMapLoadedRef.current = false;
      setMapLoaded(false);
      for (const entry of busMarkersRef.current.values()) {
        entry.marker.remove();
      }
      busMarkersRef.current.clear();
      for (const m of incidentMarkersRef.current) m.remove();
      incidentMarkersRef.current = [];
      for (const m of itineraryMarkersRef.current) m.remove();
      itineraryMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Toggle 3D Perspective <-> 2D Top-Down view (pitch 0, bearing 0)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    try {
      if (map.getLayer("tj-3d-buildings")) {
        map.setLayoutProperty(
          "tj-3d-buildings",
          "visibility",
          show3DBuildings ? "visible" : "none",
        );
      }
      map.easeTo({
        pitch: show3DBuildings ? INITIAL_PITCH : 0,
        bearing: show3DBuildings ? INITIAL_BEARING : 0,
        duration: 550,
      });
    } catch {
      // ignore
    }
  }, [mapLoaded, show3DBuildings]);

  // The overview shares one model per station. Only scan the network when
  // the camera settles, never in the animation loop.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || selectedCorridorCode || activeItinerary) return;
    let catalog: StopPlacement[] | undefined;
    const refresh = () => {
      if (map.getZoom() < OVERVIEW_STOP_ZOOM || map.getPitch() <= 10) return;
      if (!catalog) {
        const unique = new Map<string, StopPlacement>();
        for (const prep of preparedMap.values()) {
          const c = prep.corridor;
          if (!matchesOverview(c, serviceFilter)) continue;
          for (const dir of ["outbound", "inbound"]) {
            if (dir === "inbound" && !prep.inbound.length) continue;
            stopPlacements(prep, dir).forEach((placement) => {
              const id = placement.station;
              if (!unique.has(id)) unique.set(id, placement);
            });
          }
        }
        catalog = [...unique.values()];
      }
      const bounds = map.getBounds();
      nearbyStopsRef.current = catalog.filter((stop) =>
        bounds.contains(stop.coordinate),
      );
    };
    refresh();
    map.on("moveend", refresh);
    return () => {
      map.off("moveend", refresh);
      nearbyStopsRef.current = [];
    };
  }, [
    mapLoaded,
    selectedCorridorCode,
    activeItinerary,
    preparedMap,
    serviceFilter,
  ]);

  // Update corridor GeoJSON source, highlight & stop markers when corridors/selection change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    try {
      // Strictly render only routes matching the active serviceFilter (never leak other categories onto the map)
      const corridorsSrc = map.getSource("tj-corridors") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (corridorsSrc) {
        const visibleCorridors = corridors.filter((c) => {
          if (selectedCorridorCode && c.code === selectedCorridorCode) {
            return true;
          }
          return matchesOverview(c, serviceFilter);
        });
        corridorsSrc.setData({
          type: "FeatureCollection",
          features: visibleCorridors.map((c) => ({
            type: "Feature" as const,
            properties: {
              code: c.code,
              name: c.name,
              color: c.color,
            },
            geometry:
              c.isDualTrackGeometry && c.inboundCoordinates.length >= 2
                ? {
                    type: "MultiLineString" as const,
                    coordinates: [c.outboundCoordinates, c.inboundCoordinates],
                  }
                : {
                    type: "LineString" as const,
                    coordinates: c.outboundCoordinates,
                  },
          })),
        });
      }

      if (map.getLayer("tj-corridors-line")) {
        if (activeItinerary) {
          map.setPaintProperty("tj-corridors-casing", "line-opacity", 0.2);
          map.setPaintProperty("tj-corridors-line", "line-color", [
            "coalesce",
            ["get", "color"],
            "#52525B",
          ]);
          map.setPaintProperty("tj-corridors-line", "line-width", 2.2);
          map.setPaintProperty("tj-corridors-line", "line-opacity", 0.2);
        } else if (selectedCorridorCode) {
          map.setPaintProperty("tj-corridors-casing", "line-opacity", 0.25);
          map.setPaintProperty("tj-corridors-line", "line-color", [
            "coalesce",
            ["get", "color"],
            "#09090B",
          ]);
          map.setPaintProperty("tj-corridors-line", "line-width", 2.2);
          map.setPaintProperty("tj-corridors-line", "line-opacity", 0.22);
        } else {
          map.setPaintProperty("tj-corridors-casing", "line-opacity", 0.92);
          map.setPaintProperty("tj-corridors-line", "line-color", [
            "coalesce",
            ["get", "color"],
            "#52525B",
          ]);
          map.setPaintProperty("tj-corridors-line", "line-width", 3.4);
          map.setPaintProperty("tj-corridors-line", "line-opacity", 0.92);
        }
      }

      // Render active corridor on dedicated top layer so it always sits above any overlapping shared-road routes
      const activeCorridorSrc = map.getSource("tj-corridor-active") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (activeCorridorSrc) {
        const activeCorridor =
          selectedCorridorCode && !activeItinerary
            ? corridors.find((c) => c.code === selectedCorridorCode)
            : undefined;
        activeCorridorSrc.setData({
          type: "FeatureCollection",
          features: activeCorridor
            ? [
                {
                  type: "Feature" as const,
                  properties: {
                    code: activeCorridor.code,
                    name: activeCorridor.name,
                    color: activeCorridor.color,
                  },
                  geometry: {
                    type: "LineString" as const,
                    coordinates: selectTrip(activeCorridor, tripSelection)
                      .coordinates,
                  },
                },
              ]
            : [],
        });
      }

      if (map.getLayer("tj-stops-circle")) {
        const activeCorridor = corridors.find(
          (c) => c.code === selectedCorridorCode,
        );
        map.setPaintProperty(
          "tj-stops-circle",
          "circle-stroke-color",
          activeCorridor?.color ?? "#09090B",
        );
      }

      const activePrep = selectedCorridorCode
        ? preparedMap.get(selectedCorridorCode)
        : undefined;
      platformsRef.current =
        activePrep && !activeItinerary
          ? stopPlacements(activePrep, tripSelection)
          : [];
      const stopsSource = map.getSource("tj-stops") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (stopsSource) {
        const activeCorridor = corridors.find(
          (c) => c.code === selectedCorridorCode,
        );
        const features =
          activeCorridor && !activeItinerary
            ? selectTrip(activeCorridor, tripSelection).stops.map(
                (s, index, sequence) => ({
                  type: "Feature" as const,
                  properties: {
                    name: s.name,
                    terminal: index === 0 || index === sequence.length - 1,
                  },
                  geometry: {
                    type: "Point" as const,
                    coordinates: s.coordinate,
                  },
                }),
              )
            : [];
        stopsSource.setData({ type: "FeatureCollection", features });
      }

      // Fly to selected corridor when selected (and no active itinerary overriding)
      if (selectedCorridorCode && !activeItinerary && !selectedBusId) {
        const activeCorridor = corridors.find(
          (c) => c.code === selectedCorridorCode,
        );
        if (activeCorridor && activeCorridor.stops.length > 0) {
          const sequence = selectTrip(activeCorridor, tripSelection).stops;
          const midStop = sequence[Math.floor(sequence.length / 2)];
          map.flyTo({
            center: midStop.coordinate,
            zoom: 15.0,
            pitch: show3DBuildings ? 55 : 0,
            duration: 900,
          });
        }
      }
    } catch {
      // ignore
    }
  }, [
    mapLoaded,
    serviceFilter,
    selectedCorridorCode,
    tripSelection,
    activeItinerary,
    selectedBusId,
    corridors,
    preparedMap,
  ]);

  // Render active incident radar pins (z-30)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    for (const m of incidentMarkersRef.current) m.remove();
    incidentMarkersRef.current = [];

    const activeIncidents = threads.flatMap((t) => {
      if (t.archived || t.category !== "incident" || t.status !== "active") return [];
      const coordinate = t.coordinate ?? (t.hubId && TJ_HUBS[t.hubId]?.coordinate);
      return coordinate ? [{ ...t, coordinate }] : [];
    });
    map.getSource<maplibregl.GeoJSONSource>("danger-zones")?.setData({
      type: "FeatureCollection",
      features: activeIncidents.filter(isThreadDanger).map((t) => ({
        type: "Feature", properties: {},
        geometry: { type: "Polygon", coordinates: [dangerBoundary(t.coordinate)] },
      })),
    });

    for (const inc of activeIncidents) {
      const el = createIncidentMarkerElement(inc);
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onSelectIncident(inc);
      });
      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat(inc.coordinate)
        .addTo(map);
      incidentMarkersRef.current.push(marker);
    }
  }, [mapLoaded, threads, onSelectIncident]);

  // Render Multi-Leg Transit Itinerary polylines + markers + dynamic padding fitBounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    for (const m of itineraryMarkersRef.current) m.remove();
    itineraryMarkersRef.current = [];

    try {
      const leg1Src = map.getSource("tj-itinerary-leg1") as
        | maplibregl.GeoJSONSource
        | undefined;
      const leg2Src = map.getSource("tj-itinerary-leg2") as
        | maplibregl.GeoJSONSource
        | undefined;

      const walkSource = map.getSource("tj-walks") as
        | maplibregl.GeoJSONSource
        | undefined;
      const walks = activeItinerary
        ? [
            activeItinerary.startWalk,
            ...activeItinerary.transfers.map((t) => t.walk),
            activeItinerary.endWalk,
          ]
        : [];
      map.getSource<maplibregl.GeoJSONSource>("krl-stations")?.setData({
        type: "FeatureCollection",
        features: activeItinerary?.legs.flatMap((leg) =>
          leg.railStops?.map((stop, i) => ({
            type: "Feature" as const, properties: {name: leg.stopNames[i], color: leg.color},
            geometry: {type: "Point" as const, coordinates: leg.coordinates[stop.index]},
          })) ?? []) ?? [],
      });
      walkSource?.setData({
        type: "FeatureCollection",
        features: walks.flatMap((walk) =>
          walk
            ? [
                {
                  type: "Feature" as const,
                  properties: {},
                  geometry: {
                    type: "LineString" as const,
                    coordinates: [walk.from, walk.to],
                  },
                },
              ]
            : [],
        ),
      });
      if (!activeItinerary) {
        leg1Src?.setData({ type: "FeatureCollection", features: [] });
        leg2Src?.setData({ type: "FeatureCollection", features: [] });
        return;
      }

      const leg1 = activeItinerary.legs[0];
      const otherLegs = activeItinerary.legs.slice(1);

      leg1Src?.setData({
        type: "FeatureCollection",
        features: leg1
          ? [
              {
                type: "Feature",
                properties: {
                  corridorCode: leg1.corridorCode,
                  color: leg1.color,
                },
                geometry: { type: "LineString", coordinates: leg1.coordinates },
              },
            ]
          : [],
      });

      leg2Src?.setData({
        type: "FeatureCollection",
        features: otherLegs.map((l) => ({
          type: "Feature",
          properties: {
            corridorCode: l.corridorCode,
            color: l.color,
          },
          geometry: { type: "LineString", coordinates: l.coordinates },
        })),
      });

      // Add Origin (A), Destination (B), and Transfer markers (z-30)
      const allCoords: LngLat[] = [];
      if (activeItinerary.startWalk)
        allCoords.push(activeItinerary.startWalk.from);
      for (const leg of activeItinerary.legs) {
        for (const c of leg.coordinates) allCoords.push(c);
      }

      if (activeItinerary.endWalk) allCoords.push(activeItinerary.endWalk.to);
      if (allCoords.length >= 2) {
        const startEl = createTransitEndpointElement(
          "A",
          activeItinerary.originName,
        );
        const startMarker = new maplibregl.Marker({
          element: startEl,
          anchor: "bottom",
        })
          .setLngLat(allCoords[0])
          .addTo(map);
        itineraryMarkersRef.current.push(startMarker);

        const endEl = createTransitEndpointElement(
          "B",
          activeItinerary.destinationName,
        );
        const endMarker = new maplibregl.Marker({
          element: endEl,
          anchor: "bottom",
        })
          .setLngLat(allCoords[allCoords.length - 1])
          .addTo(map);
        itineraryMarkersRef.current.push(endMarker);
      }

      for (const tr of activeItinerary.transfers) {
        const trEl = createTransferMarkerElement(tr.stopName);
        const trMarker = new maplibregl.Marker({
          element: trEl,
          anchor: "bottom",
        })
          .setLngLat(tr.coordinate)
          .addTo(map);
        itineraryMarkersRef.current.push(trMarker);
      }

      // Fit bounds with dynamic mobile bottom-sheet padding & desktop left-panel padding
      if (allCoords.length >= 2 && !(focusRequest?.preview && focusRequest.routeId === activeItinerary.id)) {
        const bounds = new maplibregl.LngLatBounds(allCoords[0], allCoords[0]);
        for (const c of allCoords) bounds.extend(c);

        const isDesktop =
          typeof window !== "undefined" && window.innerWidth >= 768;
        const vh = typeof window !== "undefined" ? window.innerHeight : 844;
        const bottomPad = isDesktop
          ? 70
          : snapState === "peek"
            ? Math.round(vh * 0.2)
            : snapState === "half"
              ? Math.round(vh * 0.54)
              : Math.round(vh * 0.62);

        map.fitBounds(bounds, {
          padding: {
            top: 84,
            right: 60,
            bottom: bottomPad,
            left: isDesktop ? 475 : 44,
          },
          pitch: show3DBuildings ? 45 : 0,
          duration: 950,
          maxZoom: 15.2,
        });
      }
    } catch {
      // ignore
    }
  }, [mapLoaded, activeItinerary, snapState, focusRequest?.preview]);

  // Handle explicit focus requests (e.g. clicking "Lihat Peta" on IncidentBanner)
  const appliedFocus = useRef<SpatialMap3DProps["focusRequest"]>(null);
  useEffect(() => {
    const preview = activeItinerary && focusRequest?.routeId === activeItinerary.id
      ? focusRequest.preview : undefined;
    railRef.current = preview;
    setRailName(preview?.name ?? "");
  }, [focusRequest, activeItinerary]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapLoaded || !map) return;
    if (map.getLayer("tj-3d-buildings"))
      map.setLayoutProperty("tj-3d-buildings", "visibility", show3DBuildings && !railName ? "visible" : "none");
    for (const marker of itineraryMarkersRef.current)
      marker.getElement().style.visibility = railName ? "hidden" : "";
  }, [mapLoaded, railName, show3DBuildings, activeItinerary, snapState]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !focusRequest || appliedFocus.current === focusRequest) return;
    const preview = focusRequest.preview;
    if (preview && focusRequest.routeId !== activeItinerary?.id) return;
    if (preview && !show3DBuildings) {
      setShow3DBuildings(true);
      return;
    }
    appliedFocus.current = focusRequest;
    const camera = preview?.ride ? preview.camera(preview.frame(Date.now()).distance) : undefined;
    map.flyTo({
      center: camera?.coordinate ?? focusRequest.coord,
      offset: trackingOffset(map, snapState),
      zoom: focusRequest.zoom ?? 15.2,
      bearing: camera ? camera.bearing + 150 :
        preview ? preview.focus.bearing + (preview.end ? 30 : -150) : map.getBearing(),
      pitch: preview ? 58 : show3DBuildings ? 55 : 0,
      duration: camera && map.getZoom() >= 18 ? 0 : 850,
    });
  }, [focusRequest, mapLoaded, show3DBuildings]);

  // Immediate telemetry push when selectedBusId changes or recenterBusSeq increments
  useEffect(() => {
    if (!selectedBusId) {
      onTelemetryUpdate(null);
      return;
    }
    const selBus = busesRef.current.find((b) => b.id === selectedBusId);
    if (selBus) {
      onTelemetryUpdate(buildTelemetrySnapshot(selBus));
      setAutoFollow(true);
      autoFollowRef.current = true;
      const map = mapRef.current;
      if (map && isMapLoadedRef.current) {
        flyToUntilRef.current = performance.now() + 900;
        map.flyTo({
          center: selBus.coordinate,
          offset: trackingOffset(map, snapState),
          zoom: Math.max(map.getZoom(), show3DBuildings ? 17 : 15.4),
          pitch: show3DBuildings ? 58 : 0,
          duration: 750,
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBusId, recenterBusSeq, preparedMap]);

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 250 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 250 });
  const handleResetCamera = () => {
    mapRef.current?.flyTo({
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      pitch: show3DBuildings ? INITIAL_PITCH : 0,
      bearing: show3DBuildings ? INITIAL_BEARING : 0,
      duration: 800,
    });
  };

  const showZoomLodPill =
    currentZoom < BUS_VISIBLE_MIN_ZOOM &&
    (Boolean(selectedCorridorCode) || showAllFleet);

  return (
    <div className="fixed inset-0 z-0 bg-zinc-100">
      <div ref={containerRef} className="w-full h-full" />
      {options.rain && <MapRain lightweight={graphics === "hemat"} />}

      {/* Top-Left Contextual Pills (Back from Bus / Active Corridor / Active Detour) */}
      <div className="fixed left-3.5 md:left-[476px] top-[72px] md:top-5 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
        {(showAllFleet || selectedCorridorCode) && !selectedBusId && (
          <span className="glass-surface px-3 py-1.5 rounded-full text-xs font-bold text-slate-800">
            Simulasi armada
          </span>
        )}
        {selectedBusId && (
          <button
            type="button"
            onClick={() => onSelectBus(null)}
            className="pointer-events-auto glass-obsidian px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-900 active:scale-95 transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Kembali ke Rute
          </button>
        )}

        {selectedBusId && !autoFollow && (
          <button
            type="button"
            onClick={() => {
              setAutoFollow(true);
              autoFollowRef.current = true;
              const selBus = busesRef.current.find(
                (b) => b.id === selectedBusId,
              );
              if (selBus && mapRef.current) {
                mapRef.current.flyTo({
                  center: selBus.coordinate,
                  offset: trackingOffset(mapRef.current, snapState),
                  zoom: Math.max(
                    mapRef.current.getZoom(),
                    show3DBuildings ? 17 : 15.4,
                  ),
                  duration: 600,
                });
              }
            }}
            className="pointer-events-auto glass-surface px-3 py-1.5 rounded-full text-xs font-semibold text-zinc-950 flex items-center gap-1.5 hover:bg-white active:scale-95 transition"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Ikuti Armada
          </button>
        )}

        {selectedCorridorCode && !selectedBusId && (
          <button
            type="button"
            onClick={() => onSelectCorridor(null)}
            className="pointer-events-auto glass-surface px-3 py-1.5 rounded-full text-xs font-semibold text-zinc-900 flex items-center gap-1.5 hover:bg-white active:scale-95 transition"
          >
            <span
              className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded"
              style={{
                backgroundColor:
                  corridors.find((c) => c.code === selectedCorridorCode)
                    ?.color ?? "#09090B",
                color:
                  corridors.find((c) => c.code === selectedCorridorCode)
                    ?.textColor ?? "#FFFFFF",
              }}
            >
              {selectedCorridorCode}
            </span>
            <span>Tutup Rute</span>
            <X className="w-3.5 h-3.5 text-zinc-500" />
          </button>
        )}

        {activeItinerary && (
          <button
            type="button"
            onClick={onClearItinerary}
            className="pointer-events-auto glass-obsidian px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-900 active:scale-95 transition"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>
              {railName ? "Simulasi KRL · " + railName :
                "Rute Transit (" + activeItinerary.legs.map((l) => l.corridorCode).join(" → ") + ")"}
            </span>
            <X className="w-3.5 h-3.5 text-zinc-400" />
          </button>
        )}
      </div>

      {/* Zoom LOD Hint Pill (< 13.8) */}
      {showZoomLodPill && (
        <div className="fixed left-1/2 -translate-x-1/2 md:left-[calc(50%+220px)] top-[76px] md:top-5 z-20">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomTo(14.8, { duration: 600 })}
            className="glass-obsidian px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-2 hover:bg-zinc-900 active:scale-95 transition"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            <span>Perbesar peta untuk lihat armada</span>
          </button>
        </div>
      )}

      {/* Vertical Spatial Control Dock */}
      <MapControls
        options={options}
        graphics={graphics}
        hour={hour}
        onOptions={setOptions}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onResetCamera={handleResetCamera}
        show3DBuildings={show3DBuildings}
        onToggle3D={() => setShow3DBuildings((v) => !v)}
        showAllFleet={showAllFleet}
        onToggleAllFleet={() => setShowAllFleet((v) => !v)}
      />
    </div>
  );
}
