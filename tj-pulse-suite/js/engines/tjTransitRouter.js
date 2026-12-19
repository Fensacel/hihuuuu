/**
 * Incident-Aware Multi-Hop Intra-TJ Dijkstra Transit Router
 * Graph nodes: (hubId, corridorCode)
 * Rules:
 * - 100% TransJakarta only (6 connected corridors across 10 shared BRT hubs)
 * - Transfer penalty: +5 min (maxTransfers = 2)
 * - Active incident penalty: +60 min (crowded +10 min) when avoidIncidents is ON
 * - Integrated BRT fare stays Rp3.500 (1x Tap Integrasi BRT)
 */

import { TJ_HUBS } from "../data/mockTjData.js";
import { haversineMeters } from "./geoPolyline.js";
import { getActiveIncidents } from "./hypeEngine.js";

const TRANSFER_PENALTY_MIN = 5;
const INCIDENT_PENALTY_MIN = 60;
const CROWDED_PENALTY_MIN = 10;
const MAX_TRANSFERS = 2;

function sliceCorridorCoordinates(corridor, fromCoord, toCoord) {
  const pts = corridor.outboundCoordinates;
  let iFrom = 0;
  let iTo = 0;
  let errFrom = Infinity;
  let errTo = Infinity;

  for (let i = 0; i < pts.length; i++) {
    const ef = haversineMeters(fromCoord, pts[i]);
    if (ef < errFrom) {
      errFrom = ef;
      iFrom = i;
    }
    const et = haversineMeters(toCoord, pts[i]);
    if (et < errTo) {
      errTo = et;
      iTo = i;
    }
  }

  if (iFrom <= iTo) {
    return pts.slice(iFrom, iTo + 1);
  }
  return pts.slice(iTo, iFrom + 1).reverse();
}

export function findBestTjRoute(
  corridors,
  threads,
  originHubId,
  destHubId,
  avoidIncidents = true
) {
  if (!originHubId || !destHubId || originHubId === destHubId) return null;

  const activeIncidents = getActiveIncidents(threads);
  const disruptedHubIds = new Set(activeIncidents.map((t) => t.hubId).filter(Boolean));
  const disruptedCorridors = new Set(activeIncidents.map((t) => t.corridorCode));

  // Build adjacency graph between hub-stops on each corridor
  const hubCorridors = new Map(); // hubId -> Set(corridorCode)
  const adjacency = new Map(); // nodeKey "hubId|corridorCode" -> Array(edge)

  const addEdge = (fromKey, edge) => {
    if (!adjacency.has(fromKey)) adjacency.set(fromKey, []);
    adjacency.get(fromKey).push(edge);
  };

  for (const cor of corridors) {
    const hubStops = cor.stops
      .map((s, idx) => ({ ...s, stopIndex: idx }))
      .filter((s) => Boolean(s.hubId));

    const speedKmh = cor.serviceType === "BRT Utama" ? 22 : 16;

    for (const hs of hubStops) {
      if (!hubCorridors.has(hs.hubId)) hubCorridors.set(hs.hubId, new Set());
      hubCorridors.get(hs.hubId).add(cor.code);
    }

    // Bidirectional travel edges between consecutive hub stops along corridor
    for (let i = 0; i < hubStops.length - 1; i++) {
      const a = hubStops[i];
      const b = hubStops[i + 1];
      const segCoords = sliceCorridorCoordinates(cor, a.coord, b.coord);
      let distM = 0;
      for (let k = 1; k < segCoords.length; k++) {
        distM += haversineMeters(segCoords[k - 1], segCoords[k]);
      }
      if (distM < 100) distM = haversineMeters(a.coord, b.coord);

      const baseMin = Math.max(2, (distM / 1000 / speedKmh) * 60);
      const touchesDisruptedHub =
        disruptedHubIds.has(a.hubId) || disruptedHubIds.has(b.hubId);
      const isIncidentEdge =
        touchesDisruptedHub ||
        (disruptedCorridors.has(cor.code) &&
          activeIncidents.some(
            (inc) =>
              inc.corridorCode === cor.code &&
              (inc.hubId === a.hubId || inc.hubId === b.hubId)
          ));

      let penalty = 0;
      if (avoidIncidents && isIncidentEdge) {
        penalty += INCIDENT_PENALTY_MIN;
      } else if (cor.baseStatus === "Padat") {
        penalty += CROWDED_PENALTY_MIN * 0.35;
      }

      const stopsBetween = cor.stops.slice(a.stopIndex, b.stopIndex + 1);
      const revStops = [...stopsBetween].reverse();

      addEdge(`${a.hubId}|${cor.code}`, {
        type: "ride",
        toKey: `${b.hubId}|${cor.code}`,
        toHubId: b.hubId,
        corridorCode: cor.code,
        cost: baseMin + penalty,
        realMinutes: baseMin,
        distanceMeters: distM,
        coords: segCoords,
        stops: stopsBetween,
        directionLabel: cor.stops[cor.stops.length - 1].name,
      });

      addEdge(`${b.hubId}|${cor.code}`, {
        type: "ride",
        toKey: `${a.hubId}|${cor.code}`,
        toHubId: a.hubId,
        corridorCode: cor.code,
        cost: baseMin + penalty,
        realMinutes: baseMin,
        distanceMeters: distM,
        coords: [...segCoords].reverse(),
        stops: revStops,
        directionLabel: cor.stops[0].name,
      });
    }
  }

  // Add intra-TJ transfer edges at every shared BRT hub
  for (const [hubId, corSet] of hubCorridors.entries()) {
    const codes = Array.from(corSet);
    for (let i = 0; i < codes.length; i++) {
      for (let j = 0; j < codes.length; j++) {
        if (i === j) continue;
        const hubIncidentPenalty =
          avoidIncidents && disruptedHubIds.has(hubId) ? INCIDENT_PENALTY_MIN : 0;
        addEdge(`${hubId}|${codes[i]}`, {
          type: "transfer",
          toKey: `${hubId}|${codes[j]}`,
          toHubId: hubId,
          corridorCode: codes[j],
          cost: TRANSFER_PENALTY_MIN + hubIncidentPenalty,
          realMinutes: TRANSFER_PENALTY_MIN,
          distanceMeters: 0,
        });
      }
    }
  }

  // Dijkstra with state (nodeKey, transfersUsed)
  const originCors = Array.from(hubCorridors.get(originHubId) || []);
  if (originCors.length === 0) return null;

  const dist = new Map();
  const prev = new Map();
  const queue = [];

  for (const c of originCors) {
    const sKey = `${originHubId}|${c}|0`;
    dist.set(sKey, 0);
    queue.push({ stateKey: sKey, nodeKey: `${originHubId}|${c}`, transfers: 0, cost: 0 });
  }

  let bestEndState = null;
  let bestEndCost = Infinity;

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > (dist.get(cur.stateKey) ?? Infinity)) continue;

    const [curHub] = cur.nodeKey.split("|");
    if (curHub === destHubId) {
      if (cur.cost < bestEndCost) {
        bestEndCost = cur.cost;
        bestEndState = cur.stateKey;
      }
      continue;
    }

    const edges = adjacency.get(cur.nodeKey) || [];
    for (const edge of edges) {
      const nextTransfers =
        edge.type === "transfer" ? cur.transfers + 1 : cur.transfers;
      if (nextTransfers > MAX_TRANSFERS) continue;

      const nextStateKey = `${edge.toKey}|${nextTransfers}`;
      const nextCost = cur.cost + edge.cost;
      if (nextCost < (dist.get(nextStateKey) ?? Infinity)) {
        dist.set(nextStateKey, nextCost);
        prev.set(nextStateKey, { fromStateKey: cur.stateKey, edge });
        queue.push({
          stateKey: nextStateKey,
          nodeKey: edge.toKey,
          transfers: nextTransfers,
          cost: nextCost,
        });
      }
    }
  }

  if (!bestEndState) return null;

  // Reconstruct path & merge contiguous ride edges on the same corridor into clean Legs
  const rawSteps = [];
  let cursor = bestEndState;
  while (prev.has(cursor)) {
    const step = prev.get(cursor);
    rawSteps.push(step.edge);
    cursor = step.fromStateKey;
  }
  rawSteps.reverse();

  const legs = [];
  const transfers = [];

  for (const step of rawSteps) {
    if (step.type === "transfer") {
      const hub = TJ_HUBS[step.toHubId];
      transfers.push({
        hubId: step.toHubId,
        stopName: hub ? hub.name : step.toHubId,
        coord: hub ? hub.coord : [106.82, -6.21],
        toCorridor: step.corridorCode,
      });
      continue;
    }

    const lastLeg = legs[legs.length - 1];
    if (lastLeg && lastLeg.corridorCode === step.corridorCode) {
      lastLeg.toHubId = step.toHubId;
      lastLeg.toName = TJ_HUBS[step.toHubId]?.name || step.toHubId;
      lastLeg.durationMinutes += step.realMinutes;
      lastLeg.distanceMeters += step.distanceMeters;
      lastLeg.coords = lastLeg.coords.concat(step.coords.slice(1));
      lastLeg.stops = lastLeg.stops.concat(step.stops.slice(1));
    } else {
      const fromStop = step.stops[0];
      const toStop = step.stops[step.stops.length - 1];
      legs.push({
        corridorCode: step.corridorCode,
        fromHubId: fromStop?.hubId || originHubId,
        toHubId: step.toHubId,
        fromName: fromStop?.name || TJ_HUBS[originHubId]?.name,
        toName: toStop?.name || TJ_HUBS[step.toHubId]?.name,
        directionLabel: step.directionLabel,
        durationMinutes: step.realMinutes,
        distanceMeters: step.distanceMeters,
        coords: [...step.coords],
        stops: [...step.stops],
      });
    }
  }

  const totalMinutes = Math.round(
    legs.reduce((sum, l) => sum + l.durationMinutes, 0) +
      transfers.length * TRANSFER_PENALTY_MIN
  );
  const totalDistanceKm =
    Math.round((legs.reduce((sum, l) => sum + l.distanceMeters, 0) / 1000) * 10) / 10;

  // Check if we avoided any active incident compared to normal direct route
  const avoidedIncidents = avoidIncidents
    ? activeIncidents.filter((inc) => {
        const usesHub = legs.some((l) =>
          l.stops.some((st) => st.hubId === inc.hubId)
        );
        return !usesHub && (inc.corridorCode === "1" || inc.corridorCode === "9");
      })
    : [];

  return {
    originHub: TJ_HUBS[originHubId],
    destHub: TJ_HUBS[destHubId],
    legs,
    transfers,
    totalMinutes,
    totalDistanceKm,
    fareLabel: "Tetap Rp3.500 · 1x Tap Integrasi BRT",
    avoidedIncidents,
    isDetour: avoidedIncidents.length > 0 && transfers.length > 0,
  };
}
