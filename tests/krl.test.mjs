import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.endsWith(".json")) {
      return { url: new URL(specifier.startsWith("@/") ? "../src/"+specifier.slice(2) : specifier,
        specifier.startsWith("@/") ? import.meta.url : context.parentURL).href,
        format: "json", importAttributes: {type: "json"}, shortCircuit: true };
    }
    if (specifier.startsWith("@/")) {
      return { url: new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href,
        format: "module-typescript", shortCircuit: true };
    }
    return next(specifier, context);
  },
});
const { stationBoard, wibTime, wibDay, matches } = await import("@/lib/krlSchedule");
const { commuteUrl, parseCalls, joinCalls } = await import("@/lib/commute");
const { prepareRailScene, carPose, trainFrame } = await import("@/lib/railScene");
const { haversineMeters } = await import("@/lib/geoPolyline");
const rail = JSON.parse(readFileSync(new URL("../src/data/krl.json", import.meta.url)));
const data = JSON.parse(readFileSync(new URL("../src/data/krl-timetable.json", import.meta.url)));
const now = Date.parse("2026-12-22T05:00:00+07:00");
const first = data.trips.find((t) => t.train === "1000");
const testData = { services: data.services, trips: [first] };
const lookup = (updates, boards) => stationBoard(testData, first.ids, now, boards, updates).departures[0];
const live = (value) => ({ header: { timestamp: now/1000 }, entity: [
  { tripUpdate: { trip: { tripId:"1000", startDate:"20261222" }, ...value } },
] });

const row = (station, departure, extra = {}) => ({
  stationId: "KCI-" + station, tripNumber: "9999F", boundFor: "Bogor", lineCode: "B",
  estimatedDeparture: departure, estimatedArrival: "01:06:00", updatedAt: "2026-11-30 17:00:32",
  dayMask: 7, ...extra,
});

test("Commute joins each stop by train, line, time and terminus across midnight", () => {
  assert.match(commuteUrl("THI").pathname, /\/TTI\//);
  assert.match(commuteUrl("GRG").pathname, /\/GGL\//);
  const ids = ["MRI","TEB","BOO"];
  const origin = parseCalls("MRI", [row("MRI","23:59:00")], rail.stations);
  const ride = (extra) => joinCalls(ids, [origin,
    parseCalls("TEB", [row("TEB","00:02:00",extra)], rail.stations), new Map()], "B");
  assert.deepEqual(ride()[0].times, [86340,86520,90360]);
  for (const mismatch of [{tripNumber:"8888"}, {lineCode:"C"}, {boundFor:"Depok"},
    {estimatedArrival:"01:12:00"}, {estimatedDeparture:"23:58:00"}])
    assert.equal(ride(mismatch).length, 0);
  assert.throws(() => parseCalls("TEB", [row("MRI","05:10:00")], rail.stations));
  assert.throws(() => parseCalls("TEB", [row("TEB","23:60:00")], rail.stations));
});

test("online departures work after GTFS expiry, share requests and refresh on WIB date change", async ctx => {
  const { GET } = await import("@/app/api/krl/route");
  let time = Date.parse("2027-01-02T23:59:30+07:00");
  ctx.mock.method(Date, "now", () => time);
  const mock = ctx.mock.method(globalThis, "fetch", async url => {
    assert.equal(url.hostname,"api.commute.shiorilabs.id");
    const id = url.pathname.split("/")[3];
    return Response.json({data:[row(id, id === "MRI" ? "00:03:00" : "00:06:00")]});
  });
  const request = async () => (await GET(new Request("https://example.invalid/api/krl?stops=MRI,TEB"))).json();
  const [board] = await Promise.all([request(),request()]);
  assert.equal(mock.mock.callCount(),2);
  assert.equal(board.timetable.source, "commute");
  const next = board.departures[0];
  assert.equal(next.source, "commute");
  assert.equal(next.train,"9999F");
  assert.equal(next.destination,"BOO");
  assert.equal(wibDay(next.times[0]),"20270103");
  assert.deepEqual(next.times.map(wibTime),["00:03","00:06"]);
  time += 31000;
  assert.equal((await request()).departures[0].times[0], next.times[0]);
  assert.equal(mock.mock.callCount(),4);
});

test("daily backup covers every directed pattern and expires when offline", async ctx => {
  const { GET } = await import("@/app/api/krl/route");
  const backup = JSON.parse(readFileSync(new URL("../public/krl-commute.json",import.meta.url)));
  let time = Date.parse(backup.fetched)+86400000;
  ctx.mock.method(Date,"now",() => time);
  ctx.mock.method(globalThis,"fetch",async () => { throw new Error("offline"); });
  const request = async ids => (await GET(new Request("https://example.invalid/api/krl?stops="+ids.join(",")))).json();
  for (const l of rail.lines) for (const dir of [l.outbound,l.inbound]) {
    const board = await request(dir.ids);
    assert.equal(board.timetable.source,"snapshot");
    assert.ok(board.departures.length);
    assert.ok(board.departures.every(d => d.source === "snapshot"));
  }
  time += 31*86400000;
  assert.deepEqual((await request(["MRI","TEB"])).departures,[]);
});

test("a matching live update overrides Commute only while fresh, and cancellation stays hidden", async ctx => {
  const { GET } = await import("@/app/api/krl/route");
  const time = Date.parse("2027-02-03T00:01:00+07:00");
  ctx.mock.method(Date, "now", () => time);
  const previous = process.env.KRL_TRIP_UPDATES_URL;
  process.env.KRL_TRIP_UPDATES_URL = "https://example.invalid/updates";
  ctx.after(() => {
    if (previous === undefined) delete process.env.KRL_TRIP_UPDATES_URL;
    else process.env.KRL_TRIP_UPDATES_URL = previous;
  });
  const trip = { tripId: "9999F", startDate: "20270203" };
  const feed = {header:{timestamp:time/1000},entity:[{tripUpdate:{trip,delay:180}}]};
  ctx.mock.method(globalThis,"fetch",async url => {
    if (url.hostname === "example.invalid") return Response.json(feed);
    const id = url.pathname.split("/")[3];
    return Response.json({data:[row(id, id === "MRI" ? "00:03:00" : "00:06:00")]});
  });
  const firstDeparture = async () => {
    const r = await GET(new Request("https://example.invalid/api/krl?stops=MRI,TEB"));
    return (await r.json()).departures[0];
  };
  const predicted = await firstDeparture();
  assert.equal(predicted.source, "realtime");
  assert.deepEqual(predicted.times.map(wibTime), ["00:06","00:09"]);
  feed.header.timestamp -= 121;
  assert.equal((await firstDeparture()).source, "commute");
  feed.header.timestamp = time/1000;
  trip.scheduleRelationship = "CANCELED";
  assert.equal(wibDay((await firstDeparture()).times[0]), "20270204");
});

test("schedule API validates directions and degrades to static data when sources time out", async (ctx) => {
  const { GET } = await import("@/app/api/krl/route");
  const request = (ids) => GET(new Request("https://example.invalid/api/krl?stops=" + ids));
  ctx.mock.method(Date, "now", () => now);
  const fetchMock = ctx.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  assert.equal((await request("JAKK,JIS")).status, 400);
  assert.equal((await request("MRI,unknown")).status, 400);
  assert.equal(fetchMock.mock.callCount(), 0);
  const response = await request("MRI,TEB");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const board = await response.json();
  assert.ok(board.departures.length);
  assert.ok(board.departures.every((d) => d.source === "gtfs"));
});

test("schedule API applies fresh prediction data and shares endpoint lookups", async (ctx) => {
  const { GET } = await import("@/app/api/krl/route");
  ctx.mock.method(Date, "now", () => now + 45000);
  const previous = process.env.KRL_TRIP_UPDATES_URL;
  process.env.KRL_TRIP_UPDATES_URL = "https://example.invalid/updates";
  ctx.after(() => {
    if (!previous) delete process.env.KRL_TRIP_UPDATES_URL;
    else process.env.KRL_TRIP_UPDATES_URL = previous;
  });
  let calls = 0;
  ctx.mock.method(globalThis, "fetch", async (url) => {
    if (url.hostname === "example.invalid") return Response.json(live({delay: 120}));
    if (url.hostname === "api.commute.shiorilabs.id") throw new Error("offline");
    ++calls;
    return Response.json({data: [{ train_id: "1000", time_est: "05:10:00", dest_time: "06:14:00" }]});
  });
  const req = new Request("https://example.invalid/api/krl?stops=" + first.ids.join(","));
  const results = await Promise.all([GET(req), GET(req)]);
  assert.equal(calls, 2);
  const next = (await results[0].json()).departures.find((d) => d.train === "1000");
  assert.equal(next.source, "realtime");
  assert.equal(wibTime(next.times[0]), "05:12");
});

test("all 14 directed patterns follow the rails in order and match a scheduled train", () => {
  for (const line of rail.lines) for (const key of ["outbound", "inbound"]) {
    const seq = line[key];
    const path = key === "outbound" ? line.track : [...line.track].reverse();
    assert.ok(data.trips.some((trip) => matches(trip, seq.ids)));
    seq.indices.forEach((n,i) => {
      assert.ok(i === 0 || n > seq.indices[i-1]);
      assert.ok(haversineMeters(path[n], rail.stations[seq.ids[i]].coordinate) < 125);
    });
    const board = stationBoard(data, seq.ids, now);
    assert.ok(board.departures.length);
    for (const d of board.departures) {
      assert.ok(d.times.every((t, i) => !i || t > d.times[i-1]));
      assert.equal(d.source, "gtfs");
    }
  }
  assert.equal(stationBoard(data, ["JAKK","JIS"], now).departures.length, 0);
});

test("KCI boards must match train, start and end before replacing the timetable", () => {
  assert.equal(wibTime(lookup().times[0]), "05:10");
  const origin = [{ train_id: "1000", time_est:"05:15:00", dest_time:"06:19:00" }];
  const train = lookup(null, [origin, []]);
  assert.equal(train.source, "kci");
  assert.equal(wibTime(train.times[0]), "05:15");
  assert.equal(wibTime(train.times.at(-1)), "06:19");
  const partial = stationBoard(testData, ["MRI","TEB"], now, [origin, []]);
  assert.equal(partial.departures[0].source, "gtfs");
});

test("cancelled trains, skipped calls and stale predictions cannot be presented as live departures", () => {
  const feed = live({delay: 240});
  assert.equal(wibTime(lookup(feed).times[0]), "05:14");
  assert.equal(lookup(feed).source, "realtime");
  feed.header.timestamp -= 121;
  assert.equal(lookup(feed).source, "gtfs");
  const cancelled = live({});
  cancelled.entity[0].tripUpdate.trip.scheduleRelationship = "CANCELED";
  assert.equal(wibDay(lookup(cancelled).times[0]), "20261223");
  const skip = live({stopTimeUpdate:[{stopId:"BOO", scheduleRelationship:"SKIPPED"}]});
  assert.equal(wibDay(lookup(skip).times[0]), "20261223");
});

test("calendar exceptions, weekends, service expiry and times after midnight use WIB", () => {
  const holidays = { ...testData, trips: [{...first, service:"SVC_WD_FAK"}] };
  const friday = Date.parse("2026-12-25T04:00:00+07:00");
  assert.equal(wibDay(stationBoard(holidays, first.ids, friday).departures[0].times[0]), "20261228");
  assert.equal(stationBoard(data, first.ids, Date.parse("2027-01-03")).departures.length, 0);
  const overnight = { ...testData, trips: [{...first,ids:["MRI","TEB"],times:[87000,87500]}] };
  const sat = Date.parse("2026-12-26T00:01:00+07:00");
  assert.equal(wibTime(stationBoard(overnight, ["MRI","TEB"], sat).departures[0].times[0]), "00:10");
});

test("a running train remains selectable after departure, including the next WIB day", () => {
  const trip = {...first,ids:["MRI","TEB","CW"],times:[86300,86500,86700]};
  const schedule = {...testData, trips:[trip]};
  const midnight = Date.parse("2026-12-23T00:00:00+07:00");
  const b = stationBoard(schedule,trip.ids,midnight);
  assert.equal(b.running.length,1);
  assert.equal(b.running[0].times[0],midnight-100000);
  assert.ok(!b.departures.includes(b.running[0]));
  assert.equal(stationBoard(schedule,trip.ids,midnight+300000).running.length,0);
});

test("timetable playback brakes, opens doors, leaves on time and passes skipped stations", () => {
  const trip = {times:[0,180000,300000]};
  const pos = ms => trainFrame(trip,[0,2200,3700],ms);
  assert.equal(pos(-4000).phase,"waiting");
  assert.equal(pos(0).doors,0);
  assert.equal(pos(0).distance,0);
  assert.ok(pos(1000).distance < pos(2000).distance/3);
  assert.ok(pos(154000).distance < 2200);
  assert.equal(pos(155000).distance,2200);
  assert.equal(pos(165000).phase,"stopped");
  assert.equal(pos(165000).doors,1);
  assert.equal(pos(179999).distance,2200);
  assert.equal(pos(180000).doors,0);
  assert.ok(pos(181000).distance > 2200);
  assert.equal(pos(300000).phase,"arrived");
  assert.equal(pos(1000000).distance,3700);
  trip.skipped = [1];
  assert.equal(pos(165000).phase,"moving");
  assert.equal(pos(165000).station,2);
  assert.equal(pos(165000).doors,0);
});

test("all 14 directions serve the ordered platforms at scheduled times", () => {
  for (const line of rail.lines) for (const dir of [line.outbound,line.inbound]) {
    const leg = {coordinates: dir===line.outbound ? line.track : [...line.track].reverse(),
      stopNames:dir.ids,railStops:dir.indices.map(index=>({index}))};
    const departure = stationBoard(data,dir.ids,now).departures[0];
    const scene = prepareRailScene({leg,station:0,departure,clockOffset:3000});
    departure.times.forEach((t,i)=>{
      const f=scene.frame(t-3000-(i===dir.ids.length-1 ? 0 : 1000));
      assert.equal(f.station,i);
      assert.equal(scene.scenery(f.distance).platform.length,18);
      assert.ok(haversineMeters(scene.sample(f.distance).coordinate,leg.coordinates[dir.indices[i]])<0.01);
      assert.equal(i===0?"waiting":i===dir.ids.length-1?"arrived":"stopped",f.phase);
    });
    scene.ride.fastAt=1000;
    assert.equal(scene.time(2000),departure.times[0]);
    scene.ride.fastAt=0;
    assert.equal(scene.time(now),now+3000);
  }
});

test("each of eight cars follows its own location on the rail", () => {
  const line = rail.lines[0];
  const leg = { coordinates: line.track, stopNames: line.outbound.ids,
    railStops: line.outbound.indices.map((index) => ({index})) };
  const scene = prepareRailScene({ leg, station: 2 });
  for (let i=0;i<8;i++) {
    const at = scene.frame(now).distance;
    const pos = (s) => carPose(scene,i,at+s).coordinate;
    assert.ok(Math.abs(haversineMeters(pos(0),pos(6.8)) - 6.8)<0.2);
    if (i) assert.ok(Math.abs(haversineMeters(pos(0),carPose(scene,i-1,at).coordinate)-20.05)<0.4);
  }
});
