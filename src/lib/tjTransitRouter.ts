import type {
  HubId,
  LngLat,
  ServiceType,
  SocialThread,
  TjCorridor,
  TransitItinerary,
  TransitLeg,
  TransitStopOption,
  TransitTransferPoint,
} from "@/types/tj";
import { TJ_HUBS } from "@/data/mockTjData";
import {
  buildCumulativeDistances,
  extractPolylineSlice,
  haversineMeters,
} from "@/lib/geoPolyline";
import {
  computeCorridorEffectiveStatus,
  isThreadDanger,
} from "@/lib/hypeEngine";

const TRANSFER_PENALTY_MINUTES = 5;
const INCIDENT_PENALTY_MINUTES = 60;
const DANGER_PENALTY_MINUTES = 180;
const CROWDED_PENALTY_MINUTES = 10;
const NON_BRT_TRANSFER_EXTRA_MINUTES = 4;
const WALK_TRANSFER_MAX_METERS = 280;
const WALK_SPEED_METERS_PER_MIN = 75; // ~4.5 km/h

interface ActiveIncidentPoint {
  hubId?: HubId;
  coordinate?: LngLat;
  label: string;
  isDanger: boolean;
}

interface CanonicalNode {
  id: string;
  name: string;
  coordinate: LngLat;
  hubId?: HubId;
  corridors: Set<string>;
  serviceTypes: Set<ServiceType>;
  isBrt: boolean;
}

interface RawRideEdge {
  fromNodeId: string;
  toNodeId: string;
  corridorCode: string;
  serviceType: ServiceType;
  directionHeadsign: string;
  fromStopName: string;
  toStopName: string;
  fromCoord: LngLat;
  toCoord: LngLat;
  midCoord: LngLat;
  distanceKm: number;
  baseDurationMinutes: number;
  serviceBias: number;
}

interface WalkTransferEdge {
  toNodeId: string;
  walkMeters: number;
  walkMinutes: number;
}

interface CachedTransitGraph {
  nodes: Map<string, CanonicalNode>;
  catalog: TransitStopOption[];
  corridorMap: Map<string, TjCorridor>;
  /** Adjacency keyed by `${nodeId}::${corridorCode}` */
  rideAdj: Map<string, RawRideEdge[]>;
  /** Walkable nearby stations keyed by `nodeId` */
  walkAdj: Map<string, WalkTransferEdge[]>;
}

interface HeapItem {
  nodeId: string;
  corridorCode: string;
  transfers: number;
  cost: number;
  realMinutes: number;
  stepsCount: number;
  parent: HeapItem | null;
  step:
    | { type: "ride"; edge: RawRideEdge; hitIncidentLabels: string[]; isCrowded: boolean }
    | {
        type: "transfer";
        fromNodeId: string;
        toNodeId: string;
        fromCorridor: string;
        toCorridor: string;
        walkMeters: number;
      }
    | null;
}

class MinHeap {
  private items: HeapItem[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: HeapItem): void {
    this.items.push(item);
    let idx = this.items.length - 1;
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      if (this.items[parentIdx].cost <= this.items[idx].cost) break;
      const tmp = this.items[parentIdx];
      this.items[parentIdx] = this.items[idx];
      this.items[idx] = tmp;
      idx = parentIdx;
    }
  }

  pop(): HeapItem | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let idx = 0;
      const len = this.items.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = idx * 2 + 2;
        let smallest = idx;
        if (left < len && this.items[left].cost < this.items[smallest].cost) {
          smallest = left;
        }
        if (right < len && this.items[right].cost < this.items[smallest].cost) {
          smallest = right;
        }
        if (smallest === idx) break;
        const tmp = this.items[smallest];
        this.items[smallest] = this.items[idx];
        this.items[idx] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}

const graphCache = new WeakMap<TjCorridor[], CachedTransitGraph>();

function normalizeStopBaseName(rawName: string): string {
  const cleaned = rawName
    .replace(/\s+arah\s+(utara|selatan|timur|barat)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || rawName.trim();
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getServiceSpeedKmh(serviceType: ServiceType): number {
  switch (serviceType) {
    case "BRT Utama":
      return 22;
    case "Transjabodetabek":
      return 20;
    case "Non-BRT":
      return 16;
    case "Mikrotrans":
      return 14;
    default:
      return 18;
  }
}

function getServiceBias(serviceType: ServiceType): number {
  switch (serviceType) {
    case "BRT Utama":
      return 0;
    case "Transjabodetabek":
      return 1.5;
    case "Non-BRT":
      return 3;
    case "Mikrotrans":
      return 5;
    default:
      return 2;
  }
}

function sortCorridorCodes(codes: string[], corridorMap: Map<string, TjCorridor>): string[] {
  const rank = (code: string) => {
    const svc = corridorMap.get(code)?.serviceType;
    if (svc === "BRT Utama") return 0;
    if (svc === "Transjabodetabek") return 1;
    if (svc === "Non-BRT") return 2;
    return 3;
  };
  return [...codes].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b, undefined, { numeric: true });
  });
}

function buildTransitGraph(corridors: TjCorridor[]): CachedTransitGraph {
  const cached = graphCache.get(corridors);
  if (cached) return cached;

  const nodes = new Map<string, CanonicalNode>();
  const nameToNodeIds = new Map<string, string[]>();
  const corridorMap = new Map<string, TjCorridor>();
  const rideAdj = new Map<string, RawRideEdge[]>();

  // 1. Pre-seed the 11 core BRT hubs so all HUB_* IDs remain stable
  for (const hub of Object.values(TJ_HUBS)) {
    const node: CanonicalNode = {
      id: hub.id,
      name: hub.name,
      coordinate: hub.coordinate,
      hubId: hub.id,
      corridors: new Set<string>(),
      serviceTypes: new Set<ServiceType>(),
      isBrt: true,
    };
    nodes.set(hub.id, node);
    const key = normalizeStopBaseName(hub.name).toLowerCase();
    nameToNodeIds.set(key, [...(nameToNodeIds.get(key) ?? []), hub.id]);
  }

  const resolveOrCreateNode = (
    stop: TjCorridor["stops"][number],
    corridor: TjCorridor
  ): CanonicalNode => {
    if (stop.hubId && nodes.has(stop.hubId)) {
      const hubNode = nodes.get(stop.hubId)!;
      // Guard against distant stations sharing a hub tag (e.g. Karet Sudirman vs Karet Kuningan ~1.3km apart)
      if (haversineMeters(hubNode.coordinate, stop.coordinate) <= 650) {
        hubNode.corridors.add(corridor.code);
        hubNode.serviceTypes.add(corridor.serviceType);
        if (stop.isBrtIntegrated || corridor.serviceType === "BRT Utama") {
          hubNode.isBrt = true;
        }
        return hubNode;
      }
    }

    const baseName = normalizeStopBaseName(stop.name);
    const key = baseName.toLowerCase();
    const candidates = nameToNodeIds.get(key) ?? [];

    for (const cid of candidates) {
      const existing = nodes.get(cid)!;
      if (haversineMeters(existing.coordinate, stop.coordinate) <= 480) {
        existing.corridors.add(corridor.code);
        existing.serviceTypes.add(corridor.serviceType);
        if (stop.isBrtIntegrated || corridor.serviceType === "BRT Utama") {
          existing.isBrt = true;
        }
        return existing;
      }
    }

    const baseSlug = slugify(baseName) || "halte";
    let nodeId = `stop:${baseSlug}`;
    let suffix = 2;
    while (nodes.has(nodeId)) {
      nodeId = `stop:${baseSlug}-${suffix}`;
      suffix++;
    }

    const newNode: CanonicalNode = {
      id: nodeId,
      name: baseName,
      coordinate: stop.coordinate,
      corridors: new Set<string>([corridor.code]),
      serviceTypes: new Set<ServiceType>([corridor.serviceType]),
      isBrt: Boolean(stop.isBrtIntegrated || corridor.serviceType === "BRT Utama"),
    };
    nodes.set(nodeId, newNode);
    nameToNodeIds.set(key, [...candidates, nodeId]);
    return newNode;
  };

  // 2. Build stop nodes & bidirectional ride edges across ALL corridors
  for (const corridor of corridors) {
    corridorMap.set(corridor.code, corridor);
    if (!corridor.stops || corridor.stops.length < 2) continue;

    const speedKmh = getServiceSpeedKmh(corridor.serviceType);
    const serviceBias = getServiceBias(corridor.serviceType);

    const mappedStops = corridor.stops.map((stop) => ({
      stop,
      node: resolveOrCreateNode(stop, corridor),
    }));

    const seenPair = new Set<string>();

    for (let i = 0; i < mappedStops.length - 1; i++) {
      const a = mappedStops[i];
      const b = mappedStops[i + 1];
      if (a.node.id === b.node.id) continue;

      const straightMeters = haversineMeters(a.stop.coordinate, b.stop.coordinate);
      // Skip corrupted/teleporting stop jumps (> 22km between adjacent stops)
      if (straightMeters > 22000) continue;

      // Guard against GTFS round-trip deduplication jumps (e.g., Kebon Sirih Arah Selatan -> Kejaksaan Agung skipping 10 stops):
      // if an earlier stop on this same corridor lies right along the segment between a and b, skip this phantom edge.
      if (straightMeters > 1800) {
        let skipsIntermediateStop = false;
        for (let k = 0; k < mappedStops.length; k++) {
          if (k === i || k === i + 1) continue;
          const mid = mappedStops[k];
          if (mid.node.id === a.node.id || mid.node.id === b.node.id) continue;
          const d1 = haversineMeters(a.stop.coordinate, mid.stop.coordinate);
          const d2 = haversineMeters(mid.stop.coordinate, b.stop.coordinate);
          if (d1 > 200 && d2 > 200 && d1 + d2 <= straightMeters * 1.18) {
            skipsIntermediateStop = true;
            break;
          }
        }
        if (skipsIntermediateStop) continue;
      }

      const roadMeters = Math.max(250, straightMeters * 1.18);
      const distanceKm = Math.max(0.25, Math.round((roadMeters / 1000) * 100) / 100);
      const baseDurationMinutes = Math.max(
        1,
        Math.round((distanceKm / speedKmh) * 60)
      );
      const midCoord: LngLat = [
        (a.stop.coordinate[0] + b.stop.coordinate[0]) / 2,
        (a.stop.coordinate[1] + b.stop.coordinate[1]) / 2,
      ];

      const fwdPairKey = `${a.node.id}->${b.node.id}`;
      if (!seenPair.has(fwdPairKey)) {
        seenPair.add(fwdPairKey);
        const fwdKey = `${a.node.id}::${corridor.code}`;
        const fwdEdge: RawRideEdge = {
          fromNodeId: a.node.id,
          toNodeId: b.node.id,
          corridorCode: corridor.code,
          serviceType: corridor.serviceType,
          directionHeadsign: `arah ${corridor.destination}`,
          fromStopName: a.stop.name,
          toStopName: b.stop.name,
          fromCoord: a.stop.coordinate,
          toCoord: b.stop.coordinate,
          midCoord,
          distanceKm,
          baseDurationMinutes,
          serviceBias,
        };
        const list = rideAdj.get(fwdKey);
        if (list) list.push(fwdEdge);
        else rideAdj.set(fwdKey, [fwdEdge]);
      }

      const revPairKey = `${b.node.id}->${a.node.id}`;
      if (!seenPair.has(revPairKey)) {
        seenPair.add(revPairKey);
        const revKey = `${b.node.id}::${corridor.code}`;
        const revEdge: RawRideEdge = {
          fromNodeId: b.node.id,
          toNodeId: a.node.id,
          corridorCode: corridor.code,
          serviceType: corridor.serviceType,
          directionHeadsign: `arah ${corridor.origin}`,
          fromStopName: b.stop.name,
          toStopName: a.stop.name,
          fromCoord: b.stop.coordinate,
          toCoord: a.stop.coordinate,
          midCoord,
          distanceKm,
          baseDurationMinutes,
          serviceBias,
        };
        const list = rideAdj.get(revKey);
        if (list) list.push(revEdge);
        else rideAdj.set(revKey, [revEdge]);
      }
    }
  }

  // 3. Build spatial hash grid (~330m cells) for short walkable station-to-station transfers
  const CELL_DEG = 0.003;
  const grid = new Map<string, CanonicalNode[]>();
  const allNodes = Array.from(nodes.values()).filter((n) => n.corridors.size > 0);

  for (const node of allNodes) {
    const gx = Math.floor(node.coordinate[0] / CELL_DEG);
    const gy = Math.floor(node.coordinate[1] / CELL_DEG);
    const cellKey = `${gx},${gy}`;
    const bucket = grid.get(cellKey);
    if (bucket) bucket.push(node);
    else grid.set(cellKey, [node]);
  }

  const walkAdj = new Map<string, WalkTransferEdge[]>();
  for (const node of allNodes) {
    const gx = Math.floor(node.coordinate[0] / CELL_DEG);
    const gy = Math.floor(node.coordinate[1] / CELL_DEG);
    const nearby: WalkTransferEdge[] = [];

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get(`${gx + dx},${gy + dy}`);
        if (!bucket) continue;
        for (const other of bucket) {
          if (other.id === node.id) continue;
          const dist = haversineMeters(node.coordinate, other.coordinate);
          if (dist <= WALK_TRANSFER_MAX_METERS) {
            const walkMeters = Math.max(30, Math.round(dist));
            const walkMinutes = Math.max(
              2,
              Math.ceil(walkMeters / WALK_SPEED_METERS_PER_MIN)
            );
            nearby.push({
              toNodeId: other.id,
              walkMeters,
              walkMinutes,
            });
          }
        }
      }
    }

    if (nearby.length > 0) {
      nearby.sort((a, b) => a.walkMeters - b.walkMeters);
      walkAdj.set(node.id, nearby.slice(0, 6));
    }
  }

  // 4. Build sorted searchable stop catalog for TJari Rute UI
  const catalog: TransitStopOption[] = allNodes.map((node) => {
    const sortedCorridors = sortCorridorCodes(
      Array.from(node.corridors),
      corridorMap
    );
    const serviceTypes = Array.from(node.serviceTypes);
    const isPopularHub = Boolean(
      node.hubId || (node.isBrt && sortedCorridors.length >= 4)
    );
    return {
      id: node.id,
      name: node.name,
      coordinate: node.coordinate,
      corridors: sortedCorridors,
      serviceTypes,
      isBrt: node.isBrt,
      isPopularHub,
      hubId: node.hubId,
    };
  });

  catalog.sort((a, b) => {
    // 11 core hubs first, then major BRT interchanges, then BRT stops, then alphabetical
    const rankA = a.hubId ? 0 : a.isPopularHub ? 1 : a.isBrt ? 2 : 3;
    const rankB = b.hubId ? 0 : b.isPopularHub ? 1 : b.isBrt ? 2 : 3;
    if (rankA !== rankB) return rankA - rankB;
    if (b.corridors.length !== a.corridors.length) {
      return b.corridors.length - a.corridors.length;
    }
    return a.name.localeCompare(b.name, "id");
  });

  const graph: CachedTransitGraph = {
    nodes,
    catalog,
    corridorMap,
    rideAdj,
    walkAdj,
  };
  graphCache.set(corridors, graph);
  return graph;
}

/**
 * Returns the deduplicated, searchable catalog of ALL official TransJakarta stops
 * across all loaded GTFS corridors (BRT Utama, Transjabodetabek, Non-BRT, Mikrotrans).
 */
export function buildTransitStopCatalog(
  corridors: TjCorridor[]
): TransitStopOption[] {
  return buildTransitGraph(corridors).catalog;
}

function getActiveIncidents(threads: SocialThread[]): ActiveIncidentPoint[] {
  const list: ActiveIncidentPoint[] = [];
  for (const t of threads) {
    if (t.category === "incident" && t.status === "active" && !t.archived) {
      const stopLabel =
        t.stopName ?? (t.hubId ? TJ_HUBS[t.hubId].shortName : "Jalur TJ");
      const danger = isThreadDanger(t);
      list.push({
        hubId: t.hubId,
        coordinate:
          t.coordinate ?? (t.hubId ? TJ_HUBS[t.hubId].coordinate : undefined),
        label: danger
          ? `DANGER · Koridor ${t.corridorCode} · ${stopLabel}`
          : `Koridor ${t.corridorCode} · ${stopLabel}`,
        isDanger: danger,
      });
    }
  }
  return list;
}

function getEdgeHitIncidents(
  edge: RawRideEdge,
  fromNode: CanonicalNode,
  toNode: CanonicalNode,
  activeIncidents: ActiveIncidentPoint[]
): { labels: string[]; hasDanger: boolean } {
  if (activeIncidents.length === 0) return { labels: [], hasDanger: false };
  const hits: string[] = [];
  let hasDanger = false;
  for (const inc of activeIncidents) {
    const radius = inc.isDanger ? 450 : 300;
    const hitsHub =
      Boolean(inc.hubId) &&
      (fromNode.hubId === inc.hubId || toNode.hubId === inc.hubId);
    let hitsRoad = false;
    if (!hitsHub && inc.coordinate) {
      if (
        haversineMeters(edge.fromCoord, inc.coordinate) <= radius ||
        haversineMeters(edge.toCoord, inc.coordinate) <= radius ||
        haversineMeters(edge.midCoord, inc.coordinate) <= radius
      ) {
        hitsRoad = true;
      } else if (edge.distanceKm > 0.8) {
        const q1: LngLat = [
          (edge.fromCoord[0] + edge.midCoord[0]) / 2,
          (edge.fromCoord[1] + edge.midCoord[1]) / 2,
        ];
        const q3: LngLat = [
          (edge.midCoord[0] + edge.toCoord[0]) / 2,
          (edge.midCoord[1] + edge.toCoord[1]) / 2,
        ];
        if (
          haversineMeters(q1, inc.coordinate) <= radius ||
          haversineMeters(q3, inc.coordinate) <= radius
        ) {
          hitsRoad = true;
        }
      }
    }
    if (hitsHub || hitsRoad) {
      if (inc.isDanger) hasDanger = true;
      if (!hits.includes(inc.label)) hits.push(inc.label);
    }
  }
  return { labels: hits, hasDanger };
}

function extractBestLegPolyline(
  corridor: TjCorridor,
  fromCoord: LngLat,
  toCoord: LngLat
): LngLat[] {
  const outSlice = extractPolylineSlice(
    corridor.outboundCoordinates,
    fromCoord,
    toCoord
  );
  if (
    !corridor.isDualTrackGeometry ||
    !corridor.inboundCoordinates ||
    corridor.inboundCoordinates.length < 2
  ) {
    return outSlice;
  }
  const inSlice = extractPolylineSlice(
    corridor.inboundCoordinates,
    fromCoord,
    toCoord
  );
  const outCum = buildCumulativeDistances(outSlice);
  const inCum = buildCumulativeDistances(inSlice);
  const outLen = outCum.length > 0 ? outCum[outCum.length - 1] : Infinity;
  const inLen = inCum.length > 0 ? inCum[inCum.length - 1] : Infinity;
  return inLen < outLen ? inSlice : outSlice;
}

function runAllStopDijkstra(
  graph: CachedTransitGraph,
  originStopId: string,
  destinationStopId: string,
  activeIncidents: ActiveIncidentPoint[],
  crowdedCorridors: Set<string>,
  avoidIncidents: boolean,
  maxTransfers: number
): HeapItem | null {
  const originNode = graph.nodes.get(originStopId);
  const destNode = graph.nodes.get(destinationStopId);
  if (!originNode || !destNode) return null;

  const heap = new MinHeap();
  const bestCost = new Map<string, number>();

  // Seed all corridors at origin stop
  for (const code of originNode.corridors) {
    heap.push({
      nodeId: originStopId,
      corridorCode: code,
      transfers: 0,
      cost: 0,
      realMinutes: 0,
      stepsCount: 0,
      parent: null,
      step: null,
    });
  }

  // Also allow starting by walking <=280m to an adjacent station if origin has few corridors
  const startWalks = graph.walkAdj.get(originStopId) ?? [];
  for (const walk of startWalks) {
    const adjNode = graph.nodes.get(walk.toNodeId);
    if (!adjNode) continue;
    for (const code of adjNode.corridors) {
      if (originNode.corridors.has(code)) continue;
      heap.push({
        nodeId: walk.toNodeId,
        corridorCode: code,
        transfers: 0,
        cost: walk.walkMinutes + 1,
        realMinutes: walk.walkMinutes,
        stepsCount: 0,
        parent: null,
        step: null,
      });
    }
  }

  let expansions = 0;
  const MAX_EXPANSIONS = 35000;

  while (heap.size > 0 && expansions < MAX_EXPANSIONS) {
    const current = heap.pop()!;
    expansions++;

    const stateKey = `${current.nodeId}::${current.corridorCode}::${current.transfers}`;
    const prevBest = bestCost.get(stateKey);
    if (prevBest !== undefined && prevBest <= current.cost) continue;
    bestCost.set(stateKey, current.cost);

    if (current.nodeId === destinationStopId && current.stepsCount > 0) {
      return current;
    }

    // 1. Explore ride edges on the same corridor
    const adjKey = `${current.nodeId}::${current.corridorCode}`;
    const rides = graph.rideAdj.get(adjKey);
    if (rides) {
      const fromNode = graph.nodes.get(current.nodeId)!;
      const isCrowded = crowdedCorridors.has(current.corridorCode);

      for (const edge of rides) {
        const toNode = graph.nodes.get(edge.toNodeId)!;
        const { labels: hitIncidentLabels, hasDanger } = getEdgeHitIncidents(
          edge,
          fromNode,
          toNode,
          activeIncidents
        );

        let penalty = edge.serviceBias * 0.25;
        if (avoidIncidents) {
          if (hasDanger) {
            penalty += DANGER_PENALTY_MINUTES;
          } else if (hitIncidentLabels.length > 0) {
            penalty += INCIDENT_PENALTY_MINUTES;
          } else if (isCrowded) {
            penalty += CROWDED_PENALTY_MINUTES * 0.25;
          }
        }

        const nextCost = current.cost + edge.baseDurationMinutes + penalty;
        const nextKey = `${edge.toNodeId}::${edge.corridorCode}::${current.transfers}`;
        if ((bestCost.get(nextKey) ?? Infinity) > nextCost) {
          heap.push({
            nodeId: edge.toNodeId,
            corridorCode: edge.corridorCode,
            transfers: current.transfers,
            cost: nextCost,
            realMinutes: current.realMinutes + edge.baseDurationMinutes,
            stepsCount: current.stepsCount + 1,
            parent: current,
            step: {
              type: "ride",
              edge,
              hitIncidentLabels,
              isCrowded,
            },
          });
        }
      }
    }

    // 2. Explore transfers (same station OR short walking transfer <=280m)
    if (current.transfers < maxTransfers && current.stepsCount > 0) {
      const currNode = graph.nodes.get(current.nodeId)!;
      const fromCorridorObj = graph.corridorMap.get(current.corridorCode);
      const nextTransfers = current.transfers + 1;

      // 2a. Same-station transfer
      for (const nextCorridor of currNode.corridors) {
        if (nextCorridor === current.corridorCode) continue;
        const toCorridorObj = graph.corridorMap.get(nextCorridor);
        const bothBrt =
          fromCorridorObj?.serviceType === "BRT Utama" &&
          toCorridorObj?.serviceType === "BRT Utama";
        const transferCost =
          TRANSFER_PENALTY_MINUTES +
          (bothBrt ? 0 : NON_BRT_TRANSFER_EXTRA_MINUTES);
        const nextCost = current.cost + transferCost;
        const nextKey = `${current.nodeId}::${nextCorridor}::${nextTransfers}`;

        if ((bestCost.get(nextKey) ?? Infinity) > nextCost) {
          heap.push({
            nodeId: current.nodeId,
            corridorCode: nextCorridor,
            transfers: nextTransfers,
            cost: nextCost,
            realMinutes: current.realMinutes + TRANSFER_PENALTY_MINUTES,
            stepsCount: current.stepsCount + 1,
            parent: current,
            step: {
              type: "transfer",
              fromNodeId: current.nodeId,
              toNodeId: current.nodeId,
              fromCorridor: current.corridorCode,
              toCorridor: nextCorridor,
              walkMeters: 0,
            },
          });
        }
      }

      // 2b. Short walking transfer to nearby station (<=280m)
      const walks = graph.walkAdj.get(current.nodeId);
      if (walks) {
        for (const walk of walks) {
          const targetNode = graph.nodes.get(walk.toNodeId);
          if (!targetNode) continue;

          // If targetNode IS the destination itself, allow walking directly there without needing another bus!
          if (walk.toNodeId === destinationStopId) {
            const finishCost = current.cost + walk.walkMinutes + 2;
            const finishKey = `${destinationStopId}::${current.corridorCode}::${current.transfers}`;
            if ((bestCost.get(finishKey) ?? Infinity) > finishCost) {
              heap.push({
                nodeId: destinationStopId,
                corridorCode: current.corridorCode,
                transfers: current.transfers,
                cost: finishCost,
                realMinutes: current.realMinutes + walk.walkMinutes,
                stepsCount: current.stepsCount + 1,
                parent: current,
                step: null,
              });
            }
            continue;
          }

          for (const nextCorridor of targetNode.corridors) {
            if (nextCorridor === current.corridorCode) continue;
            if (currNode.corridors.has(nextCorridor)) continue;
            const toCorridorObj = graph.corridorMap.get(nextCorridor);
            const bothBrt =
              fromCorridorObj?.serviceType === "BRT Utama" &&
              toCorridorObj?.serviceType === "BRT Utama";
            const transferCost =
              TRANSFER_PENALTY_MINUTES +
              walk.walkMinutes +
              (bothBrt ? 1 : NON_BRT_TRANSFER_EXTRA_MINUTES + 1);
            const nextCost = current.cost + transferCost;
            const nextKey = `${walk.toNodeId}::${nextCorridor}::${nextTransfers}`;

            if ((bestCost.get(nextKey) ?? Infinity) > nextCost) {
              heap.push({
                nodeId: walk.toNodeId,
                corridorCode: nextCorridor,
                transfers: nextTransfers,
                cost: nextCost,
                realMinutes:
                  current.realMinutes +
                  TRANSFER_PENALTY_MINUTES +
                  walk.walkMinutes,
                stepsCount: current.stepsCount + 1,
                parent: current,
                step: {
                  type: "transfer",
                  fromNodeId: current.nodeId,
                  toNodeId: walk.toNodeId,
                  fromCorridor: current.corridorCode,
                  toCorridor: nextCorridor,
                  walkMeters: walk.walkMeters,
                },
              });
            }
          }
        }
      }
    }
  }

  return null;
}

/**
 * Incident-Aware All-Stop Multi-Hop Intra-TJ Dijkstra Router.
 * Works across ALL 211 official GTFS TransJakarta routes & thousands of stops!
 */
export function findBestTjRoute(
  corridors: TjCorridor[],
  threads: SocialThread[],
  originStopId: string,
  destinationStopId: string,
  avoidIncidents = true
): TransitItinerary | null {
  if (!originStopId || !destinationStopId || originStopId === destinationStopId) {
    return null;
  }

  const graph = buildTransitGraph(corridors);
  const originNode = graph.nodes.get(originStopId);
  const destNode = graph.nodes.get(destinationStopId);
  if (!originNode || !destNode) return null;

  const activeIncidents = getActiveIncidents(threads);
  const crowdedCorridors = new Set<string>();
  for (const corridor of corridors) {
    if (computeCorridorEffectiveStatus(corridor, threads) === "crowded") {
      crowdedCorridors.add(corridor.code);
    }
  }

  // First try max 2 transfers (fast & commuter-friendly), fallback to 3 transfers for distant suburbs
  let winner = runAllStopDijkstra(
    graph,
    originStopId,
    destinationStopId,
    activeIncidents,
    crowdedCorridors,
    avoidIncidents,
    2
  );
  if (!winner) {
    winner = runAllStopDijkstra(
      graph,
      originStopId,
      destinationStopId,
      activeIncidents,
      crowdedCorridors,
      avoidIncidents,
      3
    );
  }
  if (!winner) return null;

  // Reconstruct ordered steps from parent chain
  const steps: NonNullable<HeapItem["step"]>[] = [];
  let cursor: HeapItem | null = winner;
  while (cursor) {
    if (cursor.step) steps.push(cursor.step);
    cursor = cursor.parent;
  }
  steps.reverse();
  if (steps.length === 0) return null;

  const legs: TransitLeg[] = [];
  const transfers: TransitTransferPoint[] = [];
  const hitIncidentsOnWinner = new Set<string>();

  for (const step of steps) {
    if (step.type === "transfer") {
      const fromNode = graph.nodes.get(step.fromNodeId);
      const toNode = graph.nodes.get(step.toNodeId);
      if (fromNode) {
        transfers.push({
          stopId: fromNode.id,
          hubId: fromNode.hubId,
          stopName: fromNode.name,
          toStopName:
            toNode && toNode.id !== fromNode.id ? toNode.name : undefined,
          walkMeters: step.walkMeters > 0 ? step.walkMeters : undefined,
          coordinate: fromNode.coordinate,
          fromCorridor: step.fromCorridor,
          toCorridor: step.toCorridor,
        });
      }
      continue;
    }

    const { edge, hitIncidentLabels, isCrowded } = step;
    for (const lbl of hitIncidentLabels) hitIncidentsOnWinner.add(lbl);

    const corridor = graph.corridorMap.get(edge.corridorCode);
    if (!corridor) continue;

    const lastLeg = legs[legs.length - 1];
    if (lastLeg && lastLeg.corridorCode === edge.corridorCode) {
      lastLeg.toStopName = edge.toStopName;
      lastLeg.toHubId = edge.toNodeId;
      lastLeg.stopCount += 1;
      if (lastLeg.stopNames[lastLeg.stopNames.length - 1] !== edge.toStopName) {
        lastLeg.stopNames.push(edge.toStopName);
      }
      lastLeg.durationMinutes += edge.baseDurationMinutes;
      lastLeg.distanceKm =
        Math.round((lastLeg.distanceKm + edge.distanceKm) * 10) / 10;
      lastLeg.isCrowded = lastLeg.isCrowded || isCrowded;
      // Store destination coordinate temporarily at the end; we will slice exact street geometry after merging
      lastLeg.coordinates.push(edge.toCoord);
    } else {
      legs.push({
        corridorCode: edge.corridorCode,
        corridorName: corridor.name,
        directionHeadsign: edge.directionHeadsign,
        serviceType: corridor.serviceType,
        color: corridor.color,
        textColor: corridor.textColor,
        fromStopName: edge.fromStopName,
        toStopName: edge.toStopName,
        fromHubId: edge.fromNodeId,
        toHubId: edge.toNodeId,
        stopCount: 1,
        stopNames: [edge.fromStopName, edge.toStopName],
        durationMinutes: edge.baseDurationMinutes,
        distanceKm: Math.round(edge.distanceKm * 10) / 10,
        coordinates: [edge.fromCoord, edge.toCoord],
        isCrowded,
      });
    }
  }

  if (legs.length === 0) return null;

  // Replace raw stop points with exact GTFS street polylines for each merged leg
  for (const leg of legs) {
    const corridor = graph.corridorMap.get(leg.corridorCode);
    if (!corridor || leg.coordinates.length < 2) continue;
    const fromCoord = leg.coordinates[0];
    const toCoord = leg.coordinates[leg.coordinates.length - 1];
    const streetSlice = extractBestLegPolyline(corridor, fromCoord, toCoord);
    if (streetSlice.length >= 2) {
      leg.coordinates = streetSlice;
      const cum = buildCumulativeDistances(streetSlice);
      if (cum.length > 0 && cum[cum.length - 1] > 150) {
        leg.distanceKm = Math.max(
          0.3,
          Math.round((cum[cum.length - 1] / 1000) * 10) / 10
        );
      }
    }
  }

  const avoidedIncidents: string[] = [];
  if (avoidIncidents && activeIncidents.length > 0) {
    for (const inc of activeIncidents) {
      if (
        !hitIncidentsOnWinner.has(inc.label) &&
        !avoidedIncidents.includes(inc.label)
      ) {
        avoidedIncidents.push(inc.label);
      }
    }
  }

  const allBrt = legs.every((l) => l.serviceType === "BRT Utama");
  const allMikro = legs.every((l) => l.serviceType === "Mikrotrans");
  const hasMikro = legs.some((l) => l.serviceType === "Mikrotrans");

  const fareLabel = allMikro
    ? "Rp0 (Gratis Mikrotrans JakLingko)"
    : allBrt
      ? "Rp3.500 (1x Tap Integrasi BRT)"
      : hasMikro
        ? "Rp3.500 · Integrasi TJ + Mikrotrans (Rp0)"
        : "Rp3.500 / tarif integrasi TJ";

  const totalDistanceKm =
    Math.round(legs.reduce((sum, l) => sum + l.distanceKm, 0) * 10) / 10;

  return {
    id: `itn-${originStopId}-${destinationStopId}-${legs.map((l) => l.corridorCode).join("-")}`,
    originHubId: originStopId,
    destinationHubId: destinationStopId,
    originName: originNode.name,
    destinationName: destNode.name,
    legs,
    transfers,
    totalDurationMinutes: Math.max(2, Math.round(winner.realMinutes)),
    totalDistanceKm,
    transferCount: transfers.length,
    fareLabel,
    avoidedIncidents,
    isDetour: avoidIncidents && avoidedIncidents.length > 0 && transfers.length > 0,
  };
}

/**
 * Dynamically suggests the best Origin (A) -> Destination (B) stop pair for ANY disrupted corridor
 * by picking a stop BEFORE the incident and a stop AFTER the incident (works for all 211 corridors!).
 */
export function getSuggestedDetourPair(
  corridorCode: string,
  hubId?: HubId,
  incidentCoord?: LngLat,
  corridors?: TjCorridor[]
): { originHubId: string; destinationHubId: string } {
  if (corridors && corridors.length > 0) {
    const graph = buildTransitGraph(corridors);
    const corridor = corridors.find((c) => c.code === corridorCode);

    if (corridor && corridor.stops.length >= 2) {
      // 1. Prefer hubs along this corridor if at least 2 hubs exist
      const hubEntries = corridor.stops
        .map((stop, idx) => ({ stop, idx }))
        .filter(
          (item): item is { stop: typeof item.stop & { hubId: HubId }; idx: number } =>
            Boolean(item.stop.hubId)
        );

      let incidentIdx = -1;
      if (hubId) {
        incidentIdx = corridor.stops.findIndex((s) => s.hubId === hubId);
      }
      if (incidentIdx === -1 && incidentCoord) {
        let bestDist = Infinity;
        corridor.stops.forEach((s, idx) => {
          const d = haversineMeters(s.coordinate, incidentCoord);
          if (d < bestDist) {
            bestDist = d;
            incidentIdx = idx;
          }
        });
      }

      if (hubEntries.length >= 2) {
        if (incidentIdx !== -1) {
          const hubsBefore = hubEntries.filter((h) => h.idx < incidentIdx);
          const hubsAfter = hubEntries.filter((h) => h.idx > incidentIdx);
          if (hubsBefore.length > 0 && hubsAfter.length > 0) {
            const originHubId = hubsBefore[hubsBefore.length - 1].stop.hubId;
            const destinationHubId = hubsAfter[hubsAfter.length - 1].stop.hubId;
            if (originHubId !== destinationHubId) {
              return { originHubId, destinationHubId };
            }
          }
        }
        const firstHub = hubEntries[0].stop.hubId;
        const lastHub = hubEntries[hubEntries.length - 1].stop.hubId;
        if (firstHub !== lastHub) {
          return { originHubId: firstHub, destinationHubId: lastHub };
        }
      }

      // 2. General fallback for ANY of the 211 corridors without hardcoded hubs:
      // resolve canonical stop IDs for first and last stop on this corridor
      const findCanonicalId = (coord: LngLat, name: string): string | null => {
        const base = normalizeStopBaseName(name).toLowerCase();
        for (const opt of graph.catalog) {
          if (
            opt.name.toLowerCase() === base &&
            haversineMeters(opt.coordinate, coord) <= 500
          ) {
            return opt.id;
          }
        }
        return null;
      };

      const firstStop = corridor.stops[0];
      const lastStop = corridor.stops[corridor.stops.length - 1];
      const firstId = findCanonicalId(firstStop.coordinate, firstStop.name);
      const lastId = findCanonicalId(lastStop.coordinate, lastStop.name);
      if (firstId && lastId && firstId !== lastId) {
        return { originHubId: firstId, destinationHubId: lastId };
      }
    }
  }

  if (corridorCode === "1") {
    return { originHubId: "HUB_BLOK_M", destinationHubId: "HUB_BALAI_KOTA" };
  }
  if (corridorCode === "6A" || corridorCode === "6B") {
    return { originHubId: "HUB_TEGAL_MAMPANG", destinationHubId: "HUB_BALAI_KOTA" };
  }
  if (corridorCode === "9") {
    return { originHubId: "HUB_CAWANG", destinationHubId: "HUB_SEMANGGI" };
  }
  if (corridorCode === "B25") {
    return { originHubId: "HUB_CAWANG", destinationHubId: "HUB_DUKUH_ATAS" };
  }
  if (corridorCode === "13") {
    return { originHubId: "HUB_CSW", destinationHubId: "HUB_KUNINGAN" };
  }
  if (hubId === "HUB_PANCORAN") {
    return { originHubId: "HUB_CAWANG", destinationHubId: "HUB_SEMANGGI" };
  }
  return { originHubId: "HUB_BLOK_M", destinationHubId: "HUB_BALAI_KOTA" };
}
