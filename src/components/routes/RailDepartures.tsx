"use client";

import { useEffect, useState } from "react";
import { Box, Clock, RefreshCw } from "lucide-react";
import data from "@/data/krl.json";
import { wibDay, wibTime, type Board, type Departure } from "@/lib/krlSchedule";
import type { TransitItinerary } from "@/types/tj";
import type { RailFocus } from "@/lib/railScene";

const stations: Record<string, { name: string; coordinate: number[] }> = data.stations;
function transitLink(from: string, to: string) {
  const coords = (id: string) => {
    const [lng, lat] = stations[id].coordinate;
    return lat + "," + lng;
  };
  return "https://www.google.com/maps/dir/?" + new URLSearchParams({
    api: "1", origin: coords(from), destination: coords(to), travelmode: "transit",
  });
}
const sources: Record<Departure["source"], string> = {
  realtime: "Prediksi langsung", commute: "Jadwal online", snapshot: "Cadangan",
  kci: "Jadwal KCI", gtfs: "Jadwal statis",
};
const labelDate = (t: number) => {
  const date = wibDay(t);
  return date.slice(6) + "/" + date.slice(4, 6);
};

export function RailDepartures({ itinerary, preview }: {
  itinerary: TransitItinerary;
  preview: (focus: RailFocus) => void;
}) {
  const [state, setState] = useState<{ key?: string; boards?: Board[]; delta?: number; error?: boolean }>({});
  const [clock, setClock] = useState(0);
  const [retry, setRetry] = useState(0);
  const key = itinerary.legs.filter((l) => l.railStops)
    .map((l) => l.railStops!.map((s) => s.id).join(",")).join("|");
  useEffect(() => {
    let controller: AbortController | undefined;
    let delta = 0;
    async function refresh() {
      if (document.hidden) return;
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const boards: Board[] = await Promise.all(key.split("|").map(async (seq) => {
          const r = await fetch("/api/krl?stops=" + encodeURIComponent(seq), {
            cache: "no-store", signal: request.signal,
          });
          if (!r.ok) throw new Error("Departures unavailable");
          return r.json();
        }));
        if (request.signal.aborted) return;
        delta = boards[0].checked - Date.now();
        setClock(boards[0].checked);
        setState({ key, boards, delta });
      } catch {
        if (!request.signal.aborted) setState({ key, error: true });
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    const tick = window.setInterval(() => setClock(Date.now() + delta), 10000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller?.abort();
      clearInterval(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [key, retry]);

  const current = state.key === key ? state : {};
  let earliest = clock + Math.ceil((itinerary.startWalk?.meters ?? 0) / 75) * 60000;
  let board = 0;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-900 shadow-sm">
      <div className="flex items-center justify-between">
        <strong className="flex items-center gap-1.5 text-[#0E3C8C]"><Clock size={15} /> Keberangkatan KRL · WIB</strong>
        <button type="button" aria-label="Perbarui jadwal" className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1.5 text-[10px]"
          onClick={() => { setState({}); setRetry((v) => v + 1); }}>
          <RefreshCw size={12} />{current.boards ? wibTime(current.boards[0].checked) : "Cek lagi"}
        </button>
      </div>
      {itinerary.legs.map((leg, i) => {
        const previousArrival = earliest;
        if (i) earliest += (5 + Math.ceil((itinerary.transfers[i-1].walkMeters ?? 0) / 75)) * 60000;
        if (!leg.railStops) {
          earliest += leg.durationMinutes * 60000;
          return null;
        }
        const result = current.boards?.[board++];
        const stale = result && clock - result.checked > 90000;
        const blocked = !Number.isFinite(earliest);
        const list = !stale && result ? result.departures.filter((d) => d.times[0] >= earliest).slice(0, 3) : [];
        const running = !stale && result ? [...result.running, ...result.departures]
          .find(d => d.times[0] <= clock && d.times.at(-1)! > clock) : undefined;
        const selected = running ?? list[0];
        const watch = (departure: Departure) => preview({leg, station: 0, departure, clockOffset: current.delta});
        earliest = list[0]?.times.at(-1) ?? Infinity;
        return (
          <div key={i} className="mt-2 border-t border-slate-100 pt-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 border-l-4 pl-2" style={{borderColor:leg.color}}>
                <strong>{leg.fromStopName} → {leg.toStopName}</strong>
                <p className="text-[10px] text-slate-500">{leg.corridorCode}</p>
              </div>
              <button type="button" disabled={!selected} onClick={() => selected && watch(selected)}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-[#0E3C8C] px-2 py-2 text-[11px] font-bold text-white disabled:opacity-50">
                <Box size={13} /> {selected ? "Ikuti KA " + selected.train + " · 3D" : "Ikuti KRL · 3D"}
              </button>
            </div>
            {i > 0 && itinerary.legs[i-1].railStops && list.length > 0 && (
              <p className="mt-2 text-[11px] text-slate-600">
                Transit {Math.floor((list[0].times[0]-previousArrival)/60000)} menit jika naik pilihan pertama.
              </p>
            )}
            {list.length ? list.map((d) => {
              const at = d.times[0];
              const arrival = d.times.at(-1)!;
              const minutes = Math.ceil((at-clock)/60000);
              return (
                <button type="button" key={d.train + "-" + at} onClick={() => watch(d)}
                  aria-label={"Ikuti KA " + d.train + " pukul " + wibTime(at) + " dalam 3D"}
                  className="mt-2 flex w-full items-center justify-between gap-1 rounded-lg bg-slate-50 px-2 py-1.5 text-left hover:bg-blue-50">
                  <div>
                    <div className="tabular-nums font-bold">{wibTime(at)} → {wibTime(arrival)}{wibDay(at) !== wibDay(arrival) && " (+1)"}</div>
                    <div className="text-[10px] text-slate-600">KA {d.train} · {stations[d.destination]?.name}</div>
                  </div>
                  <div className="text-right text-[10px]">
                    <strong className="block text-[#0E3C8C]">{wibDay(at) !== wibDay(clock) ? "Tgl " + labelDate(at) : minutes ? minutes + " mnt lagi" : "Sekarang"}</strong>
                    {sources[d.source]}
                  </div>
                </button>
              );
            }) : (
              <p className="mt-2 text-[11px] text-amber-900" role="status">
                {current.error || stale ? "Jadwal belum bisa diperbarui. Cek C-Access."
                  : !result ? "Memeriksa jadwal…" : blocked ? "Waktu sambungan belum bisa dihitung."
                  : wibDay(clock) > result.validUntil ? "Kalender jadwal habis. Cek jadwal terbaru di C-Access."
                  : "Tidak ada keberangkatan terkonfirmasi untuk urutan ini. Cek C-Access."}
              </p>
            )}
            {!stale && result?.timetable && (
              <p className="mt-2 text-[10px] text-slate-600">
                <a className="underline" href="https://data.commute.shiorilabs.id/docs" target="_blank" rel="noreferrer">Commute</a>
                {" · "}<a className="underline" href="/krl-sources.txt" target="_blank" rel="noreferrer">ODbL</a>
                {result.timetable.source === "snapshot"
                  ? " · Cadangan " + labelDate(result.timetable.fetched)
                  : " · Diambil " + wibTime(result.timetable.fetched) + " WIB"}
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-[#0E3C8C]">
              <button type="button" onClick={() => preview({ leg, station: leg.stopCount })}>
                Lihat {leg.toStopName} dalam 3D
              </button>
              <a href={transitLink(leg.railStops[0].id, leg.railStops.at(-1)!.id)}
                target="_blank" rel="noreferrer" className="py-1 underline">
                Cek di Google Maps
              </a>
            </div>
          </div>
        );
      })}
      <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
        Ketuk jam keberangkatan untuk mengikuti KA itu dalam 3D. Posisi dan lama berhenti
        merupakan estimasi. Papan diperiksa tiap 30 detik. Hitung mundur mengikuti jadwal kecuali ada
        label “Prediksi langsung”. Cek C-Access untuk gangguan dan keterlambatan.
      </p>
    </section>
  );
}
