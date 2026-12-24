"""Compare generated visits and route coverage against the source GTFS tables."""
import csv
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / "file_gtfs"


def rows(table):
    with (source / f"{table}.txt").open(encoding="utf-8-sig", newline="") as file:
        yield from csv.DictReader(file)


def check(condition, context):
    if not condition:
        raise ValueError(f"GTFS mismatch: {context}")


routes = {
    r["route_id"] for r in rows("routes")
    if r["route_desc"] not in {"Royaltrans", "Rusun", "Bus Wisata"}
}
stops = {s["stop_id"]: s for s in rows("stops")}
trips = {
    t["trip_id"]: t["route_id"] for t in rows("trips") if t["route_id"] in routes
}
times = defaultdict(list)
for row in rows("stop_times"):
    if row["trip_id"] in trips:
        times[row["trip_id"]].append(row)
for visits in times.values():
    visits.sort(key=lambda z: int(z["stop_sequence"]))

data = json.loads((root / "public/data/gtfs-corridors.json").read_text(encoding="utf8"))
check(len(routes) == len(data) and routes == {c["code"] for c in data}, "routes")
served = set()
count = patterns = 0
for corridor in data:
    code = corridor["code"]
    sequences = [corridor["stops"], corridor["inboundStops"]]
    sequences.extend(v["stops"] for v in corridor["variants"])
    for seq in sequences:
        if not seq:
            continue
        patterns += 1
        trip, first = seq[0]["id"].rsplit(":", 1)
        last = seq[-1]["id"].rsplit(":", 1)[1]
        check(trips[trip] == code, trip)
        # A loop may be split at its change of destination.
        original = [
            z for z in times[trip] if int(first) <= int(z["stop_sequence"]) <= int(last)
        ]
        check(len(original) == len(seq), f"{trip} {first}..{last}")
        for z, stop in zip(original, seq):
            key = f"{trip}:{z['stop_sequence']}"
            platform = z["stop_id"]
            st = stops[platform]
            coordinate = (float(st["stop_lon"]), float(st["stop_lat"]))
            check(stop["id"] == key and stop["platformId"] == platform, key)
            check(stop["stationId"] == (st["parent_station"] or platform), key)
            check(stop["name"] == st["stop_name"], key)
            check(math.dist(coordinate, stop["coordinate"]) < 1e-6, key)
            check(bool(stop.get("noPickup")) == (z["pickup_type"] == "1"), key)
            check(bool(stop.get("noDropOff")) == (z["drop_off_type"] == "1"), key)
            count += 1
            served.add((code, platform))

expected = {(trips[k], z["stop_id"]) for k, visits in times.items() for z in visits}
check(served == expected, f"route/platform pairs {sorted(served ^ expected)[:10]}")
print(f"GTFS OK: {len(data)} routes, {patterns} patterns, {count} visits, "
      f"{len(served)} route/platform pairs, {len({p for _, p in served})} platforms")
