/**
 * Geo-Polyline Math Engine:
 * Haversine distance, cumulative distance arrays, PP opposite-direction dot-product validator,
 * left-hand Indonesian traffic offset (bearing - 90 deg), look-ahead bearing & shortest-angle lerp.
 */

const EARTH_RADIUS_M = 6371000;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function haversineMeters(a, b) {
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const dLat = (lat2 - lat1) * DEG2RAD;
  const dLng = (lng2 - lng1) * DEG2RAD;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(lat1 * DEG2RAD) * Math.cos(lat2 * DEG2RAD) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function buildCumulativeDistances(coords) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    cum.push(cum[i - 1] + haversineMeters(coords[i - 1], coords[i]));
  }
  return cum;
}

/**
 * Validates outbound vs inbound vector directions using dot product.
 * Automatically reverses inbound if both point in the same direction (dot > 0).
 */
export function ensureOppositeDirections(outbound, inbound) {
  if (!outbound?.length || !inbound?.length) {
    return { outbound: outbound || [], inbound: inbound || [] };
  }
  const outVec = [
    outbound[outbound.length - 1][0] - outbound[0][0],
    outbound[outbound.length - 1][1] - outbound[0][1],
  ];
  const inVec = [
    inbound[inbound.length - 1][0] - inbound[0][0],
    inbound[inbound.length - 1][1] - inbound[0][1],
  ];
  const dot = outVec[0] * inVec[0] + outVec[1] * inVec[1];
  return {
    outbound: [...outbound],
    inbound: dot > 0 ? [...inbound].reverse() : [...inbound],
  };
}

/**
 * Geographic bearing (0 = North, 90 = East) compensated with Math.cos(latRad).
 */
export function computeGeographicBearing(from, to) {
  const latRad = ((from[1] + to[1]) * 0.5) * DEG2RAD;
  const dx = (to[0] - from[0]) * Math.cos(latRad);
  const dy = to[1] - from[1];
  if (Math.abs(dx) < 1e-10 && Math.abs(dy) < 1e-10) return 0;
  return (Math.atan2(dx, dy) * RAD2DEG + 360) % 360;
}

/**
 * Shortest-angle delta in [-180, +180] for smooth compass rotation.
 */
export function shortestAngleDelta(currentDeg, targetDeg) {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

/**
 * Shifts a coordinate perpendicular to the LEFT of travel direction (Indonesian LHT: bearing - 90 deg).
 */
export function offsetCoordinateLeft(coord, bearingDeg, offsetMeters) {
  if (!offsetMeters || offsetMeters === 0) return coord;
  const leftRad = ((bearingDeg - 90 + 360) % 360) * DEG2RAD;
  const latRad = coord[1] * DEG2RAD;
  const dNorth = Math.cos(leftRad) * offsetMeters;
  const dEast = Math.sin(leftRad) * offsetMeters;
  const dLat = dNorth / 111320;
  const dLng = dEast / (111320 * Math.cos(latRad));
  return [coord[0] + dLng, coord[1] + dLat];
}

export function interpolateCoordAtDistance(coords, cumDist, distanceMeters) {
  const total = cumDist[cumDist.length - 1] || 0;
  if (distanceMeters <= 0) return coords[0];
  if (distanceMeters >= total) return coords[coords.length - 1];

  let lo = 0;
  let hi = cumDist.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumDist[mid] <= distanceMeters) lo = mid;
    else hi = mid;
  }
  const segLen = cumDist[hi] - cumDist[lo];
  const t = segLen > 0 ? (distanceMeters - cumDist[lo]) / segLen : 0;
  const a = coords[lo];
  const b = coords[hi];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * Samples coordinate + look-ahead 18m bearing + optional LHT offset along a polyline.
 */
export function sampleAlongPolyline(
  coords,
  cumDist,
  distanceMeters,
  lookAheadMeters = 18,
  laneOffsetMeters = 0
) {
  const total = cumDist[cumDist.length - 1] || 1;
  const clamped = Math.max(0, Math.min(total, distanceMeters));
  const baseCoord = interpolateCoordAtDistance(coords, cumDist, clamped);
  const aheadDist = Math.min(total, clamped + lookAheadMeters);
  const behindDist = Math.max(0, clamped - lookAheadMeters);
  const aheadCoord =
    aheadDist > clamped + 1
      ? interpolateCoordAtDistance(coords, cumDist, aheadDist)
      : baseCoord;
  const refFrom =
    aheadDist > clamped + 1
      ? baseCoord
      : interpolateCoordAtDistance(coords, cumDist, behindDist);

  const bearing = computeGeographicBearing(refFrom, aheadCoord);
  const finalCoord = offsetCoordinateLeft(baseCoord, bearing, laneOffsetMeters);
  return { coord: finalCoord, bearing, totalMeters: total };
}

export function projectStopDistances(stops, coords, cumDist) {
  return stops.map((stop) => {
    let bestDist = 0;
    let bestErr = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const err = haversineMeters(stop.coord, coords[i]);
      if (err < bestErr) {
        bestErr = err;
        bestDist = cumDist[i];
      }
    }
    return { ...stop, routeDistanceMeters: bestDist };
  });
}
