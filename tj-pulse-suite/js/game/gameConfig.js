/**
 * TJ WEAVE 3D — Configuration Constants, 5 Lanes, Difficulty Modes,
 * 4 Unlockable TransJakarta Die-Cast Liveries & 3 Jakarta Zones.
 */

export const LANES = [-2, -1, 0, 1, 2]; // -2 = Jalur Khusus Busway (leftmost)
export const LANE_WIDTH = 2.65;
export const ROAD_WIDTH = LANES.length * LANE_WIDTH; // 13.25 units
export const BUSWAY_LANE = -2;
export const FINISH_DISTANCE_M = 5000;
export const COMBO_WINDOW_SEC = 3.0;
export const BOOST_MIN_ACTIVATION = 25;

export const STORAGE_KEYS = {
  TOTAL_SCORE: "tj_weave_total_score_v1",
  BEST_SCORE: "tj_weave_best_score_v1",
  SELECTED_LIVERY: "tj_weave_selected_livery_v1",
};

export const GAME_MODES = {
  santai: {
    id: "santai",
    label: "Mode Santai",
    subtitle: "5 Nyawa · Near-Miss Longgar",
    lives: 5,
    baseSpeed: 32,
    maxSpeed: 56,
    boostSpeedAdd: 24,
    spawnInterval: 0.85,
    nearMissExtraMargin: 1.55,
  },
  sibuk: {
    id: "sibuk",
    label: "Jam Sibuk",
    subtitle: "3 Nyawa · Trafik Rapat · Skor Tinggi",
    lives: 3,
    baseSpeed: 40,
    maxSpeed: 68,
    boostSpeedAdd: 28,
    spawnInterval: 0.56,
    nearMissExtraMargin: 1.25,
  },
};

export const BUS_LIVERIES = [
  {
    id: "classic",
    name: "Biru-Putih Klasik",
    unlockScore: 0,
    bodyTop: 0xf8fafc,
    bodyBottom: 0x1d4ed8,
    stripe: 0xf59e0b,
    accentHex: "#1D4ED8",
  },
  {
    id: "pink",
    name: "Pink Bus Wanita",
    unlockScore: 15000,
    bodyTop: 0xfff1f2,
    bodyBottom: 0xec4899,
    stripe: 0xf472b6,
    accentHex: "#EC4899",
  },
  {
    id: "ev",
    name: "EV Putih Monokrom",
    unlockScore: 40000,
    bodyTop: 0xffffff,
    bodyBottom: 0x18181b,
    stripe: 0x38bdf8,
    accentHex: "#18181B",
  },
  {
    id: "retro",
    name: "Retro Oranye K1",
    unlockScore: 80000,
    bodyTop: 0xfef3c7,
    bodyBottom: 0xea580c,
    stripe: 0xdc2626,
    accentHex: "#EA580C",
  },
];

export const ZONES = [
  {
    id: "sudirman",
    name: "SUDIRMAN SIANG",
    startM: 0,
    endM: 1500,
    skyHex: 0x7dd3fc,
    fogHex: 0xbae6fd,
    fogDensity: 0.0085,
    sunIntensity: 1.45,
    sunColor: 0xfffbeb,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x475569,
    lampGlow: 0.0,
  },
  {
    id: "semanggi",
    name: "SEMANGGI SENJA",
    startM: 1500,
    endM: 3200,
    skyHex: 0xfb923c,
    fogHex: 0xfdba74,
    fogDensity: 0.0095,
    sunIntensity: 1.25,
    sunColor: 0xffedd5,
    hemiSky: 0xfed7aa,
    hemiGround: 0x3b2f4a,
    lampGlow: 0.45,
  },
  {
    id: "malam",
    name: "TOL LAYANG MALAM",
    startM: 3200,
    endM: 5000,
    skyHex: 0x0f172a,
    fogHex: 0x1e293b,
    fogDensity: 0.0105,
    sunIntensity: 0.65,
    sunColor: 0x93c5fd,
    hemiSky: 0x334155,
    hemiGround: 0x0f172a,
    lampGlow: 1.0,
  },
];

export function getZoneAtDistance(distanceM) {
  const d = distanceM % FINISH_DISTANCE_M;
  for (const z of ZONES) {
    if (d >= z.startM && d < z.endM) return z;
  }
  return ZONES[ZONES.length - 1];
}

export function loadProgress() {
  try {
    return {
      totalScore: Number(localStorage.getItem(STORAGE_KEYS.TOTAL_SCORE) || "0") || 0,
      bestScore: Number(localStorage.getItem(STORAGE_KEYS.BEST_SCORE) || "0") || 0,
      selectedLivery: localStorage.getItem(STORAGE_KEYS.SELECTED_LIVERY) || "classic",
    };
  } catch {
    return { totalScore: 0, bestScore: 0, selectedLivery: "classic" };
  }
}

export function saveRunProgress(runScore, selectedLivery) {
  const cur = loadProgress();
  const nextTotal = cur.totalScore + Math.floor(runScore);
  const nextBest = Math.max(cur.bestScore, Math.floor(runScore));
  try {
    localStorage.setItem(STORAGE_KEYS.TOTAL_SCORE, String(nextTotal));
    localStorage.setItem(STORAGE_KEYS.BEST_SCORE, String(nextBest));
    if (selectedLivery) {
      localStorage.setItem(STORAGE_KEYS.SELECTED_LIVERY, selectedLivery);
    }
  } catch {
    // ignore storage errors
  }
  return { totalScore: nextTotal, bestScore: nextBest };
}
