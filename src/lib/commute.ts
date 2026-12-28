// ShioriLabs Commute Data API. Timetable data and its derivatives are ODbL 1.0.
const codes: Record<string, string> = { THI: "TTI", GRG: "GGL" };
const code = (id: string) => codes[id] ?? id;
export function commuteUrl(id: string) {
  return new URL("https://api.commute.shiorilabs.id/stations/KCI/" + code(id) + "/timetable");
}

export type Call = {
  train: string; line: string; destination: string; departure: number; arrival: number;
  daily: boolean;
};

function seconds(value: unknown) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value)) return null;
  const [h, m, s] = value.split(":").map(Number);
  return 3600*h + 60*m + s;
}

export function parseCalls(id: string, rows: unknown, stations: Record<string, { name: string }>) {
  if (!Array.isArray(rows)) throw new Error("Respons Commute tidak valid");
  const names = new Map(Object.entries(stations).map(([key, s]) => [s.name, key]));
  const calls = new Map<string, Call>();
  for (const r of rows) {
    if (r?.stationId !== "KCI-" + code(id) || !["B","C","T","TP","R"].includes(r.lineCode)) continue;
    const destination = names.get(r.boundFor);
    const departure = seconds(r.estimatedDeparture), arrival = seconds(r.estimatedArrival);
    if (!destination || destination === id || departure == null || arrival == null ||
      typeof r.tripNumber !== "string" || !/^\d{1,6}[A-Z]*$/.test(r.tripNumber) ||
      typeof r.updatedAt !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(r.updatedAt)) continue;
    const duration = (arrival - departure + 86400) % 86400;
    if (!duration || duration > 4*3600) continue;
    if (calls.has(r.tripNumber)) throw new Error("Nomor KA ganda");
    calls.set(r.tripNumber, { train: r.tripNumber, line: r.lineCode, destination,
      departure, arrival, daily: r.dayMask === 7 });
  }
  if (!calls.size) throw new Error("Papan Commute kosong");
  return calls;
}

// estimatedArrival is at the train's terminus. Intermediate stations have
// their own departure records, including those after midnight.
export function joinCalls(stops: string[], boards: Map<string, Call>[], line: string) {
  const trips = [];
  for (const first of boards[0].values()) {
    if (first.line !== line) continue;
    const times = [first.departure];
    const end = first.arrival + (first.arrival < first.departure ? 86400 : 0);
    let daily = first.daily;
    for (let i = 1; i < stops.length; i++) {
      if (stops[i] === first.destination) {
        if (i === stops.length-1) times.push(end);
        break;
      }
      const call = boards[i].get(first.train);
      if (!call || call.destination !== first.destination || call.line !== line ||
        call.arrival !== first.arrival) break;
      const time = call.departure + (call.departure < first.departure ? 86400 : 0);
      if (time <= times[i-1] || time >= end) break;
      times.push(time);
      daily &&= call.daily;
    }
    if (times.length === stops.length) trips.push({
      train: first.train, ids: stops, times, destination: first.destination,
      service: daily ? "daily" : "today", partial: true,
    });
  }
  return trips;
}
