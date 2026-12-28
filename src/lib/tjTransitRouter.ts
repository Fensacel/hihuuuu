import type {
  HubId,
  LngLat,
  SocialThread,
  TjCorridor,
  TransitItinerary,
  TransitLeg,
  TransitWalk,
} from "@/types/tj";
import { TJ_HUBS } from "@/data/mockTjData";
import { haversineMeters } from "@/lib/geoPolyline";
import { DANGER_RADIUS_METERS, isThreadDanger } from "@/lib/hypeEngine";
import {
  buildTransitGraph,
  MAX_WALK,
  returnStops,
  stationId,
  type Ride,
  type Station,
} from "@/lib/transitGraph";
import { MinHeap } from "@/lib/transitQueue";

export function buildTransitStopCatalog(corridors: TjCorridor[]) {
  return buildTransitGraph(corridors).catalog;
}

function nearSegment(p: LngLat, a: LngLat, b: LngLat, radius: number) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
    ),
  );
  return haversineMeters(p, [a[0] + t * dx, a[1] + t * dy]) <= radius;
}

function incidentsFor(
  threads: SocialThread[],
  origin: Station,
  destination: Station,
  stations: Map<string, Station>,
) {
  const active = threads
    .filter(
      (t) => t.category === "incident" && t.status === "active" && !t.archived,
    )
    .map((t) => {
      const danger = isThreadDanger(t);
      const location =
        t.stopName ?? (t.hubId && TJ_HUBS[t.hubId]?.shortName) ?? "Jalur TJ";
      // Use the actual station location if a legacy report carries a stale hub coordinate.
      const coordinate =
        (danger && t.coordinate) || (t.hubId && stations.get(t.hubId)?.coordinate) ||
        t.coordinate || (t.hubId && TJ_HUBS[t.hubId]?.coordinate);
      const radius = danger ? DANGER_RADIUS_METERS : 300;
      const atEndpoint = [origin, destination].some(
        (s) =>
          (t.hubId && s.hubId === t.hubId) ||
          (coordinate &&
            haversineMeters(coordinate, s.coordinate) <= radius &&
            (danger || t.hubId || s.corridors.has(t.corridorCode))),
      );
      return {
        ...t,
        coordinate,
        danger,
        radius,
        atEndpoint,
        label:
          (danger ? "Bahaya · " : "") +
          "Koridor " +
          t.corridorCode +
          " · " +
          location,
      };
    });
  const cache = new Map<Ride, typeof active>();
  return (edge: Ride | TransitWalk) => {
    if (!("corridor" in edge)) {
      // A line-specific delay does not block walking. Area hazards can.
      return active.filter(
        (t) =>
          (t.danger || t.hubId) &&
          t.coordinate &&
          nearSegment(t.coordinate, edge.from, edge.to, t.radius),
      );
    }
    const cached = cache.get(edge);
    if (cached) return cached;
    const hits = active.filter((t) => {
      // The requested endpoints are unavoidable even when access is on foot.
      if (t.atEndpoint) return true;
      if (t.hubId && (edge.from.hubId === t.hubId || edge.to.hubId === t.hubId))
        return true;
      if (!t.hubId && t.corridorCode !== edge.corridor.code && !t.danger)
        return false;
      const p = t.coordinate;
      if (!p) {
        if (t.danger && edge.corridor.code === t.corridorCode) return true;
        return t.stopName
          ? [edge.board.name, edge.alight.name].includes(t.stopName)
          : edge.corridor.code === t.corridorCode;
      }
      if (t.danger && [edge.board, edge.alight].some(
        (s) => haversineMeters(s.coordinate, p) <= t.radius
      )) return true;
      return edge.geometry.some(
        (pt, i, arr) => i > 0 && nearSegment(p, arr[i - 1], pt, t.radius),
      );
    });
    cache.set(edge, hits);
    return hits;
  };
}

interface Arrival {
  edge: Ride;
  previous?: Arrival;
  walk?: TransitWalk;
  transfers: number;
  cost: number;
  minutes: number;
}

function walkBetween(from: LngLat, to: LngLat): TransitWalk {
  return { from, to, meters: Math.ceil(haversineMeters(from, to)) };
}
const walkTime = (walk?: TransitWalk) =>
  walk ? Math.max(1, Math.ceil(walk.meters / 75)) : 0;
type IncidentLookup = ReturnType<typeof incidentsFor>;
interface Result {
  steps: Arrival[];
  endWalk?: TransitWalk;
  minutes: number;
}

function encounteredOn(result: Result, hits: IncidentLookup) {
  const reports = result.steps.flatMap(({ edge, walk }) =>
    walk ? [...hits(walk), ...hits(edge)] : hits(edge),
  );
  if (result.endWalk) reports.push(...hits(result.endWalk));
  return new Set(reports);
}

type Policy = "baseline" | "danger" | "avoid";

function incidentPenalty(reports: ReturnType<IncidentLookup>, policy: Policy) {
  if (reports.some((t) => t.danger)) return Infinity;
  return policy === "avoid" && reports.some((t) => !t.atEndpoint) ? 60 : 0;
}

function search(
  origin: Station,
  destination: Station,
  hits: IncidentLookup,
  policy: Policy,
  maxTransfers: number,
): Result | null {
  const queue = new MinHeap<Arrival>();
  const costs = new Map<number, number>();
  let winner: Arrival | undefined;
  let finish: TransitWalk | undefined;
  let best = Infinity;
  const key = (edge: Ride, transfers: number) =>
    edge.index * (maxTransfers + 1) + transfers;

  function ride(edge: Ride, previous?: Arrival, walk?: TransitWalk) {
    const transfer = previous && previous.edge.next !== edge;
    const transfers = (previous?.transfers ?? 0) + (transfer ? 1 : 0);
    const extra = walkTime(walk) + (transfer ? 5 : 0);
    const modePenalty =
      transfer &&
      (previous.edge.corridor.serviceType !== "BRT Utama" ||
        edge.corridor.serviceType !== "BRT Utama")
        ? 4
        : 0;
    let cost =
      (previous?.cost ?? 0) + edge.minutes + edge.bias + modePenalty + extra;
    if (edge.variant && previous?.edge.next !== edge) cost += 10;
    if (policy !== "baseline") {
      const penalty = incidentPenalty(
        walk ? [...hits(walk), ...hits(edge)] : hits(edge),
        policy,
      );
      cost += penalty || (policy === "avoid" && edge.corridor.status === "crowded" ? 2.5 : 0);
    }
    const id = key(edge, transfers);
    if (cost >= best || cost >= (costs.get(id) ?? Infinity)) return;
    costs.set(id, cost);
    queue.push({
      edge,
      previous,
      walk,
      transfers,
      cost,
      minutes: (previous?.minutes ?? 0) + edge.minutes + extra,
    });
  }

  function board(node: Station, prev?: Arrival) {
    const from = prev?.edge.alight.coordinate ?? origin.coordinate;
    for (const target of [node, ...node.nearby]) {
      if (target === destination) continue;
      for (const edge of target.departures) {
        if (prev && edge.corridor.code === prev.edge.corridor.code) {
          // JIS and Pasar Senen have asymmetric service. A change of train
          // in the opposite direction is a transfer, never a through ride.
          if (edge.corridor.serviceType !== "KRL" ||
              edge.headsign === prev.edge.headsign ||
              edge === prev.edge.next) continue;
        }
        const walk =
          target === node
            ? undefined
            : walkBetween(from, edge.board.coordinate);
        if (walk && walk.meters > MAX_WALK && !node.transfers.has(target.id))
          continue;
        ride(edge, prev, walk);
      }
    }
  }

  board(origin);
  while (queue.size) {
    const current = queue.pop()!;
    if (current.cost >= best) break;
    const { edge, transfers } = current;
    if (current.cost !== costs.get(key(edge, transfers))) continue;
    const node = edge.to;
    if (edge.next) ride(edge.next, current);
    if (edge.alight.noDropOff) continue;
    if (node === destination || node.nearby.has(destination)) {
      const walk =
        node === destination
          ? undefined
          : walkBetween(edge.alight.coordinate, destination.coordinate);
      if (
        !walk ||
        walk.meters <= MAX_WALK ||
        node.transfers.has(destination.id)
      ) {
        const total =
          current.cost +
          walkTime(walk) +
          (policy !== "baseline" && walk ? incidentPenalty(hits(walk), policy) : 0);
        if (total < best) {
          best = total;
          winner = current;
          finish = walk;
        }
      }
    }
    if (transfers < maxTransfers) board(node, current);
  }
  if (!winner) return null;
  const steps: Arrival[] = [];
  for (let item: Arrival | undefined = winner; item; item = item.previous)
    steps.push(item);
  return {
    steps: steps.reverse(),
    endWalk: finish,
    minutes: winner.minutes + walkTime(finish),
  };
}

function describe(
  result: Result,
  origin: Station,
  destination: Station,
  hits: IncidentLookup,
  baseline: Result,
): TransitItinerary {
  const legs: TransitLeg[] = [];
  const transfers: TransitItinerary["transfers"] = [];
  let meters = result.endWalk?.meters ?? 0;
  for (const { edge, previous, walk } of result.steps) {
    const c = edge.corridor;
    meters += edge.meters + (walk?.meters ?? 0);
    if (previous?.edge.next !== edge) {
      if (previous) {
        const prev = previous.edge;
        transfers.push({
          stopId: prev.to.id,
          hubId: prev.to.hubId,
          stopName: prev.alight.name,
          toStopName: walk ? edge.board.name : undefined,
          walkMeters: walk?.meters,
          walk,
          officialTransfer: walk
            ? prev.to.transfers.has(edge.from.id)
            : undefined,
          coordinate: prev.alight.coordinate,
          fromCorridor: prev.corridor.code,
          toCorridor: c.code,
        });
      }
      legs.push({
        variant: edge.variant,
        corridorCode: c.code,
        corridorName: c.name,
        directionHeadsign: "arah " + edge.headsign,
        serviceType: c.serviceType,
        color: c.color,
        textColor: c.textColor,
        fromStopName: edge.board.name,
        fromHubId: edge.from.id,
        toStopName: "",
        stopCount: 0,
        stopNames: [edge.board.name],
        durationMinutes: 0,
        distanceKm: 0,
        coordinates: [edge.geometry[0]],
        railStops: c.serviceType === "KRL" ? [{ id: edge.board.id.slice(4), index: 0 }] : undefined,
        isCrowded: c.status === "crowded",
      });
    }
    const leg = legs.at(-1)!;
    if (edge.board.approximate || edge.alight.approximate)
      leg.approximate = true;
    leg.toStopName = edge.alight.name;
    leg.toHubId = edge.to.id;
    leg.stopCount++;
    leg.stopNames.push(edge.alight.name);
    leg.durationMinutes += edge.minutes;
    leg.distanceKm += edge.meters / 1000;
    leg.coordinates.push(...edge.geometry.slice(1));
    leg.railStops?.push({ id: edge.alight.id.slice(4), index: leg.coordinates.length - 1 });
  }
  for (const leg of legs)
    leg.distanceKm = Math.round(leg.distanceKm * 100) / 100;
  const encountered = encounteredOn(result, hits);
  const avoided = new Set(
    [...encounteredOn(baseline, hits)].filter((t) => !encountered.has(t)),
  );
  const allMikro = legs.every((l) => l.serviceType === "Mikrotrans");
  const allBrt = legs.every((l) => l.serviceType === "BRT Utama");
  const hasRail = legs.some((l) => l.serviceType === "KRL");
  return {
    id: [
      origin.id,
      destination.id,
      ...result.steps.map((s) => s.edge.index),
    ].join("-"),
    originHubId: origin.id,
    destinationHubId: destination.id,
    originName: origin.name,
    destinationName: destination.name,
    startWalk: result.steps[0].walk,
    endWalk: result.endWalk,
    legs,
    transfers,
    transferCount: transfers.length,
    totalDurationMinutes: result.minutes,
    totalDistanceKm: Math.round(meters / 100) / 10,
    fareLabel: hasRail
      ? legs.every((l) => l.serviceType === "KRL")
        ? "Tarif KRL sesuai jarak"
        : "Tarif TJ dan KRL terpisah"
      : allMikro
      ? "Rp0 (Gratis Mikrotrans JakLingko)"
      : allBrt
        ? "Rp3.500 (Integrasi BRT)"
        : "Rp3.500 / tarif integrasi TJ",
    avoidedIncidents: [...new Set([...avoided].map((t) => t.label))],
    remainingIncidents: [...new Set([...encountered].map((t) => t.label))],
    isDetour: avoided.size > 0,
  };
}

export function planTransitJourney(
  corridors: TjCorridor[],
  threads: SocialThread[],
  originStopId: string,
  destinationStopId: string,
  avoidIncidents = true,
): { itinerary: TransitItinerary | null; blockedBy: string[] } {
  const empty = { itinerary: null, blockedBy: [] };
  if (!originStopId || !destinationStopId || originStopId === destinationStopId)
    return empty;
  const { stations } = buildTransitGraph(corridors);
  const origin = stations.get(originStopId),
    destination = stations.get(destinationStopId);
  if (!origin || !destination) return empty;
  const hits = incidentsFor(threads, origin, destination, stations);
  const normal =
    search(origin, destination, hits, "baseline", 2) ??
    search(origin, destination, hits, "baseline", 3);
  if (!normal) return empty;
  const reports = [...encounteredOn(normal, hits)];
  const dangers = reports.filter((t) => t.danger);
  const affected =
    reports.some((t) => !t.atEndpoint) ||
    normal.steps.some((s) => s.edge.corridor.status === "crowded");
  const result =
    dangers.length || (avoidIncidents && affected)
      ? search(origin, destination, hits, avoidIncidents ? "avoid" : "danger", 3)
      : normal;
  if (!result) return {
    itinerary: null,
    blockedBy: [...new Set(dangers.map((t) => t.label))],
  };
  return { itinerary: describe(result, origin, destination, hits, normal), blockedBy: [] };
}

export function findBestTjRoute(...args: Parameters<typeof planTransitJourney>) {
  return planTransitJourney(...args).itinerary;
}

export function getSuggestedDetourPair(
  corridorCode: string,
  hubId?: HubId,
  incidentCoord?: LngLat,
  corridors: TjCorridor[] = [],
): { originHubId: string; destinationHubId: string } {
  const corridor = corridors.find((c) => c.code === corridorCode);
  if (corridor) {
    const directions = [
      corridor.stops,
      returnStops(corridor),
      ...(corridor.variants ?? []).map((v) => v.stops),
    ].filter((stops) => stops.length >= 2);
    const distance = (s: TjCorridor["stops"][number]) => {
      if (hubId && s.hubId === hubId) return 0;
      return incidentCoord
        ? haversineMeters(s.coordinate, incidentCoord)
        : Infinity;
    };
    const score = (seq: TjCorridor["stops"]) => Math.min(...seq.map(distance));
    const seq = directions.sort((a, b) => score(a) - score(b))[0];
    if (seq) {
      const pos = seq.findIndex((s) => distance(s) === score(seq));
      const from =
        seq
          .slice(0, pos)
          .reverse()
          .find((s) => s.hubId && !s.noPickup) ?? seq.find((s) => !s.noPickup);
      const to =
        seq.slice(pos + 1).find((s) => s.hubId && !s.noDropOff) ??
        [...seq].reverse().find((s) => !s.noDropOff);
      const end =
        to && from && stationId(from) === stationId(to)
          ? [...seq]
              .reverse()
              .find((s) => !s.noDropOff && stationId(s) !== stationId(from))
          : to;
      if (from && end)
        return {
          originHubId: stationId(from),
          destinationHubId: stationId(end),
        };
    }
  }
  return { originHubId: "", destinationHubId: "" };
}
