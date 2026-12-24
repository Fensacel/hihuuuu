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
} from "@/lib/geoPolyline";
import { formatWibClock } from "@/lib/liveGpsEngine";
import { returnStops } from "@/lib/transitGraph";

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

export function prepareCorridor(corridor: TjCorridor): PreparedCorridor {
  const outbound = corridor.outboundCoordinates,
    inbound = corridor.inboundCoordinates;
  const outCum = buildCumulativeDistances(outbound),
    inCum = buildCumulativeDistances(inbound);
  const positions = (
    stops: TjCorridor["stops"],
    shape: LngLat[],
    cum: number[],
  ) =>
    stops.map(
      (s) => cum[s.shapeIndex ?? findClosestVertexIndex(shape, s.coordinate)],
    );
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
    Math.min(1, (bus.distanceMeters - segStart) / (segEnd - segStart)),
  );
  const remainingMeters = Math.max(0, segEnd - bus.distanceMeters);
  const remainingKm = Math.round((remainingMeters / 1000) * 100) / 100;
  const effectiveSpeed = Math.max(
    6,
    bus.speedKmh > 0 ? bus.speedKmh : bus.baseSpeedKmh,
  );
  const nextStopEtaMinutes =
    bus.motionStatus === "Berhenti di halte"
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
