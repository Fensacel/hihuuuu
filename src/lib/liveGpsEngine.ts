import type { LngLat } from "@/types/tj";
import { haversineMeters } from "@/lib/geoPolyline";

export function hasLiveFix(offsetMeters: number, timestamp: number, now: number) {
  return offsetMeters <= 150 && timestamp <= now && now - timestamp <= 30000;
}

export interface SnapResult {
  snappedCoord: LngLat;
  distanceMeters: number;
  offsetMeters: number;
}

/**
 * Projects a raw GPS coordinate onto the nearest segment of a corridor polyline.
 */
export function snapCoordinateToRoute(
  coord: LngLat,
  polyline: LngLat[],
  cumDist: number[]
): SnapResult {
  if (polyline.length === 0) {
    return { snappedCoord: coord, distanceMeters: 0, offsetMeters: 0 };
  }
  if (polyline.length === 1) {
    return {
      snappedCoord: polyline[0],
      distanceMeters: 0,
      offsetMeters: haversineMeters(coord, polyline[0]),
    };
  }

  let bestDist = Infinity;
  let bestCoord: LngLat = polyline[0];
  let bestRouteDist = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const abLng = b[0] - a[0];
    const abLat = b[1] - a[1];
    const abLenSq = abLng * abLng + abLat * abLat;

    let t = 0;
    if (abLenSq > 1e-14) {
      t = ((coord[0] - a[0]) * abLng + (coord[1] - a[1]) * abLat) / abLenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const proj: LngLat = [a[0] + abLng * t, a[1] + abLat * t];
    const d = haversineMeters(coord, proj);
    if (d < bestDist) {
      bestDist = d;
      bestCoord = proj;
      const segLen = cumDist[i + 1] - cumDist[i];
      bestRouteDist = cumDist[i] + segLen * t;
    }
  }

  return {
    snappedCoord: bestCoord,
    distanceMeters: bestRouteDist,
    offsetMeters: Math.round(bestDist),
  };
}

export function computeDelayMinutes(
  expectedSpeedKmh: number,
  currentSpeedKmh: number,
  isStalled: boolean,
  baseDelayMinutes = 0
): number {
  if (isStalled) {
    return Math.max(baseDelayMinutes, 4);
  }
  if (currentSpeedKmh < expectedSpeedKmh * 0.65) {
    return Math.max(baseDelayMinutes, 3);
  }
  if (currentSpeedKmh < expectedSpeedKmh * 0.85) {
    return Math.max(baseDelayMinutes, 1);
  }
  return baseDelayMinutes;
}

export function isBusStalled(speedKmh: number): boolean {
  return speedKmh < 5;
}

export function checkGeofenceAlarm(
  busCoord: LngLat,
  targetStopCoord: LngLat,
  radiusMeters = 450
): { triggered: boolean; distanceMeters: number } {
  const distanceMeters = Math.round(haversineMeters(busCoord, targetStopCoord));
  return {
    triggered: distanceMeters <= radiusMeters,
    distanceMeters,
  };
}

export function formatWibClock(minutesFromMidnight: number): string {
  const normalized = ((Math.round(minutesFromMidnight) % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
