/**
 * Lightweight Reactive Pub/Sub State Store + HTML Escaping & URL Tab Sync
 */

import { INITIAL_THREADS, TJ_CORRIDORS } from "./data/mockTjData.js";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function readInitialTab() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("tab") === "feed" ? "feed" : "routes";
  } catch {
    return "routes";
  }
}

export function syncTabToUrl(tab) {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.toString());
  } catch {
    // ignore file:// or restricted history errors
  }
}

const initialState = {
  // App mode: "pulse" | "game"
  appMode: "pulse",

  // Navigation & Sheet State
  activeTab: readInitialTab(), // "routes" | "feed"
  sheetSnap: "half", // "peek" | "half" | "full"
  searchQuery: "",
  serviceFilter: "Semua", // "Semua" | "BRT Utama" | "Transjabodetabek" | "Non-BRT" | "AMARI 24J"

  // Corridor & Map Selection
  corridors: TJ_CORRIDORS.map((c) => ({ ...c })),
  selectedCorridorCode: null,
  showAllBuses: false,
  is3D: true,
  mapZoom: 13.8,

  // Active Bus Tracking & Live GPS Telemetry
  selectedBusId: null,
  selectedBusTelemetry: null,
  autoFollowBus: true,
  ridingBusId: null, // "Saya di Armada Ini"
  demoGpsActive: false,
  demoStuckActive: false,
  geofenceStopId: null,
  geofenceTriggered: false,

  // Incident-Aware Multi-Hop Detour Planner
  detourOpen: false,
  detourOriginHub: "HUB_BLOK_M",
  detourDestHub: "HUB_BALAI_KOTA",
  avoidIncidents: true,
  activeItinerary: null,

  // Threads Social Feed & Hype Engine
  threads: INITIAL_THREADS.map((t) => ({
    ...t,
    comments: t.comments.map((cm) => ({ ...cm })),
  })),
  feedSort: "hype", // "hype" | "latest"
  feedCategory: "all", // "all" | "incident" | "critique" | "suggestion" | "appreciation"
  bannerExpanded: false,

  // Create Thread Modal Prefill
  modalOpen: false,
  modalPrefill: {
    category: "incident",
    corridorCode: "1",
    hubId: "HUB_DUKUH_ATAS",
    busCode: "",
    title: "",
    body: "",
  },
};

class Store {
  constructor(seed) {
    this.state = seed;
    this.listeners = [];
  }

  getState() {
    return this.state;
  }

  setState(patch) {
    const nextPatch = typeof patch === "function" ? patch(this.state) : patch;
    if (!nextPatch || typeof nextPatch !== "object") return;
    const changedKeys = [];
    for (const key of Object.keys(nextPatch)) {
      if (this.state[key] !== nextPatch[key]) {
        this.state[key] = nextPatch[key];
        changedKeys.push(key);
      }
    }
    if (changedKeys.length === 0) return;

    for (const sub of this.listeners) {
      if (
        !sub.keys ||
        sub.keys.length === 0 ||
        sub.keys.some((k) => changedKeys.includes(k))
      ) {
        sub.fn(this.state, changedKeys);
      }
    }
  }

  subscribe(keys, fn) {
    const entry = { keys, fn };
    this.listeners.push(entry);
    return () => {
      const idx = this.listeners.indexOf(entry);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }
}

export const store = new Store(initialState);
