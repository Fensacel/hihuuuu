/**
 * Tab "Info & Rute TJ":
 * 100% Pure Monochrome Liquid Glass Route Directory, Bento Summary,
 * Service Filter Strip & Interactive Corridor Detail View.
 */

import { store, escapeHtml } from "../store.js";
import {
  getActiveIncidents,
  getCorridorOperationalStatus,
} from "../engines/hypeEngine.js";

const SERVICE_FILTERS = [
  "Semua",
  "BRT Utama",
  "Transjabodetabek",
  "Non-BRT",
  "AMARI 24J",
];

function renderStatusBadge(status) {
  if (status === "Ada Kendala") {
    return `
      <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-950 text-white text-[10px] font-bold">
        <span class="relative flex h-1.5 w-1.5">
          <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80"></span>
          <span class="relative inline-flex rounded-full h-1.5 w-1.5 bg-white"></span>
        </span>
        Ada Kendala
      </span>
    `;
  }
  if (status === "Padat") {
    return `
      <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-zinc-200 text-zinc-900 border border-zinc-400 text-[10px] font-bold">
        <span class="w-2 h-2 rounded-full border-2 border-zinc-800 inline-block"></span>
        Padat
      </span>
    `;
  }
  return `
    <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white text-zinc-800 border border-zinc-300 text-[10px] font-bold">
      <span class="w-1.5 h-1.5 rounded-full bg-zinc-600 inline-block"></span>
      Lancar
    </span>
  `;
}

export function renderRouteDirectory(container, actions) {
  const state = store.getState();
  const { corridors, threads, selectedCorridorCode, searchQuery, serviceFilter } = state;

  // If a corridor is selected, show CorridorDetailView
  if (selectedCorridorCode) {
    const cor = corridors.find((c) => c.code === selectedCorridorCode);
    if (cor) {
      renderCorridorDetail(container, cor, corridors, threads, actions);
      return;
    }
  }

  const activeIncidents = getActiveIncidents(threads);
  const q = searchQuery.trim().toLowerCase();

  const filtered = corridors.filter((c) => {
    const matchService =
      serviceFilter === "Semua" || c.serviceType === serviceFilter;
    const matchQuery =
      !q ||
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.via.toLowerCase().includes(q) ||
      c.stops.some((s) => s.name.toLowerCase().includes(q));
    return matchService && matchQuery;
  });

  container.innerHTML = `
    <div class="space-y-3">
      <!-- Area Focus Sub-header -->
      <div class="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
        <span>Area Fokus: Poros Pusat–Selatan &amp; Penyangga Jakarta (100% TJ)</span>
      </div>

      <!-- 3-Column Monochrome Bento Summary -->
      <div class="grid grid-cols-3 gap-2">
        <div class="rounded-2xl bg-white/80 border border-zinc-200 p-2.5 text-left">
          <div class="font-mono text-base font-extrabold text-zinc-950">${corridors.length} Koridor</div>
          <div class="text-[10px] text-zinc-500 mt-0.5">Terhubung BRT</div>
        </div>

        <button
          type="button"
          data-action="open-incidents"
          class="rounded-2xl bg-zinc-950 text-white p-2.5 text-left hover:bg-zinc-900 active:scale-[0.98] transition"
        >
          <div class="flex items-center justify-between">
            <span class="font-mono text-base font-extrabold">${activeIncidents.length}</span>
            <span class="relative flex h-2 w-2">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
            </span>
          </div>
          <div class="text-[10px] text-zinc-300 mt-0.5">Kendala Aktif</div>
        </button>

        <button
          type="button"
          data-action="open-detour"
          class="rounded-2xl bg-white/90 border border-zinc-900/20 hover:border-zinc-950 p-2.5 text-left active:scale-[0.98] transition"
        >
          <div class="flex items-center justify-between">
            <span class="font-mono text-xs font-extrabold text-zinc-950">DETOUR</span>
            <i data-lucide="git-branch" class="w-3.5 h-3.5 text-zinc-800"></i>
          </div>
          <div class="text-[10px] text-zinc-600 mt-1">Rute Transit</div>
        </button>
      </div>

      <!-- Horizontal Service Type Filter Strip -->
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        ${SERVICE_FILTERS.map((sf) => {
          const active = sf === serviceFilter;
          return `
            <button
              type="button"
              data-service-filter="${escapeHtml(sf)}"
              class="px-3 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition ${
                active
                  ? "bg-zinc-950 text-white"
                  : "bg-white/80 text-zinc-700 border border-zinc-200 hover:border-zinc-400"
              }"
            >
              ${escapeHtml(sf)}
            </button>
          `;
        }).join("")}
      </div>

      <!-- Corridor Cards List -->
      <div class="space-y-2">
        ${
          filtered.length === 0
            ? `<div class="rounded-2xl bg-white/70 border border-zinc-200 p-5 text-center text-xs text-zinc-500">
                 Tidak ada koridor TransJakarta yang cocok dengan filter saat ini.
               </div>`
            : filtered
                .map((cor) => {
                  const opStatus = getCorridorOperationalStatus(cor, threads);
                  return `
                    <button
                      type="button"
                      data-select-corridor="${escapeHtml(cor.code)}"
                      class="w-full text-left rounded-2xl bg-white/90 hover:bg-white border border-zinc-200 hover:border-zinc-900 p-3 transition flex items-center justify-between gap-3 active:scale-[0.99]"
                    >
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-xl bg-zinc-950 text-white font-mono text-sm font-extrabold flex items-center justify-center shrink-0">
                          ${escapeHtml(cor.code)}
                        </div>
                        <div class="min-w-0">
                          <div class="text-xs font-extrabold text-zinc-950 truncate">${escapeHtml(cor.name)}</div>
                          <div class="text-[11px] text-zinc-500 truncate">${escapeHtml(cor.via)}</div>
                          <div class="font-mono text-[10px] text-zinc-400 mt-0.5">
                            ${escapeHtml(cor.serviceType)} · Headway ${cor.headwayMin} mnt · ${cor.busFleet.length} armada
                          </div>
                        </div>
                      </div>
                      <div class="flex flex-col items-end gap-1.5 shrink-0">
                        ${renderStatusBadge(opStatus)}
                        <span class="font-mono text-[9px] text-zinc-400">Lihat Peta →</span>
                      </div>
                    </button>
                  `;
                })
                .join("")
        }
      </div>
    </div>
  `;

  container.querySelector('[data-action="open-incidents"]')?.addEventListener("click", () => {
    store.setState({ activeTab: "feed", feedCategory: "incident", detourOpen: false });
  });

  container.querySelector('[data-action="open-detour"]')?.addEventListener("click", () => {
    actions.openDetourPlanner("HUB_BLOK_M", "HUB_BALAI_KOTA");
  });

  container.querySelectorAll("[data-service-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.setState({ serviceFilter: btn.dataset.serviceFilter });
    });
  });

  container.querySelectorAll("[data-select-corridor]").forEach((btn) => {
    btn.addEventListener("click", () => {
      actions.selectCorridor(btn.dataset.selectCorridor);
    });
  });

  window.lucide?.createIcons?.();
}

function renderCorridorDetail(container, cor, allCorridors, threads, actions) {
  const opStatus = getCorridorOperationalStatus(cor, threads);
  const corridorIncidents = getActiveIncidents(threads).filter(
    (t) => t.corridorCode === cor.code
  );

  // Build map hubId -> connected TJ corridor codes
  const hubConnections = new Map();
  for (const c of allCorridors) {
    for (const s of c.stops) {
      if (!s.hubId) continue;
      if (!hubConnections.has(s.hubId)) hubConnections.set(s.hubId, []);
      if (!hubConnections.get(s.hubId).includes(c.code)) {
        hubConnections.get(s.hubId).push(c.code);
      }
    }
  }

  container.innerHTML = `
    <div class="space-y-3">
      <!-- Top Corridor Header + Close Button -->
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          data-action="close-corridor"
          class="inline-flex items-center gap-1 text-xs font-bold text-zinc-700 hover:text-zinc-950"
        >
          <i data-lucide="chevron-left" class="w-4 h-4"></i>
          <span>Tutup Rute</span>
        </button>
        ${renderStatusBadge(opStatus)}
      </div>

      <div class="rounded-2xl bg-zinc-950 text-white p-3.5 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-white text-zinc-950 font-mono text-sm font-extrabold flex items-center justify-center shrink-0">
              ${escapeHtml(cor.code)}
            </span>
            <div class="min-w-0">
              <div class="text-xs font-extrabold truncate">${escapeHtml(cor.name)}</div>
              <div class="text-[11px] text-zinc-300 truncate">${escapeHtml(cor.via)}</div>
            </div>
          </div>
        </div>
        <div class="flex items-center justify-between text-[10px] font-mono text-zinc-400 pt-1.5 border-t border-white/15">
          <span>${cor.stops.length} Halte · Headway ${cor.headwayMin} mnt</span>
          <span>Ketuk bus di peta untuk live</span>
        </div>
      </div>

      ${
        corridorIncidents.length > 0
          ? `<div class="rounded-2xl bg-zinc-100 border border-zinc-900/30 p-3 flex items-center justify-between gap-2">
               <div class="text-[11px] text-zinc-900 leading-snug">
                 <strong>Kendala aktif</strong> di koridor ini. Cek jalur alternatif antar-koridor TJ.
               </div>
               <button
                 type="button"
                 data-action="corridor-detour"
                 class="px-3 py-1.5 rounded-xl bg-zinc-950 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
               >
                 Cari Rute Memutar
               </button>
             </div>`
          : ""
      }

      <!-- Vertical Stop Timeline with Connected TJ Corridor Badges -->
      <div class="rounded-2xl bg-white/90 border border-zinc-200 p-3 space-y-2.5">
        <div class="flex items-center justify-between text-[10px] font-mono text-zinc-500">
          <span>URUTAN HALTE &amp; INTEGRASI TJ</span>
          <span>PP 2 ARAH</span>
        </div>
        <div class="space-y-2">
          ${cor.stops
            .map((stop, idx) => {
              const others = stop.hubId
                ? (hubConnections.get(stop.hubId) || []).filter((code) => code !== cor.code)
                : [];
              const isEndpoint = idx === 0 || idx === cor.stops.length - 1;
              return `
                <div class="flex items-start gap-2.5">
                  <div class="flex flex-col items-center pt-1">
                    <span class="w-2.5 h-2.5 rounded-full ${
                      isEndpoint
                        ? "bg-zinc-950"
                        : others.length > 0
                          ? "bg-white border-2 border-zinc-950"
                          : "bg-zinc-300"
                    }"></span>
                    ${
                      idx < cor.stops.length - 1
                        ? `<span class="w-0.5 h-5 bg-zinc-200 mt-0.5"></span>`
                        : ""
                    }
                  </div>
                  <div class="flex-1 min-w-0 pb-1">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-bold text-zinc-900 truncate">${escapeHtml(stop.name)}</span>
                      ${
                        stop.hubId
                          ? `<span class="font-mono text-[9px] text-zinc-400">HUB BRT</span>`
                          : ""
                      }
                    </div>
                    ${
                      others.length > 0
                        ? `<div class="flex items-center gap-1 flex-wrap mt-1">
                             <span class="text-[9px] text-zinc-500">Transit TJ:</span>
                             ${others
                               .map(
                                 (code) =>
                                   `<button type="button" data-jump-corridor="${escapeHtml(code)}" class="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-200 hover:bg-zinc-950 hover:text-white text-zinc-900 transition">K${escapeHtml(code)}</button>`
                               )
                               .join("")}
                           </div>`
                        : ""
                    }
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>

      <!-- Quick Track Active Fleet Buttons -->
      <div class="space-y-1.5">
        <div class="text-[10px] font-mono text-zinc-500">ARMADA AKTIF DI KORIDOR ${escapeHtml(cor.code)}</div>
        <div class="grid grid-cols-2 gap-1.5">
          ${cor.busFleet
            .map(
              (busCode) => `
              <button
                type="button"
                data-track-bus="${escapeHtml(cor.code)}-${escapeHtml(busCode)}"
                class="rounded-xl bg-white border border-zinc-200 hover:border-zinc-950 px-2.5 py-2 text-left flex items-center justify-between transition"
              >
                <span class="font-mono text-[11px] font-bold text-zinc-950">${escapeHtml(busCode)}</span>
                <span class="text-[9px] font-mono text-zinc-500">Lacak →</span>
              </button>
            `
            )
            .join("")}
        </div>
      </div>
    </div>
  `;

  container.querySelector('[data-action="close-corridor"]')?.addEventListener("click", () => {
    store.setState({ selectedCorridorCode: null, selectedBusId: null });
  });

  container.querySelector('[data-action="corridor-detour"]')?.addEventListener("click", () => {
    actions.openDetourPlanner("HUB_BLOK_M", "HUB_BALAI_KOTA");
  });

  container.querySelectorAll("[data-jump-corridor]").forEach((btn) => {
    btn.addEventListener("click", () => {
      actions.selectCorridor(btn.dataset.jumpCorridor);
    });
  });

  container.querySelectorAll("[data-track-bus]").forEach((btn) => {
    btn.addEventListener("click", () => {
      actions.selectBus(btn.dataset.trackBus);
    });
  });

  window.lucide?.createIcons?.();
}
