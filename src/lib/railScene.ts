import type { LngLat, TransitLeg } from "@/types/tj";
import type { Departure } from "@/lib/krlSchedule";
import { buildCumulativeDistances, haversineMeters, samplePolylineAtDistance } from "@/lib/geoPolyline";

export type RailFocus = { leg: TransitLeg; station: number; departure?: Departure; clockOffset?: number };
export type RailPoint = { coordinate: LngLat; bearing: number };
export type RailScene = ReturnType<typeof prepareRailScene>;
export type RailFrame = {
  phase: "waiting" | "moving" | "stopped" | "arrived";
  station: number; distance: number; until: number; doors: number;
};

// The provider gives departure times at intermediate stops. Reserve up to 25s
// before departure for boarding. Never move a published departure to fit it.
export function trainFrame(trip: Departure, distances: number[], now: number): RailFrame {
  const times = trip.times;
  if (now < times[0]) return { phase: "waiting", station: 0, distance: distances[0],
    until: times[0], doors: Math.min(1, (times[0]-now)/1800) };
  let from = 0;
  for (let i=1; i<times.length; i++) {
    if (trip.skipped?.includes(i)) continue;
    const last = i === times.length-1;
    const gap = times[i]-times[from];
    const arrival = times[i] - (last ? 0 : Math.min(25000, gap/5));
    if (now < arrival) {
      const duration = (arrival - times[from])/1000;
      const t = (now - times[from])/1000;
      const length = distances[i] - distances[from];
      // Integrate a trapezoidal speed profile with symmetric braking.
      const ramp = Math.min(duration * 0.4, Math.max(1, length/(0.85*duration)));
      const speed = length / (duration-ramp);
      const remaining = duration-t;
      const traveled = t < ramp ? speed*t*t/(2*ramp)
        : remaining < ramp ? length-speed*remaining*remaining/(2*ramp)
        : speed*(t-ramp/2);
      return { phase: "moving", station: i, distance: distances[from]+traveled, until: arrival, doors: 0 };
    }
    if (now < times[i] || last) {
      return { phase: last ? "arrived" : "stopped", station: i, distance: distances[i],
        until: times[i], doors: Math.min(1, (now-arrival)/1800, last ? 1 : (times[i]-now)/1800) };
    }
    from = i;
  }
  throw new Error("Perjalanan KRL tidak memiliki stasiun tujuan");
}

// Extrapolate only for the short station model beyond the ends of a selected leg.
// Planner and hazard checks always use the unmodified OSM shape.
export function prepareRailScene({ leg, station, departure, clockOffset = 0 }: RailFocus) {
  const path = leg.coordinates;
  const lengths = buildCumulativeDistances(path);
  const distances = leg.railStops!.map(s => lengths[s.index]);
  const ride = departure && { trip: departure, clockOffset, fastAt: 0, follow: true, unavailable: false };
  function time(now: number) {
    if (!ride) return now;
    if (!ride.fastAt) return now+ride.clockOffset;
    return Math.min(ride.trip.times.at(-1)!+2000, ride.trip.times[0] - 15000 + (now-ride.fastAt)*15);
  }
  function frame(now: number): RailFrame {
    return ride ? trainFrame(ride.trip, distances, time(now)) :
      { station, phase: "arrived", distance: distances[station], until: 0, doors: 0 };
  }
  const total = lengths.at(-1)!;
  function sample(pos: number): RailPoint {
    const edge = Math.min(total, Math.max(0, pos));
    const { coordinate: [x,y], bearing } = samplePolylineAtDistance(path, lengths, edge, 12);
    const extra = pos - edge;
    const angle = bearing * Math.PI / 180;
    return { coordinate: [
      x + extra * Math.sin(angle) / (111320*Math.cos(y*Math.PI/180)),
      y + extra * Math.cos(angle) / 111320,
    ], bearing };
  }
  // Keep sleepers fixed to the ground. Rebuild the local window every 50 m.
  let chunk = NaN, nearest = -1;
  let rails: RailPoint[] = [], platform: RailPoint[] = [];
  function scenery(distance: number) {
    const center = Math.round(distance/50)*50;
    if (center !== chunk) {
      chunk = center;
      rails = Array.from({length:56}, (_, i) => sample(center+i*10-275));
    }
    const next = distances.findIndex(d => Math.abs(d-distance) < 270);
    if (nearest !== next) {
      nearest = next;
      platform = next < 0 ? [] : Array.from({length:18}, (_, i) => sample(distances[next]+i*10-85));
    }
    return { rails, platform };
  }
  const end = !ride && station === distances.length-1;
  const camera = (distance: number) => sample(distance + (ride ? 67 : end ? -79 : 79));
  const focus = camera(frame(Date.now()).distance);
  return {
    name: ride ? "KA " + ride.trip.train : leg.stopNames[station],
    code: leg.corridorCode, direction: leg.directionHeadsign,
    sample, scenery, focus, camera, frame, end, ride, time, leg, total,
    near: (center: LngLat, distance: number) => haversineMeters(center, camera(distance).coordinate) < 650,
  };
}

export function carPose(scene: RailScene, car: number, distance: number) {
  return scene.sample(70 + distance - car*20.05);
}
