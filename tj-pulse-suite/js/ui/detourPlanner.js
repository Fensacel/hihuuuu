/**
 * Incident-Aware Intra-TJ Multi-Hop Transit Detour Planner UI
 * Reactively recomputes whenever active incidents change (e.g. voted "Sudah Lancar").
 */

import { store, escapeHtml } from "../store.js";
import { TJ_HUB_LIST } from "../data/mockTjData.js";
import { findBestTjRoute } from "../engines/tjTransitRouter.js";

export function recomputeActiveItinerary() {
  const s = store.getState();
  if (!s.detourOpen) {
    if (s.activeItinerary !== null) store.setState({ activeItinerary: null });
    return;
  }
  const itinerary = findBestTjRoute(
    s.corridors,
    s.threads,
    s.detourOriginHub,
    s.detourDestHub,
    s.avoidIncidents
  );
  store.setState({ activeItinerary: itinerary });
}

export function renderDetourPlanner(container) {
  const s = store.getState();
  const itinerary = findBestTjRoute(
    s.corridors,
    s.threads,
    s.detourOriginHub,
    s.detourDestHub,
    s.avoidIncidents
  );

  // Sync active itinerary to map if different
  if (JSON.stringify(itinerary?.legs?.map((l) => l.corridorCode)) !== JSON.stringify(s.activeItinerary?.legs?.map((l) => l.corridorCode)) || Boolean(itinerary) !== Boolean(s.activeItinerary)) {
    store.setState({ activeItinerary: itinerary });
  }

  const hubOptions = (selectedId) =>
    TJ_HUB_LIST.map(
      (h) =>
        `<option value="${escapeHtml(h.id)}" ${h.id === selectedId ? "selected" : ""}>${escapeHtml(h.name)}</option>`
    ).join("");

  container.innerHTML = `
    <div class="space-y-3">
      <!-- Header -->
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          data-action="close-detour"
          class="inline-flex items-center gap-1 text-xs font-bold text-zinc-700 hover:text-zinc-950"
        >
          <i data-lucide="chevron-left" class="w-4 h-4"></i>
          <span>Kembali ke Daftar Koridor</span>
        </button>
        <span class="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-950 text-white">
          INTRA-TJ ROUTER
        </span>
      </div>

      <!-- Origin / Destination Card -->
      <div class="rounded-2xl bg-white/95 border border-zinc-200 p-3 space-y-2.5">
        <div class="grid grid-cols-[1fr_auto] gap-2 items-center">
          <div class="space-y-2">
            <label class="block">
              <span class="font-mono text-[9px] text-zinc-500">HALTE ASAL (A)</span>
              <select
                id="detour-origin-select"
                class="mt-0.5 w-full rounded-xl bg-zinc-100 border border-zinc-200 px-2.5 py-2 text-xs font-bold text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                ${hubOptions(s.detourOriginHub)}
              </select>
            </label>
            <label class="block">
              <span class="font-mono text-[9px] text-zinc-500">HALTE TUJUAN (B)</span>
              <select
                id="detour-dest-select"
                class="mt-0.5 w-full rounded-xl bg-zinc-100 border border-zinc-200 px-2.5 py-2 text-xs font-bold text-zinc-950 focus:outline-none focus:border-zinc-950"
              >
                ${hubOptions(s.detourDestHub)}
              </select>
            </label>
          </div>
          <button
            type="button"
            id="detour-swap-btn"
            class="w-9 h-9 rounded-xl bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 flex items-center justify-center text-zinc-900"
            title="Tukar Asal & Tujuan"
          >
            <i data-lucide="arrow-up-down" class="w-4 h-4"></i>
          </button>
        </div>

        <!-- Avoid Incidents Toggle -->
        <label class="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200 cursor-pointer">
          <div>
            <div class="text-xs font-bold text-zinc-900">Hindari Titik Kendala (Aktif)</div>
            <div class="text-[10px] text-zinc-500">Otomatis cari rute memutar saat ada insiden di linimasa</div>
          </div>
          <input
            id="detour-avoid-toggle"
            type="checkbox"
            ${s.avoidIncidents ? "checked" : ""}
            class="w-4 h-4 accent-zinc-950"
          />
        </label>
      </div>

      <!-- Computed Route Result -->
      ${
        !itinerary
          ? `<div class="rounded-2xl bg-white/80 border border-zinc-200 p-4 text-center text-xs text-zinc-500">
               Pilih halte asal dan tujuan yang berbeda untuk menghitung rute TransJakarta.
             </div>`
          : `
            <div class="rounded-2xl bg-zinc-950 text-white p-3.5 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 flex-wrap">
                  ${itinerary.legs
                    .map(
                      (l, i) => `
                        <span class="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-white text-zinc-950">K${escapeHtml(l.corridorCode)}</span>
                        ${i < itinerary.legs.length - 1 ? `<span class="text-zinc-400 text-xs">→</span>` : ""}
                      `
                    )
                    .join("")}
                </div>
                <div class="text-right font-mono">
                  <div class="text-sm font-extrabold">±${itinerary.totalMinutes} mnt</div>
                  <div class="text-[9px] text-zinc-400">${itinerary.totalDistanceKm} km · ${itinerary.transfers.length}x transit</div>
                </div>
              </div>

              <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/12 border border-white/20 font-mono text-[10px] font-semibold">
                <i data-lucide="ticket" class="w-3 h-3"></i>
                <span>${escapeHtml(itinerary.fareLabel)}</span>
              </div>

              ${
                itinerary.avoidedIncidents.length > 0
                  ? `<div class="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-[11px] text-zinc-200 leading-snug">
                       <strong class="text-white">Rute Memutar Aktif:</strong> Menghindari kendala ${itinerary.avoidedIncidents
                         .map((i) => `Koridor ${escapeHtml(i.corridorCode)} (${escapeHtml(i.title)})`)
                         .join(", ")}.
                     </div>`
                  : `<div class="text-[11px] text-zinc-300">
                       Jalur normal lancar — tidak ada hambatan aktif di ruas ini.
                     </div>`
              }
            </div>

            <!-- Step-by-Step Boarding & Transfer Instructions -->
            <div class="rounded-2xl bg-white/95 border border-zinc-200 p-3 space-y-3">
              <div class="font-mono text-[10px] text-zinc-500">PANDUAN PERJALANAN TRANSJAKARTA</div>
              ${itinerary.legs
                .map(
                  (leg, idx) => `
                  <div class="space-y-1.5 ${idx > 0 ? "pt-2.5 border-t border-dashed border-zinc-300" : ""}">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-2">
                        <span class="font-mono text-[10px] font-extrabold px-2 py-0.5 rounded bg-zinc-950 text-white">
                          LEG ${idx + 1} · K${escapeHtml(leg.corridorCode)}
                        </span>
                        <span class="text-xs font-bold text-zinc-900">arah ${escapeHtml(leg.directionLabel)}</span>
                      </div>
                      <span class="font-mono text-[10px] text-zinc-500">±${Math.round(leg.durationMinutes)} mnt</span>
                    </div>
                    <div class="text-[11px] text-zinc-600 pl-1">
                      Naik di <strong>${escapeHtml(leg.fromName)}</strong> → Turun di <strong>${escapeHtml(leg.toName)}</strong>
                      <span class="font-mono text-[10px] text-zinc-400">(${leg.stops.length} halte)</span>
                    </div>
                    ${
                      itinerary.transfers[idx]
                        ? `<div class="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-100 border border-zinc-300 font-mono text-[10px] font-bold text-zinc-900">
                             <i data-lucide="repeat" class="w-3 h-3"></i>
                             <span>TRANSIT DI ${escapeHtml(itinerary.transfers[idx].stopName.toUpperCase())} → PINDAH K${escapeHtml(itinerary.transfers[idx].toCorridor)}</span>
                           </div>`
                        : ""
                    }
                  </div>
                `
                )
                .join("")}
            </div>
          `
      }
    </div>
  `;

  container.querySelector('[data-action="close-detour"]')?.addEventListener("click", () => {
    store.setState({ detourOpen: false, activeItinerary: null });
  });

  container.querySelector("#detour-origin-select")?.addEventListener("change", (e) => {
    store.setState({ detourOriginHub: e.target.value });
    recomputeActiveItinerary();
  });

  container.querySelector("#detour-dest-select")?.addEventListener("change", (e) => {
    store.setState({ detourDestHub: e.target.value });
    recomputeActiveItinerary();
  });

  container.querySelector("#detour-swap-btn")?.addEventListener("click", () => {
    const cur = store.getState();
    store.setState({
      detourOriginHub: cur.detourDestHub,
      detourDestHub: cur.detourOriginHub,
    });
    recomputeActiveItinerary();
  });

  container.querySelector("#detour-avoid-toggle")?.addEventListener("change", (e) => {
    store.setState({ avoidIncidents: e.target.checked });
    recomputeActiveItinerary();
  });

  window.lucide?.createIcons?.();
}
