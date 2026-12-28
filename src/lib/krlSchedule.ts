export type TrainTrip = {
  train: string; service: string; ids: string[]; times: number[];
  destination?: string; partial?: boolean;
};
export type Timetable = {
  source?: "commute" | "snapshot";
  trips: TrainTrip[];
  services: Record<string, { start: string; end: string; days: number[]; exceptions: Record<string, boolean> }>;
};
export type Departure = {
  train: string;
  destination: string;
  times: number[];
  skipped?: number[];
  source: "gtfs" | "kci" | "realtime" | "commute" | "snapshot";
};
export type Board = {
  checked: number; departures: Departure[]; validUntil: string;
  running: Departure[];
  timetable?: { source: "commute" | "snapshot"; fetched: number };
};
export type KciCall = { train_id: string; time_est: string; dest_time?: string };
export type Updates = {
  header?: { timestamp?: number | string };
  entity?: { tripUpdate?: {
    timestamp?: number | string;
    trip: { tripId: string; startDate: string; scheduleRelationship?: string };
    delay?: number;
    stopTimeUpdate?: {
      stopId?: string; stopSequence?: number; scheduleRelationship?: string;
      arrival?: { time?: string | number; delay?: number };
      departure?: { time?: string | number; delay?: number };
    }[];
  } }[];
};
const day = 86400000, offset = 7 * 3600000;
const midnight = (now: number) => Math.floor((now + offset) / day) * day - offset;
export const wibDay = (now: number) =>
  new Date(now + offset).toISOString().slice(0, 10).replaceAll("-", "");
export const wibTime = (now: number) => new Date(now + offset).toISOString().slice(11, 16);

function clock(value?: string) {
  if (!value || !/^([01]\d|2[0-5]):[0-5]\d(:[0-5]\d)?$/.test(value)) return null;
  const [h, m, s = 0] = value.split(":").map(Number);
  return ((h * 60 + m) * 60 + s) * 1000;
}

export function matches(trip: Pick<TrainTrip, "ids">, stops: string[]) {
  const at = trip.ids.indexOf(stops[0]);
  return at >= 0 && stops.every((s, i) => trip.ids[at + i] === s);
}

// One complete, directed ride per result. Don't combine two trains with similar headsigns.
export function stationBoard(
  data: Timetable, stops: string[], now: number,
  boards?: [KciCall[], KciCall[]], updates?: Updates,
): Board {
  const today = midnight(now);
  const candidates = data.trips.filter((t) => matches(t, stops));
  const departures: Departure[] = [];
  const running: Departure[] = [];
  const fresh = (stamp: unknown) => {
    const age = now - Number(stamp) * 1000;
    return age >= -30000 && age <= 120000;
  };
  const changes = new Map<string, NonNullable<NonNullable<Updates["entity"]>[number]["tripUpdate"]>>();
  if (fresh(updates?.header?.timestamp) && Array.isArray(updates?.entity)) {
    for (const item of updates.entity) {
      const u = item?.tripUpdate;
      if (u?.trip && (u.timestamp == null || fresh(u.timestamp)))
        changes.set(u.trip.startDate + "/" + u.trip.tripId, u);
    }
  }
  const origin = new Map(boards?.[0].map((v) => [v.train_id, v]));
  const destination = new Map(boards?.[1].map((v) => [v.train_id, v]));
  for (let start = today - day; start <= today + 3 * day; start += day) {
    const date = wibDay(start);
    for (const t of candidates) {
      const cal = data.services[t.service];
      const runs = cal.exceptions[date] ?? (date >= cal.start && date <= cal.end &&
        cal.days[new Date(start + offset).getUTCDay()] === 1);
      const i = t.ids.indexOf(stops[0]), j = i + stops.length - 1;
      const times = t.times.slice(i, j + 1).map((s) => start + s * 1000);
      let source: Departure["source"] = data.source ?? "gtfs";
      const update = changes.get(date + "/" + t.train);
      if (["CANCELED", "DELETED"].includes(update?.trip.scheduleRelationship ?? "")) continue;
      // Undated KCI boards apply only to the current WIB day. Match both calls.
      if (start === today && t.times[i] < 86400) {
        const a = origin.get(t.train);
        const from = clock(a?.time_est);
        const to = clock(j === t.ids.length - 1 ? a?.dest_time : destination.get(t.train)?.time_est);
        if (from != null && to != null) {
          const duration = (to - from + day) % day;
          const planned = times.at(-1)! - times[0];
          if (duration > 0 && Math.abs(duration - planned) <= 1800000) {
            for (let k = 0; k < times.length; k++)
              times[k] = today + from + Math.round((t.times[i+k] - t.times[i]) * 1000 * duration / planned);
            source = "kci";
          }
        }
      }
      if (source !== "kci" && !runs) continue;
      const skipped: number[] = [];
      if (update) {
        const events = Array.isArray(update.stopTimeUpdate) ? update.stopTimeUpdate : [];
        const atStop = (k: number) => events.find((e) => e &&
          (e.stopId ? e.stopId === t.ids[k] : !t.partial && e.stopSequence === k+1));
        if ([i,j].some((k) => atStop(k)?.scheduleRelationship === "SKIPPED")) continue;
        let delay = update.delay;
        for (let k = 0; k <= j; k++) {
          const call = atStop(k);
          if (k > i && call?.scheduleRelationship === "SKIPPED") skipped.push(k-i);
          const event = k === j ? call?.arrival ?? call?.departure : call?.departure ?? call?.arrival;
          const base = start + t.times[k] * 1000;
          if (call?.scheduleRelationship === "NO_DATA") delay = undefined;
          else if (event?.time != null) delay = (Number(event.time) * 1000 - base) / 1000;
          else if (event?.delay != null) delay = event.delay;
          if (k >= i && typeof delay === "number" && Number.isFinite(delay)) {
            times[k - i] = base + delay * 1000;
            if (k === i) source = "realtime";
          }
        }
      }
      if (times.at(-1)! <= now || times.some((v, k) => k && v <= times[k-1])) continue;
      const entry: Departure = { train: t.train, times, source, destination: t.destination ?? t.ids.at(-1)! };
      if (skipped.length) entry.skipped = skipped;
      if (times[0] <= now) running.push(entry);
      if (times[0] >= now - 60000) departures.push(entry);
    }
    if (start >= today && departures.filter((d) => d.times[0] > now).length >= 20 &&
      departures.some(d => d.times[0] > now + 3 * 3600000)) break;
  }
  departures.sort((a, b) => a.times[0] - b.times[0]);
  running.sort((a,b) => b.times[0] - a.times[0]);
  return { checked: now, departures, running, validUntil: Object.values(data.services).map((s) => s.end).sort().at(-1)! };
}
