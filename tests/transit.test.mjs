import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/")) {
      const url = new URL(
        "../src/" + specifier.slice(2) + ".ts",
        import.meta.url,
      ).href;
      return { url, format: "module-typescript", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { buildTransitStopCatalog, findBestTjRoute: route, planTransitJourney } = await import(
  "@/lib/tjTransitRouter"
);
const { INITIAL_THREADS, TJ_HUBS } = await import("@/data/mockTjData");
const data = JSON.parse(
  readFileSync(new URL("../public/data/gtfs-corridors.json", import.meta.url)),
);
const corridor = (code) => data.find((c) => c.code === code);
const {
  prepareCorridor: prepare,
  advanceSimulatedBus,
  telemetryForBus: snapshot,
  stopPlacements,
} = await import("@/lib/busTelemetry");
function movingBus(distanceMeters, direction = "outbound") {
  return {
    direction,
    distanceMeters,
    baseSpeedKmh: 32,
    speedKmh: 32,
    dwellRemainingSec: 0,
    lastStoppedIndex: -1,
    motionStatus: "Melaju stabil",
  };
}
test("unequal-speed fleets keep their clearance through GTFS turnarounds and loops", async () => {
  const { followingLimit, initialDistance, CLEARANCE } = await import(
    "@/lib/mapSimulation"
  );
  for (const code of ["1", "9ST"]) {
    const prep = prepare(corridor(code));
    const returns = prep.inbound.length > 1;
    const total = prep.outLen + (returns ? prep.inLen : 0);
    const fleet = Array.from({ length: 6 }, (_, i) => {
      const d = initialDistance(i, 6, total);
      const speed = 23 + i * 3;
      return {
        ...movingBus(
          d >= prep.outLen ? d - prep.outLen : d,
          d >= prep.outLen ? "inbound" : "outbound",
        ),
        id: String(i),
        baseSpeedKmh: speed,
        speedKmh: speed,
        turns: 0,
      };
    });
    const pos = (b) =>
      b.distanceMeters + (b.direction === "inbound" ? prep.outLen : 0);
    let minimum = total;
    for (let tick = 0; tick < Math.ceil(total * 2.5); tick++) {
      for (const b of fleet) {
        const length = b.direction === "outbound" ? prep.outLen : prep.inLen;
        const limit = followingLimit(b, fleet, length, returns, 0.1);
        const before = b.distanceMeters;
        advanceSimulatedBus(b, prep, 0.1, limit);
        if (b.distanceMeters < before) b.turns++;
      }
      for (let j = 0; j < fleet.length; j++) {
        const gap = pos(fleet[(j + 1) % fleet.length]) - pos(fleet[j]);
        minimum = Math.min(minimum, gap < 0 ? gap + total : gap);
      }
    }
    assert.ok(minimum >= CLEARANCE - 1e-6, code + " minimum " + minimum);
    assert.ok(
      fleet.every((b) => b.turns > 0),
      code + " must not deadlock",
    );
  }
});
test("a bus brakes without jumping, waits 5 s at the correct platform and moves off", () => {
  const prep = prepare(corridor("9"));
  const stop = prep.inStopDistances[1];
  const bus = movingBus(stop - 22, "inbound");
  for (let n = 0; n < 150 && !bus.dwellRemainingSec; n++) {
    const before = bus.distanceMeters;
    advanceSimulatedBus(bus, prep, 0.1);
    assert.ok(bus.distanceMeters - before <= 32 / 36 + 1e-6);
  }
  assert.equal(bus.distanceMeters, stop);
  assert.equal(bus.speedKmh, 0);
  assert.equal(bus.dwellRemainingSec, 5);
  const info = snapshot(bus, prep, null, Date.now());
  assert.equal(info.currentStopIndex, 1);
  assert.equal(info.prevStopName, "Penjaringan");
  assert.ok(info.nextStopEtaMinutes > 0);
  for (let i = 0; i < 49; i++) advanceSimulatedBus(bus, prep, 0.1);
  assert.equal(bus.distanceMeters, stop);
  for (let i = 0; i < 3; i++) advanceSimulatedBus(bus, prep, 0.1);
  assert.ok(bus.distanceMeters > stop);
});
test("terminal dwell precedes reversal, shared terminals do not double dwell", () => {
  const prep = prepare(corridor("9"));
  const bus = movingBus(prep.outLen - 0.01);
  advanceSimulatedBus(bus, prep, 0.1);
  assert.equal(bus.distanceMeters, prep.outLen);
  assert.equal(bus.direction, "outbound");
  assert.equal(
    snapshot(bus, prep, null, Date.now()).currentStopIndex,
    prep.corridor.stops.length - 1,
  );
  for (let i = 0; i < 52; i++) advanceSimulatedBus(bus, prep, 0.1);
  assert.equal(bus.direction, "inbound");
  assert.ok(bus.distanceMeters > 0 && bus.distanceMeters < 1);
});
test("all GTFS directions use matching boarding positions and stop even on a slow frame", () => {
  for (const c of data) {
    const prep = prepare(c);
    for (const direction of ["outbound", "inbound"]) {
      const out = direction === "outbound";
      const distances = out ? prep.outStopDistances : prep.inStopDistances;
      if (!distances.length) continue;
      const platforms = stopPlacements(prep, direction);
      assert.equal(platforms.length, distances.length);
      for (const [i, distance] of distances.entries()) {
        const bus = movingBus(Math.max(0, distance - 0.01), direction);
        // The previous occurrence has been served even on a zero-length segment.
        bus.lastStoppedIndex = i - 1;
        advanceSimulatedBus(bus, prep, 0.1);
        assert.equal(
          bus.lastStoppedIndex,
          i,
          c.code + " " + direction + " " + i,
        );
        assert.equal(bus.distanceMeters, distance);
        assert.equal(bus.speedKmh, 0);
        assert.equal(snapshot(bus, prep, null, 0).currentStopIndex, i);
        assert.equal(platforms[i].distanceMeters, distance);
        assert.ok(Number.isFinite(platforms[i].bearing));
      }
    }
  }
});
const id = (lines, name) =>
  buildTransitStopCatalog(lines).find((s) => s.name === name)?.id;
for (const [code, from, to, back] of [
  ["9", "Penjaringan", "Pluit", "Pinang Ranti"],
  ["5", "Pademangan", "Ancol", "Kampung Melayu"],
  ["8", "Juanda", "Pasar Baru", "Lebak Bulus"],
  ["10", "Cawang Cililitan", "PGC", "Tanjung Priok"],
]) {
  test(code + " uses GTFS headsign in both directions", () => {
    const lines = [corridor(code)];
    const a = id(lines, from),
      b = id(lines, to);
    assert.ok(a && b);
    assert.equal(
      route(lines, [], a, b)?.legs[0].directionHeadsign,
      "arah " + to,
    );
    assert.equal(
      route(lines, [], b, a)?.legs[0].directionHeadsign,
      "arah " + back,
    );
  });
}
test("K1 keeps the regular trip and directional stops", () => {
  const c = corridor("1");
  assert.deepEqual(
    c.stops.slice(-3).map((s) => s.name),
    ["Taman Sari", "Glodok", "Kali Besar"],
  );
  assert.ok(c.inboundStops.some((s) => s.name === "Harmoni Arah Selatan"));
  assert.ok(!c.stops.some((s) => s.name === "Harmoni Arah Selatan"));
});
test("6V preserves asymmetric stops and distinguishes Asean from Masjid Agung", () => {
  const c = corridor("6V");
  assert.ok(!c.stops.some((s) => s.name === "Asean"));
  assert.ok(c.inboundStops.some((s) => s.name === "Asean"));
  const lines = [corridor("1"), c];
  assert.ok(id(lines, "Masjid Agung"));
  assert.ok(
    !buildTransitStopCatalog(lines)
      .find((s) => s.id === "HUB_CSW")
      .corridors.includes("13"),
  );
});
test("do not invent return service on 7R", () => {
  const lines = [corridor("7R")];
  const start = "Penjaringan";
  assert.ok(id(lines, start) && id(lines, "Pluit"));
  assert.equal(route(lines, [], id(lines, "Pluit"), id(lines, start)), null);
});
test("an unrelated incident never becomes an avoided incident", () => {
  const result = route(data, INITIAL_THREADS, "HUB_BLOK_M", "HUB_CSW");
  assert.deepEqual(result.avoidedIncidents, []);
  assert.equal(result.isDetour, false);
});
const point = (name, x, y = 0) => ({
  name,
  id: name,
  stationId: name,
  coordinate: [106 + x / 1000, -6 + y / 1000],
  connectedCorridors: [],
  isBrtIntegrated: true,
});
const line = (code, stops) => ({
  ...corridor("1"),
  variants: [],
  code,
  stops,
  inboundHeadsign: undefined,
  inboundStops: [],
  origin: stops[0].name,
  destination: stops.at(-1).name,
  outboundCoordinates: stops.map((s) => s.coordinate),
  inboundCoordinates: [],
  status: "smooth",
  outboundHeadsign: stops.at(-1).name,
});
const a = point("Alpha", 0),
  b = point("Beta", 12),
  c = point("Charlie", 24);
const incident = {
  id: "i",
  category: "incident",
  status: "active",
  corridorCode: "A",
  coordinate: b.coordinate,
  stopName: "Beta",
};
test("a direct alternative can avoid an incident, and resolving it restores the normal route", () => {
  const lines = [
    line("A", [a, b, c]),
    line("B", [a, point("Other", 12, 10), c]),
  ];
  const from = id(lines, a.name),
    to = id(lines, c.name);
  const result = route(lines, [incident], from, to);
  assert.equal(result.legs[0].corridorCode, "B");
  assert.equal(result.isDetour, true);
  assert.equal(
    route(lines, [{ ...incident, status: "resolved" }], from, to).legs[0]
      .corridorCode,
    "A",
  );
});
test("unavoidable incident is reported, not claimed as avoided", () => {
  const lines = [line("A", [a, b, c])];
  const result = route(lines, [incident], id(lines, a.name), id(lines, c.name));
  assert.deepEqual(result.avoidedIncidents, []);
  assert.equal(result.remainingIncidents.length, 1);
});
test("station changes include a walk and may not skip an intermediate stop", () => {
  const lines = [line("A", [a, b]), line("B", [point("Beta Timur", 13), c])];
  const result = route(lines, [], id(lines, a.name), id(lines, c.name));
  assert.equal(result.transfers.length, 1);
  assert.equal(result.transfers[0].toStopName, "Beta Timur");
  assert.ok(result.transfers[0].walkMeters > 100);
  assert.equal(result.transfers[0].officialTransfer, false);
});
test("a danger along a walking transfer counts even when both bus legs miss it", () => {
  const lines = [
    line("A", [a, { ...point("West", 7), transferTo: ["East"] }]),
    line("B", [point("East", 17), c]),
  ];
  const danger = { ...incident, severity: "danger" };
  const regular = route(lines, [], a.id, c.id, false);
  assert.equal(regular.transfers[0].officialTransfer, true);
  const blocked = planTransitJourney(lines, [danger], a.id, c.id, false);
  assert.equal(blocked.itinerary, null);
  assert.equal(blocked.blockedBy.length, 1);
  const alternative = line("C", [a, point("North", 12, 42), c]);
  const detour = route([...lines, alternative], [danger], a.id, c.id);
  assert.equal(detour.legs[0].corridorCode, "C");
  assert.deepEqual(detour.avoidedIncidents, blocked.blockedBy);
});
test("active danger blocks endpoints, crossing vehicles and unlocated corridor reports even when avoidance is off", () => {
  const direct = [line("A", [a, c])];
  for (const avoid of [true, false]) {
    for (const coordinate of [a.coordinate, b.coordinate, c.coordinate, undefined]) {
      const report = { ...incident, severity: "danger", coordinate };
      const result = planTransitJourney(direct, [report], a.id, c.id, avoid);
      assert.equal(result.itinerary, null);
      assert.match(result.blockedBy[0], /Bahaya/);
      for (const inactive of [{ archived: true }, { status: "resolved" }]) {
        assert.ok(route(direct, [{ ...report, ...inactive }], a.id, c.id, avoid));
      }
    }
    const bypass = line("B", [a, point("Remote", 12, 420), c]);
    const result = route([...direct, bypass], [{ ...incident, severity: "danger" }], a.id, c.id, avoid);
    assert.equal(result.legs[0].corridorCode, "B");
    assert.deepEqual(result.remainingIncidents, []);
  }
});
test("moderated reports and common denials are not promoted to active danger", async () => {
  const { isDangerText, isThreadDanger } = await import("@/lib/hypeEngine");
  for (const text of ["Banjir besar", "Kecelakaan di jalan", "Pohon tumbang", "Kebakaran", "demo di halte"])
    assert.equal(isDangerText(text), true);
  for (const text of ["tidak ada banjir", "banjir sudah surut", "demo GPS", "bus terlambat"])
    assert.equal(isDangerText(text), false);
  const report = { ...incident, title: "Banjir" };
  assert.ok(isThreadDanger(report));
  assert.equal(isThreadDanger({ ...report, severity: "normal" }), false);
});

const { railCorridors } = await import("@/lib/krl");
const rail = railCorridors(JSON.parse(
  readFileSync(new URL("../src/data/krl.json", import.meta.url)),
));
test("KRL has seven full patterns, both directions and distinct station IDs", () => {
  assert.equal(rail.length, 7);
  assert.equal(buildTransitStopCatalog(rail).length, 84);
  for (const line of rail) {
    for (const stops of [line.stops, line.inboundStops]) {
      const trip = route([line], [], stops[0].id, stops.at(-1).id);
      assert.deepEqual(trip.legs[0].stopNames, stops.map((s) => s.name));
      const leg = trip.legs[0];
      assert.ok(!leg.approximate);
      assert.ok(leg.coordinates.length > stops.length * 3);
      assert.deepEqual(leg.railStops.map((s) => s.index), stops.map((s) => s.shapeIndex));
      assert.deepEqual(leg.railStops.map((s) => "KRL:" + s.id), stops.map((s) => s.id));
      assert.equal(trip.totalDurationMinutes, stops.reduce((n, s) => n + (s.minutesToNext || 0), 0));
      assert.match(trip.fareLabel, /KRL/);
    }
  }
});
test("KRL preserves directional JIS and Pasar Senen stops, branches and connections", () => {
  const path = (x, y) => route(rail, [], "KRL:" + x, "KRL:" + y);
  assert.ok(path("TPK", "JAKK").legs[0].stopNames.some((s) => s.includes("JIS")));
  assert.ok(!path("JAKK", "TPK").legs[0].stopNames.some((s) => s.includes("JIS")));
  const jis = path("JAKK", "JIS");
  assert.equal(jis.transferCount, 1);
  assert.equal(jis.transfers[0].stopName, "Tanjung Priok");
  assert.equal(jis.legs[1].directionHeadsign, "arah Jakarta Kota");
  const north = rail.find((c) => c.via === "Kemayoran");
  assert.ok(north.stops.some((s) => s.id === "KRL:PSE"));
  assert.ok(!north.inboundStops.some((s) => s.id === "KRL:PSE"));
  assert.equal(path("BOO", "BKS").transfers[0].stopName, "Manggarai");
  assert.equal(path("TNG", "THB").transfers[0].stopName, "Duri");
  assert.equal(path("NMO", "BOO").transfers[0].stopName, "Citayam");
  assert.equal(path("RK", "JAKK").transfers[0].stopName, "Tanah Abang");
});
test("every ordered KRL station pair has a path in the static weekday network", () => {
  const stations = buildTransitStopCatalog(rail);
  for (const a of stations) for (const b of stations) {
    if (a.id === b.id) continue;
    const trip = route(rail, [], a.id, b.id);
    assert.ok(trip, a.id + " -> " + b.id);
    assert.equal(trip.legs.length, trip.transferCount + 1);
    assert.equal(trip.legs[0].fromStopName, a.name);
    assert.equal(trip.legs.at(-1).toStopName, b.name);
  }
});
test("Bekasi to Ragunan combines KRL and TJ, with a separately priced, estimated transfer", () => {
  const network = [...forServiceDay(data, new Date("2026-12-22T03:00:00Z")), ...rail];
  const trip = route(network, [], "KRL:BKS", "HUB_RAGUNAN");
  assert.deepEqual(trip.legs.map((l) => l.serviceType), ["KRL", "BRT Utama"]);
  assert.equal(trip.transfers[0].stopName, "Sudirman");
  assert.equal(trip.transfers[0].toStopName, "Galunggung");
  assert.equal(trip.transfers[0].officialTransfer, false);
  assert.match(trip.fareLabel, /terpisah/);
  const report = { ...incident, severity: "danger", coordinate: trip.transfers[0].coordinate };
  const changed = route(network, [report], "KRL:BKS", "HUB_RAGUNAN", false);
  assert.ok(!changed || changed.isDetour && !changed.remainingIncidents.length);
});
test("the red zone displayed on the map matches the avoidance distance", async () => {
  const { dangerBoundary, DANGER_RADIUS_METERS } = await import("@/lib/hypeEngine");
  const { haversineMeters } = await import("@/lib/geoPolyline");
  const ring = dangerBoundary(b.coordinate);
  assert.deepEqual(ring[0], ring.at(-1));
  for (const p of ring) assert.ok(Math.abs(haversineMeters(b.coordinate, p) - DANGER_RADIUS_METERS) < 1);
});
test("walks to board and reach destination are displayed", () => {
  const lines = [
    line("A", [point("Start", 1), point("End", 23)]),
    line("B", [a, point("Elsewhere", 0, 30)]),
    line("C", [point("Far", 24, 30), c]),
  ];
  const result = route(lines, [], id(lines, a.name), id(lines, c.name));
  assert.ok(result.startWalk?.meters > 100 && result.endWalk?.meters > 100);
});
test("repeated station cannot jump from first to last occurrence", () => {
  const lines = [line("A", [a, b, point("Loop", 16, 8), b, c])];
  const result = route(lines, [], id(lines, a.name), id(lines, c.name));
  assert.deepEqual(result.legs[0].stopNames, [
    "Alpha",
    "Beta",
    "Loop",
    "Beta",
    "Charlie",
  ]);
});

test("switching lines at a shared incident location does not avoid it", () => {
  const x = route(data, INITIAL_THREADS, "HUB_BLOK_M", "HUB_BALAI_KOTA");
  assert.ok(x);
  assert.ok(x.avoidedIncidents.some((s) => s.includes("Dukuh Atas")));
  assert.ok(!x.legs.some((l) => l.stopNames.includes("Dukuh Atas")));
  assert.ok(!x.avoidedIncidents.some((s) => s.includes("Pancoran")));
});
test("GTFS station locations stay close to the mapped polyline", () => {
  for (const line of data)
    for (const [seq, poly] of [
      [line.stops, line.outboundCoordinates],
      [line.inboundStops, line.inboundCoordinates],
    ]) {
      let idx = -1;
      for (const s of seq) {
        assert.ok(s.shapeIndex > idx, s.id);
        idx = s.shapeIndex;
        const [x, y] = poly[idx];
        assert.ok(
          Math.hypot(x - s.coordinate[0], y - s.coordinate[1]) < 0.00095,
          s.id,
        );
      }
    }
});
test("JAK.73 also serves Pasar Rebo from Jambore on the recorded loop", () => {
  const j = corridor("JAK.73");
  assert.equal(j.inboundHeadsign, "Pasar Rebo");
  assert.equal(j.inboundStops.at(-1).name, "Akses Bawah Flyover Raya Bogor");
});
const { forServiceDay } = await import("@/lib/transitGraph");
for (const day of ["2026-12-22", "2026-12-19", "2026-12-20"]) {
  test(
    day +
      " all hub pairs have continuous legs and the incident comparison is exact",
    () => {
      const available = forServiceDay(data, new Date(day + "T03:00:00Z"));
      const hubs = Object.keys(TJ_HUBS);
      assert.equal(hubs.length, 11);
      for (const a of hubs)
        for (const b of hubs) {
          if (a === b) continue;
          const regular = route(available, INITIAL_THREADS, a, b, false);
          const result = route(available, INITIAL_THREADS, a, b, true);
          assert.ok(regular && result, a + " -> " + b);
          assert.deepEqual(
            result.avoidedIncidents.sort(),
            regular.remainingIncidents
              .filter((x) => !result.remainingIncidents.includes(x))
              .sort(),
          );
          if (result.id === regular.id) assert.equal(result.isDetour, false);
          for (const x of [regular, result]) {
            assert.equal(x.legs.length, x.transfers.length + 1);
            x.legs.forEach((leg, i) => {
              const c = available.find(
                (entry) => entry.code === leg.corridorCode,
              );
              assert.ok(c, "unavailable service " + leg.corridorCode);
              const seq = [
                c.stops,
                c.inboundStops,
                ...c.variants.map((v) => v.stops),
              ].find((list) =>
                list.some(
                  (s, j) =>
                    s.name === leg.fromStopName &&
                    leg.stopNames.every(
                      (name, k) => list[j + k]?.name === name,
                    ),
                ),
              );
              assert.ok(seq, "nonconsecutive stops on " + leg.corridorCode);
              if (i > 0 && x.legs[i - 1].toHubId !== leg.fromHubId)
                assert.ok(x.transfers[i - 1].walkMeters > 0);
            });
          }
        }
    },
  );
}
test("GTFS transfer between Bendungan Hilir and Semanggi remains a walk", () => {
  const lines = [corridor("1"), corridor("9")];
  const x = route(lines, [], "HUB_BLOK_M", "HUB_CAWANG", false);
  assert.equal(x.transfers[0].stopName, "Bendungan Hilir");
  assert.equal(x.transfers[0].toStopName, "Semanggi");
  assert.equal(x.transfers[0].officialTransfer, true);
  assert.ok(x.transfers[0].walkMeters > 0);
});

test("service day follows calendar.txt in Jakarta, including 13E and 7T", async () => {
  const graph = await import("@/lib/transitGraph");
  const tue = graph.forServiceDay(data, new Date("2026-12-22T03:00:00Z"));
  const sun = graph.forServiceDay(data, new Date("2026-12-19T18:00:00Z"));
  for (const code of ["13E", "7T"]) {
    assert.ok(!tue.some((c) => c.code === code));
    assert.ok(sun.some((c) => c.code === code));
  }
  assert.ok(
    tue.some((c) => c.code === "7R") && !sun.some((c) => c.code === "7R"),
  );
});
test("no boarding or alighting at a restricted stop", () => {
  const lines = [line("A", [a, { ...b, noPickup: true, noDropOff: true }, c])];
  assert.equal(route(lines, [], id(lines, a.name), id(lines, b.name)), null);
  assert.equal(route(lines, [], id(lines, b.name), id(lines, c.name)), null);
  assert.ok(route(lines, [], id(lines, a.name), id(lines, c.name)));
});
test("a stale or off-corridor position is never treated as passenger GPS", async () => {
  const gps = await import("@/lib/liveGpsEngine");
  assert.equal(gps.hasLiveFix(300, 1000, 2000), false);
  assert.equal(gps.hasLiveFix(10, 1000, 45000), false);
  assert.equal(gps.hasLiveFix(10, 1000, 2000), true);
});
test("post age and hype change without another Firestore write", async () => {
  const h = await import("@/lib/hypeEngine");
  const thread = { ...INITIAL_THREADS[0], createdAtMs: 100000, minutesAgo: 0 };
  const aged = h.ageThread(thread, 3700000);
  assert.equal(aged.minutesAgo, 60);
  assert.ok(h.computeHypeScore(aged) < h.computeHypeScore(thread));
});
test("concurrent comments and votes preserve the latest server changes", async () => {
  const h = await import("@/lib/hypeEngine");
  const original = { ...INITIAL_THREADS[0], comments: [], echoCount: 1 };
  const latest = {
    ...original,
    echoCount: 2,
    comments: [{ id: "first" }],
    archived: true,
  };
  const updated = { ...original, echoCount: 2, comments: [{ id: "second" }] };
  const merged = h.mergeThreadEdit(latest, original, updated);
  assert.equal(merged.echoCount, 3);
  assert.equal(merged.archived, true);
  assert.deepEqual(
    merged.comments.map((c) => c.id),
    ["first", "second"],
  );
});

test("weekday-only 11W variant appears on weekdays and connects St. Klender 3", async () => {
  const { forServiceDay } = await import("@/lib/transitGraph");
  const lines = [corridor("11W")];
  const tue = forServiceDay(lines, new Date("2026-12-22T03:00:00Z"));
  const sun = forServiceDay(lines, new Date("2026-12-20T03:00:00Z"));
  const a = id(tue, "St. Klender 3"),
    b = id(tue, "Tanah Koja");
  assert.ok(a && b);
  assert.ok(!id(sun, "St. Klender 3"));
  const result = route(tue, [], a, b, false);
  assert.equal(
    result.legs[0].directionHeadsign,
    "arah Pulo Gadung via St. Klender",
  );
  assert.ok(result.legs[0].variant);
});
test("weekday and weekend incident detours avoid Dukuh Atas without suggesting unavailable variants", async () => {
  const { forServiceDay } = await import("@/lib/transitGraph");
  for (const day of ["2026-12-22", "2026-12-19", "2026-12-20"]) {
    const lines = forServiceDay(data, new Date(day + "T03:00:00Z"));
    const x = route(lines, INITIAL_THREADS, "HUB_BLOK_M", "HUB_BALAI_KOTA");
    assert.ok(x.isDetour);
    assert.equal(x.remainingIncidents.length, 0);
    assert.ok(!x.legs.some((l) => l.stopNames.includes("Dukuh Atas")));
    if (day === "2026-12-22")
      assert.ok(!x.legs.some((l) => l.corridorCode === "13E"));
  }
});

test("route detail, timing and map share the selected trip", async () => {
  const { selectTrip } = await import("@/lib/transitGraph");
  const c = corridor("6V");
  const inbound = selectTrip(c, "inbound");
  assert.equal(inbound.headsign, "Ragunan");
  assert.ok(inbound.stops.some((s) => s.name === "Asean"));
  assert.equal(inbound.coordinates, c.inboundCoordinates);
  const special = selectTrip(corridor("11W"), "11W-L02");
  assert.ok(special.stops.some((s) => s.name === "St. Klender 3"));
  assert.equal(special.hours, "05:00–22:00");
  assert.equal(selectTrip(corridor("7R"), "inbound").headsign, "Pluit");
});
test("arrival information uses the actual inbound stop order and current WIB", async () => {
  const { prepareCorridor, telemetryForBus } = await import(
    "@/lib/busTelemetry"
  );
  const prep = prepareCorridor(corridor("9"));
  const bus = {
    direction: "inbound",
    speedKmh: 25,
    baseSpeedKmh: 25,
    distanceMeters: 0,
    delayMinutes: 0,
  };
  const snap = telemetryForBus(
    bus,
    prep,
    null,
    Date.parse("2026-12-22T08:34:00Z"),
  );
  assert.equal(snap.prevStopName, "Pluit");
  assert.equal(snap.nextStopName, "Penjaringan");
  assert.equal(snap.prevStopTime, "15:34");
  assert.match(snap.directionLabel, /Pinang Ranti/);
});

for (const [code, a, b, head, back] of [
  ["1W", "Petamburan", "Ancol", "Ancol", "Blok M Jalur 4"],
  [
    "3D",
    "Jembatan Tiga 2",
    "Penjaringan",
    "Penjaringan via Tubagus Angke",
    "Taman Kota",
  ],
  [
    "3E",
    "Sekolah Pah Tsung",
    "Sentraland Cengkareng",
    "Sentraland Cengkareng",
    "Puri Kembangan",
  ],
  [
    "7W",
    "Cawang Soetoyo 1",
    "St. Kereta Cepat Halim",
    "St. Kereta Cepat Halim",
    "Cawang",
  ],
  [
    "11Q",
    "Walikota Jakarta Timur 1",
    "Pulo Gebang",
    "Pulo Gebang",
    "Kampung Melayu",
  ],
  [
    "14A",
    "Jembatan Item",
    "Jakarta International Stadium",
    "JIS",
    "Monumen Nasional",
  ],
  [
    "JAK.59",
    "Jln. Gading Sengon Raya 2",
    "Rawa Sengon",
    "Rawa Sengon",
    "Rawamangun",
  ],
  [
    "JAK.106",
    "Jln. Malaka Raya 3",
    "Term. Klender",
    "Term. Klender",
    "Term. Kampung Melayu",
  ],
]) {
  test(
    code + " routes to its terminal using the correct directional trip",
    () => {
      const c = corridor(code),
        lines = [c];
      const terminal = id(lines, b);
      const forward = route(lines, [], id(lines, a), terminal);
      assert.equal(forward?.legs[0].directionHeadsign, "arah " + head);
      assert.equal(forward?.legs[0].toStopName, b);
      const reverse = route(
        lines,
        [],
        terminal,
        id(lines, c.inboundStops[1].name),
      );
      assert.equal(reverse?.legs[0].directionHeadsign, "arah " + back);
    },
  );
}

test("walking the last metres does not avoid a disruption at the destination", () => {
  for (const [from, to] of [
    ["HUB_BLOK_M", "HUB_DUKUH_ATAS"],
    ["HUB_DUKUH_ATAS", "HUB_BLOK_M"],
  ]) {
    const x = route(data, INITIAL_THREADS, from, to, true);
    const y = route(data, INITIAL_THREADS, from, to, false);
    assert.equal(x.id, y.id);
    assert.equal(x.isDetour, false);
    assert.ok(x.remainingIncidents.some((s) => s.includes("Dukuh Atas")));
  }
});
test("an express segment crossing a reported location still encounters that incident", () => {
  const lines = [line("A", [a, b, c]), line("B", [a, c])];
  const x = route(
    lines,
    [{ ...incident, hubId: "HUB_CSW" }],
    id(lines, "Alpha"),
    id(lines, "Charlie"),
  );
  assert.equal(x.remainingIncidents.length, 1);
});
