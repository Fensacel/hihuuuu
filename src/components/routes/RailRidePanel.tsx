"use client";

import { useEffect, useState } from "react";
import { Crosshair, FastForward, Clock } from "lucide-react";
import { wibDay, wibTime, type Board } from "@/lib/krlSchedule";
import type { RailScene } from "@/lib/railScene";

export function RailRidePanel({ scene, recenter, close }: {
  scene: RailScene; recenter: () => void; close: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  const [offline, setOffline] = useState(false);
  const { ride, leg } = scene;
  useEffect(() => {
    if (!ride) return;
    let request: AbortController | undefined;
    const stops = leg.railStops!.map(s => s.id).join(",");
    async function refresh() {
      if (!ride || document.hidden || ride.fastAt || scene.frame(Date.now()).phase === "arrived") return;
      request?.abort();
      const controller = new AbortController();
      request = controller;
      try {
        const response = await fetch("/api/krl?stops=" + encodeURIComponent(stops),
          {cache: "no-store", signal: controller.signal});
        if (!response.ok) throw new Error("Jadwal tidak tersedia");
        const board: Board = await response.json();
        if (controller.signal.aborted || ride.fastAt) return;
        const same = [...board.running, ...board.departures].find(d =>
          d.train === ride.trip.train && d.destination === ride.trip.destination &&
          Math.abs(d.times[0]-ride.trip.times[0]) < 6*3600000);
        ride.clockOffset = board.checked-Date.now();
        ride.unavailable = !same && board.checked < ride.trip.times.at(-1)!;
        if (same) ride.trip = same;
        setOffline(false);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      }
    }
    const tick = window.setInterval(() => setNow(Date.now()), 250);
    const poll = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      request?.abort();
      clearInterval(tick);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [scene, ride, leg]);
  const frame = scene.frame(now);
  const time = scene.time(now);
  const name = leg.stopNames[frame.station];
  const moving = frame.phase === "moving", arrived = frame.phase === "arrived";
  const status = moving ? "Menuju " : arrived ? "Tiba di " :
    frame.phase === "waiting" ? "Menunggu di " : "Berhenti di ";
  const action = "rounded-lg bg-blue-50 px-2.5 py-2 font-bold text-[#0E3C8C]";
  return (
    <div className="space-y-2 pb-2 text-xs text-slate-800">
      <div className="flex items-center justify-between gap-2">
        <strong className="truncate text-[#0E3C8C]">
          {ride ? "KA " + ride.trip.train + " · " + (ride.unavailable ? "Tidak tersedia" : status + name) : "Stasiun " + name}
        </strong>
        <span className="shrink-0 font-bold tabular-nums">
          {ride ? (ride.fastAt ? "15× · " : "") + wibTime(time) + " WIB" : scene.code}
        </span>
      </div>
      {ride && !ride.unavailable && (
        <div className="h-1 overflow-hidden rounded bg-slate-200">
          <div className="h-full" style={{ width: frame.distance/scene.total*100+"%", background: leg.color }} />
        </div>
      )}
      <div className="flex items-center justify-between gap-1.5">
        <p className="text-[11px] leading-snug text-slate-600">
          {ride?.unavailable ? "KA tidak ditemukan di jadwal terbaru." : !ride ? scene.direction :
            <>
              {moving ? "Est. tiba " : arrived ? "Akhir segmen " : "Berangkat "}
              {wibDay(frame.until) !== wibDay(time) && "besok "}{wibTime(frame.until)}
              <br />{offline ? "Jadwal tersimpan" : "Simulasi jadwal · tanpa GPS"}
            </>}
        </p>
        <div className="flex shrink-0 items-center gap-1">
          {ride && !ride.unavailable && <>
            <button type="button" aria-label="Pusatkan kamera ke kereta" className={action} onClick={recenter}>
              <Crosshair size={15} />
            </button>
            <button type="button" className={action + " flex items-center gap-1"}
              aria-label={ride.fastAt ? "Kembali ke jam WIB" : "Putar dari awal 15 kali lebih cepat"}
              onClick={() => {
                ride.fastAt = ride.fastAt ? 0 : Date.now();
                setNow(Date.now());
                recenter();
              }}>
              {ride.fastAt ? <><Clock size={14}/> WIB</> : <><FastForward size={14}/> 15×</>}
            </button>
          </>}
          <button type="button" className="rounded-lg bg-[#0E3C8C] px-2.5 py-2 font-bold text-white"
            onClick={close}>Jadwal</button>
        </div>
      </div>
    </div>
  );
}
