/**
 * TJ PULSE 3D + TJ WEAVE 3D — Main Entry Point & Dual-Mode Orchestrator
 * Seamlessly switches between Map Mode (MapLibre 3D) and Game Mode (Three.js TJ WEAVE 3D)
 * with GPU-saving pause()/resume() lifecycle and zero page reload.
 */

import { store, syncTabToUrl } from "./store.js";
import { SpatialMap3D } from "./map/spatialMap3D.js";
import { initBottomSheet } from "./ui/bottomSheet.js";
import { renderRouteDirectory } from "./ui/routeDirectory.js";
import {
  recomputeActiveItinerary,
  renderDetourPlanner,
} from "./ui/detourPlanner.js";
import { renderBusLiveSheet } from "./ui/busLiveSheet.js";
import {
  renderIncidentBanner,
  renderSocialFeed,
} from "./ui/socialFeed.js";
import { renderCreateThreadModal } from "./ui/createThreadModal.js";
import { TjWeaveGame } from "./game/tjWeaveGame.js";

let toastTimeoutId = null;

function showToast(message, durationMs = 3400) {
  const toastEl = document.getElementById("pulse-toast");
  const textEl = document.getElementById("pulse-toast-text");
  if (!toastEl || !textEl) return;
  textEl.textContent = message;
  toastEl.classList.remove("hidden");
  if (toastTimeoutId) window.clearTimeout(toastTimeoutId);
  toastTimeoutId = window.setTimeout(() => {
    toastEl.classList.add("hidden");
  }, durationMs);
}

// 1. Initialize Bottom-Sheet & MapLibre 3D Spatial Engine
initBottomSheet();

const spatialMap = new SpatialMap3D("map-container", {
  onGeofenceAlarm: (stopName, meters) => {
    showToast(
      `🔔 ALARM TURUN! Armada mendekati Halte ${stopName} (${meters}m) — Bersiap turun!`,
      5500
    );
  },
});

// 2. Initialize Three.js Mini-Game Controller (mounted lazily on first "Main" click)
const gameOverlayEl = document.getElementById("game-overlay");
const weaveGame = new TjWeaveGame({
  mountEl: document.getElementById("weave-canvas-mount"),
  hudRootEl: document.getElementById("weave-hud-root"),
  popupsEl: document.getElementById("weave-popups"),
  speedLinesEl: document.getElementById("weave-speed-lines"),
  onExitToMap: () => closeGameMode(),
});

function openGameMode() {
  store.setState({ appMode: "game" });
  spatialMap.pause();
  gameOverlayEl?.classList.remove("hidden");
  weaveGame.start();
}

function closeGameMode() {
  weaveGame.pause();
  gameOverlayEl?.classList.add("hidden");
  store.setState({ appMode: "pulse" });
  spatialMap.resume();
}

// 3. Shared UI Actions Object
const actions = {
  showToast,
  selectCorridor: (code) => spatialMap.selectCorridor(code),
  selectBus: (busId) => spatialMap.selectBus(busId),
  recenterSelectedBus: () => spatialMap.focusBusCurrentPosition(),
  focusHub: (hubId) => spatialMap.focusHub(hubId),
  openDetourPlanner: (originHub = "HUB_BLOK_M", destHub = "HUB_BALAI_KOTA") => {
    store.setState({
      activeTab: "routes",
      detourOpen: true,
      selectedBusId: null,
      selectedCorridorCode: null,
      detourOriginHub: originHub,
      detourDestHub: destHub,
      sheetSnap: window.innerWidth < 768 ? "half" : store.getState().sheetSnap,
    });
    recomputeActiveItinerary();
  },
  openReportModal: (prefill = {}) => {
    store.setState({
      modalOpen: true,
      modalPrefill: {
        category: prefill.category || "incident",
        corridorCode: prefill.corridorCode || store.getState().selectedCorridorCode || "1",
        hubId: prefill.hubId || "HUB_DUKUH_ATAS",
        busCode: prefill.busCode || "",
        title: prefill.title || "",
        body: prefill.body || "",
      },
    });
  },
  toggleRidingRealGps: (busId) => {
    const cur = store.getState();
    if (cur.ridingBusId === busId && !cur.demoGpsActive && !cur.demoStuckActive) {
      spatialMap.stopRealGpsWatch();
      store.setState({ ridingBusId: null });
      showToast("Berbagi lokasi GPS dihentikan.");
      return;
    }
    store.setState({
      ridingBusId: busId,
      demoGpsActive: false,
      demoStuckActive: false,
    });
    const ok = spatialMap.startRealGpsWatch();
    showToast(
      ok
        ? "GPS aktif! Lokasi disinkronkan ke jalur koridor (atau pakai Mode Demo GPS)."
        : "Browser tidak mendukung GPS — gunakan tombol Mode Demo GPS."
    );
  },
  createThread: ({ category, corridorCode, hubId, busCode, title, body }) => {
    const newThread = {
      id: `thr-${Date.now()}`,
      category,
      status: category === "incident" ? "active" : "open",
      corridorCode,
      hubId,
      busCode: busCode || "",
      author: "Sahabat TJ",
      handle: "@sahabattj",
      minutesAgo: 1,
      title,
      body,
      echoCount: 1,
      stillHappeningCount: category === "incident" ? 1 : 0,
      clearedCount: 0,
      upvotesCount: 1,
      followUpStatus: category === "incident" ? null : "Menunggu Respons",
      userEchoed: true,
      userUpvoted: true,
      userVote: category === "incident" ? "still" : null,
      comments: [],
    };
    store.setState((s) => ({
      threads: [newThread, ...s.threads],
    }));
    recomputeActiveItinerary();
    showToast("Kabar lapangan dipublikasikan ke Linimasa TJ Pulse!");
  },
};

// 4. Reactive Rendering Engine
const sheetBodyEl = document.getElementById("sheet-body");
const bannerSlotEl = document.getElementById("incident-banner-slot");
const modalEl = document.getElementById("create-thread-modal");
const tabRoutesBtn = document.getElementById("tab-btn-routes");
const tabFeedBtn = document.getElementById("tab-btn-feed");
const stickyHeaderEl = document.getElementById("sheet-sticky-header");

function syncTabButtons(activeTab) {
  if (!tabRoutesBtn || !tabFeedBtn) return;
  const routesActive = activeTab === "routes";
  tabRoutesBtn.className = `py-2 rounded-xl text-xs font-bold transition ${
    routesActive
      ? "bg-zinc-950 text-white shadow-sm"
      : "text-zinc-600 hover:text-zinc-950"
  }`;
  tabFeedBtn.className = `py-2 rounded-xl text-xs font-bold transition ${
    !routesActive
      ? "bg-zinc-950 text-white shadow-sm"
      : "text-zinc-600 hover:text-zinc-950"
  }`;
}

function renderActiveSheetView() {
  const s = store.getState();
  syncTabButtons(s.activeTab);
  renderIncidentBanner(bannerSlotEl, actions);

  // Hide search/tabs cleanly when viewing full BusLiveDetailSheet
  if (stickyHeaderEl) {
    stickyHeaderEl.classList.toggle("hidden", Boolean(s.selectedBusId));
  }

  if (s.selectedBusId) {
    renderBusLiveSheet(sheetBodyEl, actions);
    return;
  }

  if (s.activeTab === "feed") {
    renderSocialFeed(sheetBodyEl, actions);
    return;
  }

  if (s.detourOpen) {
    renderDetourPlanner(sheetBodyEl);
    return;
  }

  renderRouteDirectory(sheetBodyEl, actions);
}

// Subscribe UI updates to Store state changes
store.subscribe(
  [
    "activeTab",
    "searchQuery",
    "serviceFilter",
    "selectedCorridorCode",
    "selectedBusId",
    "selectedBusTelemetry",
    "ridingBusId",
    "demoGpsActive",
    "demoStuckActive",
    "geofenceStopId",
    "detourOpen",
    "detourOriginHub",
    "detourDestHub",
    "avoidIncidents",
    "threads",
    "feedSort",
    "feedCategory",
    "bannerExpanded",
  ],
  () => {
    renderActiveSheetView();
  }
);

store.subscribe(["modalOpen", "modalPrefill"], () => {
  renderCreateThreadModal(modalEl, actions);
});

store.subscribe(["is3D", "showAllBuses"], (s) => {
  const btn3d = document.getElementById("ctrl-toggle-3d");
  if (btn3d) {
    btn3d.textContent = s.is3D ? "3D" : "2D";
    btn3d.className = `w-9 h-9 rounded-xl font-mono text-[10px] font-bold flex items-center justify-center transition ${
      s.is3D ? "bg-zinc-950 text-white" : "hover:bg-zinc-200/70 text-zinc-900"
    }`;
  }
  const btnAll = document.getElementById("ctrl-all-buses");
  if (btnAll) {
    btnAll.className = `w-9 h-9 rounded-xl flex items-center justify-center transition ${
      s.showAllBuses
        ? "bg-zinc-950 text-white"
        : "hover:bg-zinc-200/70 text-zinc-900"
    }`;
  }
});

// 5. Wire Static DOM Controls
document.getElementById("btn-open-game")?.addEventListener("click", openGameMode);
document.getElementById("btn-open-report")?.addEventListener("click", () => {
  actions.openReportModal();
});

tabRoutesBtn?.addEventListener("click", () => {
  syncTabToUrl("routes");
  store.setState({ activeTab: "routes" });
});

tabFeedBtn?.addEventListener("click", () => {
  syncTabToUrl("feed");
  store.setState({ activeTab: "feed", detourOpen: false });
});

document.getElementById("global-search-input")?.addEventListener("input", (e) => {
  store.setState({ searchQuery: e.target.value });
});

document.getElementById("ctrl-zoom-in")?.addEventListener("click", () => spatialMap.zoomIn());
document.getElementById("ctrl-zoom-out")?.addEventListener("click", () => spatialMap.zoomOut());
document.getElementById("ctrl-toggle-3d")?.addEventListener("click", () => spatialMap.toggle3D());
document.getElementById("ctrl-all-buses")?.addEventListener("click", () => {
  const next = !store.getState().showAllBuses;
  store.setState({ showAllBuses: next });
  showToast(next ? "Menampilkan semua armada TJ aktif." : "Mode armada koridor terpilih.");
});
document.getElementById("ctrl-reset-north")?.addEventListener("click", () => spatialMap.resetCamera());
document.getElementById("zoom-lod-pill")?.addEventListener("click", () => spatialMap.zoomToBuses());
document.getElementById("bus-back-btn")?.addEventListener("click", () => {
  store.setState({ selectedBusId: null, selectedBusTelemetry: null });
});

// Initial render
renderActiveSheetView();
window.lucide?.createIcons?.();
