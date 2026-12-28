// Run with Node 22.18+ to refresh the all-days fallback from public boards.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { commuteUrl, parseCalls } from "../src/lib/commute.ts";

const {stations} = JSON.parse(await readFile(new URL("../src/data/krl.json", import.meta.url)));
const local = process.argv[2] && JSON.parse(await readFile(process.argv[2]));
const queue = Object.keys(stations);
const trains = new Map();
async function worker() {
  while (queue.length) {
    const id = queue.shift();
    const rows = local ? local[id] : (await (await fetch(commuteUrl(id), {
      signal: AbortSignal.timeout(10000),
    })).json()).data;
    for (const call of parseCalls(id, rows, stations).values()) {
      if (!call.daily) continue;
      const prev = trains.get(call.train);
      if (prev && (prev.arrival !== call.arrival || prev.destination !== call.destination ||
          prev.line !== call.line)) throw new Error("Inconsistent trip " + call.train);
      const trip = prev ?? { ...call, calls: [] };
      trip.calls.push([id, call.departure]);
      trains.set(call.train, trip);
    }
    if (!local) await pause(250);
  }
}
await Promise.all(Array.from({length: 3}, worker));
const trips = [...trains.values()].sort((a,b) => a.train.localeCompare(b.train))
  .map(({train, calls, arrival, destination}) => {
    const relative = (s) => s > arrival ? s - 86400 : s;
    calls.sort((a,b) => relative(a[1]) - relative(b[1]));
    const offset = calls[0][1] > arrival ? 86400 : 0;
    const times = [...calls.map(([,s]) => relative(s) + offset), arrival + offset];
    if (times.some((s,i) => i && s <= times[i-1])) throw new Error("Invalid times " + train);
    return {train, service:"daily", ids:[...calls.map(([id]) => id), destination], times};
  });
const covered = new Set(trips.flatMap(t => t.ids));
if (Object.keys(stations).some(id => !covered.has(id))) throw new Error("Incomplete station coverage");
const snapshot = {
  source: "https://data.commute.shiorilabs.id/docs", license: "ODbL-1.0",
  fetched: new Date().toISOString(), trips,
};
await writeFile(new URL("../public/krl-commute.json", import.meta.url), JSON.stringify(snapshot)+"\n");
console.log(trips.length, "trips,", covered.size, "stations");
