"""Run python scripts/build-krl.py [feed.zip] [tracks.json]. See public/krl-sources.txt."""
import csv
import hashlib
import io
import json
import math
import statistics
import sys
import urllib.request
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

SOURCE = "https://github.com/open-krl/pipeline/releases/latest/download/krl_gtfs_v1.zip"
OUTPUT = Path(__file__).resolve().parents[1] / "src/data/krl.json"
TRACK_SOURCE = "https://raw.githubusercontent.com/stndaru/mini-jabodetabek/master/src/data/tracks.json"
TRACK_KEYS = ["bogor", "nambo", "cikarang", "cikarangpse", "rangkasbitung", "tangerang", "tanjungpriok"]
# Representative full trips, not an assertion that every train serves these termini.
# Keep the Nambo branch and both Cikarang paths distinct when routing.
PATTERNS = [
    ("BOGOR", "BOO", "JAKK", "MRI", ""),
    ("BOGOR", "NMO", "JAKK", "MRI", "Nambo"),
    ("CIKARANG", "CKR", "KPB", "MRI", "Manggarai"),
    ("CIKARANG", "CKR", "KPB", "KMO", "Kemayoran"),
    ("RANGKASBITUNG", "RK", "THB", "SRP", ""),
    ("TANGERANG", "TNG", "DU", "GRG", ""),
    ("TANJUNGPRIUK", "TPK", "JAKK", "AC", ""),
]


def seconds(value):
    h, m, s = map(int, value.split(":"))
    return h * 3600 + m * 60 + s


def project(line, stations, track):
    """Insert perpendicular projections into a common track, preserving direction-specific calls."""
    def nearest(key):
        x, y = stations[key]["coordinate"]
        scale = math.cos(math.radians(y))
        def candidate(i):
            a, b = track[i], track[i+1]
            dx, dy = b[0]-a[0], b[1]-a[1]
            t = min(1, max(0, ((x-a[0])*dx*scale**2 + (y-a[1])*dy) /
                           ((dx*scale)**2 + dy*dy or 1)))
            pt = [round(a[0]+t*dx, 7), round(a[1]+t*dy, 7)]
            return math.hypot((x-pt[0])*scale, y-pt[1])*111320, i+t, pt
        error, pos, point = min(candidate(i) for i in range(len(track)-1))
        if error > 125:
            raise ValueError(f"Check {key} ({error:.0f}m from tracks)")
        return pos, point

    ids = line["outbound"]["ids"]
    if nearest(ids[0])[0] > nearest(ids[-1])[0]:
        track = track[::-1]
    anchors = {s: nearest(s) for s in sorted(set(ids + line["inbound"]["ids"]))}
    start, end = anchors[ids[0]][0], anchors[ids[-1]][0]
    points = [(i, p, "") for i, p in enumerate(track) if start < i < end]
    points += [(pos, pt, key) for key, (pos, pt) in anchors.items()]
    coords, index = [], {}
    for _, p, key in sorted(points):
        if not coords or coords[-1] != p:
            coords.append(p)
        if key:
            index[key] = len(coords)-1
    line["track"] = coords
    for direction in ("outbound", "inbound"):
        seq = line[direction]
        indices = [index[s] if direction == "outbound" else len(coords)-1-index[s] for s in seq["ids"]]
        if indices != sorted(set(indices)) or indices[0] or indices[-1] != len(coords)-1:
            raise ValueError(f"Non-monotonic stations on {line['name']}")
        seq["indices"] = indices


def build(raw, tracks):
    archive = zipfile.ZipFile(io.BytesIO(raw))

    def rows(name):
        text = archive.read(name + ".txt").decode("utf-8-sig")
        return csv.DictReader(io.StringIO(text))

    calendar = next(r for r in rows("calendar") if r["service_id"] == "SVC_WD_REG")
    routes = {r["route_id"]: r for r in rows("routes")}
    stops = {r["stop_id"]: r for r in rows("stops")}
    trips = {r["trip_id"]: r["route_id"] for r in rows("trips")
             if r["service_id"] == calendar["service_id"]}
    times = defaultdict(list)
    for r in rows("stop_times"):
        if r["trip_id"] in trips:
            times[r["trip_id"]].append(r)
    sequences = defaultdict(list)
    for trip, records in times.items():
        records.sort(key=lambda r: int(r["stop_sequence"]))
        ids = tuple(r["stop_id"] for r in records)
        sequences[trips[trip], ids].append(records)

    stations = {}

    def direction(route, start, end, via):
        candidates = Counter({ids: len(group) for (line, ids), group in sequences.items()
                              if line == route and ids[0] == start and ids[-1] == end and via in ids})
        if not candidates:
            raise ValueError(f"Missing regular trip {route} {start}-{via}-{end}")
        ids = candidates.most_common(1)[0][0]
        group = sequences[route, ids]
        minutes = []
        for i, key in enumerate(ids):
            stop = stops[key]
            x, y = float(stop["stop_lon"]), float(stop["stop_lat"])
            if not (106 < x < 108 and -7 < y < -5):
                raise ValueError(key)
            stations[key] = dict(name=stop["stop_name"].title().replace("Univ.", "Universitas"),
                                 coordinate=[x, y])
            if i == 0:
                continue
            durations = []
            for train in group:
                if train[i-1]["pickup_type"] != "0" or train[i]["drop_off_type"] != "0":
                    raise ValueError(f"Restricted stop {key}")
                durations.append(seconds(train[i]["arrival_time"]) - seconds(train[i-1]["arrival_time"]))
            median = statistics.median(durations)
            if not 0 < median < 3600:
                raise ValueError(f"Check travel time near {key}")
            minutes.append(max(1, round(median / 60)))
        return dict(ids=ids, minutes=minutes)

    lines = []
    for route, start, end, via, branch in PATTERNS:
        row = routes[route]
        lines.append(dict(code=row["route_short_name"], name=row["route_long_name"],
                          color="#" + row["route_color"], branch=branch,
                          outbound=direction(route, start, end, via),
                          inbound=direction(route, end, start, via)))
    for key, line in zip(TRACK_KEYS, lines, strict=True):
        project(line, stations, tracks[key]["coords"])
    (OUTPUT.parents[2] / "public/krl-tracks.json").write_text(
        json.dumps(dict(zip(TRACK_KEYS, [line["track"] for line in lines], strict=True)),
                   separators=(",", ":"))+"\n", encoding="utf-8")
    services = {r["service_id"]: dict(start=r["start_date"], end=r["end_date"],
                days=[int(r[d]) for d in "sunday monday tuesday wednesday thursday friday saturday".split()],
                exceptions={}) for r in rows("calendar")}
    for r in rows("calendar_dates"):
        services[r["service_id"]]["exceptions"][r["date"]] = r["exception_type"] == "1"
    regular = {r["trip_id"]: r["service_id"] for r in rows("trips") if r["route_id"] != "MERAK"}
    trips = defaultdict(list)
    for r in rows("stop_times"):
        if r["trip_id"] in regular:
            trips[r["trip_id"]].append(r)
    timetable = []
    for number, records in trips.items():
        records.sort(key=lambda r: int(r["stop_sequence"]))
        calls = [r for r in records if r["stop_id"] in stations]
        if len(calls) < 2 or len(calls) != len(records):
            continue
        timetable.append(dict(train=number, service=regular[number], ids=[r["stop_id"] for r in calls],
                              times=[seconds(r["departure_time"]) for r in calls]))
    OUTPUT.with_name("krl-timetable.json").write_text(json.dumps(dict(services=services,trips=timetable),
                                                    separators=(",", ":"))+"\n", encoding="utf-8")
    return dict(source=SOURCE, sha256=hashlib.sha256(raw).hexdigest(),
                trackSource=TRACK_SOURCE, trackLicense="© OpenStreetMap contributors · ODbL 1.0",
                attribution="KRL Commuter Line GTFS data compiled and verified by Open-KRL (https://github.com/open-krl/).",
                license="https://creativecommons.org/licenses/by/4.0/",
                start=calendar["start_date"], end=calendar["end_date"],
                stations=stations, lines=lines)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        data = Path(sys.argv[1]).read_bytes()
    else:
        with urllib.request.urlopen(SOURCE, timeout=30) as response:
            data = response.read()
    if len(sys.argv) > 2:
        tracks = json.loads(Path(sys.argv[2]).read_bytes())
    else:
        with urllib.request.urlopen(TRACK_SOURCE, timeout=30) as response:
            tracks = json.load(response)
    result = build(data, tracks)
    # Keep each long polyline on a single line.
    encoder = json.JSONEncoder(indent=2)
    output = encoder.encode(result)
    for line in result["lines"]:
        encoded = encoder.encode(line["track"]).replace("\n", "\n      ")
        output = output.replace(encoded, json.dumps(line["track"], separators=(",", ":")))
    OUTPUT.write_text(output + "\n", encoding="utf-8")
    print(len(result["stations"]), "stations,", len(result["lines"]), "patterns")
