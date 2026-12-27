import type {
  BusCrewBroadcast,
  BusTelemetrySnapshot,
  SimulatedBus,
  TjCorridor,
  LngLat,
} from "@/types/tj";
import {
  buildCumulativeDistances,
  findClosestVertexIndex,
  samplePolylineAtDistance,
} from "@/lib/geoPolyline";
import { formatWibClock, isBusStalled } from "@/lib/liveGpsEngine";
import { returnStops, selectTrip, stationId } from "@/lib/transitGraph";
import { DWELL_SECONDS } from "@/lib/boarding";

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

function positions(stops: TjCorridor["stops"], shape: LngLat[], cum: number[]) {
  return stops.map(
    (s) => cum[s.shapeIndex ?? findClosestVertexIndex(shape, s.coordinate)],
  );
}

export function prepareCorridor(corridor: TjCorridor): PreparedCorridor {
  const outbound = corridor.outboundCoordinates,
    inbound = corridor.inboundCoordinates;
  const outCum = buildCumulativeDistances(outbound),
    inCum = buildCumulativeDistances(inbound);
  return {
    corridor,
    outbound,
    inbound,
    outCum,
    inCum,
    outLen: outCum.at(-1) ?? 0,
    inLen: inCum.at(-1) ?? 0,
    laneOffsetMeters:
      corridor.inboundStops !== undefined || corridor.isDualTrackGeometry
        ? 0
        : 3,
    outStopDistances: positions(corridor.stops, outbound, outCum),
    inStopDistances: positions(returnStops(corridor), inbound, inCum),
  };
}

const placementCache = new WeakMap<
  PreparedCorridor,
  Map<string, ReturnType<typeof buildPlacements>>
>();
export function stopPlacements(prep: PreparedCorridor, selection: string) {
  let trips = placementCache.get(prep);
  if (!trips) {
    trips = new Map();
    placementCache.set(prep, trips);
  }
  let placements = trips.get(selection);
  if (!placements) {
    placements = buildPlacements(prep, selection);
    trips.set(selection, placements);
  }
  return placements;
}

// Use the same point along the directed shape as the bus. The GTFS platform
// coordinate may sit several metres away, on the pavement or a median.
function buildPlacements(prep: PreparedCorridor, selection: string) {
  const trip = selectTrip(prep.corridor, selection);
  const reverse = trip.coordinates === prep.inbound;
  const cum = trip.variant
    ? buildCumulativeDistances(trip.coordinates)
    : reverse
      ? prep.inCum
      : prep.outCum;
  const distances = trip.variant
    ? positions(trip.stops, trip.coordinates, cum)
    : reverse
      ? prep.inStopDistances
      : prep.outStopDistances;
  return trip.stops.map((stop, index) => {
    const distanceMeters = distances[index];
    const { coordinate, bearing } = samplePolylineAtDistance(
      trip.coordinates,
      cum,
      distanceMeters,
      18,
      prep.laneOffsetMeters,
    );
    const angle = (bearing * Math.PI) / 180;
    const east =
      (stop.coordinate[0] - coordinate[0]) *
      Math.cos((coordinate[1] * Math.PI) / 180);
    const north = stop.coordinate[1] - coordinate[1];
    const lateral = (east * Math.cos(angle) - north * Math.sin(angle)) * 111320;
    const brt =
      stop.isBrtIntegrated || prep.corridor.serviceType === "BRT Utama";
    const side = Math.abs(lateral) > 1 ? Math.sign(lateral) : brt ? 1 : -1;
    return {
      coordinate,
      bearing,
      distanceMeters,
      side,
      brt,
      corridorCode: prep.corridor.code,
      station: stop.stationId ?? stationId(stop),
      connections: stop.connectedCorridors.length,
      terminal: index === 0 || index === trip.stops.length - 1,
      direction: selection,
      index,
      pickup: !stop.noPickup && index < trip.stops.length - 1,
      dropoff: !stop.noDropOff && index > 0,
    };
  });
}
export type StopPlacement = ReturnType<typeof stopPlacements>[number];

// Movement is capped at the next unserved occurrence, including repeated
// stops on a loop. Live fixes and crew holds are handled by the caller.
export function advanceSimulatedBus(
  bus: SimulatedBus,
  prep: PreparedCorridor,
  dt: number,
  speedLimit = bus.baseSpeedKmh,
) {
  if (bus.dwellRemainingSec > 0) {
    bus.motionStatus = "Berhenti di halte";
    bus.speedKmh = 0;
    bus.dwellRemainingSec = Math.max(0, bus.dwellRemainingSec - dt);
    if (bus.dwellRemainingSec > 1e-8) return;
    bus.dwellRemainingSec = 0;
  }
  const out = bus.direction === "outbound";
  const stops = out ? prep.outStopDistances : prep.inStopDistances;
  const length = out ? prep.outLen : prep.inLen;
  let next = bus.lastStoppedIndex + 1;
  while (next < stops.length && stops[next] < bus.distanceMeters) next++;
  if (next === stops.length && bus.distanceMeters >= length) {
    if (speedLimit <= 0) {
      bus.speedKmh = 0;
      bus.motionStatus = "Tertahan lalu lintas";
      return;
    }
    const previous = out ? prep.corridor.stops : returnStops(prep.corridor);
    bus.direction = out && prep.inbound.length > 1 ? "inbound" : "outbound";
    const following =
      bus.direction === "outbound"
        ? prep.corridor.stops
        : returnStops(prep.corridor);
    const last = previous.at(-1);
    const shared =
      last && following[0] && stationId(last) === stationId(following[0]);
    bus.distanceMeters = 0;
    bus.lastStoppedIndex = shared ? 0 : -1;
    bus.speedKmh = 0;
    bus.motionStatus = "Menambah kecepatan";
    return;
  }

  const remaining = (stops[next] ?? length) - bus.distanceMeters;
  // v² = 2as, with a low crawl speed for the final few centimetres.
  const brakingSpeed = 3.6 * Math.sqrt(2 * 1.15 * remaining);
  const target = Math.min(speedLimit, Math.max(1.8, brakingSpeed));
  const before = bus.speedKmh;
  bus.speedKmh = Math.min(before + 4.5 * dt, target);
  const step = (bus.speedKmh * dt) / 3.6;
  if (next < stops.length && step >= remaining) {
    bus.distanceMeters = stops[next];
    bus.lastStoppedIndex = next;
    bus.dwellRemainingSec = DWELL_SECONDS;
    bus.speedKmh = 0;
    bus.motionStatus = "Berhenti di halte";
    return;
  }
  bus.distanceMeters = Math.min(length, bus.distanceMeters + step);
  bus.motionStatus =
    brakingSpeed < speedLimit
      ? "Mendekati halte"
      : bus.isStalled ||
          (speedLimit < bus.baseSpeedKmh && isBusStalled(bus.speedKmh))
        ? "Tertahan lalu lintas"
        : bus.speedKmh > before
          ? "Menambah kecepatan"
          : "Melaju stabil";
}

export function telemetryForBus(
  bus: SimulatedBus,
  prep: PreparedCorridor,
  crewInfo: BusCrewBroadcast | null,
  now: number,
): BusTelemetrySnapshot {
  const isOut = bus.direction === "outbound";
  const orderedStops = isOut ? prep.corridor.stops : returnStops(prep.corridor);
  const stopDists = isOut ? prep.outStopDistances : prep.inStopDistances;
  const totalLen = isOut ? prep.outLen : prep.inLen;

  let prevIdx = 0;
  for (let i = 0; i < stopDists.length; i++) {
    if (stopDists[i] <= bus.distanceMeters) {
      prevIdx = i;
    }
  }
  // Consecutive GTFS stops can share a shape coordinate (e.g. JAK.27).
  if (bus.dwellRemainingSec > 0 && bus.lastStoppedIndex >= 0)
    prevIdx = bus.lastStoppedIndex;
  const atTerminal = prevIdx === orderedStops.length - 1;
  const nextIdx = Math.min(orderedStops.length - 1, prevIdx + 1);
  const prevStop = orderedStops[prevIdx];
  const nextStop = orderedStops[nextIdx];

  const segStart = stopDists[prevIdx] ?? 0;
  const segEnd = stopDists[nextIdx] ?? totalLen;
  const segmentProgress =
    segEnd <= segStart
      ? 1
      : Math.max(
          0,
          Math.min(1, (bus.distanceMeters - segStart) / (segEnd - segStart)),
        );
  const remainingMeters = Math.max(0, segEnd - bus.distanceMeters);
  const remainingKm = Math.round((remainingMeters / 1000) * 100) / 100;
  const effectiveSpeed = Math.max(
    6,
    bus.speedKmh > 0 ? bus.speedKmh : bus.baseSpeedKmh,
  );
  const nextStopEtaMinutes = atTerminal
    ? 0
    : Math.max(1, Math.round((remainingMeters / 1000 / effectiveSpeed) * 60));

  const nowWib = Math.floor(now / 60000) + 7 * 60;
  const minutesFor = (meters: number) =>
    Math.round((Math.max(0, meters) * 0.06) / bus.baseSpeedKmh);
  const prevClockMin = nowWib - minutesFor(bus.distanceMeters - segStart);
  const nextClockMin = nowWib + nextStopEtaMinutes;
  const depClockMin = nowWib - minutesFor(bus.distanceMeters);
  const arrClockMin = nowWib + minutesFor(totalLen - bus.distanceMeters);

  const target = isOut
    ? prep.corridor.outboundHeadsign
    : prep.corridor.inboundHeadsign;
  const directionLabel =
    orderedStops[0].name + " → " + (target ?? orderedStops.at(-1)?.name);

  return {
    id: bus.id,
    busCode: bus.busCode,
    corridorCode: bus.corridorCode,
    direction: bus.direction,
    directionLabel,
    speedKmh: Math.round(bus.speedKmh),
    motionStatus: bus.motionStatus,
    dwellSeconds:
      bus.motionStatus === "Berhenti di halte"
        ? Math.ceil(bus.dwellRemainingSec)
        : 0,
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
}
