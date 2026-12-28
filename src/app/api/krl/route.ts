import timetable from "@/data/krl-timetable.json";
import network from "@/data/krl.json";
import snapshot from "../../../../public/krl-commute.json";
import { commuteUrl, joinCalls, parseCalls, type Call } from "@/lib/commute";
import { matches, stationBoard, wibDay, type KciCall, type Timetable, type Updates } from "@/lib/krlSchedule";

async function read(url: URL, timeout = 4000) {
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeout),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Jadwal tidak tersedia");
  return response.json();
}

async function fetchCalls(id: string): Promise<KciCall[]> {
  const url = new URL("https://kci.id/api/krl/schedules");
  url.search = new URLSearchParams({ stationid: id, timefrom: "00:00", timeto: "23:59" }).toString();
  const json = await read(url, 1500);
  if (!Array.isArray(json?.data)) throw new Error("Respons KCI tidak valid");
  return json.data.filter((call: KciCall) => call?.train_id && typeof call.time_est === "string");
}

const day = 86400000;
const snapshotTime = Date.parse(snapshot.fetched);
const snapshotExpiry = snapshotTime + 30 * day;
const stationCache = new Map<string, { fetched: number; calls: Promise<Map<string, Call>> }>();

function station(id: string) {
  const now = Date.now();
  const prior = stationCache.get(id);
  if (prior && now >= prior.fetched && now - prior.fetched < 120000 &&
    wibDay(now) === wibDay(prior.fetched)) return prior;
  const entry = {
    fetched: now,
    calls: read(commuteUrl(id), 3000).then(json => parseCalls(id, json?.data, network.stations)),
  };
  stationCache.set(id, entry);
  entry.calls.catch(() => {
    if (stationCache.get(id) === entry) stationCache.delete(id);
  });
  return entry;
}

async function online(stops: string[], line: string) {
  const began = Date.now();
  let fetched = began;
  const boards: Map<string, Call>[] = [];
  // Fetch only the requested leg, sharing station lookups across itineraries.
  for (let i = 0; i < stops.length; i += 5) {
    if (Date.now() - began > 4000) throw new Error("Commute timeout");
    const batch = stops.slice(i, i + 5).map(station);
    fetched = Math.min(fetched, ...batch.map(b => b.fetched));
    boards.push(...await Promise.all(batch.map(b => b.calls)));
  }
  if (wibDay(fetched) !== wibDay(Date.now())) throw new Error("Tanggal layanan berubah");
  return { trips: joinCalls(stops, boards, line), fetched };
}

function services(now: number, start: string, end: string) {
  const days = [1,1,1,1,1,1,1];
  return {
    daily: { start, end, days, exceptions: {} },
    today: { start: wibDay(now), end: wibDay(now), days, exceptions: {} },
  };
}

// Only known IDs get here. Coalesce concurrent requests without serving an old
// timetable after WIB midnight or when the next upstream refresh fails.
const cache = new Map<string, { fetched: number; value: Promise<KciCall[]> }>();
function calls(id: string) {
  const now = Date.now();
  const cached = cache.get(id);
  if (cached && now >= cached.fetched && now - cached.fetched < 30000 &&
    wibDay(now) === wibDay(cached.fetched)) return cached.value;
  const value = fetchCalls(id);
  cache.set(id, { fetched: now, value });
  return value;
}

// Optional GTFS Realtime JSON (protobuf JSON mapping), with matching Open-KRL trip IDs.
async function live(): Promise<Updates | undefined> {
  const configured = process.env.KRL_TRIP_UPDATES_URL;
  if (!configured) return;
  const url = new URL(configured);
  if (url.protocol === "https:") return read(url);
}

export async function GET(request: Request) {
  const stops = new URL(request.url).searchParams.get("stops")?.split(",") ?? [];
  if (stops.length < 2 || stops.length > 30 || !timetable.trips.some((trip) => matches(trip, stops)))
    return Response.json({ error: "Urutan stasiun tidak dikenal" }, { status: 400 });
  const line = network.lines.find(l => [l.outbound, l.inbound].some(pattern => matches(pattern, stops)));
  const predictions = live().catch(() => undefined);
  const result = line && await online(stops, line.code).catch(() => undefined);
  const boards = result ? undefined : await Promise.all([calls(stops[0]), calls(stops.at(-1)!)])
    .catch(() => undefined);
  const updates = await predictions;
  const now = Date.now();
  let data: Timetable = timetable;
  if (result && wibDay(result.fetched) === wibDay(now)) {
    data = { source: "commute", trips: result.trips,
      services: services(now, wibDay(now - day), wibDay(now + day)) };
  } else if (now >= snapshotTime && now < snapshotExpiry) {
    data = { source: "snapshot", trips: snapshot.trips,
      services: services(now, wibDay(snapshotTime - day), wibDay(snapshotExpiry)) };
  }
  const board = stationBoard(data, stops, now, boards, updates);
  if (data.source) board.timetable = {
    source: data.source, fetched: data.source === "commute" ? result!.fetched : snapshotTime,
  };
  return Response.json(board, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
