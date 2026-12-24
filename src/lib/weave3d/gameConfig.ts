/**
 * TJ WEAVE 3D — Career Config (5 Jakarta Routes x 10 Difficulty Levels + Endless + 6 Fleets)
 */

export const LANE_WIDTH = 2.6;
export const LANES = [-2, -1, 0, 1, 2] as const;
export const ROAD_WIDTH = LANES.length * LANE_WIDTH;
export const BUSWAY_LANE = 2;
export function hasBusway(map: MapThemeId) {
  return map !== "becakayu_rain" && map !== "skyway";
}
export const BOOST_MIN_ACTIVATION = 25;
export const COMBO_WINDOW_SEC = 3.2;
export const MAX_LEVEL_PER_MAP = 10;

export type WeaveModeId = "santai" | "sibuk";

export interface WeaveModeConfig {
  id: WeaveModeId;
  label: string;
  subtitle: string;
  livesBonus: number;
  speedMult: number;
  spawnMult: number;
  nearMissMargin: number;
  coinMult: number;
}

export const GAME_MODES: Record<WeaveModeId, WeaveModeConfig> = {
  santai: {
    id: "santai",
    label: "Santai",
    subtitle: "+1 Nyawa · Trafik normal",
    livesBonus: 1,
    speedMult: 0.94,
    spawnMult: 1.12,
    nearMissMargin: 1.05,
    coinMult: 1.0,
  },
  sibuk: {
    id: "sibuk",
    label: "Jam Sibuk",
    subtitle: "Trafik padat · +30% Koin",
    livesBonus: 0,
    speedMult: 1.1,
    spawnMult: 0.8,
    nearMissMargin: 0.85,
    coinMult: 1.3,
  },
};

export type VehicleId =
  | "mikrotrans"
  | "metrotrans"
  | "classic"
  | "pink"
  | "ev"
  | "gandeng";

export interface VehicleConfig {
  id: VehicleId;
  tier: number;
  name: string;
  subtitle: string;
  priceCoins: number;
  bodyBottom: number;
  bodyTop: number;
  stripe: number;
  accentHex: string;
  speedBonus: number;
  baseLives: number;
  scoreMult: number;
  boostChargeMult: number;
  nearMissBonusMargin: number;
  halfW: number;
  halfL: number;
  isBrt: boolean;
}

export const TJ_VEHICLES: VehicleConfig[] = [
  {
    id: "mikrotrans",
    tier: 1,
    name: "Mikrotrans JakLingko",
    subtitle: "Starter gratis · Non-BRT (jalur reguler)",
    priceCoins: 0,
    bodyBottom: 0x0ea5e9,
    bodyTop: 0xf8fafc,
    stripe: 0xf58220,
    accentHex: "#0284C7",
    speedBonus: 0,
    baseLives: 3,
    scoreMult: 1.0,
    boostChargeMult: 1.0,
    nearMissBonusMargin: 0,
    halfW: 0.64,
    halfL: 1.55,
    isBrt: false,
  },
  {
    id: "metrotrans",
    tier: 2,
    name: "Metrotrans Low-Entry",
    subtitle: "Non-BRT · +1 Nyawa · Skor ×1.2",
    priceCoins: 600,
    bodyBottom: 0xf58220,
    bodyTop: 0xf8fafc,
    stripe: 0x0e3c8c,
    accentHex: "#EA580C",
    speedBonus: 3,
    baseLives: 4,
    scoreMult: 1.2,
    boostChargeMult: 1.1,
    nearMissBonusMargin: 0.05,
    halfW: 0.78,
    halfL: 2.05,
    isBrt: false,
  },
  {
    id: "classic",
    tier: 3,
    name: "BRT Klasik Biru-Putih",
    subtitle: "Resmi Busway ×1.2 · 5 Nyawa · Skor ×1.45",
    priceCoins: 1500,
    bodyBottom: 0x1d4ed8,
    bodyTop: 0xf8fafc,
    stripe: 0x38bdf8,
    accentHex: "#1D4ED8",
    speedBonus: 6,
    baseLives: 5,
    scoreMult: 1.45,
    boostChargeMult: 1.2,
    nearMissBonusMargin: 0.08,
    halfW: 0.82,
    halfL: 2.35,
    isBrt: true,
  },
  {
    id: "pink",
    tier: 4,
    name: "Pink Bus Wanita",
    subtitle: "Resmi Busway ×1.2 · Near-Miss lebar · ×1.7",
    priceCoins: 2800,
    bodyBottom: 0xec4899,
    bodyTop: 0xfdf2f8,
    stripe: 0xf472b6,
    accentHex: "#DB2777",
    speedBonus: 8,
    baseLives: 5,
    scoreMult: 1.7,
    boostChargeMult: 1.35,
    nearMissBonusMargin: 0.28,
    halfW: 0.82,
    halfL: 2.35,
    isBrt: true,
  },
  {
    id: "ev",
    tier: 5,
    name: "Bus Listrik EV",
    subtitle: "Resmi Busway ×1.2 · 6 Nyawa · Boost cepat",
    priceCoins: 4800,
    bodyBottom: 0x18181b,
    bodyTop: 0xf8fafc,
    stripe: 0x06b6d4,
    accentHex: "#0891B2",
    speedBonus: 11,
    baseLives: 6,
    scoreMult: 2.0,
    boostChargeMult: 1.5,
    nearMissBonusMargin: 0.2,
    halfW: 0.82,
    halfL: 2.4,
    isBrt: true,
  },
  {
    id: "gandeng",
    tier: 6,
    name: "Bus Gandeng K1",
    subtitle: "Resmi Busway ×1.2 · 2 Gerbong · Skor ×2.5",
    priceCoins: 8000,
    bodyBottom: 0x0e3c8c,
    bodyTop: 0xf8fafc,
    stripe: 0xf58220,
    accentHex: "#0E3C8C",
    speedBonus: 13,
    baseLives: 6,
    scoreMult: 2.5,
    boostChargeMult: 1.65,
    nearMissBonusMargin: 0.25,
    halfW: 0.84,
    halfL: 3.1,
    isBrt: true,
  },
];

export type MapThemeId =
  | "pasar_minggu"
  | "sudirman"
  | "skyway"
  | "becakayu_rain"
  | "night_neon"
  | "endless";

export interface RouteMapConfig {
  id: MapThemeId;
  shortName: string;
  title: string;
  routeLabel: string;
  themeBadge: string;
  themeColorHex: string;
  description: string;
  isEndless?: boolean;
  /** Route difficulty bias (0 = easiest route, 1.0 = fastest route) */
  routeSpeedOffset: number;
  routeSpawnFactor: number;
  routeCoinBonusMult: number;
  // Visual palette
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  sunColor: number;
  sunIntensity: number;
  roadHex: number;
  buswayHex: number;
  vergeHex: number;
  buildingPalette: number[];
  hasRain?: boolean;
  isNight?: boolean;
  isElevatedSkyway?: boolean;
  lampGlow: number;
}

export const WEAVE_MAPS: RouteMapConfig[] = [
  {
    id: "pasar_minggu",
    shortName: "Pasar Minggu",
    title: "Pasar Minggu – Ragunan",
    routeLabel: "Koridor 6 · Jalur Rindang",
    themeBadge: "PAGI RINDANG",
    themeColorHex: "#16A34A",
    description: "Jalanan pagi rindang, pepohonan lebat & ruko rendah.",
    routeSpeedOffset: 0,
    routeSpawnFactor: 1.04,
    routeCoinBonusMult: 1.0,
    skyHex: 0xbae6fd,
    fogHex: 0xdbeafe,
    fogDensity: 0.0085,
    hemiSky: 0xf0f9ff,
    hemiGround: 0x4ade80,
    sunColor: 0xfffbeb,
    sunIntensity: 1.25,
    roadHex: 0x334155,
    buswayHex: 0x475569,
    vergeHex: 0x22c55e,
    buildingPalette: [0xfef3c7, 0xd1fae5, 0xe0f2fe, 0xfde68a, 0xffffff],
    lampGlow: 0.1,
  },
  {
    id: "sudirman",
    shortName: "Sudirman",
    title: "Blok M – Bundaran HI",
    routeLabel: "Koridor 1 · Poros Utama",
    themeBadge: "SUDIRMAN SIANG",
    themeColorHex: "#2563EB",
    description: "Gedung pencakar langit Sudirman & halte BRT padat.",
    routeSpeedOffset: 2,
    routeSpawnFactor: 0.98,
    routeCoinBonusMult: 1.08,
    skyHex: 0x7dd3fc,
    fogHex: 0xbae6fd,
    fogDensity: 0.009,
    hemiSky: 0xffffff,
    hemiGround: 0x94a3b8,
    sunColor: 0xfff7ed,
    sunIntensity: 1.3,
    roadHex: 0x27272a,
    buswayHex: 0x3f3f46,
    vergeHex: 0x64748b,
    buildingPalette: [0xe2e8f0, 0xcbd5e1, 0xf8fafc, 0x94a3b8, 0xbfdbfe],
    lampGlow: 0.15,
  },
  {
    id: "skyway",
    shortName: "Layang K13",
    title: "Koridor 13 Layang CSW",
    routeLabel: "Koridor 13 · Jalur Layang",
    themeBadge: "SKYWAY SENJA",
    themeColorHex: "#EA580C",
    description: "Jalur layang tinggi di atas langit senja keemasan.",
    routeSpeedOffset: 3.5,
    routeSpawnFactor: 0.94,
    routeCoinBonusMult: 1.15,
    skyHex: 0xfb923c,
    fogHex: 0xfdba74,
    fogDensity: 0.0095,
    hemiSky: 0xfef3c7,
    hemiGround: 0x7c2d12,
    sunColor: 0xfde047,
    sunIntensity: 1.35,
    roadHex: 0x292524,
    buswayHex: 0x44403c,
    vergeHex: 0x78716c,
    buildingPalette: [0xfed7aa, 0xfdba74, 0x9a3412, 0xc2410c, 0x431407],
    isElevatedSkyway: true,
    lampGlow: 0.65,
  },
  {
    id: "becakayu_rain",
    shortName: "Tol Becakayu",
    title: "Tol Becakayu – Cawang",
    routeLabel: "Rute B25 · Tol Hujan",
    themeBadge: "TOL HUJAN",
    themeColorHex: "#0284C7",
    description: "Aspal basah diguyur hujan sore dengan jarak pandang berkabut.",
    routeSpeedOffset: 5,
    routeSpawnFactor: 0.9,
    routeCoinBonusMult: 1.22,
    skyHex: 0x334155,
    fogHex: 0x475569,
    fogDensity: 0.0135,
    hemiSky: 0x94a3b8,
    hemiGround: 0x1e293b,
    sunColor: 0xcbd5e1,
    sunIntensity: 0.78,
    roadHex: 0x18181b,
    buswayHex: 0x27272a,
    vergeHex: 0x334155,
    buildingPalette: [0x475569, 0x334155, 0x64748b, 0x1e293b],
    hasRain: true,
    lampGlow: 0.75,
  },
  {
    id: "night_neon",
    shortName: "Malam Neon",
    title: "Thamrin – Monas – Kota",
    routeLabel: "AMARI 24J · Jakarta Malam",
    themeBadge: "MALAM NEON",
    themeColorHex: "#4F46E5",
    description: "Pendar lampu gedung Jakarta malam & kecepatan tinggi.",
    routeSpeedOffset: 6.5,
    routeSpawnFactor: 0.86,
    routeCoinBonusMult: 1.3,
    skyHex: 0x090d1c,
    fogHex: 0x111827,
    fogDensity: 0.012,
    hemiSky: 0x6366f1,
    hemiGround: 0x0f172a,
    sunColor: 0x93c5fd,
    sunIntensity: 0.55,
    roadHex: 0x111827,
    buswayHex: 0x1f2937,
    vergeHex: 0x1e293b,
    buildingPalette: [0x1e293b, 0x0f172a, 0x312e81, 0x1e1b4b],
    isNight: true,
    lampGlow: 1.0,
  },
  {
    id: "endless",
    shortName: "Endless 24J",
    title: "Narik 24 Jam Jakarta",
    routeLabel: "Semua Koridor · Tanpa Batas",
    themeBadge: "ENDLESS 24J",
    themeColorHex: "#09090B",
    description: "Siklus Pagi → Senja → Malam tanpa finis buat kejar skor.",
    isEndless: true,
    routeSpeedOffset: 3,
    routeSpawnFactor: 0.92,
    routeCoinBonusMult: 1.0,
    skyHex: 0x7dd3fc,
    fogHex: 0xbae6fd,
    fogDensity: 0.009,
    hemiSky: 0xffffff,
    hemiGround: 0x64748b,
    sunColor: 0xfff7ed,
    sunIntensity: 1.25,
    roadHex: 0x27272a,
    buswayHex: 0x3f3f46,
    vergeHex: 0x475569,
    buildingPalette: [0xe2e8f0, 0xcbd5e1, 0x94a3b8, 0xf8fafc],
    lampGlow: 0.2,
  },
];

export interface DifficultyTierMeta {
  level: number;
  label: string;
  targetDistanceM: number;
  baseSpeed: number;
  maxSpeed: number;
  spawnInterval: number;
  baseRewardCoins: number;
  firstClearBonusCoins: number;
}

/** 10 Difficulty Levels per Route — tight & rewarding coin progression */
export const DIFFICULTY_TIERS: DifficultyTierMeta[] = [
  { level: 1, label: "Pemula", targetDistanceM: 750, baseSpeed: 24, maxSpeed: 33, spawnInterval: 1.18, baseRewardCoins: 55, firstClearBonusCoins: 25 },
  { level: 2, label: "Santai", targetDistanceM: 920, baseSpeed: 26, maxSpeed: 37, spawnInterval: 1.08, baseRewardCoins: 75, firstClearBonusCoins: 35 },
  { level: 3, label: "Lancar", targetDistanceM: 1100, baseSpeed: 28, maxSpeed: 41, spawnInterval: 0.98, baseRewardCoins: 95, firstClearBonusCoins: 45 },
  { level: 4, label: "Ramai", targetDistanceM: 1300, baseSpeed: 30, maxSpeed: 45, spawnInterval: 0.9, baseRewardCoins: 120, firstClearBonusCoins: 55 },
  { level: 5, label: "Padat", targetDistanceM: 1500, baseSpeed: 32, maxSpeed: 49, spawnInterval: 0.82, baseRewardCoins: 150, firstClearBonusCoins: 70 },
  { level: 6, label: "Sibuk", targetDistanceM: 1720, baseSpeed: 34, maxSpeed: 53, spawnInterval: 0.75, baseRewardCoins: 185, firstClearBonusCoins: 85 },
  { level: 7, label: "Ekspres", targetDistanceM: 1950, baseSpeed: 36, maxSpeed: 57, spawnInterval: 0.69, baseRewardCoins: 225, firstClearBonusCoins: 100 },
  { level: 8, label: "Ngebut", targetDistanceM: 2180, baseSpeed: 38, maxSpeed: 61, spawnInterval: 0.63, baseRewardCoins: 270, firstClearBonusCoins: 120 },
  { level: 9, label: "Ekstrem", targetDistanceM: 2420, baseSpeed: 40, maxSpeed: 65, spawnInterval: 0.58, baseRewardCoins: 325, firstClearBonusCoins: 145 },
  { level: 10, label: "Master TJ", targetDistanceM: 2700, baseSpeed: 43, maxSpeed: 70, spawnInterval: 0.53, baseRewardCoins: 400, firstClearBonusCoins: 180 },
];

export interface StageConfig extends RouteMapConfig {
  levelNumber: number;
  difficultyLabel: string;
  targetDistanceM: number;
  baseSpeed: number;
  maxSpeed: number;
  spawnInterval: number;
  rewardCoins: number;
  firstClearBonusCoins: number;
}

// Destination boards in the arcade scenes follow the selected map.
export const GAME_HEADSIGNS: Record<MapThemeId,string>={
  pasar_minggu:"6   RAGUNAN",
  sudirman:"1   KOTA",
  skyway:"13   TEGAL MAMPANG",
  becakayu_rain:"B25   BEKASI",
  night_neon:"1   KOTA",
  endless:"TJ   JAKARTA",
};

export function getMapConfig(mapId: MapThemeId): RouteMapConfig {
  return WEAVE_MAPS.find((m) => m.id === mapId) ?? WEAVE_MAPS[0];
}

export function getDifficultyMeta(levelNumber: number): DifficultyTierMeta {
  const idx = Math.max(0, Math.min(DIFFICULTY_TIERS.length - 1, levelNumber - 1));
  return DIFFICULTY_TIERS[idx];
}

export function buildStageConfig(mapId: MapThemeId, levelNumber: number): StageConfig {
  const map = getMapConfig(mapId);
  const tier = getDifficultyMeta(map.isEndless ? 5 : levelNumber);
  return {
    ...map,
    levelNumber: map.isEndless ? 1 : tier.level,
    difficultyLabel: map.isEndless ? "Endless" : tier.label,
    targetDistanceM: map.isEndless ? 999999 : tier.targetDistanceM,
    baseSpeed: tier.baseSpeed + map.routeSpeedOffset,
    maxSpeed: tier.maxSpeed + map.routeSpeedOffset,
    spawnInterval: Math.max(0.42, tier.spawnInterval * map.routeSpawnFactor),
    rewardCoins: Math.round(tier.baseRewardCoins * map.routeCoinBonusMult),
    firstClearBonusCoins: Math.round(tier.firstClearBonusCoins * map.routeCoinBonusMult),
  };
}

export function getVehicleConfig(id: VehicleId): VehicleConfig {
  return TJ_VEHICLES.find((v) => v.id === id) ?? TJ_VEHICLES[0];
}

export interface MapProgress {
  unlockedLevel: number;
  clearedLevels: number[];
}

export interface WeaveCareerState {
  coins: number;
  bestScore: number;
  ownedVehicles: VehicleId[];
  selectedVehicle: VehicleId;
  selectedMapId: MapThemeId;
  mapProgress: Record<MapThemeId, MapProgress>;
}

const CAREER_STORAGE_KEY = "tj_weave_career_v3";

function defaultMapProgress(): Record<MapThemeId, MapProgress> {
  return {
    pasar_minggu: { unlockedLevel: 1, clearedLevels: [] },
    sudirman: { unlockedLevel: 1, clearedLevels: [] },
    skyway: { unlockedLevel: 1, clearedLevels: [] },
    becakayu_rain: { unlockedLevel: 1, clearedLevels: [] },
    night_neon: { unlockedLevel: 1, clearedLevels: [] },
    endless: { unlockedLevel: 1, clearedLevels: [] },
  };
}

export function defaultCareerState(): WeaveCareerState {
  return {
    coins: 0,
    bestScore: 0,
    ownedVehicles: ["mikrotrans"],
    selectedVehicle: "mikrotrans",
    selectedMapId: "pasar_minggu",
    mapProgress: defaultMapProgress(),
  };
}

export function loadCareerState(): WeaveCareerState {
  if (typeof window === "undefined") return defaultCareerState();
  try {
    const raw = window.localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return defaultCareerState();
    const parsed = JSON.parse(raw) as Partial<WeaveCareerState>;
    const owned = Array.isArray(parsed.ownedVehicles)
      ? Array.from(new Set<VehicleId>(["mikrotrans", ...parsed.ownedVehicles]))
      : (["mikrotrans"] as VehicleId[]);
    const selectedVehicle: VehicleId =
      parsed.selectedVehicle && owned.includes(parsed.selectedVehicle)
        ? parsed.selectedVehicle
        : "mikrotrans";

    const baseProgress = defaultMapProgress();
    if (parsed.mapProgress && typeof parsed.mapProgress === "object") {
      for (const m of WEAVE_MAPS) {
        const entry = parsed.mapProgress[m.id];
        if (entry) {
          baseProgress[m.id] = {
            unlockedLevel: Math.max(
              1,
              Math.min(MAX_LEVEL_PER_MAP, Number(entry.unlockedLevel) || 1)
            ),
            clearedLevels: Array.isArray(entry.clearedLevels)
              ? entry.clearedLevels.filter(
                  (n) => typeof n === "number" && n >= 1 && n <= MAX_LEVEL_PER_MAP
                )
              : [],
          };
        }
      }
    }

    const selectedMapId: MapThemeId = WEAVE_MAPS.some((m) => m.id === parsed.selectedMapId)
      ? (parsed.selectedMapId as MapThemeId)
      : "pasar_minggu";

    return {
      coins: Math.max(0, Math.floor(Number(parsed.coins) || 0)),
      bestScore: Math.max(0, Math.floor(Number(parsed.bestScore) || 0)),
      ownedVehicles: owned,
      selectedVehicle,
      selectedMapId,
      mapProgress: baseProgress,
    };
  } catch {
    return defaultCareerState();
  }
}

export function saveCareerState(next: WeaveCareerState): WeaveCareerState {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function buyVehicleInCareer(
  current: WeaveCareerState,
  vehicleId: VehicleId
): { ok: boolean; career: WeaveCareerState; reason?: string } {
  const cfg = getVehicleConfig(vehicleId);
  if (current.ownedVehicles.includes(vehicleId)) {
    const updated = saveCareerState({ ...current, selectedVehicle: vehicleId });
    return { ok: true, career: updated };
  }
  if (current.coins < cfg.priceCoins) {
    return { ok: false, career: current, reason: "Koin belum cukup!" };
  }
  const updated = saveCareerState({
    ...current,
    coins: current.coins - cfg.priceCoins,
    ownedVehicles: [...current.ownedVehicles, vehicleId],
    selectedVehicle: vehicleId,
  });
  return { ok: true, career: updated };
}
