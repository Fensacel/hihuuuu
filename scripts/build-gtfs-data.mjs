import fs from "node:fs";
import path from "node:path";

const GTFS_DIR = process.argv[2] || "c:/Users/ftyvf/Downloads/file_gtfs";
const OUT_FILE = path.resolve(process.cwd(), "public/data/gtfs-corridors.json");

const CORE_HUBS = [
  { id: "HUB_RAGUNAN", coord: [106.819, -6.306], keywords: ["ragunan"] },
  { id: "HUB_BLOK_M", coord: [106.8019, -6.2433], keywords: ["blok m"] },
  { id: "HUB_CSW", coord: [106.7987, -6.2385], keywords: ["csw", "asean"] },
  { id: "HUB_SEMANGGI", coord: [106.8136, -6.2215], keywords: ["semanggi"] },
  { id: "HUB_KARET", coord: [106.8199, -6.2124], keywords: ["karet"] },
  { id: "HUB_DUKUH_ATAS", coord: [106.8226, -6.2028], keywords: ["dukuh atas", "galunggung"] },
  { id: "HUB_TEGAL_MAMPANG", coord: [106.8256, -6.2429], keywords: ["tegal mampang", "tegal parang", "mampang prapatan", "simrug"] },
  { id: "HUB_KUNINGAN", coord: [106.8295, -6.2286], keywords: ["kuningan"] },
  { id: "HUB_BALAI_KOTA", coord: [106.8286, -6.1812], keywords: ["balai kota", "monumen nasional", "monas"] },
  { id: "HUB_CAWANG", coord: [106.8686, -6.2458], keywords: ["cawang"] },
  { id: "HUB_PANCORAN", coord: [106.8432, -6.2427], keywords: ["pancoran"] },
];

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
  return [Math.round(c[0] * 1000000) / 1000000, Math.round(c[1] * 1000000) / 1000000];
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

function matchHubId(stopName, coord) {
  const lower = stopName.toLowerCase();
  for (const hub of CORE_HUBS) {
    const dist = haversineMeters(coord, hub.coord);
    if (hub.keywords.some((k) => lower.includes(k)) && dist <= 1350) {
      return hub.id;
    }
    if (dist <= 300) return hub.id;
  }
  return undefined;
}

console.log(`Reading GTFS from ${GTFS_DIR}...`);
const routes = parseCsv(path.join(GTFS_DIR, "routes.txt"));
const trips = parseCsv(path.join(GTFS_DIR, "trips.txt"));
const stops = parseCsv(path.join(GTFS_DIR, "stops.txt"));
const frequencies = parseCsv(path.join(GTFS_DIR, "frequencies.txt"));

// Index stops
const stopMap = new Map();
for (const s of stops) {
  const lat = Number(s.stop_lat);
  const lon = Number(s.stop_lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  stopMap.set(s.stop_id, {
    id: s.stop_id,
    name: s.stop_name,
    coordinate: roundCoord([lon, lat]),
  });
}

// Index headway & operating hours from frequencies.txt
const freqByTrip = new Map();
for (const f of frequencies) {
  const headwaySec = Number(f.headway_secs);
  const existing = freqByTrip.get(f.trip_id);
  if (!existing) {
    freqByTrip.set(f.trip_id, {
      minHeadwayMin: Number.isFinite(headwaySec) && headwaySec > 0 ? Math.max(3, Math.round(headwaySec / 60)) : 8,
      hasNight: f.start_time >= "22:00:00" || f.end_time >= "23:00:00",
    });
  } else if (f.start_time >= "22:00:00" || f.end_time >= "23:00:00") {
    existing.hasNight = true;
  }
}

// Index stop_times by trip_id (streaming line-by-line for speed)
const stopTimesByTrip = new Map();
{
  const raw = fs.readFileSync(path.join(GTFS_DIR, "stop_times.txt"), "utf8").replace(/^\uFEFF/, "");
  const lines = raw.replace(/\r/g, "").split("\n");
  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  const tripIdx = headers.indexOf("trip_id");
  const seqIdx = headers.indexOf("stop_sequence");
  const stopIdx = headers.indexOf("stop_id");

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = line.split(",");
    const tid = cols[tripIdx];
    const sid = cols[stopIdx];
    const seq = Number(cols[seqIdx]);
    if (!tid || !sid) continue;
    let arr = stopTimesByTrip.get(tid);
    if (!arr) {
      arr = [];
      stopTimesByTrip.set(tid, arr);
    }
    arr.push({ seq, stopId: sid });
  }
  for (const arr of stopTimesByTrip.values()) {
    arr.sort((a, b) => a.seq - b.seq);
  }
}

// Group trips by route_id
const tripsByRoute = new Map();
for (const t of trips) {
  let arr = tripsByRoute.get(t.route_id);
  if (!arr) {
    arr = [];
    tripsByRoute.set(t.route_id, arr);
  }
  arr.push(t);
}

// Pick representative outbound & inbound trip for each route
const neededShapeIds = new Set();
const selectedTripsByRoute = new Map();

for (const r of routes) {
  if (EXCLUDED_ROUTE_DESCS.has((r.route_desc || "").trim())) continue;
  const rTrips = tripsByRoute.get(r.route_id) || [];
  if (rTrips.length === 0) continue;

  const scoreTrip = (t) => {
    const stCount = (stopTimesByTrip.get(t.trip_id) || []).length;
    const isRegular = t.service_id === "SH" ? 1000 : 0;
    const hasShape = t.shape_id ? 500 : 0;
    return isRegular + hasShape + stCount;
  };

  const dir0 = rTrips.filter((t) => t.direction_id === "0").sort((a, b) => scoreTrip(b) - scoreTrip(a));
  const dir1 = rTrips.filter((t) => t.direction_id === "1").sort((a, b) => scoreTrip(b) - scoreTrip(a));

  const outTrip = dir0[0] || rTrips.sort((a, b) => scoreTrip(b) - scoreTrip(a))[0];
  const inTrip = dir1[0] || null;

  if (outTrip?.shape_id) neededShapeIds.add(outTrip.shape_id);
  if (inTrip?.shape_id) neededShapeIds.add(inTrip.shape_id);
  selectedTripsByRoute.set(r.route_id, { outTrip, inTrip, allTrips: rTrips });
}

// Parse ONLY needed shapes from shapes.txt
const shapesMap = new Map();
{
  const raw = fs.readFileSync(path.join(GTFS_DIR, "shapes.txt"), "utf8").replace(/^\uFEFF/, "");
  const lines = raw.replace(/\r/g, "").split("\n");
  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  const idIdx = headers.indexOf("shape_id");
  const seqIdx = headers.indexOf("shape_pt_sequence");
  const latIdx = headers.indexOf("shape_pt_lat");
  const lonIdx = headers.indexOf("shape_pt_lon");

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = line.split(",");
    const sid = cols[idIdx];
    if (!neededShapeIds.has(sid)) continue;
    const lat = Number(cols[latIdx]);
    const lon = Number(cols[lonIdx]);
    const seq = Number(cols[seqIdx]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    let arr = shapesMap.get(sid);
    if (!arr) {
      arr = [];
      shapesMap.set(sid, arr);
    }
    arr.push([lon, lat, seq]);
  }
  for (const [sid, arr] of shapesMap.entries()) {
    arr.sort((a, b) => a[2] - b[2]);
    const rawCoords = arr.map((p) => [p[0], p[1]]);
    // High-precision ~3.3m tolerance so every road curve, roundabout, and flyover hugs the exact basemap road
    const simplified = simplifyDP(rawCoords, 0.00003).map(roundCoord);
    shapesMap.set(sid, simplified);
  }
}

// Build corridor records & compute stop-to-corridor connectivity
const corridors = [];
const stopNameToCorridors = new Map();

for (const r of routes) {
  if (EXCLUDED_ROUTE_DESCS.has((r.route_desc || "").trim())) continue;
  const code = r.route_short_name || r.route_id;
  const sel = selectedTripsByRoute.get(r.route_id);
  if (!sel || !sel.outTrip) continue;

  const serviceType = mapServiceType(r.route_desc);
  const outSt = stopTimesByTrip.get(sel.outTrip.trip_id) || [];
  const rawStops = [];
  const seenNames = new Set();

  const seenHubs = new Set();
  for (const item of outSt) {
    const sInfo = stopMap.get(item.stopId);
    if (!sInfo) continue;
    // Deduplicate consecutive identical stop names
    const key = sInfo.name.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);

    let hubId = matchHubId(sInfo.name, sInfo.coordinate);
    if (hubId && seenHubs.has(hubId)) {
      hubId = undefined;
    } else if (hubId) {
      seenHubs.add(hubId);
    }
    rawStops.push({
      id: `${code.toLowerCase()}-${sInfo.id}`,
      name: sInfo.name,
      ...(hubId ? { hubId } : {}),
      coordinate: sInfo.coordinate,
      connectedCorridors: [code],
      isBrtIntegrated: serviceType === "BRT Utama",
    });

    let cSet = stopNameToCorridors.get(key);
    if (!cSet) {
      cSet = new Set();
      stopNameToCorridors.set(key, cSet);
    }
    cSet.add(code);
  }

  let outboundCoordinates = shapesMap.get(sel.outTrip.shape_id) || [];
  if (outboundCoordinates.length < 2) {
    outboundCoordinates = rawStops.map((s) => s.coordinate);
  }
  if (outboundCoordinates.length < 2) continue;

  const isDualTrackGeometry = Boolean(
    sel.inTrip &&
      sel.inTrip.shape_id &&
      sel.inTrip.shape_id !== sel.outTrip.shape_id &&
      shapesMap.get(sel.inTrip.shape_id)?.length >= 2
  );

  // Store inboundCoordinates only when dual-track to keep JSON compact (client reverses outbound for single-track)
  const inboundCoordinates = isDualTrackGeometry
    ? shapesMap.get(sel.inTrip.shape_id)
    : [];

  const longName = r.route_long_name || code;
  const parts = longName.split(/\s+[-–]\s+/);
  const origin = parts[0]?.trim() || rawStops[0]?.name || longName;
  const destination =
    parts[1]?.split(/\s+via\s+/i)[0]?.trim() ||
    rawStops[rawStops.length - 1]?.name ||
    longName;
  const viaMatch = longName.match(/\bvia\s+(.+)$/i);
  const via = viaMatch ? viaMatch[1].trim() : `${origin} – ${destination}`;

  const freqInfo = freqByTrip.get(sel.outTrip.trip_id);
  const hasAmari =
    sel.allTrips.some((t) => (t.service_id || "").includes("AMARI") || (t.trip_id || "").includes("M")) ||
    Boolean(freqInfo?.hasNight) ||
    ["1", "2", "3", "5", "6", "7", "8", "9", "10", "13"].includes(code);

  const headwayMinutes =
    freqInfo?.minHeadwayMin ??
    (serviceType === "BRT Utama" ? 5 : serviceType === "Transjabodetabek" ? 10 : 12);

  const defaultStatus =
    code === "1" || code === "9"
      ? "disrupted"
      : ["6B", "B25", "13E", "3F", "5C"].includes(code)
        ? "crowded"
        : "smooth";

  const color = normalizeHexColor(r.route_color, "#18181B");
  const textColor = normalizeHexColor(r.route_text_color, "#FFFFFF");

  corridors.push({
    code,
    name: `${origin} – ${destination}`,
    origin,
    destination,
    via,
    serviceType,
    color,
    textColor,
    status: defaultStatus,
    headwayMinutes,
    operatingHours: hasAmari ? "05:00 – 22:00 (AMARI 24J)" : "05:00 – 22:00",
    isDualTrackGeometry,
    activeFleetCount: serviceType === "BRT Utama" ? 8 : serviceType === "Transjabodetabek" ? 6 : 4,
    stops: rawStops,
    outboundCoordinates,
    inboundCoordinates,
  });
}

// Populate connectedCorridors on each stop from global stopNameToCorridors
for (const c of corridors) {
  for (const s of c.stops) {
    const set = stopNameToCorridors.get(s.name.toLowerCase());
    if (set) {
      s.connectedCorridors = Array.from(set).sort().slice(0, 8);
    }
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
console.log(`Generated ${corridors.length} GTFS corridors -> ${OUT_FILE} (${sizeKb} KB)`);
const counts = {};
for (const c of corridors) counts[c.serviceType] = (counts[c.serviceType] || 0) + 1;
console.log("Breakdown:", counts);
