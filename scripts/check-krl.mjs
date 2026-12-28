// Optional integration test. Run after next build with network access.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import next from "next";
import network from "../src/data/krl.json" with {type: "json"};

const app = next({ dev: false, hostname: "127.0.0.1" });
await app.prepare();
const server = createServer(app.getRequestHandler());
const clock = t => new Date(t).toLocaleTimeString("id-ID", {timeZone: "Asia/Jakarta"});
try {
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/api/krl?stops=";
  for (const ids of [["MRI","TEB"], ...network.lines.flatMap(l => [l.outbound.ids, l.inbound.ids])]) {
    const response = await fetch(base + ids.join(","), {signal: AbortSignal.timeout(15000)});
    assert.equal(response.status, 200);
    const b = await response.json();
    assert.equal(b.timetable?.source, "commute", ids.join(",") + " did not reach Commute");
    const departures = b.departures.filter(d => d.times[0] >= b.checked);
    assert.ok(departures.length, ids.join(","));
    for (const d of departures) {
      assert.equal(d.times.length, ids.length);
      assert.ok(d.times.every((t,i) => !i || t > d.times[i-1]));
    }
    const d = departures[0];
    console.log(ids[0], ids.at(-1), d.source, d.train, clock(d.times[0]), clock(d.times.at(-1)));
  }
} finally {
  server.close();
  await app.close();
}
