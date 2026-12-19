/**
 * Live GPS Telemetry Engine:
 * Snap-to-polyline, delay calculator, stuck-bus detector (< 5 km/h) & geofencing alarm (< 450m).
 */

import { haversineMeters, interpolateCoordAtDistance } from "./geoPolyline.js";

export const GEOFENCE_ALARM_RADIUS_M = 450;

/**
 * Snaps an incoming GPS coordinate [lng, lat] onto the nearest segment of a corridor polyline.
 */
export function snapCoordinateToRoute(coord, coords, cumDist) {
  if (!coords || coords.length < 2) {
    return { snappedCoord: coord, distanceMeters: 0, offsetMeters: 0 };
  }

  let bestDistMeters = 0;
  let bestErr = Infinity;
  let bestCoord = coords[0];

  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const abLng = b[0] - a[0];
    const abLat = b[1] - a[1];
    const abLenSq = abLng * abLng + abLat * abLat;
    let t = 0;
    if (abLenSq > 1e-12) {
      t = ((coord[0] - a[0]) * abLng + (coord[1] - a[1]) * abLat) / abLenSq;
      t = Math.max(0, Math.min(1, t));
    }
    const proj = [a[0] + abLng * t, a[1] + abLat * t];
    const err = haversineMeters(coord, proj);
    if (err < bestErr) {
      bestErr = err;
      bestCoord = proj;
      bestDistMeters = cumDist[i] + (cumDist[i + 1] - cumDist[i]) * t;
    }
  }

  return {
    snappedCoord: bestCoord,
    distanceMeters: bestDistMeters,
    offsetMeters: bestErr,
  };
}

export function computeDelayMinutes(baseSpeedKmh, actualSpeedKmh, remainingMeters) {
  if (actualSpeedKmh >= baseSpeedKmh * 0.85) return 0;
  const effActual = Math.max(3, actualSpeedKmh);
  const expectedMin = (remainingMeters / 1000 / Math.max(8, baseSpeedKmh)) * 60;
  const actualMin = (remainingMeters / 1000 / effActual) * 60;
  return Math.max(1, Math.min(25, Math.round(actualMin - expectedMin)));
}

export function isBusStuck(speedKmh) {
  return speedKmh < 5;
}

export function checkGeofenceProximity(busCoord, stopCoord, radiusMeters = GEOFENCE_ALARM_RADIUS_M) {
  if (!busCoord || !stopCoord) return { inRange: false, distanceMeters: Infinity };
  const d = haversineMeters(busCoord, stopCoord);
  return { inRange: d <= radiusMeters, distanceMeters: d };
}

export function getMotionStatusLabel(speedKmh, segmentProgress) {
  if (speedKmh < 5) return "Tertahan / macet";
  if (segmentProgress > 0.8) return "Mendekati halte";
  if (segmentProgress < 0.22) return "Menambah kecepatan";
  return "Melaju stabil";
}

export function formatClockOffset(baseHour, baseMin, addMinutes) {
  const total = (baseHour * 60 + baseMin + Math.round(addMinutes)) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function computeDemoStepCoord(coords, cumDist, distanceMeters) {
  return interpolateCoordAtDistance(coords, cumDist, distanceMeters);
}
