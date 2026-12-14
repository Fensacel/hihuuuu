import type {
  HubId,
  SocialThread,
  TjCorridor,
  TransitItinerary,
  TransitLeg,
  TransitTransferPoint,
} from "@/types/tj";
import { TJ_HUBS } from "@/data/mockTjData";
import {
  buildCumulativeDistances,
  extractPolylineSlice,
} from "@/lib/geoPolyline";
import { computeCorridorEffectiveStatus } from "@/lib/hypeEngine";

const TRANSFER_PENALTY_MINUTES = 5;
const INCIDENT_PENALTY_MINUTES = 60;
const CROWDED_PENALTY_MINUTES = 10;
const MAX_TRANSFERS = 2;

interface RideEdge {
  toHubId: HubId;
  corridorCode: string;
  fromStopName: string;
  toStopName: string;
  fromCoord: [number, number];
  toCoord: [number, number];
  isReverseDirection: boolean;
  stopCount: number;
  distanceKm: number;
  baseDurationMinutes: number;
  costMinutes: number;
  isCrowded: boolean;
  hitIncidentLabels: string[];
}

interface DijkstraState {
  hubId: HubId;
  corridorCode: string;
  transfers: number;
  cost: number;
  realMinutes: number;
  path: Array<
    | { type: "ride"; edge: RideEdge; fromHubId: HubId }
    | {
        type: "transfer";
        hubId: HubId;
        fromCorridor: string;
        toCorridor: string;
      }
  >;
}

function getActiveIncidentHubs(threads: SocialThread[]): {
  byHub: Map<HubId, string[]>;
  byCorridorHub: Map<string, string[]>;
} {
  const byHub = new Map<HubId, string[]>();
  const byCorridorHub = new Map<string, string[]>();

  for (const t of threads) {
    if (t.category === "incident" && t.status === "active" && t.hubId) {
      const label = `Koridor ${t.corridorCode} · ${t.stopName ?? TJ_HUBS[t.hubId].shortName}`;
      const existingHub = byHub.get(t.hubId) ?? [];
      if (!existingHub.includes(label)) existingHub.push(label);
      byHub.set(t.hubId, existingHub);

      const key = `${t.corridorCode}::${t.hubId}`;
      const existingCH = byCorridorHub.get(key) ?? [];
      if (!existingCH.includes(label)) existingCH.push(label);
      byCorridorHub.set(key, existingCH);
    }
  }
  return { byHub, byCorridorHub };
}

/**
 * Incident-Aware Intra-TJ Multi-Hop Dijkstra Router.
 * Nodes: (hubId, corridorCode)
 * Max transfers: 2, transfer penalty: +5 min, active incident penalty: +60 min, crowded penalty: +10 min.
 */
export function findBestTjRoute(
  corridors: TjCorridor[],
  threads: SocialThread[],
  originHubId: HubId,
  destinationHubId: HubId,
  avoidIncidents = true
): TransitItinerary | null {
  if (originHubId === destinationHubId) return null;

  const corridorMap = new Map<string, TjCorridor>();
  for (const c of corridors) corridorMap.set(c.code, c);

  const { byHub } = getActiveIncidentHubs(threads);

  // Build adjacency list per (hubId, corridorCode)
  const rideAdj = new Map<string, RideEdge[]>();
  const hubCorridors = new Map<HubId, Set<string>>();

  const addHubCorridor = (h: HubId, code: string) => {
    let set = hubCorridors.get(h);
    if (!set) {
      set = new Set();
      hubCorridors.set(h, set);
    }
    set.add(code);
  };

  for (const corridor of corridors) {
    const effectiveStatus = computeCorridorEffectiveStatus(corridor, threads);
    const speedKmh = corridor.serviceType === "BRT Utama" ? 22 : 16;
    const isCrowded = effectiveStatus === "crowded";

    const hubStops = corridor.stops
      .map((s, idx) => ({ stop: s, idx }))
      .filter((item) => Boolean(item.stop.hubId));

    for (const item of hubStops) {
      if (item.stop.hubId) {
        addHubCorridor(item.stop.hubId, corridor.code);
      }
    }

    for (let i = 0; i < hubStops.length - 1; i++) {
      const a = hubStops[i];
      const b = hubStops[i + 1];
      const hubA = a.stop.hubId!;
      const hubB = b.stop.hubId!;

      const slice = extractPolylineSlice(
        corridor.outboundCoordinates,
        a.stop.coordinate,
        b.stop.coordinate
      );
      const cum = buildCumulativeDistances(slice);
      const distanceMeters = cum.length > 0 ? cum[cum.length - 1] : 1200;
      const distanceKm = Math.max(0.4, Math.round((distanceMeters / 1000) * 10) / 10);
      const baseDurationMinutes = Math.max(
        2,
        Math.round((distanceKm / speedKmh) * 60)
      );
      const stopCount = Math.max(1, Math.abs(b.idx - a.idx));

      // Check active incidents touching either endpoint hub (shared BRT lane bottleneck)
      const incidentLabels = new Set<string>();
      const incA = byHub.get(hubA) ?? [];
      const incB = byHub.get(hubB) ?? [];
      for (const l of incA) incidentLabels.add(l);
      for (const l of incB) incidentLabels.add(l);

      const hitIncidentLabels = Array.from(incidentLabels);
      let penalty = 0;
      if (avoidIncidents) {
        if (hitIncidentLabels.length > 0) {
          penalty += INCIDENT_PENALTY_MINUTES;
        } else if (isCrowded) {
          penalty += CROWDED_PENALTY_MINUTES;
        }
      }

      const forwardEdge: RideEdge = {
        toHubId: hubB,
        corridorCode: corridor.code,
        fromStopName: a.stop.name,
        toStopName: b.stop.name,
        fromCoord: a.stop.coordinate,
        toCoord: b.stop.coordinate,
        isReverseDirection: false,
        stopCount,
        distanceKm,
        baseDurationMinutes,
        costMinutes: baseDurationMinutes + penalty,
        isCrowded,
        hitIncidentLabels,
      };

      const reverseEdge: RideEdge = {
        toHubId: hubA,
        corridorCode: corridor.code,
        fromStopName: b.stop.name,
        toStopName: a.stop.name,
        fromCoord: b.stop.coordinate,
        toCoord: a.stop.coordinate,
        isReverseDirection: true,
        stopCount,
        distanceKm,
        baseDurationMinutes,
        costMinutes: baseDurationMinutes + penalty,
        isCrowded,
        hitIncidentLabels,
      };

      const keyA = `${hubA}::${corridor.code}`;
      const keyB = `${hubB}::${corridor.code}`;
      rideAdj.set(keyA, [...(rideAdj.get(keyA) ?? []), forwardEdge]);
      rideAdj.set(keyB, [...(rideAdj.get(keyB) ?? []), reverseEdge]);
    }
  }

  // Dijkstra priority queue
  const startCorridors = Array.from(hubCorridors.get(originHubId) ?? []);
  if (startCorridors.length === 0) return null;

  const queue: DijkstraState[] = startCorridors.map((code) => ({
    hubId: originHubId,
    corridorCode: code,
    transfers: 0,
    cost: 0,
    realMinutes: 0,
    path: [],
  }));

  const bestCost = new Map<string, number>();
  let winner: DijkstraState | null = null;

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const current = queue.shift()!;

    const stateKey = `${current.hubId}::${current.corridorCode}::${current.transfers}`;
    const prevBest = bestCost.get(stateKey);
    if (prevBest !== undefined && prevBest <= current.cost) continue;
    bestCost.set(stateKey, current.cost);

    if (current.hubId === destinationHubId) {
      winner = current;
      break;
    }

    // 1. Explore ride edges on same corridor
    const adjKey = `${current.hubId}::${current.corridorCode}`;
    const rides = rideAdj.get(adjKey) ?? [];
    for (const edge of rides) {
      const nextKey = `${edge.toHubId}::${edge.corridorCode}::${current.transfers}`;
      const nextCost = current.cost + edge.costMinutes;
      if ((bestCost.get(nextKey) ?? Infinity) > nextCost) {
        queue.push({
          hubId: edge.toHubId,
          corridorCode: edge.corridorCode,
          transfers: current.transfers,
          cost: nextCost,
          realMinutes: current.realMinutes + edge.baseDurationMinutes,
          path: [
            ...current.path,
            { type: "ride", edge, fromHubId: current.hubId },
          ],
        });
      }
    }

    // 2. Explore intra-TJ BRT transfers at current hub
    if (current.transfers < MAX_TRANSFERS && current.path.length > 0) {
      const availableCorridors = Array.from(
        hubCorridors.get(current.hubId) ?? []
      );
      for (const nextCorridor of availableCorridors) {
        if (nextCorridor === current.corridorCode) continue;
        const nextTransfers = current.transfers + 1;
        const nextKey = `${current.hubId}::${nextCorridor}::${nextTransfers}`;
        const nextCost = current.cost + TRANSFER_PENALTY_MINUTES;
        if ((bestCost.get(nextKey) ?? Infinity) > nextCost) {
          queue.push({
            hubId: current.hubId,
            corridorCode: nextCorridor,
            transfers: nextTransfers,
            cost: nextCost,
            realMinutes: current.realMinutes + TRANSFER_PENALTY_MINUTES,
            path: [
              ...current.path,
              {
                type: "transfer",
                hubId: current.hubId,
                fromCorridor: current.corridorCode,
                toCorridor: nextCorridor,
              },
            ],
          });
        }
      }
    }
  }

  if (!winner || winner.path.length === 0) return null;

  // Merge consecutive ride edges on the same corridor into legs
  const legs: TransitLeg[] = [];
  const transfers: TransitTransferPoint[] = [];

  for (const step of winner.path) {
    if (step.type === "transfer") {
      const hubInfo = TJ_HUBS[step.hubId];
      transfers.push({
        hubId: step.hubId,
        stopName: hubInfo.name,
        coordinate: hubInfo.coordinate,
        fromCorridor: step.fromCorridor,
        toCorridor: step.toCorridor,
      });
      continue;
    }

    const { edge, fromHubId } = step;
    const corridor = corridorMap.get(edge.corridorCode)!;
    const sourcePolyline =
      edge.isReverseDirection &&
      corridor.isDualTrackGeometry &&
      corridor.inboundCoordinates.length >= 2
        ? corridor.inboundCoordinates
        : corridor.outboundCoordinates;
    const slice = extractPolylineSlice(
      sourcePolyline,
      edge.fromCoord,
      edge.toCoord
    );

    const lastLeg = legs[legs.length - 1];
    if (lastLeg && lastLeg.corridorCode === edge.corridorCode) {
      lastLeg.toStopName = edge.toStopName;
      lastLeg.toHubId = edge.toHubId;
      lastLeg.stopCount += edge.stopCount;
      lastLeg.durationMinutes += edge.baseDurationMinutes;
      lastLeg.distanceKm =
        Math.round((lastLeg.distanceKm + edge.distanceKm) * 10) / 10;
      lastLeg.coordinates = [...lastLeg.coordinates, ...slice.slice(1)];
      lastLeg.isCrowded = lastLeg.isCrowded || edge.isCrowded;
    } else {
      legs.push({
        corridorCode: edge.corridorCode,
        corridorName: corridor.name,
        color: corridor.color,
        textColor: corridor.textColor,
        fromStopName: edge.fromStopName,
        toStopName: edge.toStopName,
        fromHubId,
        toHubId: edge.toHubId,
        stopCount: edge.stopCount,
        durationMinutes: edge.baseDurationMinutes,
        distanceKm: edge.distanceKm,
        coordinates: slice,
        isCrowded: edge.isCrowded,
      });
    }
  }

  // Detect which active incidents were avoided compared to a baseline (unpenalized) path
  const avoidedIncidents: string[] = [];
  if (avoidIncidents && byHub.size > 0) {
    const usedHubs = new Set<HubId>();
    for (const leg of legs) {
      if (leg.fromHubId) usedHubs.add(leg.fromHubId);
      if (leg.toHubId) usedHubs.add(leg.toHubId);
    }
    for (const [incHub, labels] of byHub.entries()) {
      if (!usedHubs.has(incHub)) {
        for (const l of labels) {
          if (!avoidedIncidents.includes(l)) avoidedIncidents.push(l);
        }
      }
    }
  }

  const totalDistanceKm =
    Math.round(legs.reduce((sum, l) => sum + l.distanceKm, 0) * 10) / 10;

  return {
    id: `itn-${originHubId}-${destinationHubId}-${legs.map((l) => l.corridorCode).join("-")}`,
    originHubId,
    destinationHubId,
    originName: TJ_HUBS[originHubId].name,
    destinationName: TJ_HUBS[destinationHubId].name,
    legs,
    transfers,
    totalDurationMinutes: winner.realMinutes,
    totalDistanceKm,
    transferCount: transfers.length,
    fareLabel: "Rp3.500 (1x Tap Integrasi BRT)",
    avoidedIncidents,
    isDetour: avoidIncidents && avoidedIncidents.length > 0 && transfers.length > 0,
  };
}

/**
 * Helper to suggest an origin/destination pair that crosses an incident hub for 1-click detour button.
 */
export function getSuggestedDetourPair(
  corridorCode: string,
  hubId?: HubId
): { originHubId: HubId; destinationHubId: HubId } {
  if (corridorCode === "1" || hubId === "HUB_DUKUH_ATAS") {
    return { originHubId: "HUB_BLOK_M", destinationHubId: "HUB_BALAI_KOTA" };
  }
  if (corridorCode === "9" || hubId === "HUB_PANCORAN") {
    return { originHubId: "HUB_CAWANG", destinationHubId: "HUB_SEMANGGI" };
  }
  if (corridorCode === "B25") {
    return { originHubId: "HUB_CAWANG", destinationHubId: "HUB_DUKUH_ATAS" };
  }
  return { originHubId: "HUB_BLOK_M", destinationHubId: "HUB_BALAI_KOTA" };
}
