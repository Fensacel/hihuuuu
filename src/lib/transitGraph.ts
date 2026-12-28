import type {
  HubId,
  LngLat,
  ServiceType,
  TjCorridor,
  TjStop,
  TransitStopOption,
} from "@/types/tj";
import { TJ_HUBS } from "@/data/mockTjData";
import {
  buildCumulativeDistances,
  haversineMeters,
  extractPolylineSlice,
} from "@/lib/geoPolyline";

export function forServiceDay(corridors: TjCorridor[], at: Date) {
  const wib = new Date(at.getTime() + 7 * 3600000);
  const day = wib.toISOString().slice(0, 10).replaceAll("-", "");
  const runs = (c: TjCorridor["calendar"]) =>
    !c ||
    (c.start <= day && day <= c.end && c.weekdays[wib.getUTCDay()] === "1");
  return corridors
    .filter((c) => runs(c.calendar))
    .map((c) =>
      c.variants?.length
        ? { ...c, variants: c.variants.filter((v) => runs(v.calendar)) }
        : c,
    );
}

export const MAX_WALK = 280;

export interface Station {
  id: string;
  name: string;
  coordinate: LngLat;
  hubId?: HubId;
  corridors: Set<string>;
  serviceTypes: Set<ServiceType>;
  isBrt: boolean;
  departures: Ride[];
  nearby: Set<Station>;
  transfers: Set<string>;
}

// Each edge belongs to exactly one occurrence on one directed trip.
// Continuation is explicit so revisiting a station never skips a loop.
export interface Ride {
  index: number;
  corridor: TjCorridor;
  headsign: string;
  variant?: string;
  from: Station;
  to: Station;
  board: TjStop;
  alight: TjStop;
  next?: Ride;
  geometry: LngLat[];
  meters: number;
  minutes: number;
  bias: number;
}

interface TransitGraph {
  stations: Map<string, Station>;
  catalog: TransitStopOption[];
}

const graphCache = new WeakMap<TjCorridor[], TransitGraph>();

export function stationId(stop: TjStop) {
  return stop.hubId ?? stop.stationId ?? stop.id;
}

export function returnStops(c: TjCorridor) {
  // Only legacy bundled demo corridors omit the field. [] means one way.
  return c.inboundStops ?? [...c.stops].reverse();
}

export function selectTrip(c: TjCorridor, selection: string) {
  const variant = c.variants?.find((v) => v.tripId === selection);
  if (variant) return { ...variant, variant: true };
  const reverse = selection === "inbound" && returnStops(c).length > 1;
  return {
    stops: reverse ? returnStops(c) : c.stops,
    coordinates: reverse ? c.inboundCoordinates : c.outboundCoordinates,
    headsign: reverse
      ? (c.inboundHeadsign ?? c.origin)
      : (c.outboundHeadsign ?? c.destination),
    hours: reverse
      ? (c.inboundService?.hours ?? c.operatingHours)
      : c.operatingHours,
    headwayMinutes: reverse
      ? (c.inboundService?.headwayMinutes ?? c.headwayMinutes)
      : c.headwayMinutes,
    calendar: c.calendar,
    variant: false,
  };
}

export function allStops(c: TjCorridor) {
  return [
    ...new Map(
      [
        ...c.stops,
        ...(c.inboundStops ?? []),
        ...(c.variants ?? []).flatMap((v) => v.stops),
      ].map((s) => [stationId(s), s]),
    ).values(),
  ];
}

function buildConnections(stations: Map<string, Station>) {
  const grid = new Map<string, Station[]>();
  for (const station of stations.values()) {
    const x = Math.floor(station.coordinate[0] / 0.003);
    const y = Math.floor(station.coordinate[1] / 0.003);
    for (let i = x - 1; i <= x + 1; i++) {
      for (let j = y - 1; j <= y + 1; j++) {
        for (const other of grid.get(i + "," + j) ?? []) {
          if (
            haversineMeters(station.coordinate, other.coordinate) <= MAX_WALK
          ) {
            station.nearby.add(other);
            other.nearby.add(station);
          }
        }
      }
    }
    const key = x + "," + y;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key)!.push(station);
    for (const id of station.transfers) {
      const target = stations.get(id);
      if (target && target !== station) station.nearby.add(target);
    }
  }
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
    case "KRL":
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

function sortCorridorCodes(
  codes: string[],
  corridorMap: Map<string, TjCorridor>,
): string[] {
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

export function buildTransitGraph(corridors: TjCorridor[]): TransitGraph {
  const cached = graphCache.get(corridors);
  if (cached) return cached;
  const stations = new Map<string, Station>();
  const corridorMap = new Map(corridors.map((c) => [c.code, c]));
  const aliases = new Map<string, string>();
  for (const corridor of corridors) {
    for (const s of allStops(corridor)) {
      if (s.stationId) aliases.set(s.stationId, stationId(s));
    }
  }
  function resolve(stop: TjStop, c: TjCorridor) {
    const id = stationId(stop);
    let node = stations.get(id);
    if (!node) {
      node = {
        id,
        name: stop.hubId ? TJ_HUBS[stop.hubId].name : stop.name,
        coordinate: stop.coordinate,
        hubId: stop.hubId,
        corridors: new Set(),
        serviceTypes: new Set(),
        isBrt: false,
        departures: [],
        nearby: new Set(),
        transfers: new Set(),
      };
      stations.set(id, node);
    }
    for (const dest of stop.transferTo ?? [])
      node.transfers.add(aliases.get(dest) ?? dest);
    node.corridors.add(c.code);
    node.serviceTypes.add(c.serviceType);
    node.isBrt ||= stop.isBrtIntegrated;
    return node;
  }
  let index = 0;
  for (const c of corridors) {
    const directions = [
      [
        c.stops,
        c.outboundCoordinates,
        c.outboundHeadsign ?? c.destination,
        undefined,
      ],
      [
        returnStops(c),
        c.inboundCoordinates,
        c.inboundHeadsign ?? c.origin,
        undefined,
      ],
      ...(c.variants ?? []).map(
        (v) => [v.stops, v.coordinates, v.headsign, v] as const,
      ),
    ] as const;
    for (const [sequence, shape, headsign, variant] of directions) {
      let previous: Ride | undefined;
      for (let i = 1; i < sequence.length; i++) {
        const a = sequence[i - 1],
          b = sequence[i];
        const from = resolve(a, c),
          to = resolve(b, c);
        let geometry =
          a.shapeIndex != null && b.shapeIndex != null
            ? shape.slice(a.shapeIndex, b.shapeIndex + 1)
            : extractPolylineSlice(shape, a.coordinate, b.coordinate);
        if (geometry.length < 2) geometry = [a.coordinate, b.coordinate];
        const meters = buildCumulativeDistances(geometry).at(-1)!;
        const edge: Ride = {
          index: index++,
          corridor: c,
          headsign: a.headsign || headsign,
          variant: variant ? variant.tripId + " · " + variant.hours : undefined,
          from,
          to,
          board: a,
          alight: b,
          geometry,
          meters,
          minutes: a.minutesToNext ?? Math.max(
            1,
            Math.round((meters * 0.06) / getServiceSpeedKmh(c.serviceType)),
          ),
          bias: getServiceBias(c.serviceType) * 0.25,
        };
        if (previous) previous.next = edge;
        if (!a.noPickup) from.departures.push(edge);
        previous = edge;
      }
    }
  }
  buildConnections(stations);
  const allNodes = [...stations.values()];
  // 4. Build sorted searchable stop catalog for TJari Rute UI
  const catalog: TransitStopOption[] = allNodes.map((node) => {
    const sortedCorridors = sortCorridorCodes(
      Array.from(node.corridors),
      corridorMap,
    );
    const serviceTypes = Array.from(node.serviceTypes);
    const isPopularHub = Boolean(
      node.hubId || (node.isBrt && sortedCorridors.length >= 4),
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

  const graph = { stations, catalog };
  graphCache.set(corridors, graph);
  return graph;
}
