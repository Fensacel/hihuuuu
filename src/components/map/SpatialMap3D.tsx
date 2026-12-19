"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { ChevronLeft, Crosshair, Layers, X } from "lucide-react";
import type {
  BusCrewBroadcast,
  BusMotionStatus,
  BusTelemetrySnapshot,
  LngLat,
  ServiceType,
  SimulatedBus,
  SnapState,
  SocialThread,
  TjCorridor,
  TransitItinerary,
} from "@/types/tj";
import { FLEET_CODES_BY_CORRIDOR } from "@/data/mockTjData";
import { OPERATIONAL_STATUS_META } from "@/lib/crewStatusStore";
import { isThreadDanger } from "@/lib/hypeEngine";
import {
  buildCumulativeDistances,
  ensureOppositeDirections,
  findClosestVertexIndex,
  interpolateAngle,
  samplePolylineAtDistance,
} from "@/lib/geoPolyline";
import {
  computeDelayMinutes,
  formatWibClock,
  isBusStalled,
  snapCoordinateToRoute,
} from "@/lib/liveGpsEngine";
import { MapControls } from "@/components/navigation/MapControls";

const INITIAL_CENTER: LngLat = [106.823, -6.208];
const INITIAL_ZOOM = 13.8;
const INITIAL_PITCH = 52;
const INITIAL_BEARING = -15;
const BUS_VISIBLE_MIN_ZOOM = 13.8;
const MIN_HEADWAY_METERS = 500;
const BASE_CLOCK_MINUTES = 8 * 60 + 15; // Deterministic 08:15 WIB

export interface LiveGpsOverride {
  busId: string;
  mode: "demo" | "real";
  isStalled: boolean;
  userCoord?: LngLat;
  contributors: number;
}

interface SpatialMap3DProps {
  corridors: TjCorridor[];
  threads: SocialThread[];
  crewBroadcasts: Record<string, BusCrewBroadcast>;
  serviceFilter: "Semua" | ServiceType;
  selectedCorridorCode: string | null;
  selectedBusId: string | null;
  activeItinerary: TransitItinerary | null;
  snapState: SnapState;
  liveGpsOverride: LiveGpsOverride | null;
  focusRequest: {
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

interface PreparedCorridor {
  corridor: TjCorridor;
  outbound: LngLat[];
  inbound: LngLat[];
  outCum: number[];
  inCum: number[];
  outLen: number;
  inLen: number;
  laneOffsetMeters: number;
  outStopDistances: number[];
  inStopDistances: number[];
}

function createBusMarkerElement(
  corridorCode: string,
  color = "#09090B",
  textColor = "#FFFFFF"
): {
  root: HTMLDivElement;
  body: HTMLDivElement;
  ring: HTMLDivElement;
  badge: HTMLDivElement;
} {
  const root = document.createElement("div");
  root.className = "relative flex items-center justify-center cursor-pointer select-none";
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

    const stopShort = (thread.stopName ?? "Demo / Kerusuhan").toUpperCase();
    el.innerHTML = `
      <div class="relative flex items-center justify-center">
        <span class="animate-ping absolute inline-flex h-11 w-11 rounded-full bg-red-600/45"></span>
        <span class="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-red-600/15 border border-red-500/60 shadow-[0_6px_22px_rgba(220,38,38,0.48)]">
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M14 2.5L26 23.5H2L14 2.5Z" fill="#FACC15" stroke="#DC2626" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M14 10V16.2" stroke="#18181B" stroke-width="2.6" stroke-linecap="round"/>
            <circle cx="14" cy="20" r="1.5" fill="#18181B"/>
          </svg>
        </span>
      </div>
      <div class="mt-0.5 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DC2626] text-white border border-white/90 shadow-[0_6px_18px_rgba(220,38,38,0.5)]">
        <span class="font-mono text-[9px] font-extrabold tracking-wide whitespace-nowrap">DANGER · K${thread.corridorCode} · ${stopShort}</span>
      </div>
    `;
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
    <span class="font-mono text-[9px] font-bold tracking-tight whitespace-nowrap">${label}</span>
  `;
  return el;
}

function createTransitEndpointElement(
  badgeText: string,
  subtitle: string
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
  const lastBusClickTsRef = useRef(0);
  const flyToUntilRef = useRef(0);

  const [show3DBuildings, setShow3DBuildings] = useState(true);
  const [showAllFleet, setShowAllFleet] = useState(false);
  const [currentZoom, setCurrentZoom] = useState(INITIAL_ZOOM);
  const [autoFollow, setAutoFollow] = useState(true);

  // Refs synced from props for zero-thrashing 60fps RAF loop
  const selectedCorridorRef = useRef<string | null>(selectedCorridorCode);
  const serviceFilterRef = useRef<"Semua" | ServiceType>(serviceFilter);
  const selectedBusIdRef = useRef<string | null>(selectedBusId);
  const showAllFleetRef = useRef<boolean>(showAllFleet);
  const autoFollowRef = useRef<boolean>(autoFollow);
  const liveGpsOverrideRef = useRef<LiveGpsOverride | null>(liveGpsOverride);
  const crewBroadcastsRef = useRef<Record<string, BusCrewBroadcast>>(crewBroadcasts);
  const onSelectBusRef = useRef(onSelectBus);
  const onSelectCorridorRef = useRef(onSelectCorridor);
  const onTelemetryUpdateRef = useRef(onTelemetryUpdate);

  useEffect(() => {
    selectedCorridorRef.current = selectedCorridorCode;
  }, [selectedCorridorCode]);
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
    const selId = selectedBusIdRef.current;
    if (selId) {
      const selBus = busesRef.current.find((b) => b.id === selId);
      if (selBus) {
        if (liveGpsOverride && liveGpsOverride.busId === selBus.id) {
          selBus.dataSource = "live_gps";
          selBus.crowdContributors = liveGpsOverride.contributors;
          selBus.isStalled = liveGpsOverride.isStalled;
          if (liveGpsOverride.isStalled) {
            selBus.speedKmh = 2.5;
            selBus.motionStatus = "Tertahan lalu lintas";
            selBus.delayMinutes = Math.max(selBus.delayMinutes, 4);
          }
        } else {
          selBus.dataSource = "schedule";
          selBus.crowdContributors = 0;
          selBus.isStalled = false;
        }
        onTelemetryUpdateRef.current(buildTelemetrySnapshot(selBus));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // Precompute PP-validated polylines & cumulative distances
  const preparedMap = useMemo(() => {
    const result = new Map<string, PreparedCorridor>();
    for (const corridor of corridors) {
      const { outbound, inbound } = ensureOppositeDirections(
        corridor.outboundCoordinates,
        corridor.inboundCoordinates
      );
      const outCum = buildCumulativeDistances(outbound);
      const inCum = buildCumulativeDistances(inbound);
      const outLen = outCum.length > 0 ? outCum[outCum.length - 1] : 1;
      const inLen = inCum.length > 0 ? inCum[inCum.length - 1] : 1;
      const laneOffsetMeters = corridor.isDualTrackGeometry ? 0 : 3;

      // Compute monotonic stop distances along outbound & inbound polylines so loop/PP routes never jump backward
      const computeMonotonicStopDists = (
        stopsList: TjCorridor["stops"],
        poly: LngLat[],
        cum: number[],
        totalLen: number
      ): number[] => {
        if (stopsList.length === 0) return [];
        const dists: number[] = [];
        let cursorIdx = 0;
        for (let s = 0; s < stopsList.length; s++) {
          const target = stopsList[s].coordinate;
          // Search forward from cursorIdx first
          let bestIdx = cursorIdx;
          let bestDist = Infinity;
          for (let k = cursorIdx; k < poly.length; k++) {
            const dx = poly[k][0] - target[0];
            const dy = poly[k][1] - target[1];
            const dSq = dx * dx + dy * dy;
            if (dSq < bestDist) {
              bestDist = dSq;
              bestIdx = k;
            }
          }
          // Fallback to full search only if cursor overshot
          if (bestDist > 0.0004) {
            bestIdx = findClosestVertexIndex(poly, target);
          }
          cursorIdx = Math.max(cursorIdx, bestIdx);
          const rawDist = cum[bestIdx] ?? (s / Math.max(1, stopsList.length - 1)) * totalLen;
          const prevDist = dists.length > 0 ? dists[dists.length - 1] : -1;
          dists.push(Math.max(prevDist + 10, Math.min(totalLen, rawDist)));
        }
        return dists;
      };

      const outStopDistances = computeMonotonicStopDists(
        corridor.stops,
        outbound,
        outCum,
        outLen
      );
      const inStops = [...corridor.stops].reverse();
      const inStopDistances = computeMonotonicStopDists(
        inStops,
        inbound,
        inCum,
        inLen
      );

      result.set(corridor.code, {
        corridor,
        outbound,
        inbound,
        outCum,
        inCum,
        outLen,
        inLen,
        laneOffsetMeters,
        outStopDistances,
        inStopDistances,
      });
    }
    return result;
  }, [corridors]);

  const preparedMapRef = useRef(preparedMap);
  useEffect(() => {
    preparedMapRef.current = preparedMap;
  }, [preparedMap]);

  // Deterministic initial fleet stored in ref (zero React state thrashing)
  const busesRef = useRef<SimulatedBus[]>([]);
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
    const alreadyExists = busesRef.current.some((b) => b.corridorCode === code);
    if (alreadyExists) return;

    const clean = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    const fleetCodes =
      FLEET_CODES_BY_CORRIDOR[code] ??
      Array.from({ length: Math.max(4, prep.corridor.activeFleetCount) }, (_, i) =>
        `TJ-${clean}${String(i + 1).padStart(2, "0")}`
      );
    const half = Math.ceil(fleetCodes.length / 2);

    fleetCodes.forEach((busCode, idx) => {
      const isOutbound = idx < half;
      const direction = isOutbound ? "outbound" : "inbound";
      const dirIdx = isOutbound ? idx : idx - half;
      const dirCount = isOutbound ? half : fleetCodes.length - half;
      const totalLen = isOutbound ? prep.outLen : prep.inLen;
      const spacing = Math.max(
        MIN_HEADWAY_METERS + 120,
        totalLen / Math.max(1, dirCount)
      );
      const startDist = (dirIdx * spacing + 350) % Math.max(100, totalLen - 100);
      const coords = isOutbound ? prep.outbound : prep.inbound;
      const cum = isOutbound ? prep.outCum : prep.inCum;
      const sampled = samplePolylineAtDistance(
        coords,
        cum,
        startDist,
        18,
        prep.laneOffsetMeters
      );
      const baseSpeed =
        prep.corridor.serviceType === "BRT Utama"
          ? 28 + ((idx * 3) % 8)
          : 22 + ((idx * 3) % 7);

      busesRef.current.push({
        id: `bus-${code}-${busCode}`,
        busCode,
        corridorCode: code,
        direction,
        distanceMeters: startDist,
        speedKmh: baseSpeed,
        baseSpeedKmh: baseSpeed,
        bearing: sampled.bearing,
        coordinate: sampled.coordinate,
        dataSource: "schedule",
        crowdContributors: 0,
        delayMinutes: code === "1" && idx === 0 ? 5 : 0,
        motionStatus: "Melaju stabil",
        isStalled: false,
        dwellRemainingSec: 0,
        lastStoppedIndex: -1,
      });
    });
  };

  // Initialize deterministic buses for core corridors once (other GTFS corridors spawn lazily on selection)
  if (busesRef.current.length === 0) {
    for (const code of ["1", "6A", "6B", "9", "13", "B25"]) {
      ensureFleetForCorridor(code);
    }
  }

  // Lazily ensure fleet exists whenever a user selects any of the 241 GTFS corridors
  useEffect(() => {
    if (selectedCorridorCode) {
      ensureFleetForCorridor(selectedCorridorCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCorridorCode, preparedMap]);

  // Helper to build BusTelemetrySnapshot for selectedBusId (called every 500ms)
  const buildTelemetrySnapshot = (bus: SimulatedBus): BusTelemetrySnapshot | null => {
    const prep = preparedMapRef.current.get(bus.corridorCode);
    if (!prep) return null;

    const isOut = bus.direction === "outbound";
    const orderedStops = isOut
      ? prep.corridor.stops
      : [...prep.corridor.stops].reverse();
    const stopDists = isOut ? prep.outStopDistances : prep.inStopDistances;
    const totalLen = isOut ? prep.outLen : prep.inLen;

    let prevIdx = 0;
    for (let i = 0; i < stopDists.length; i++) {
      if (stopDists[i] <= bus.distanceMeters) {
        prevIdx = i;
      }
    }
    // Always keep two distinct consecutive stops (never prevStop === nextStop)
    if (orderedStops.length >= 2 && prevIdx >= orderedStops.length - 1) {
      prevIdx = orderedStops.length - 2;
    }
    const nextIdx = Math.min(orderedStops.length - 1, prevIdx + 1);
    const prevStop = orderedStops[prevIdx];
    const nextStop = orderedStops[nextIdx];

    const segStart = stopDists[prevIdx] ?? 0;
    const segEnd = Math.max(segStart + 50, stopDists[nextIdx] ?? totalLen);
    const segmentProgress = Math.max(
      0,
      Math.min(1, (bus.distanceMeters - segStart) / (segEnd - segStart))
    );
    const remainingMeters = Math.max(0, segEnd - bus.distanceMeters);
    const remainingKm = Math.round((remainingMeters / 1000) * 100) / 100;
    const effectiveSpeed = Math.max(6, bus.speedKmh > 0 ? bus.speedKmh : bus.baseSpeedKmh);
    const nextStopEtaMinutes =
      bus.motionStatus === "Berhenti di halte"
        ? 0
        : Math.max(1, Math.round((remainingMeters / 1000 / effectiveSpeed) * 60));

    const prevClockMin = BASE_CLOCK_MINUTES + prevIdx * 4;
    const nextClockMin = prevClockMin + nextStopEtaMinutes;
    const depClockMin = BASE_CLOCK_MINUTES;
    const arrClockMin =
      BASE_CLOCK_MINUTES + orderedStops.length * 4 + bus.delayMinutes;

    const directionLabel = isOut
      ? `${prep.corridor.origin} · → ${prep.corridor.destination}`
      : `${prep.corridor.destination} · → ${prep.corridor.origin}`;

    const crewInfo = crewBroadcastsRef.current[bus.id] ?? null;

    return {
      id: bus.id,
      busCode: bus.busCode,
      corridorCode: bus.corridorCode,
      direction: bus.direction,
      directionLabel,
      speedKmh: Math.round(bus.speedKmh),
      motionStatus: bus.motionStatus,
      dataSource: bus.dataSource,
      crowdContributors: bus.crowdContributors,
      delayMinutes: bus.delayMinutes,
      prevStopName: prevStop.name,
      prevStopTime: formatWibClock(prevClockMin),
      nextStopName: nextStop.name,
      nextStopEtaTime: formatWibClock(nextClockMin),
      nextStopEtaMinutes,
      remainingKm,
      segmentProgress,
      departureTime: formatWibClock(depClockMin),
      arrivalTime: formatWibClock(arrClockMin),
      currentStopIndex: prevIdx,
      orderedStops,
      distanceMeters: bus.distanceMeters,
      totalRouteMeters: totalLen,
      coordinate: bus.coordinate,
      isStalled: bus.isStalled,
      operationalStatus: crewInfo?.status ?? "operating",
      crewBroadcast: crewInfo,
    };
  };

  // Initialize MapLibre instance + 60fps animation loop
  useEffect(() => {
    if (!containerRef.current) return;

    maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/positron",
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      pitch: INITIAL_PITCH,
      bearing: INITIAL_BEARING,
      attributionControl: { compact: true },
    });

    mapRef.current = map;

    let rafId = 0;
    let lastTime = performance.now();
    let lastTelemetrySync = 0;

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
        // Style basemap into 3D White-Clay Monochrome
        const styleLayers = map.getStyle().layers ?? [];
        for (const layer of styleLayers) {
          if (layer.type === "background") {
            map.setPaintProperty(layer.id, "background-color", "#F4F4F5");
          } else if (
            layer.type === "fill" &&
            (layer.id.includes("water") || layer.id.includes("river"))
          ) {
            map.setPaintProperty(layer.id, "fill-color", "#E4E4E7");
          } else if (
            layer.type === "fill" &&
            (layer.id.includes("park") ||
              layer.id.includes("landuse") ||
              layer.id.includes("landcover"))
          ) {
            map.setPaintProperty(layer.id, "fill-color", "#ECECEE");
          }
        }

        // Add 3D White-Clay Building Extrusions if vector source exists
        const sources = map.getStyle().sources ?? {};
        const vectorSourceId = Object.keys(sources).find(
          (k) => sources[k].type === "vector"
        );
        if (vectorSourceId && !map.getLayer("tj-3d-buildings")) {
          const labelLayer = styleLayers.find(
            (l: maplibregl.LayerSpecification) =>
              l.type === "symbol" && l.layout && "text-field" in l.layout
          );
          map.addLayer(
            {
              id: "tj-3d-buildings",
              source: vectorSourceId,
              "source-layer": "building",
              type: "fill-extrusion",
              minzoom: 13.5,
              paint: {
                "fill-extrusion-color": "#FFFFFF",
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
                "fill-extrusion-opacity": 0.85,
              },
            },
            labelLayer?.id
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
            "line-width": 9.5,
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
            "line-width": 5.5,
            "line-opacity": 1,
          },
        });

        // Interactive corridor click & hover
        map.on("mouseenter", "tj-corridors-line", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "tj-corridors-line", () => {
          map.getCanvas().style.cursor = "";
        });
        map.on("click", "tj-corridors-line", (e: maplibregl.MapLayerMouseEvent) => {
          // Ignore corridor line clicks right after clicking a bus marker sitting on top of the line
          if (performance.now() - lastBusClickTsRef.current < 350) return;
          const feature = e.features?.[0];
          const code = feature?.properties?.code as string | undefined;
          if (code) {
            onSelectCorridorRef.current(code);
          }
        });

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
            "circle-radius": 5,
            "circle-color": "#FFFFFF",
            "circle-stroke-color": "#09090B",
            "circle-stroke-width": 2.2,
          },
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
      } catch {
        // Defensive catch if style is mid-transition
      }

      // Start single 60fps animation loop
      const tick = (now: number) => {
        const dt = Math.min((now - lastTime) / 1000, 0.1);
        lastTime = now;

        const zoom = map.getZoom();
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

        const activeCode = selectedCorridorRef.current;
        const selBusId = selectedBusIdRef.current;
        const allFleet = showAllFleetRef.current;
        const gpsOverride = liveGpsOverrideRef.current;
        const shouldShowBuses = zoom >= BUS_VISIBLE_MIN_ZOOM && (Boolean(activeCode) || allFleet || Boolean(selBusId));

        // Group same-corridor same-direction buses for MIN_HEADWAY_METERS spacing
        const buses = busesRef.current;
        for (let i = 0; i < buses.length; i++) {
          const bus = buses[i];
          const prep = preparedMapRef.current.get(bus.corridorCode);
          if (!prep) continue;

          const isOut = bus.direction === "outbound";
          const coords = isOut ? prep.outbound : prep.inbound;
          const cum = isOut ? prep.outCum : prep.inCum;
          const totalLen = isOut ? prep.outLen : prep.inLen;

          const hasLiveOverride = gpsOverride && gpsOverride.busId === bus.id;

          if (hasLiveOverride) {
            bus.dataSource = "live_gps";
            bus.crowdContributors = gpsOverride.contributors;
            bus.isStalled = gpsOverride.isStalled;
            if (gpsOverride.mode === "real" && gpsOverride.userCoord) {
              const snapped = snapCoordinateToRoute(
                gpsOverride.userCoord,
                coords,
                cum
              );
              bus.distanceMeters = snapped.distanceMeters;
            }
          } else {
            bus.dataSource = "schedule";
            bus.crowdContributors = 0;
            bus.isStalled = false;
          }

          // Realistic per-halte stop & dwell behavior + Official Crew Status Override (BBM / EV / Break / Trouble)
          const crewInfo = crewBroadcastsRef.current[bus.id];
          const hasCrewHold = Boolean(crewInfo && crewInfo.status !== "operating");
          const stopDists = isOut ? prep.outStopDistances : prep.inStopDistances;
          let targetSpeedKmh = bus.baseSpeedKmh;
          let isDwellingAtStop = false;

          if (hasCrewHold) {
            targetSpeedKmh = 0;
            bus.speedKmh = 0;
            isDwellingAtStop = true;
          } else if (bus.isStalled) {
            targetSpeedKmh = 2.5;
            bus.dwellRemainingSec = 0;
          } else if (bus.dwellRemainingSec > 0) {
            bus.dwellRemainingSec = Math.max(0, bus.dwellRemainingSec - dt);
            targetSpeedKmh = 0;
            bus.speedKmh = 0;
            isDwellingAtStop = true;
          } else {
            // Check upcoming halte for approach deceleration & boarding stop
            let distToUpcomingStop = Infinity;
            let upcomingStopIdx = -1;
            for (let s = 0; s < stopDists.length; s++) {
              const diff = stopDists[s] - bus.distanceMeters;
              if (diff >= -12 && diff < distToUpcomingStop && s !== bus.lastStoppedIndex) {
                distToUpcomingStop = diff;
                upcomingStopIdx = s;
              }
            }

            if (upcomingStopIdx !== -1 && distToUpcomingStop <= 22) {
              // Arrived at halte: snap gently to halte & dwell for 5 seconds
              bus.distanceMeters = stopDists[upcomingStopIdx];
              bus.dwellRemainingSec = 5.0;
              bus.lastStoppedIndex = upcomingStopIdx;
              bus.speedKmh = 0;
              targetSpeedKmh = 0;
              isDwellingAtStop = true;
            } else if (upcomingStopIdx !== -1 && distToUpcomingStop < 160) {
              // Smooth deceleration approaching halte
              const approachFactor = Math.max(0.22, distToUpcomingStop / 160);
              targetSpeedKmh = Math.max(7, bus.baseSpeedKmh * approachFactor);
            }
          }

          // Enforce MIN_HEADWAY_METERS against any bus ahead on same corridor & direction
          if (!isDwellingAtStop) {
            for (let j = 0; j < buses.length; j++) {
              if (i === j) continue;
              const other = buses[j];
              if (
                other.corridorCode === bus.corridorCode &&
                other.direction === bus.direction
              ) {
                const gap = other.distanceMeters - bus.distanceMeters;
                if (gap > 0 && gap < MIN_HEADWAY_METERS) {
                  targetSpeedKmh = Math.min(targetSpeedKmh, other.speedKmh * 0.5, 8);
                }
              }
            }
          }

          // Smooth speed transition
          const prevSpeed = bus.speedKmh;
          if (!isDwellingAtStop) {
            bus.speedKmh =
              prevSpeed + (targetSpeedKmh - prevSpeed) * Math.min(1, dt * 3.2);
          }

          let motionStatus: BusMotionStatus = "Melaju stabil";
          if (hasCrewHold && crewInfo) {
            motionStatus = OPERATIONAL_STATUS_META[crewInfo.status].motionStatus;
          } else if (isDwellingAtStop) {
            motionStatus = "Berhenti di halte";
          } else if (bus.isStalled || isBusStalled(bus.speedKmh)) {
            motionStatus = "Tertahan lalu lintas";
          } else if (bus.speedKmh < bus.baseSpeedKmh * 0.72 && bus.speedKmh < prevSpeed) {
            motionStatus = "Mendekati halte";
          } else if (bus.speedKmh > prevSpeed + 0.08) {
            motionStatus = "Menambah kecepatan";
          }
          bus.motionStatus = motionStatus;
          bus.delayMinutes = computeDelayMinutes(
            bus.baseSpeedKmh,
            isDwellingAtStop ? bus.baseSpeedKmh : bus.speedKmh,
            bus.isStalled,
            bus.corridorCode === "1" && bus.busCode === "TJ-0412" ? 5 : 0
          );

          // Advance distanceMeters only when moving
          if (!isDwellingAtStop) {
            const metersPerSec = (bus.speedKmh * 1000) / 3600;
            bus.distanceMeters += metersPerSec * dt * 2.2;
          }

          // Smooth turnaround at route terminus (outbound <-> inbound, distanceMeters = 0)
          if (bus.distanceMeters >= totalLen) {
            bus.direction = isOut ? "inbound" : "outbound";
            bus.distanceMeters = 0;
            bus.lastStoppedIndex = -1;
            bus.dwellRemainingSec = 4.0;
          }

          const nextIsOut = bus.direction === "outbound";
          const nextCoords = nextIsOut ? prep.outbound : prep.inbound;
          const nextCum = nextIsOut ? prep.outCum : prep.inCum;
          const sampled = samplePolylineAtDistance(
            nextCoords,
            nextCum,
            bus.distanceMeters,
            18,
            prep.laneOffsetMeters
          );

          bus.coordinate = sampled.coordinate;
          bus.bearing = interpolateAngle(bus.bearing, sampled.bearing, Math.min(1, dt * 8));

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
            bus.corridorCode === activeCode ||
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
                prep.corridor.textColor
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
              busMarkersRef.current.set(bus.id, { marker, root, body, ring, badge });
            }

            const entry = busMarkersRef.current.get(bus.id)!;
            entry.marker.setLngLat(bus.coordinate);
            const visualAngle = bus.bearing - mapBearing;
            entry.body.style.transform = `rotate(${visualAngle.toFixed(1)}deg)`;

            // Reflect Official Crew Broadcast tag on marker badge (e.g., "1 · CAS EV", "1 · BBM", "1 · BREAK", "1 · TROUBLE")
            if (hasCrewHold && crewInfo) {
              const shortTag = OPERATIONAL_STATUS_META[crewInfo.status].shortTag;
              const nextLabel = shortTag
                ? `${bus.corridorCode} · ${shortTag}`
                : bus.corridorCode;
              if (entry.badge.textContent !== nextLabel) {
                entry.badge.textContent = nextLabel;
                entry.badge.style.backgroundColor = "#09090B";
                entry.badge.style.color = "#FFFFFF";
              }
            } else if (entry.badge.textContent !== bus.corridorCode) {
              entry.badge.textContent = bus.corridorCode;
              entry.badge.style.backgroundColor = prep.corridor.color;
              entry.badge.style.color = prep.corridor.textColor;
            }

            const isSelected = bus.id === selBusId;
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

        // Sync telemetry to React state ONLY every 500ms for selectedBusId
        if (selBusId && now - lastTelemetrySync >= 500) {
          lastTelemetrySync = now;
          const selBus = buses.find((b) => b.id === selBusId);
          if (selBus) {
            const snapshot = buildTelemetrySnapshot(selBus);
            onTelemetryUpdateRef.current(snapshot);
            if (autoFollowRef.current && now >= flyToUntilRef.current) {
              map.easeTo({
                center: selBus.coordinate,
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
          show3DBuildings ? "visible" : "none"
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
          if (serviceFilter === "Semua") {
            return (
              c.serviceType === "BRT Utama" ||
              c.serviceType === "Transjabodetabek"
            );
          }
          if (serviceFilter === "AMARI 24J") {
            return c.operatingHours.includes("AMARI");
          }
          return c.serviceType === serviceFilter;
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
                  geometry:
                    activeCorridor.isDualTrackGeometry &&
                    activeCorridor.inboundCoordinates.length >= 2
                      ? {
                          type: "MultiLineString" as const,
                          coordinates: [
                            activeCorridor.outboundCoordinates,
                            activeCorridor.inboundCoordinates,
                          ],
                        }
                      : {
                          type: "LineString" as const,
                          coordinates: activeCorridor.outboundCoordinates,
                        },
                },
              ]
            : [],
        });
      }

      if (map.getLayer("tj-stops-circle")) {
        const activeCorridor = corridors.find(
          (c) => c.code === selectedCorridorCode
        );
        map.setPaintProperty(
          "tj-stops-circle",
          "circle-stroke-color",
          activeCorridor?.color ?? "#09090B"
        );
      }

      const stopsSource = map.getSource("tj-stops") as
        | maplibregl.GeoJSONSource
        | undefined;
      if (stopsSource) {
        const activeCorridor = corridors.find(
          (c) => c.code === selectedCorridorCode
        );
        const features = activeCorridor
          ? activeCorridor.stops.map((s) => ({
              type: "Feature" as const,
              properties: { name: s.name },
              geometry: { type: "Point" as const, coordinates: s.coordinate },
            }))
          : [];
        stopsSource.setData({ type: "FeatureCollection", features });
      }

      // Fly to selected corridor when selected (and no active itinerary overriding)
      if (selectedCorridorCode && !activeItinerary && !selectedBusId) {
        const activeCorridor = corridors.find(
          (c) => c.code === selectedCorridorCode
        );
        if (activeCorridor && activeCorridor.stops.length > 0) {
          const midStop =
            activeCorridor.stops[Math.floor(activeCorridor.stops.length / 2)];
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
    activeItinerary,
    selectedBusId,
    corridors,
  ]);

  // Render active incident radar pins (z-30)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    for (const m of incidentMarkersRef.current) m.remove();
    incidentMarkersRef.current = [];

    const activeIncidents = threads.filter(
      (t) => t.category === "incident" && t.status === "active" && t.coordinate
    );

    for (const inc of activeIncidents) {
      if (!inc.coordinate) continue;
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
      for (const leg of activeItinerary.legs) {
        for (const c of leg.coordinates) allCoords.push(c);
      }

      if (allCoords.length >= 2) {
        const startEl = createTransitEndpointElement(
          "A",
          activeItinerary.originName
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
          activeItinerary.destinationName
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
      if (allCoords.length >= 2) {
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
  }, [mapLoaded, activeItinerary, snapState]);

  // Handle explicit focus requests (e.g. clicking "Lihat Peta" on IncidentBanner)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isMapLoadedRef.current || !focusRequest) return;
    map.flyTo({
      center: focusRequest.coord,
      zoom: focusRequest.zoom ?? 15.2,
      pitch: show3DBuildings ? 55 : 0,
      duration: 850,
    });
  }, [focusRequest]);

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
          zoom: Math.max(map.getZoom(), 15.4),
          pitch: show3DBuildings ? 58 : 0,
          duration: 750,
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBusId, recenterBusSeq]);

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

      {/* Top-Left Contextual Pills (Back from Bus / Active Corridor / Active Detour) */}
      <div className="fixed left-3.5 md:left-[476px] top-[72px] md:top-5 z-20 flex flex-wrap items-center gap-2 pointer-events-none">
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
                (b) => b.id === selectedBusId
              );
              if (selBus && mapRef.current) {
                mapRef.current.flyTo({
                  center: selBus.coordinate,
                  zoom: 15.4,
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
              Rute Transit ({activeItinerary.legs.map((l) => l.corridorCode).join(" → ")})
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
