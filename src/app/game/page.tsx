"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Coins,
  Lock,
  Map,
  Pause,
  Play,
  RotateCcw,
  ShoppingBag,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import {
  BOOST_MIN_ACTIVATION,
  DIFFICULTY_TIERS,
  GAME_MODES,
  MAX_LEVEL_PER_MAP,
  TJ_VEHICLES,
  WEAVE_MAPS,
  buildStageConfig,
  buyVehicleInCareer,
  defaultCareerState,
  getMapConfig,
  getVehicleConfig,
  loadCareerState,
  saveCareerState,
  type MapThemeId,
  type VehicleId,
  type WeaveCareerState,
  type WeaveModeId,
} from "@/lib/weave3d/gameConfig";
import {
  TjWeaveController,
  type RunResultSummary,
  type WeaveHudSnapshot,
  type WeaveScreen,
} from "@/lib/weave3d/tjWeaveController";

interface FloatingPopup {
  id: number;
  text: string;
  colorClass: string;
}

function TjWeaveCareerContent() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<TjWeaveController | null>(null);
  const popupIdRef = useRef(1);

  const [career, setCareer] = useState<WeaveCareerState>(() => defaultCareerState());
  const [menuTab, setMenuTab] = useState<"levels" | "garage">("levels");
  const [selectedMapId, setSelectedMapId] = useState<MapThemeId>("pasar_minggu");
  const [selectedLevel, setSelectedLevel] = useState<number>(1);
  const [selectedMode, setSelectedMode] = useState<WeaveModeId>("santai");
  const [screen, setScreen] = useState<WeaveScreen>("title");
  const [muted, setMuted] = useState(false);
  const [bgmActive, setBgmActive] = useState(false);
  const [boostVisual, setBoostVisual] = useState(false);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [runResult, setRunResult] = useState<RunResultSummary | null>(null);
  const [shopNotice, setShopNotice] = useState<string | null>(null);

  const [hud, setHud] = useState<WeaveHudSnapshot>({
    score: 0,
    runCoins: 0,
    multiplier: 1,
    boosting: false,
    boostEnergy: 30,
    distanceM: 0,
    targetDistanceM: 750,
    mapId: "pasar_minggu",
    mapShortName: "Pasar Minggu",
    levelNumber: 1,
    difficultyLabel: "Pemula",
    themeBadge: "PAGI RINDANG",
    inBusway: false,
    buswayViolation: false,
    lives: 4,
    isEndless: false,
  });

  useEffect(() => {
    const loaded = loadCareerState();
    setCareer(loaded);
    const initMap = loaded.selectedMapId;
    const initLvl = loaded.mapProgress[initMap]?.unlockedLevel ?? 1;
    setSelectedMapId(initMap);
    setSelectedLevel(initLvl);

    const mountEl = mountRef.current;
    if (!mountEl) return;

    const ctrl = new TjWeaveController(mountEl, loaded.selectedVehicle, initMap, initLvl, {
      onScreenChange: (next) => {
        setScreen(next);
        if (next === "title") {
          setCareer(loadCareerState());
        }
      },
      onHudUpdate: (snap) => setHud(snap),
      onBoostVisual: (active) => setBoostVisual(active),
      onPopup: (text, colorClass) => {
        const id = popupIdRef.current++;
        setPopups((prev) => [...prev.slice(-3), { id, text, colorClass }]);
        window.setTimeout(() => {
          setPopups((prev) => prev.filter((p) => p.id !== id));
        }, 950);
      },
      onRunEnded: (res) => {
        setRunResult(res);
        setCareer(res.career);
      },
      onAudioReady: (playing) => setBgmActive(playing),
    });
    controllerRef.current = ctrl;

    return () => {
      ctrl.destroy();
      controllerRef.current = null;
    };
  }, []);

  const activeVehicle = useMemo(
    () => getVehicleConfig(career.selectedVehicle),
    [career.selectedVehicle]
  );

  const activeMap = useMemo(() => getMapConfig(selectedMapId), [selectedMapId]);
  const activeMapProgress = career.mapProgress[selectedMapId] ?? {
    unlockedLevel: 1,
    clearedLevels: [],
  };

  const activeStage = useMemo(
    () => buildStageConfig(selectedMapId, selectedLevel),
    [selectedMapId, selectedLevel]
  );

  const activeModeCfg = GAME_MODES[selectedMode];
  const isCurrentLevelCleared = activeMapProgress.clearedLevels.includes(selectedLevel);

  const nextAffordableVehicle = useMemo(
    () =>
      TJ_VEHICLES.find(
        (v) => !career.ownedVehicles.includes(v.id) && career.coins >= v.priceCoins
      ) ?? null,
    [career.ownedVehicles, career.coins]
  );

  const handleSelectOrBuyVehicle = (vid: VehicleId) => {
    const cfg = getVehicleConfig(vid);
    const owned = career.ownedVehicles.includes(vid);

    if (owned) {
      const updated = saveCareerState({ ...career, selectedVehicle: vid });
      setCareer(updated);
      controllerRef.current?.previewVehicle(vid);
      controllerRef.current?.playVehicleEquip();
      setShopNotice(`Armada aktif: ${cfg.name}`);
      window.setTimeout(() => setShopNotice(null), 2000);
      return;
    }

    if (career.coins < cfg.priceCoins) {
      controllerRef.current?.previewVehicle(vid);
      controllerRef.current?.playError();
      const kurang = cfg.priceCoins - career.coins;
      setShopNotice(`Koin kurang ${kurang.toLocaleString("id-ID")} untuk beli ${cfg.name}!`);
      window.setTimeout(() => setShopNotice(null), 2400);
      return;
    }

    const res = buyVehicleInCareer(career, vid);
    if (res.ok) {
      setCareer(res.career);
      controllerRef.current?.previewVehicle(vid);
      controllerRef.current?.playCoinPurchase();
      setShopNotice(`Berhasil beli & pakai ${cfg.name}!`);
      window.setTimeout(() => setShopNotice(null), 2600);
    }
  };

  const handleSelectMap = (mapId: MapThemeId) => {
    setSelectedMapId(mapId);
    const mapProg = career.mapProgress[mapId] ?? { unlockedLevel: 1, clearedLevels: [] };
    const nextLvl = mapProg.unlockedLevel;
    setSelectedLevel(nextLvl);
    const updated = saveCareerState({ ...career, selectedMapId: mapId });
    setCareer(updated);
    controllerRef.current?.previewStage(mapId, nextLvl);
    controllerRef.current?.playUiClick();
  };

  const handleSelectDifficulty = (lvlNum: number) => {
    if (lvlNum > activeMapProgress.unlockedLevel) {
      controllerRef.current?.playError();
      setShopNotice(`Selesaikan Level ${lvlNum - 1} di ${activeMap.shortName} dulu!`);
      window.setTimeout(() => setShopNotice(null), 2000);
      return;
    }
    setSelectedLevel(lvlNum);
    controllerRef.current?.previewStage(selectedMapId, lvlNum);
    controllerRef.current?.playUiClick();
  };

  const handleStartStage = (mapOverride?: MapThemeId, lvlOverride?: number) => {
    const targetMap = mapOverride ?? selectedMapId;
    const targetLvl = lvlOverride ?? selectedLevel;
    setSelectedMapId(targetMap);
    setSelectedLevel(targetLvl);
    controllerRef.current?.startStageRun(
      targetMap,
      targetLvl,
      selectedMode,
      career.selectedVehicle
    );
  };

  const boostPct = Math.round(hud.boostEnergy);
  const boostReady = boostPct >= BOOST_MIN_ACTIVATION;
  const levelProgressPct = hud.isEndless
    ? 100
    : Math.min(
        100,
        Math.round((hud.distanceM / Math.max(1, hud.targetDistanceM)) * 100)
      );

  const previewBaseReward = Math.round(activeStage.rewardCoins * activeModeCfg.coinMult);

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-zinc-950 select-none">
      {/* Three.js Glossy Miniature Die-Cast 3D Viewport */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full touch-none"
      />

      {/* Boost Speed Lines Overlay */}
      <div
        className={`weave-speed-lines pointer-events-none ${
          boostVisual ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Floating Near-Miss / Coin Popups */}
      <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
        {popups.map((p) => (
          <div key={p.id} className={`weave-popup shadow-lg ${p.colorClass}`}>
            {p.text}
          </div>
        ))}
      </div>

      {/* === PORTRAIT-FIRST PLAYING HUD === */}
      {(screen === "playing" || screen === "paused") && (
        <div className="absolute inset-0 z-30 flex flex-col justify-between pointer-events-none">
          <div className="px-3 pt-[max(12px,env(safe-area-inset-top))] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => controllerRef.current?.returnToMenu()}
                className="pointer-events-auto px-3 py-1.5 rounded-full bg-zinc-950/75 hover:bg-zinc-950 text-white border border-white/25 backdrop-blur-md text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Lobby</span>
              </button>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <div className="px-2 py-1 rounded-full bg-amber-400/95 text-zinc-950 font-mono text-[10px] font-extrabold inline-flex items-center gap-1 shadow">
                  <Coins className="w-3 h-3" />
                  <span>+{hud.runCoins}</span>
                </div>
                <div className="px-2 py-1 rounded-full bg-zinc-950/75 border border-white/20 backdrop-blur-md font-mono text-[11px] font-bold text-white">
                  {"❤️".repeat(Math.max(0, hud.lives))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = controllerRef.current?.toggleMute() ?? false;
                    setMuted(nextMuted);
                  }}
                  aria-label="Toggle suara"
                  className="w-8 h-8 rounded-full bg-zinc-950/75 hover:bg-zinc-950 text-white border border-white/20 backdrop-blur-md flex items-center justify-center"
                >
                  {muted ? (
                    <VolumeX className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-amber-300" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => controllerRef.current?.togglePause()}
                  aria-label="Jeda game"
                  className="w-8 h-8 rounded-full bg-zinc-950/75 hover:bg-zinc-950 text-white border border-white/20 backdrop-blur-md flex items-center justify-center"
                >
                  <Pause className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Score + Multiplier + Route & Difficulty Progress Bar */}
            <div className="flex flex-col items-center text-center">
              <div className="flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-3xl sm:text-4xl font-extrabold text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.65)] leading-none">
                  {Math.floor(hud.score).toLocaleString("id-ID")}
                </span>
                <span
                  className={`font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-full shadow ${
                    hud.boosting
                      ? "bg-orange-500 text-white animate-pulse"
                      : "bg-amber-400 text-zinc-950"
                  }`}
                >
                  {hud.boosting ? `2X BOOST · ×${hud.multiplier}` : `×${hud.multiplier}`}
                </span>
              </div>

              <div className="mt-1.5 flex flex-col items-center gap-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-950/70 border border-white/15 backdrop-blur-md font-mono text-[10px] font-bold text-white">
                  <span>
                    {hud.isEndless
                      ? `ENDLESS · ${(hud.distanceM / 1000).toFixed(1)} KM`
                      : `${hud.mapShortName.toUpperCase()} · LVL ${hud.levelNumber} (${hud.difficultyLabel.toUpperCase()}) · ${Math.round(hud.distanceM)}/${hud.targetDistanceM}M`}
                  </span>
                  {hud.inBusway && !hud.buswayViolation && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 text-[9px]">
                      BUSWAY ×1.2
                    </span>
                  )}
                  {hud.buswayViolation && (
                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] animate-pulse">
                      ⚠ TEROBOS BUSWAY ×0.55
                    </span>
                  )}
                </div>

                {!hud.isEndless && (
                  <div className="w-44 h-1.5 rounded-full bg-zinc-950/65 border border-white/20 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-[width] duration-100"
                      style={{ width: `${levelProgressPct}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bottom Portrait Thumb Zone */}
          <div className="px-4 pb-[max(18px,env(safe-area-inset-bottom))] flex flex-col items-center gap-2">
            <div className="w-full max-w-[260px] h-2 rounded-full bg-zinc-950/65 border border-white/25 overflow-hidden backdrop-blur-sm">
              <div
                className="h-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-500 transition-[width] duration-75"
                style={{ width: `${boostPct}%` }}
              />
            </div>

            <div className="w-full max-w-[340px] flex items-center justify-between gap-3 pointer-events-auto">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  controllerRef.current?.nudgeLane(-1);
                }}
                aria-label="Geser Kiri"
                className="w-14 h-12 rounded-2xl bg-zinc-950/45 active:bg-white/90 active:text-zinc-950 text-white border border-white/30 backdrop-blur-sm text-lg font-extrabold flex items-center justify-center transition"
              >
                ◀
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  controllerRef.current?.activateBoost();
                }}
                className={`flex-1 h-12 rounded-full border-2 font-mono text-xs font-extrabold tracking-wider shadow-lg inline-flex items-center justify-center gap-1.5 transition ${
                  hud.boosting
                    ? "bg-orange-500 text-white border-white animate-pulse"
                    : boostReady
                      ? "bg-amber-400 hover:bg-amber-300 text-zinc-950 border-white active:scale-95"
                      : "bg-zinc-900/70 text-zinc-400 border-white/20"
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{hud.boosting ? "BOOST AKTIF!" : `BOOST (${boostPct}%)`}</span>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  controllerRef.current?.nudgeLane(1);
                }}
                aria-label="Geser Kanan"
                className="w-14 h-12 rounded-2xl bg-zinc-950/45 active:bg-white/90 active:text-zinc-950 text-white border border-white/30 backdrop-blur-sm text-lg font-extrabold flex items-center justify-center transition"
              >
                ▶
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === LOBBY / CAREER HUB (Rute Jakarta x 10 Level Kesulitan + Garasi Armada) === */}
      {screen === "title" && (
        <div className="absolute inset-0 z-40 bg-zinc-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4">
          <div className="w-full max-w-md rounded-3xl bg-white/95 text-zinc-950 border border-white shadow-2xl flex flex-col max-h-[86dvh] overflow-hidden">
            {/* Header Bar: Back to Peta TJ + BGM Toggle + Coin Balance */}
            <div className="px-4 pt-4 pb-3 border-b border-zinc-200/80 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <Link
                  href="/"
                  className="px-2.5 py-1.5 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-800 inline-flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Peta TJ</span>
                </Link>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = controllerRef.current?.toggleMute() ?? false;
                      setMuted(nextMuted);
                    }}
                    aria-label={muted ? "Nyalakan musik lobby" : "Matikan musik lobby"}
                    title={muted ? "Musik Mati" : "Musik Lobby Aktif"}
                    className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 border transition ${
                      muted
                        ? "bg-zinc-100 text-zinc-500 border-zinc-200"
                        : bgmActive
                          ? "bg-[#0E3C8C] text-white border-[#0E3C8C]"
                          : "bg-blue-50 text-[#0E3C8C] border-blue-200 animate-pulse"
                    }`}
                  >
                    {muted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>{muted ? "Mute" : bgmActive ? "BGM" : "Musik"}</span>
                  </button>

                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-400 text-zinc-950 font-mono text-xs font-extrabold shadow-sm">
                    <Coins className="w-3.5 h-3.5" />
                    <span>{career.coins.toLocaleString("id-ID")} KOIN</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <h1 className="text-lg font-extrabold tracking-tight text-zinc-950 leading-none">
                    TJ WEAVE 3D · KARIR
                  </h1>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    Pilih rute Jakarta, taklukkan 10 level &amp; beli armada TJ!
                  </p>
                </div>
                <span
                  className="font-mono text-[9px] font-extrabold px-2 py-1 rounded-lg text-white shrink-0"
                  style={{ backgroundColor: activeVehicle.accentHex }}
                >
                  {activeVehicle.name}
                </span>
              </div>

              {/* 2-Tab Switcher: Rute & Level vs Garasi Armada */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-zinc-100">
                <button
                  type="button"
                  onClick={() => {
                    setMenuTab("levels");
                    controllerRef.current?.playUiClick();
                  }}
                  className={`py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                    menuTab === "levels"
                      ? "bg-[#0E3C8C] text-white shadow-sm"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  <Map className="w-3.5 h-3.5" />
                  <span>Rute &amp; Level</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuTab("garage");
                    controllerRef.current?.playUiClick();
                  }}
                  className={`relative py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                    menuTab === "garage"
                      ? "bg-[#0E3C8C] text-white shadow-sm"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Garasi ({career.ownedVehicles.length}/{TJ_VEHICLES.length})</span>
                  {nextAffordableVehicle && (
                    <span className="w-2 h-2 rounded-full bg-[#F58220] animate-ping absolute top-1.5 right-2" />
                  )}
                </button>
              </div>
            </div>

            {/* Scrollable Tab Body */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {shopNotice && (
                <div className="rounded-xl bg-zinc-950 text-white px-3 py-2 text-xs font-bold text-center">
                  {shopNotice}
                </div>
              )}

              {menuTab === "levels" ? (
                <>
                  {/* Step 1: Pilih Rute / Map Jakarta */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                        1. Pilih Rute Jakarta
                      </span>
                      <span
                        className="font-mono text-[9px] font-extrabold px-1.5 py-0.5 rounded text-white"
                        style={{ backgroundColor: activeMap.themeColorHex }}
                      >
                        {activeMap.themeBadge}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {WEAVE_MAPS.map((m) => {
                        const selected = m.id === selectedMapId;
                        const prog = career.mapProgress[m.id] ?? {
                          unlockedLevel: 1,
                          clearedLevels: [],
                        };
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleSelectMap(m.id)}
                            className={`rounded-xl p-2 text-left border-2 transition ${
                              selected
                                ? "border-[#0E3C8C] bg-blue-50/90 shadow-sm"
                                : "border-zinc-200 bg-white hover:border-zinc-400"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: m.themeColorHex }}
                              />
                              <span className="font-mono text-[9px] font-extrabold text-zinc-500">
                                {m.isEndless
                                  ? "∞ 24J"
                                  : `${prog.clearedLevels.length}/${MAX_LEVEL_PER_MAP}`}
                              </span>
                            </div>
                            <div className="text-[11px] font-extrabold text-zinc-950 truncate mt-0.5">
                              {m.shortName}
                            </div>
                            <div className="text-[9px] text-zinc-500 truncate">
                              {m.routeLabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Pilih Tingkat Kesulitan (Level 1 - 10) di Rute Terpilih */}
                  {!activeMap.isEndless ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                          2. Tingkat Kesulitan · {activeMap.shortName}
                        </span>
                        <span className="font-mono text-[10px] font-extrabold text-[#0E3C8C]">
                          Lvl {selectedLevel} ({activeStage.difficultyLabel})
                        </span>
                      </div>

                      <div className="grid grid-cols-5 gap-1.5">
                        {DIFFICULTY_TIERS.map((tier) => {
                          const unlocked = tier.level <= activeMapProgress.unlockedLevel;
                          const cleared = activeMapProgress.clearedLevels.includes(tier.level);
                          const selected = tier.level === selectedLevel;
                          const stagePreview = buildStageConfig(selectedMapId, tier.level);
                          const coinVal = Math.round(
                            stagePreview.rewardCoins * activeModeCfg.coinMult
                          );

                          return (
                            <button
                              key={tier.level}
                              type="button"
                              onClick={() => handleSelectDifficulty(tier.level)}
                              className={`relative rounded-xl py-2 px-1 flex flex-col items-center justify-center border-2 transition ${
                                selected
                                  ? "border-[#0E3C8C] bg-[#0E3C8C] text-white shadow-sm"
                                  : unlocked
                                    ? cleared
                                      ? "border-emerald-300 bg-emerald-50 text-emerald-950 hover:border-emerald-500"
                                      : "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-400"
                                    : "border-zinc-200 bg-zinc-100 text-zinc-400 opacity-75"
                              }`}
                            >
                              {cleared && !selected && (
                                <Check className="w-2.5 h-2.5 text-emerald-600 absolute top-1 right-1" />
                              )}
                              {!unlocked && (
                                <Lock className="w-2.5 h-2.5 text-zinc-400 absolute top-1 right-1" />
                              )}
                              <span className="font-mono text-xs font-extrabold leading-none">
                                {tier.level}
                              </span>
                              <span
                                className={`font-mono text-[8px] font-bold mt-1 leading-none ${
                                  selected
                                    ? "text-amber-300"
                                    : unlocked
                                      ? "text-amber-600"
                                      : "text-zinc-400"
                                }`}
                              >
                                +{coinVal}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Stage Info Strip */}
                      <div className="rounded-xl bg-zinc-100/90 px-3 py-2 flex items-center justify-between gap-2 text-[10px]">
                        <div className="text-zinc-600 leading-tight">
                          <strong className="text-zinc-900">{activeMap.title}</strong>
                          <div>
                            Target{" "}
                            <span className="font-mono font-bold text-zinc-900">
                              {activeStage.targetDistanceM.toLocaleString("id-ID")}m
                            </span>{" "}
                            · Kesulitan{" "}
                            <span className="font-bold text-[#0E3C8C]">
                              {activeStage.difficultyLabel}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          <div className="font-extrabold text-amber-600">
                            +{previewBaseReward} 🪙
                          </div>
                          {!isCurrentLevelCleared && (
                            <div className="text-[9px] font-bold text-emerald-700">
                              +{activeStage.firstClearBonusCoins} pertama
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-zinc-900 text-white p-3 space-y-1">
                      <div className="text-xs font-extrabold">
                        Narik 24 Jam Jakarta (Endless Mode)
                      </div>
                      <p className="text-[10px] text-zinc-300 leading-relaxed">
                        {activeMap.description} Koin dihitung dari skor jarak tempuh &amp; Near-Miss.
                      </p>
                    </div>
                  )}

                  {/* Step 3: Mode Trafik (Santai vs Jam Sibuk) */}
                  <div className="grid grid-cols-2 gap-2">
                    {Object.values(GAME_MODES).map((m) => {
                      const active = m.id === selectedMode;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedMode(m.id);
                            controllerRef.current?.playUiClick();
                          }}
                          className={`rounded-2xl p-2 text-left border-2 transition ${
                            active
                              ? "border-[#0E3C8C] bg-blue-50"
                              : "border-zinc-200 bg-zinc-50 hover:border-zinc-400"
                          }`}
                        >
                          <div className="text-xs font-extrabold text-zinc-950">{m.label}</div>
                          <div className="text-[10px] text-zinc-500 leading-tight mt-0.5">
                            {m.subtitle}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                /* GARASI BELI ARMADA (Mikrotrans -> Bus Gandeng K1) */
                <div className="space-y-2">
                  {TJ_VEHICLES.map((veh) => {
                    const owned = career.ownedVehicles.includes(veh.id);
                    const equipped = career.selectedVehicle === veh.id;
                    const canAfford = career.coins >= veh.priceCoins;

                    return (
                      <div
                        key={veh.id}
                        onClick={() => {
                          controllerRef.current?.previewVehicle(veh.id);
                          controllerRef.current?.playUiClick();
                        }}
                        className={`rounded-2xl p-3 border-2 transition cursor-pointer ${
                          equipped
                            ? "border-[#0E3C8C] bg-blue-50/90"
                            : "border-zinc-200 bg-white hover:border-zinc-400"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="w-3 h-3 rounded-full shrink-0 border border-black/20"
                                style={{ backgroundColor: veh.accentHex }}
                              />
                              <span className="font-mono text-[9px] font-bold text-zinc-500">
                                TIER {veh.tier}
                              </span>
                              <span
                                className={`font-mono text-[8px] font-extrabold px-1.5 py-0.5 rounded ${
                                  veh.isBrt
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-zinc-200 text-zinc-700"
                                }`}
                              >
                                {veh.isBrt ? "BUSWAY ×1.2" : "NON-BRT"}
                              </span>
                            </div>
                            <div className="text-xs font-extrabold text-zinc-950 mt-0.5">
                              {veh.name}
                            </div>
                            <p className="text-[10px] text-zinc-600 leading-snug mt-0.5">
                              {veh.subtitle}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectOrBuyVehicle(veh.id);
                            }}
                            className={`px-3 py-1.5 rounded-xl font-mono text-[10px] font-extrabold shrink-0 transition ${
                              equipped
                                ? "bg-[#0E3C8C] text-white"
                                : owned
                                  ? "bg-zinc-900 hover:bg-zinc-800 text-white"
                                  : canAfford
                                    ? "bg-amber-400 hover:bg-amber-300 text-zinc-950 shadow-sm"
                                    : "bg-zinc-100 text-zinc-400 border border-zinc-200"
                            }`}
                          >
                            {equipped
                              ? "DIPAKAI ✓"
                              : owned
                                ? "PAKAI"
                                : `🪙 ${veh.priceCoins.toLocaleString("id-ID")}`}
                          </button>
                        </div>

                        {/* Compact Stat Pills */}
                        <div className="flex items-center gap-2 mt-2 pt-2 border-t border-zinc-100 font-mono text-[9px] font-bold text-zinc-600">
                          <span>❤️ {veh.baseLives} Nyawa</span>
                          <span>⚡ +{veh.speedBonus} Speed</span>
                          <span>⭐ Skor ×{veh.scoreMult}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sticky Bottom Start CTA */}
            <div className="p-3.5 border-t border-zinc-200/80 bg-zinc-50/90 shrink-0">
              <button
                type="button"
                onClick={() => handleStartStage()}
                className="w-full py-3 rounded-2xl bg-[#0E3C8C] hover:bg-[#0B2E6E] text-white text-xs sm:text-sm font-extrabold shadow-lg inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>
                  {activeMap.isEndless
                    ? `MULAI ENDLESS · ${activeVehicle.name.toUpperCase()}`
                    : `MULAI ${activeMap.shortName.toUpperCase()} · LVL ${selectedLevel}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === PAUSE OVERLAY === */}
      {screen === "paused" && (
        <div className="absolute inset-0 z-40 bg-zinc-950/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-3xl bg-white text-zinc-950 p-5 text-center space-y-3 shadow-2xl">
            <h2 className="text-lg font-extrabold">Permainan Dijeda</h2>
            <button
              type="button"
              onClick={() => controllerRef.current?.togglePause()}
              className="w-full py-2.5 rounded-2xl bg-[#0E3C8C] text-white text-xs font-extrabold"
            >
              Lanjutkan Narik
            </button>
            <button
              type="button"
              onClick={() => controllerRef.current?.returnToMenu()}
              className="w-full py-2.5 rounded-2xl bg-zinc-100 text-zinc-800 text-xs font-bold"
            >
              Ke Lobby Rute &amp; Garasi
            </button>
          </div>
        </div>
      )}

      {/* === LEVEL CLEAR / GAME OVER REWARD REPORT === */}
      {(screen === "level_clear" || screen === "gameover") && runResult && (
        <div className="absolute inset-0 z-40 bg-zinc-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white text-zinc-950 p-5 text-center space-y-3.5 shadow-2xl">
            <div
              className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center ${
                runResult.cleared
                  ? "bg-amber-400 text-zinc-950"
                  : "bg-zinc-900 text-white"
              }`}
            >
              <Trophy className="w-6 h-6" />
            </div>

            <div>
              <div className="font-mono text-[10px] font-extrabold text-[#0E3C8C]">
                {runResult.mapTitle.toUpperCase()} · LVL {runResult.levelNumber} (
                {runResult.difficultyLabel.toUpperCase()})
              </div>
              <h2 className="text-xl font-extrabold mt-0.5">
                {runResult.cleared ? "LEVEL SELESAI!" : "ARMADA BERHENTI"}
              </h2>
            </div>

            {/* Coin Earnings Breakdown */}
            <div className="rounded-2xl bg-amber-50 border border-amber-300/80 p-3 space-y-1.5 text-left">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600">
                  {runResult.cleared ? `Hadiah Level ${runResult.levelNumber}` : "Upah Jarak Tempuh"}
                </span>
                <span className="font-mono font-bold text-zinc-900">
                  +{runResult.baseRewardCoins.toLocaleString("id-ID")} 🪙
                </span>
              </div>
              {runResult.firstClearBonusCoins > 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-emerald-700 font-semibold">Bonus Tamat Pertama</span>
                  <span className="font-mono font-bold text-emerald-700">
                    +{runResult.firstClearBonusCoins.toLocaleString("id-ID")} 🪙
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-600">
                  Bonus Near-Miss ({runResult.nearMissCount}x)
                </span>
                <span className="font-mono font-bold text-zinc-900">
                  +{runResult.nearMissCoins.toLocaleString("id-ID")} 🪙
                </span>
              </div>
              <div className="pt-1.5 border-t border-amber-200 flex items-center justify-between text-sm font-extrabold">
                <span className="text-zinc-950">Total Koin Didapat</span>
                <span className="font-mono text-amber-600">
                  +{runResult.totalEarnedCoins.toLocaleString("id-ID")} 🪙
                </span>
              </div>
              <div className="font-mono text-[10px] text-zinc-500 text-right">
                Saldo Sekarang: <strong>{runResult.newBalanceCoins.toLocaleString("id-ID")} Koin</strong>
              </div>
            </div>

            {runResult.unlockedNextLevel && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
                🔓 Level {runResult.unlockedNextLevel} terbuka di rute ini!
              </div>
            )}

            {nextAffordableVehicle && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs font-bold text-[#0E3C8C]">
                🚌 Koin cukup untuk beli <strong>{nextAffordableVehicle.name}</strong> di Garasi!
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2">
              {runResult.cleared &&
                runResult.mapId !== "endless" &&
                runResult.levelNumber < MAX_LEVEL_PER_MAP && (
                  <button
                    type="button"
                    onClick={() =>
                      handleStartStage(runResult.mapId, runResult.levelNumber + 1)
                    }
                    className="w-full py-2.5 rounded-2xl bg-[#0E3C8C] hover:bg-[#0B2E6E] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Lanjut Level {runResult.levelNumber + 1}</span>
                  </button>
                )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMenuTab("garage");
                    controllerRef.current?.returnToMenu();
                  }}
                  className="py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-extrabold inline-flex items-center justify-center gap-1"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Garasi TJ</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleStartStage(runResult.mapId, runResult.levelNumber)
                  }
                  className="py-2.5 rounded-2xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ulang Level</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuTab("levels");
                  controllerRef.current?.returnToMenu();
                }}
                className="w-full py-2 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-xs font-bold"
              >
                Pilih Rute / Level Lain
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function GamePage() {
  return (
    <RoleGuard allowedRoles={["user"]}>
      <TjWeaveCareerContent />
    </RoleGuard>
  );
}
