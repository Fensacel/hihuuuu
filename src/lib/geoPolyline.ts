import type { LngLat } from "@/types/tj";

const EARTH_RADIUS_METERS = 6371000;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const METERS_PER_DEG_LAT = 111320;

export function haversineMeters(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * DEG_TO_RAD;
  const dLng = (b[0] - a[0]) * DEG_TO_RAD;
  const lat1 = a[1] * DEG_TO_RAD;
  const lat2 = b[1] * DEG_TO_RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function buildCumulativeDistances(coords: LngLat[]): number[] {
  if (coords.length === 0) return [];
  const cum: number[] = new Array(coords.length);
  cum[0] = 0;
  for (let i = 1; i < coords.length; i++) {
    cum[i] = cum[i - 1] + haversineMeters(coords[i - 1], coords[i]);
  }
  return cum;
}

/**
 * Validates that inbound polyline runs opposite to outbound polyline via dot product.
 * Automatically reverses inbound if both vectors point in the same general direction.
 */
export function ensureOppositeDirections(
  outbound: LngLat[],
  inbound: LngLat[]
): { outbound: LngLat[]; inbound: LngLat[] } {
  if (outbound.length < 2 || inbound.length < 2) {
    return { outbound, inbound };
  }
  const outVec: [number, number] = [
    outbound[outbound.length - 1][0] - outbound[0][0],
    outbound[outbound.length - 1][1] - outbound[0][1],
  ];
  const inVec: [number, number] = [
    inbound[inbound.length - 1][0] - inbound[0][0],
    inbound[inbound.length - 1][1] - inbound[0][1],
  ];
  const dot = outVec[0] * inVec[0] + outVec[1] * inVec[1];
  if (dot > 0) {
    return { outbound, inbound: [...inbound].reverse() };
  }
  return { outbound, inbound };
}

/**
 * Computes geographic bearing (0-360 deg, clockwise from North) with Math.cos(latRad) compensation.
 */
export function computeGeographicBearing(from: LngLat, to: LngLat): number {
  const latRad = ((from[1] + to[1]) * 0.5) * DEG_TO_RAD;
  const dLng = (to[0] - from[0]) * Math.cos(latRad);
  const dLat = to[1] - from[1];
  if (Math.abs(dLng) < 1e-12 && Math.abs(dLat) < 1e-12) return 0;
  const angle = Math.atan2(dLng, dLat) * RAD_TO_DEG;
  return (angle + 360) % 360;
}

/**
 * Offsets a coordinate perpendicularly to the left of the travel bearing (Indonesia left-hand traffic).
 * Returns original coordinate if offsetMeters <= 0 (e.g., dual-track geometries).
 */
export function offsetPointLeft(
  coord: LngLat,
  bearingDeg: number,
  offsetMeters: number
): LngLat {
  if (offsetMeters <= 0) return coord;
  const leftBearingRad = ((bearingDeg - 90 + 360) % 360) * DEG_TO_RAD;
  const latRad = coord[1] * DEG_TO_RAD;
  const dNorth = Math.cos(leftBearingRad) * offsetMeters;
  const dEast = Math.sin(leftBearingRad) * offsetMeters;

  const newLat = coord[1] + dNorth / METERS_PER_DEG_LAT;
  const newLng =
    coord[0] + dEast / (METERS_PER_DEG_LAT * Math.max(0.1, Math.cos(latRad)));
  return [newLng, newLat];
}

function interpolateRawPointAtDistance(
  coords: LngLat[],
  cumDist: number[],
  distanceMeters: number
): LngLat {
  const n = coords.length;
  if (n === 0) return [106.823, -6.208];
  if (n === 1 || distanceMeters <= 0) return coords[0];
  const total = cumDist[n - 1];
  if (distanceMeters >= total) return coords[n - 1];

  let lo = 0;
  let hi = n - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumDist[mid] <= distanceMeters) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const segLen = cumDist[hi] - cumDist[lo];
  const t = segLen > 0 ? (distanceMeters - cumDist[lo]) / segLen : 0;
  return [
    coords[lo][0] + (coords[hi][0] - coords[lo][0]) * t,
    coords[lo][1] + (coords[hi][1] - coords[lo][1]) * t,
  ];
}

/**
 * Samples coordinate and look-ahead geographic bearing at a given distance along a polyline.
 * Applies left-hand lane offset only when laneOffsetMeters > 0.
 */
export function samplePolylineAtDistance(
  coords: LngLat[],
  cumDist: number[],
  distanceMeters: number,
  lookAheadMeters = 18,
  laneOffsetMeters = 0
): { coordinate: LngLat; bearing: number } {
  const total = cumDist.length > 0 ? cumDist[cumDist.length - 1] : 0;
  const clampedDist = Math.max(0, Math.min(distanceMeters, total));
  const currentPt = interpolateRawPointAtDistance(coords, cumDist, clampedDist);

  let bearing = 0;
  if (clampedDist + lookAheadMeters <= total) {
    const aheadPt = interpolateRawPointAtDistance(
      coords,
      cumDist,
      clampedDist + lookAheadMeters
    );
    bearing = computeGeographicBearing(currentPt, aheadPt);
  } else {
    const behindPt = interpolateRawPointAtDistance(
      coords,
      cumDist,
      Math.max(0, clampedDist - lookAheadMeters)
    );
    bearing = computeGeographicBearing(behindPt, currentPt);
  }

  const offsetCoord = offsetPointLeft(currentPt, bearing, laneOffsetMeters);
  return { coordinate: offsetCoord, bearing };
}

export function shortestAngleDelta(
  currentDeg: number,
  targetDeg: number
): number {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

export function interpolateAngle(
  currentDeg: number,
  targetDeg: number,
  alpha: number
): number {
  const diff = shortestAngleDelta(currentDeg, targetDeg);
  return (currentDeg + diff * alpha + 360) % 360;
}

export function findClosestVertexIndex(
  coords: LngLat[],
  target: LngLat
): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const d = haversineMeters(coords[i], target);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function extractPolylineSlice(
  coords: LngLat[],
  fromCoord: LngLat,
  toCoord: LngLat
): LngLat[] {
  if (coords.length < 2) return [fromCoord, toCoord];
  const fromIdx = findClosestVertexIndex(coords, fromCoord);
  const toIdx = findClosestVertexIndex(coords, toCoord);

  if (fromIdx === toIdx) {
    return [fromCoord, toCoord];
  }

  if (fromIdx < toIdx) {
    return coords.slice(fromIdx, toIdx + 1);
  }
  return coords.slice(toIdx, fromIdx + 1).reverse();
}
