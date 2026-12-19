/**
 * Live Bus Telemetry, Crowdsourced GPS ("Saya di Armada Ini"),
 * Demo GPS / Stuck Simulator & Geofencing Alarm (<450m) Sheet.
 */

import { store, escapeHtml } from "../store.js";
import { isBusStuck } from "../engines/liveGpsEngine.js";

export function renderBusLiveSheet(container, actions) {
  const state = store.getState();
  const t = state.selectedBusTelemetry;
  if (!t) {
    container.innerHTML = `
      <div class="p-6 text-center text-xs text-zinc-500">
        Memuat telemetri armada TransJakarta...
      </div>
    `;
    return;
  }

  const isRiding = state.ridingBusId === t.busId;
  const stuck = isBusStuck(t.speedKmh);

  container.innerHTML = `
    <div class="space-y-3 pb-2">
      <!-- Header -->
      <div class="rounded-2xl bg-zinc-950 text-white p-3.5 space-y-2">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-white text-zinc-950 font-mono text-xs font-extrabold flex items-center justify-center shrink-0">
              K${escapeHtml(t.corridorCode)}
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="text-xs font-extrabold">Transjakarta</span>
                <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white/15 border border-white/20">
                  ${escapeHtml(t.busCode)}
                </span>
              </div>
              <div class="text-[11px] text-zinc-300 truncate mt-0.5">
                ${escapeHtml(t.originLabel)} · → ${escapeHtml(t.destLabel)}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-action="exit-bus"
            class="text-[10px] font-mono text-zinc-400 hover:text-white px-2 py-1 rounded-lg bg-white/10"
          >
            Tutup
          </button>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2 border-t border-white/15 text-[10px] font-mono">
          ${
            t.isLiveGps
              ? `<span class="inline-flex items-center gap-1.5 font-bold text-white">
                   <span class="relative flex h-2 w-2">
                     <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80"></span>
                     <span class="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
                   </span>
                   LIVE GPS · ${t.liveGpsPassengers || 1} Penumpang
                 </span>`
              : `<span class="text-zinc-300">● Estimasi Jadwal</span>`
          }
          <span class="px-2 py-0.5 rounded-full ${
            t.delayMin > 0
              ? "bg-white text-zinc-950 font-bold"
              : "bg-white/12 text-zinc-200"
          }">
            ${t.delayMin > 0 ? `+${t.delayMin} mnt telat` : "Sesuai jadwal"}
          </span>
        </div>
      </div>

      <!-- 3-Column Live Telemetry Block -->
      <div class="rounded-2xl bg-white/95 border border-zinc-200 p-3 grid grid-cols-3 gap-2 items-center text-center">
        <div class="text-left min-w-0">
          <div class="font-mono text-[9px] text-zinc-400">SEBELUMNYA</div>
          <div class="text-[11px] font-bold text-zinc-900 truncate mt-0.5">${escapeHtml(t.prevStop.name)}</div>
          <div class="font-mono text-[10px] text-zinc-500">${escapeHtml(t.prevTime)}</div>
        </div>

        <div class="space-y-1">
          <div class="font-mono text-xl font-extrabold text-zinc-950 leading-none">
            ${t.speedKmh} <span class="text-[10px] font-semibold text-zinc-500">km/j</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-zinc-200 overflow-hidden">
            <div class="h-full bg-zinc-950 transition-all duration-300" style="width:${Math.round(t.segmentProgress * 100)}%"></div>
          </div>
          <div class="text-[9px] font-semibold text-zinc-700">${escapeHtml(t.motionStatus)}</div>
          <div class="font-mono text-[9px] text-zinc-400">${escapeHtml(t.remainingKm)} km</div>
        </div>

        <div class="text-right min-w-0">
          <div class="font-mono text-[9px] text-zinc-400">BERIKUTNYA</div>
          <div class="text-[11px] font-bold text-zinc-900 truncate mt-0.5">${escapeHtml(t.nextStop.name)}</div>
          <div class="font-mono text-[10px] text-zinc-900 font-bold">${escapeHtml(t.nextTime)} (${t.etaNextMin}m)</div>
        </div>
      </div>

      <!-- Stuck Bus Detection 1-Click Escalation Banner -->
      ${
        stuck
          ? `<div class="rounded-2xl bg-zinc-950 text-white p-3 flex items-center justify-between gap-2">
               <div class="text-[11px] leading-snug">
                 <strong>Armada terdeteksi tertahan (&lt; 5 km/jam).</strong> Kirim ke Linimasa Hype?
               </div>
               <button
                 type="button"
                 data-action="report-stuck"
                 class="px-3 py-1.5 rounded-xl bg-white text-zinc-950 text-[10px] font-extrabold whitespace-nowrap shrink-0"
               >
                 Lapor Sekarang
               </button>
             </div>`
          : ""
      }

      <!-- Crowdsourced GPS ("Saya di Armada Ini") + Demo Sim Controls -->
      <div class="rounded-2xl bg-white/95 border border-zinc-200 p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div>
            <div class="text-xs font-extrabold text-zinc-950">Saya di Armada Ini</div>
            <div class="text-[10px] text-zinc-500">Bagikan GPS anonim untuk pembaruan lokasi LIVE</div>
          </div>
          <button
            type="button"
            data-action="toggle-riding"
            class="px-3 py-1.5 rounded-xl font-mono text-[10px] font-bold transition ${
              isRiding
                ? "bg-zinc-950 text-white"
                : "bg-zinc-100 hover:bg-zinc-200 text-zinc-900 border border-zinc-300"
            }"
          >
            ${isRiding ? "AKTIF · GPS" : "Mulai Berbagi"}
          </button>
        </div>

        <div class="grid grid-cols-2 gap-1.5 pt-1 border-t border-zinc-100">
          <button
            type="button"
            data-action="toggle-demo-gps"
            class="px-2.5 py-1.5 rounded-xl text-[10px] font-bold border transition ${
              isRiding && state.demoGpsActive
                ? "bg-zinc-950 text-white border-zinc-950"
                : "bg-zinc-50 hover:bg-zinc-100 text-zinc-800 border-zinc-200"
            }"
          >
            ${isRiding && state.demoGpsActive ? "● Mode Demo GPS ON" : "Mode Demo GPS"}
          </button>
          <button
            type="button"
            data-action="toggle-demo-stuck"
            class="px-2.5 py-1.5 rounded-xl text-[10px] font-bold border transition ${
              isRiding && state.demoStuckActive
                ? "bg-zinc-950 text-white border-zinc-950"
                : "bg-zinc-50 hover:bg-zinc-100 text-zinc-800 border-zinc-200"
            }"
          >
            ${isRiding && state.demoStuckActive ? "● Simulasi Tertahan ON" : "Simulasi Tertahan"}
          </button>
        </div>
      </div>

      <!-- Vertical Stop Timeline with Geofencing Alarm (<450m) -->
      <div class="rounded-2xl bg-white/95 border border-zinc-200 p-3 space-y-2">
        <div class="flex items-center justify-between text-[10px] font-mono text-zinc-500">
          <span>ALARM TURUN GEOFENCING (&lt;450M)</span>
          <span>${state.geofenceStopId ? "ALARM AKTIF" : "KETUK HALTE"}</span>
        </div>
        <div class="space-y-1.5 max-h-44 overflow-y-auto pr-1">
          ${t.stops
            .map((st) => {
              const alarmOn = state.geofenceStopId === st.id;
              const isNext = st.id === t.nextStop.id;
              return `
                <button
                  type="button"
                  data-geofence-stop="${escapeHtml(st.id)}"
                  class="w-full rounded-xl px-2.5 py-2 text-left flex items-center justify-between gap-2 border transition ${
                    alarmOn
                      ? "bg-zinc-950 text-white border-zinc-950"
                      : isNext
                        ? "bg-zinc-100 text-zinc-950 border-zinc-300"
                        : "bg-white hover:bg-zinc-50 text-zinc-700 border-zinc-200"
                  }"
                >
                  <span class="text-xs font-bold truncate">${escapeHtml(st.name)}</span>
                  <span class="font-mono text-[9px] shrink-0">
                    ${alarmOn ? "🔔 ALARM ON" : isNext ? "BERIKUTNYA" : "Pasang Alarm"}
                  </span>
                </button>
              `;
            })
            .join("")}
        </div>
      </div>

      <!-- Quick Report Shortcut -->
      <button
        type="button"
        data-action="quick-report-bus"
        class="w-full rounded-2xl bg-zinc-100 hover:bg-zinc-200 border border-zinc-300 px-3.5 py-2.5 text-left text-[11px] font-bold text-zinc-900 transition"
      >
        Ada kendala AC/padat/mogok di <span class="font-mono">${escapeHtml(t.busCode)}</span>? Tulis kabar lapangan →
      </button>

      <!-- Sticky-Style Footer -->
      <div class="rounded-2xl bg-white/95 border border-zinc-200 px-3 py-2 flex items-center justify-between gap-2 text-[10px] font-mono">
        <span class="text-zinc-500">Berangkat <strong class="text-zinc-900">${escapeHtml(t.departTime)}</strong></span>
        <button
          type="button"
          data-action="recenter-bus"
          class="px-2.5 py-1 rounded-full bg-zinc-950 text-white font-bold"
        >
          ⌖ Posisi terkini
        </button>
        <span class="text-zinc-500">Tiba <strong class="text-zinc-900">${escapeHtml(t.arriveTime)}</strong></span>
      </div>
    </div>
  `;

  container.querySelector('[data-action="exit-bus"]')?.addEventListener("click", () => {
    store.setState({ selectedBusId: null, selectedBusTelemetry: null });
  });

  container.querySelector('[data-action="toggle-riding"]')?.addEventListener("click", () => {
    actions.toggleRidingRealGps(t.busId);
  });

  container.querySelector('[data-action="toggle-demo-gps"]')?.addEventListener("click", () => {
    const cur = store.getState();
    const enable = !(cur.ridingBusId === t.busId && cur.demoGpsActive);
    store.setState({
      ridingBusId: enable ? t.busId : null,
      demoGpsActive: enable,
      demoStuckActive: false,
    });
  });

  container.querySelector('[data-action="toggle-demo-stuck"]')?.addEventListener("click", () => {
    const cur = store.getState();
    const enable = !(cur.ridingBusId === t.busId && cur.demoStuckActive);
    store.setState({
      ridingBusId: enable ? t.busId : null,
      demoGpsActive: false,
      demoStuckActive: enable,
    });
  });

  container.querySelectorAll("[data-geofence-stop]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.geofenceStop;
      const cur = store.getState().geofenceStopId;
      store.setState({
        geofenceStopId: cur === id ? null : id,
        geofenceTriggered: false,
      });
      if (cur !== id) {
        const stopObj = t.stops.find((s) => s.id === id);
        actions.showToast(`Alarm turun dipasang untuk Halte ${stopObj?.name || ""} (<450m)`);
      }
    });
  });

  container.querySelector('[data-action="report-stuck"]')?.addEventListener("click", () => {
    actions.openReportModal({
      category: "incident",
      corridorCode: t.corridorCode,
      hubId: t.nextStop.hubId || "HUB_DUKUH_ATAS",
      busCode: t.busCode,
      title: `Armada ${t.busCode} tertahan di ruas ${t.prevStop.name} – ${t.nextStop.name}`,
      body: `Terdeteksi dari Live GPS kecepatan armada < 5 km/jam menuju ${t.nextStop.name}.`,
    });
  });

  container.querySelector('[data-action="quick-report-bus"]')?.addEventListener("click", () => {
    actions.openReportModal({
      category: "critique",
      corridorCode: t.corridorCode,
      hubId: t.nextStop.hubId || "HUB_DUKUH_ATAS",
      busCode: t.busCode,
      title: "",
      body: "",
    });
  });

  container.querySelector('[data-action="recenter-bus"]')?.addEventListener("click", () => {
    actions.recenterSelectedBus();
  });

  window.lucide?.createIcons?.();
}
