import fs from "node:fs";
import path from "node:path";

const GTFS_DIR = process.argv[2] || path.resolve("../file_gtfs");
const OUT_FILE = path.resolve(process.cwd(), "public/data/gtfs-corridors.json");

function parseCsv(filePath) {
  const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const lines = raw.replace(/\r/g, "").split("\n").filter(Boolean);
  if (lines.length === 0) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = (cols[j] || "").trim();
    }
    rows.push(obj);
  }
  return rows;
}

function splitCsvLine(line) {
  const cols = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      cols.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur);
  return cols;
}

function haversineMeters(a, b) {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * toRad;
  const dLng = (b[0] - a[0]) * toRad;
  const lat1 = a[1] * toRad;
  const lat2 = b[1] * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function perpDist(pt, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) {
    return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  }
  const t = ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const clamped = Math.max(0, Math.min(1, t));
  const projX = a[0] + clamped * dx;
  const projY = a[1] + clamped * dy;
  return Math.hypot(pt[0] - projX, pt[1] - projY);
}

function simplifyDP(points, tolerance) {
  if (points.length <= 2) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDist(points[i], points[0], points[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > tolerance) {
    const left = simplifyDP(points.slice(0, index + 1), tolerance);
    const right = simplifyDP(points.slice(index), tolerance);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

function roundCoord(c) {
  return [
    Math.round(c[0] * 1000000) / 1000000,
    Math.round(c[1] * 1000000) / 1000000,
  ];
}

function normalizeHexColor(raw, fallback) {
  const clean = (raw || "").replace(/^#/, "").trim().toUpperCase();
  if (!/^[0-9A-F]{6}$/.test(clean)) return fallback;
  // Slightly deepen ultra-pale #FFFF6D so yellow Transjabodetabek lines stay crisp on white Positron map
  if (clean === "FFFF6D") return "#E5C100";
  return `#${clean}`;
}
const EXCLUDED_ROUTE_DESCS = new Set(["Royaltrans", "Rusun", "Bus Wisata"]);

function mapServiceType(routeDesc) {
  const d = (routeDesc || "").trim();
  if (d === "BRT") return "BRT Utama";
  if (d === "Transjabodetabek") return "Transjabodetabek";
  if (d === "Mikrotrans") return "Mikrotrans";
  return "Non-BRT";
}

// Station identities in the TransJakarta feed. Keep nearby platforms with
// different parents separate, including ASEAN and CSW 1.
const hubs = new Map(
  Object.entries({
    H00191P: "HUB_RAGUNAN",
    H00014P: "HUB_BLOK_M",
    H00265P: "HUB_CSW",
    H00027C: "HUB_SEMANGGI",
    H00099P: "HUB_KARET",
    H00047P: "HUB_DUKUH_ATAS",
    H00246P: "HUB_TEGAL_MAMPANG",
    H00043P: "HUB_KUNINGAN",
    H00006P: "HUB_BALAI_KOTA",
    H00276P: "HUB_CAWANG",
    H00203S: "HUB_PANCORAN",
  }),
);
const read = (name) => parseCsv(path.join(GTFS_DIR, name + ".txt"));
const routes = read("routes").filter(
  (r) => !EXCLUDED_ROUTE_DESCS.has(r.route_desc),
);
const stops = new Map(
  read("stops").map((s) => [
    s.stop_id,
    {
      stationId: s.parent_station || s.stop_id,
      name: s.stop_name,
      coordinate: roundCoord([+s.stop_lon, +s.stop_lat]),
    },
  ]),
);
const transfers = new Map();
for (const t of read("transfers")) {
  if (t.transfer_type !== "0") continue;
  const src = stops.get(t.from_stop_id).stationId;
  const dest = stops.get(t.to_stop_id).stationId;
  if (!transfers.has(src)) transfers.set(src, new Set());
  transfers.get(src).add(dest);
}
const group = (rows, key) => Map.groupBy(rows, (row) => row[key]);
const calendars = new Map(
  read("calendar").map((row) => [
    row.service_id,
    {
      weekdays: [
        "sunday",
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
      ]
        .map((day) => row[day])
        .join(""),
      start: row.start_date,
      end: row.end_date,
    },
  ]),
);
const trips = group(read("trips"), "route_id");
const times = group(read("stop_times"), "trip_id");
const frequencies = group(read("frequencies"), "trip_id");
for (const rows of times.values())
  rows.sort((a, b) => +a.stop_sequence - +b.stop_sequence);
const shapes = group(read("shapes"), "shape_id");

// Fit the entire sequence, including repeated stops, to increasing shape
// indices. A greedy nearest vertex can select the return portion of a loop.
function align(trip) {
  const rows = times.get(trip.trip_id);
  const raw = (shapes.get(trip.shape_id) ?? [])
    .sort((a, b) => +a.shape_pt_sequence - +b.shape_pt_sequence)
    .map((p) => roundCoord([+p.shape_pt_lon, +p.shape_pt_lat]));
  // GTFS may have long straight segments without a vertex at the stop.
  // Insert their projections before matching in sequence order.
  const projections = new Map();
  for (const row of rows) {
    const [x, y] = stops.get(row.stop_id).coordinate;
    let best = Infinity,
      pos,
      projected;
    for (let i = 1; i < raw.length; i++) {
      const [ax, ay] = raw[i - 1],
        dx = raw[i][0] - ax,
        dy = raw[i][1] - ay;
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)),
      );
      const px = ax + t * dx,
        py = ay + t * dy;
      const dist = (x - px) ** 2 + (y - py) ** 2;
      if (dist < best) {
        best = dist;
        pos = i - 1 + t;
        projected = roundCoord([px, py]);
      }
    }
    if (pos != null && !Number.isInteger(pos)) projections.set(pos, projected);
  }
  const shape = [...raw.map((pt, i) => [i, pt]), ...projections]
    .sort((a, b) => a[0] - b[0])
    .map(([, pt]) => pt);
  if (shape.length < rows.length)
    throw Error("Incomplete shape for " + trip.trip_id);
  const parents = [];
  let cost = new Float64Array(shape.length);
  for (const [i, row] of rows.entries()) {
    const [x, y] = stops.get(row.stop_id).coordinate;
    const prev = new Int32Array(shape.length);
    const next = new Float64Array(shape.length).fill(Infinity);
    let best = i - 1;
    for (let j = i; j < shape.length; j++) {
      if (i && cost[j - 1] < cost[best]) best = j - 1;
      prev[j] = best;
      next[j] =
        (i ? cost[best] : 0) + (shape[j][0] - x) ** 2 + (shape[j][1] - y) ** 2;
    }
    parents.push(prev);
    cost = next;
  }
  let j = cost.indexOf(Math.min(...cost));
  const indexes = [];
  for (let i = rows.length - 1; i >= 0; --i) {
    indexes[i] = j;
    j = parents[i][j];
  }
  // Anchor outliers to the published stop when the supplied shape misses it.
  // Do not silently snap a stop hundreds of metres to a different street.
  const approximate = new Set();
  for (const [i, j] of indexes.entries()) {
    const target = stops.get(rows[i].stop_id).coordinate;
    if (haversineMeters(target, shape[j]) > 100) {
      console.warn(
        "Approximate geometry near",
        trip.trip_id,
        rows[i].stop_sequence,
        stops.get(rows[i].stop_id).name,
      );
      shape[j] = target;
      approximate.add(i);
    }
  }
  return { shape, indexes, approximate };
}

function normalize(label) {
  if (label === "JIS") return "jakartainternationalstadium";
  return label
    .toLowerCase()
    .split(/ via | jalur /)[0]
    .replace(/^(terminal|term\.|stasiun|st\.)\s+/, "")
    .replace(/\W/g, "");
}
function matches(a, b) {
  const x = normalize(a),
    y = normalize(b);
  return (
    x &&
    y &&
    (x === y ||
      (Math.min(x.length, y.length) >= 5 && (x.includes(y) || y.includes(x))))
  );
}
function patterns(trip) {
  const rows = times.get(trip.trip_id);
  const part = (first, last, headsign) => ({
    trip,
    first,
    last,
    headsign: headsign || trip.trip_headsign,
    start: stops.get(rows[first].stop_id),
    end: stops.get(rows[last].stop_id),
  });
  const head = rows[0].stop_headsign;
  // JAK.73-L03 changes headsign only at the final stop in this feed.
  // R06 begins at the Pasar Rebo turnaround of that same loop.
  if (trip.trip_id === "JAK.73-L03" && rows.at(-1).stop_headsign !== head) {
    const turn = rows.findIndex((row) => row.stop_id === "B00019P");
    if (turn > 0)
      return [
        part(0, turn, head),
        part(turn, rows.length - 1, rows.at(-1).stop_headsign),
      ];
  }
  const change = rows.findIndex((r) => r.stop_headsign !== head);
  if (change < 0) return [part(0, rows.length - 1, head)];
  // Some loops repeat the terminal for boarding, others visit it once.
  const stop = (i) => stops.get(rows[i].stop_id);
  let turn = change - 1;
  const repeated = stop(turn).stationId === stop(change).stationId;
  if (!repeated && !matches(stop(turn).name, head)) {
    for (const i of [change, change - 2]) {
      if (i > 0 && i < rows.length - 1 && matches(stop(i).name, head)) {
        turn = i;
        break;
      }
    }
  }
  return [
    part(0, turn, head),
    part(repeated ? change : turn, rows.length - 1, rows[change].stop_headsign),
  ].filter((p) => p.last > p.first);
}

// direction_id alone is insufficient (e.g. both K5 trips use 0).
// Prefer complete regular trips, then complementary sections of a loop.
function selectPair(all, origin, destination) {
  const options = all.flatMap(patterns);
  const score = (p, a, b) =>
    (matches(p.headsign, b) ? 1200 : 0) +
    (matches(p.start.name, a) ? 500 : 0) +
    (matches(p.end.name, b) ? 500 : 0) +
    (p.trip.service_id === "SH" ? 350 : 0) +
    (/-R\d/.test(p.trip.trip_id) ? 250 : 0) +
    p.last -
    p.first;
  const best = (list, a, b) =>
    list.sort((x, y) => score(y, a, b) - score(x, a, b))[0];
  const out = best(options, origin, destination);
  const returning = options.filter(
    (p) =>
      p !== out &&
      (p.trip === out.trip ||
        (haversineMeters(p.start.coordinate, out.end.coordinate) < 1800 &&
          haversineMeters(p.end.coordinate, out.start.coordinate) < 1800 &&
          haversineMeters(p.start.coordinate, out.end.coordinate) <
            haversineMeters(p.start.coordinate, out.start.coordinate))),
  );
  const pairedLoop = returning.find((p) => p.trip === out.trip);
  if (pairedLoop) return [out, pairedLoop];
  return [out, best(returning, destination, origin)];
}

const connectivity = new Map();
function buildPattern(p, code, serviceType) {
  if (!p) return { stops: [], coordinates: [] };
  const { shape, indexes, approximate } = align(p.trip);
  const coordinates = [shape[indexes[p.first]]];
  const rows = times.get(p.trip.trip_id);
  const sequence = [];
  for (let i = p.first; i <= p.last; i++) {
    const row = rows[i];
    const info = stops.get(row.stop_id);
    if (i > p.first) {
      const segment = shape.slice(indexes[i - 1], indexes[i] + 1);
      coordinates.push(...simplifyDP(segment, 0.00003).slice(1));
    }
    const station = info.stationId;
    if (!connectivity.has(station)) connectivity.set(station, new Set());
    if (i < p.last && row.pickup_type !== "1")
      connectivity.get(station).add(code);
    sequence.push({
      id: p.trip.trip_id + ":" + row.stop_sequence,
      ...info,
      hubId: hubs.get(station),
      transferTo: transfers.has(station)
        ? [...transfers.get(station)]
        : undefined,
      platformId: row.stop_id,
      headsign: p.variant ? row.stop_headsign : undefined,
      shapeIndex: coordinates.length - 1,
      approximate: approximate.has(i) || undefined,
      noPickup: row.pickup_type === "1" || undefined,
      noDropOff: row.drop_off_type === "1" || undefined,
      isBrtIntegrated: serviceType === "BRT Utama",
    });
  }
  return { stops: sequence, coordinates };
}
function tripService(trip) {
  const freq = frequencies.get(trip.trip_id) ?? [];
  const seconds = freq.map((f) => Number(f.headway_secs)).filter((x) => x > 0);
  return {
    headwayMinutes: seconds.length
      ? Math.max(1, Math.round(Math.min(...seconds) / 60))
      : 0,
    hours:
      freq
        .map((f) => f.start_time.slice(0, 5) + "–" + f.end_time.slice(0, 5))
        .join(", ") || "Tidak tersedia",
  };
}
const corridors = [];
for (const r of routes) {
  const code = r.route_short_name || r.route_id;
  const serviceType = mapServiceType(r.route_desc);
  const [origin, destination] = r.route_long_name
    .split(/\s+via\s+/i)[0]
    .split(/\s+[-–]\s+/);
  const [out, back] = selectPair(
    trips.get(r.route_id),
    origin,
    destination || "",
  );
  const calendar = calendars.get(out.trip.service_id);
  if (!calendar || (back && back.trip.service_id !== out.trip.service_id)) {
    throw new Error("Check directional service calendars for " + code);
  }
  const forward = buildPattern(out, code, serviceType);
  const reverse = buildPattern(back, code, serviceType);
  // Preserve special services that cover platforms missing from the main
  // pair. Never splice part of a variant into a regular trip.
  const covered = new Set(
    [...forward.stops, ...reverse.stops].map((s) => s.platformId),
  );
  const variants = [];
  const candidates = trips
    .get(r.route_id)
    .slice()
    .sort(
      (a, b) =>
        Number(b.service_id === "SH") - Number(a.service_id === "SH") ||
        times.get(b.trip_id).length - times.get(a.trip_id).length,
    );
  for (const trip of candidates) {
    const rows = times.get(trip.trip_id);
    if (rows.every((row) => covered.has(row.stop_id))) continue;
    const pattern = buildPattern(
      { trip, first: 0, last: rows.length - 1, variant: true },
      code,
      serviceType,
    );
    for (const s of pattern.stops) covered.add(s.platformId);
    variants.push({
      ...pattern,
      tripId: trip.trip_id,
      calendar: calendars.get(trip.service_id),
      headsign: trip.trip_headsign,
      ...tripService(trip),
    });
  }
  const service = tripService(out.trip);
  corridors.push({
    code,
    calendar,
    variants,
    name: r.route_long_name.replace(" - ", " – "),
    origin: out.start.name,
    destination: out.end.name,
    via: r.route_long_name.split(/\s+via\s+/i)[1] || out.headsign,
    outboundHeadsign: out.headsign,
    inboundHeadsign: back?.headsign,
    serviceType,
    color: normalizeHexColor(r.route_color, "#18181B"),
    textColor: normalizeHexColor(r.route_text_color, "#FFFFFF"),
    status: "smooth",
    headwayMinutes: service.headwayMinutes,
    inboundService: back ? tripService(back.trip) : undefined,
    operatingHours:
      service.hours +
      (trips
        .get(r.route_id)
        .some((t) =>
          frequencies
            .get(t.trip_id)
            ?.some(
              (f) => f.start_time >= "22:00:00" || f.end_time >= "23:00:00",
            ),
        )
        ? " (AMARI)"
        : ""),
    isDualTrackGeometry: Boolean(back),
    activeFleetCount:
      serviceType === "BRT Utama"
        ? 8
        : serviceType === "Transjabodetabek"
          ? 6
          : 4,
    stops: forward.stops,
    inboundStops: reverse.stops,
    outboundCoordinates: forward.coordinates,
    inboundCoordinates: reverse.coordinates,
  });
}
for (const c of corridors) {
  for (const stop of [
    ...c.stops,
    ...c.inboundStops,
    ...c.variants.flatMap((v) => v.stops),
  ]) {
    stop.connectedCorridors = [...connectivity.get(stop.stationId)].sort();
  }
}

// Sort: 6 core corridors first, then BRT Utama, Transjabodetabek, Non-BRT, Royaltrans, Rusun, Bus Wisata, Mikrotrans
const CORE_ORDER = ["1", "6A", "6B", "9", "13", "B25"];
const TYPE_RANK = {
  "BRT Utama": 1,
  Transjabodetabek: 2,
  "Non-BRT": 3,
  Mikrotrans: 4,
};

corridors.sort((a, b) => {
  const ca = CORE_ORDER.indexOf(a.code);
  const cb = CORE_ORDER.indexOf(b.code);
  if (ca !== -1 || cb !== -1) {
    if (ca === -1) return 1;
    if (cb === -1) return -1;
    return ca - cb;
  }
  const ta = TYPE_RANK[a.serviceType] ?? 99;
  const tb = TYPE_RANK[b.serviceType] ?? 99;
  if (ta !== tb) return ta - tb;
  return a.code.localeCompare(b.code, "id", { numeric: true });
});

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, JSON.stringify(corridors));

const sizeKb = Math.round(fs.statSync(OUT_FILE).size / 1024);
console.log(
  `Generated ${corridors.length} GTFS corridors -> ${OUT_FILE} (${sizeKb} KB)`,
);
const counts = {};
for (const c of corridors)
  counts[c.serviceType] = (counts[c.serviceType] || 0) + 1;
console.log("Breakdown:", counts);
