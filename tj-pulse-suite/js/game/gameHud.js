/**
 * Portrait-First HUD, Title Screen (Mode & 4 Unlockable Liveries),
 * Pause, Finish Gate Banner & Game Over Overlay for TJ WEAVE 3D.
 */

import {
  BOOST_MIN_ACTIVATION,
  BUS_LIVERIES,
  FINISH_DISTANCE_M,
  GAME_MODES,
  loadProgress,
} from "./gameConfig.js";
import { escapeHtml } from "../store.js";

export class WeaveGameHud {
  constructor(rootEl, popupsEl, handlers) {
    this.rootEl = rootEl;
    this.popupsEl = popupsEl;
    this.handlers = handlers;
    this.selectedMode = "santai";
    this.selectedLivery = loadProgress().selectedLivery || "classic";
    this.els = {};
    this._renderShell();
  }

  _renderShell() {
    this.rootEl.innerHTML = `
      <!-- PLAYING HUD (Portrait-First Top Stacking + Bottom Thumb Zone) -->
      <div id="weave-play-hud" class="hidden absolute inset-0 flex flex-col justify-between pointer-events-none">
        <!-- Top Area with Safe Area Inset -->
        <div class="px-3 pt-[max(12px,env(safe-area-inset-top))] space-y-2">
          <!-- Row 1: Exit to Map (Left) | Lives + Mute + Pause (Right) -->
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              id="weave-exit-btn"
              class="pointer-events-auto px-3 py-1.5 rounded-full bg-zinc-950/75 hover:bg-zinc-950 text-white border border-white/25 backdrop-blur-md text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition"
            >
              <span>← Peta TJ</span>
            </button>

            <div class="pointer-events-auto flex items-center gap-1.5">
              <div
                id="weave-lives-pill"
                class="px-2.5 py-1.5 rounded-full bg-zinc-950/75 border border-white/20 backdrop-blur-md font-mono text-xs font-bold text-white flex items-center gap-1"
              ></div>
              <button
                type="button"
                id="weave-mute-btn"
                class="w-8 h-8 rounded-full bg-zinc-950/75 hover:bg-zinc-950 text-white border border-white/20 backdrop-blur-md text-xs font-bold flex items-center justify-center"
                title="Mute / Unmute"
              >
                🔊
              </button>
              <button
                type="button"
                id="weave-pause-btn"
                class="w-8 h-8 rounded-full bg-zinc-950/75 hover:bg-zinc-950 text-white border border-white/20 backdrop-blur-md text-xs font-bold flex items-center justify-center"
                title="Jeda"
              >
                ❚❚
              </button>
            </div>
          </div>

          <!-- Row 2: Centered Large Score + Multiplier + Zone Progress Pill -->
          <div class="flex flex-col items-center text-center">
            <div class="flex items-baseline gap-2">
              <span
                id="weave-score-val"
                class="font-mono tabular-nums text-3xl sm:text-4xl font-extrabold text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.65)] leading-none"
              >0</span>
              <span
                id="weave-mult-badge"
                class="font-mono text-xs font-extrabold px-2 py-0.5 rounded-full bg-amber-400 text-zinc-950 shadow"
              >×1</span>
            </div>

            <div class="mt-1.5 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-950/65 border border-white/15 backdrop-blur-md font-mono text-[10px] font-bold text-white">
              <span id="weave-zone-label">SUDIRMAN SIANG · 0%</span>
              <span id="weave-busway-badge" class="hidden px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 text-[9px]">BUSWAY ×1.2</span>
            </div>
          </div>
        </div>

        <!-- Bottom Thumb Zone (25% Lower Area): Subtle ◀ / ▶ + Large Capsule BOOST + Energy Bar -->
        <div class="px-4 pb-[max(18px,env(safe-area-inset-bottom))] flex flex-col items-center gap-2">
          <!-- Boost Energy Progress Bar -->
          <div class="w-full max-w-[260px] h-2 rounded-full bg-zinc-950/65 border border-white/25 overflow-hidden backdrop-blur-sm">
            <div
              id="weave-boost-bar"
              class="h-full bg-gradient-to-r from-sky-400 via-amber-300 to-orange-500 transition-[width] duration-75"
              style="width: 0%"
            ></div>
          </div>

          <!-- Thumb Controls Row -->
          <div class="w-full max-w-[340px] flex items-center justify-between gap-3 pointer-events-auto">
            <button
              type="button"
              id="weave-tap-left"
              aria-label="Geser Kiri"
              class="w-14 h-12 rounded-2xl bg-zinc-950/45 active:bg-white/90 active:text-zinc-950 text-white border border-white/30 backdrop-blur-sm text-lg font-extrabold flex items-center justify-center transition"
            >
              ◀
            </button>

            <button
              type="button"
              id="weave-boost-btn"
              class="flex-1 h-12 rounded-full bg-zinc-900/75 text-zinc-300 border-2 border-white/25 font-mono text-xs font-extrabold tracking-wider shadow-lg active:scale-95 transition"
            >
              BOOST (0%)
            </button>

            <button
              type="button"
              id="weave-tap-right"
              aria-label="Geser Kanan"
              class="w-14 h-12 rounded-2xl bg-zinc-950/45 active:bg-white/90 active:text-zinc-950 text-white border border-white/30 backdrop-blur-sm text-lg font-extrabold flex items-center justify-center transition"
            >
              ▶
            </button>
          </div>
        </div>
      </div>

      <!-- TITLE SCREEN OVERLAY (Portrait-First) -->
      <div
        id="weave-title-overlay"
        class="absolute inset-0 bg-zinc-950/55 backdrop-blur-[3px] flex items-center justify-center p-4 pointer-events-auto"
      >
        <div class="w-full max-w-sm rounded-3xl bg-white/95 text-zinc-950 border border-white shadow-2xl p-4 space-y-3.5 max-h-[92dvh] overflow-y-auto">
          <div class="flex items-center justify-between gap-2">
            <button
              type="button"
              id="weave-title-exit"
              class="px-2.5 py-1 rounded-full bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-800"
            >
              ← Peta TJ
            </button>
            <span id="weave-total-score-chip" class="font-mono text-[10px] font-bold px-2.5 py-1 rounded-full bg-zinc-950 text-white">
              TOTAL 0 PT
            </span>
          </div>

          <div class="text-center space-y-1">
            <div class="font-mono text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
              MINIATURE DIE-CAST 3D · 5 LAJUR
            </div>
            <h1 class="text-2xl font-extrabold tracking-tight text-zinc-950">
              TJ WEAVE 3D
            </h1>
            <p class="text-[11px] text-zinc-600 leading-snug">
              Geser jari kiri–kanan, salip tipis untuk <strong>NEAR MISS</strong> &amp; isi <strong>BOOST</strong> menuju Gerbang Halte Kota!
            </p>
          </div>

          <!-- Difficulty Mode Selector -->
          <div class="grid grid-cols-2 gap-2" id="weave-mode-grid"></div>

          <!-- 4 Unlockable TransJakarta Die-Cast Liveries -->
          <div class="space-y-1.5">
            <div class="font-mono text-[10px] font-bold text-zinc-500">PILIH LIVERY BUS TJ</div>
            <div class="grid grid-cols-2 gap-1.5" id="weave-livery-grid"></div>
          </div>

          <button
            type="button"
            id="weave-start-btn"
            class="w-full py-3 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-extrabold shadow-lg active:scale-[0.98] transition"
          >
            ▶ MULAI WEAVE 3D
          </button>
        </div>
      </div>

      <!-- PAUSE OVERLAY -->
      <div
        id="weave-pause-overlay"
        class="hidden absolute inset-0 bg-zinc-950/65 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
      >
        <div class="w-full max-w-xs rounded-3xl bg-white text-zinc-950 p-5 text-center space-y-3 shadow-2xl">
          <h2 class="text-lg font-extrabold">Permainan Dijeda</h2>
          <button
            type="button"
            id="weave-resume-btn"
            class="w-full py-2.5 rounded-2xl bg-zinc-950 text-white text-xs font-extrabold"
          >
            Lanjutkan
          </button>
          <button
            type="button"
            id="weave-pause-exit-btn"
            class="w-full py-2.5 rounded-2xl bg-zinc-100 text-zinc-800 text-xs font-bold"
          >
            ← Kembali ke Peta TJ
          </button>
        </div>
      </div>

      <!-- FINISH GATE / ENDLESS MODE OVERLAY -->
      <div
        id="weave-finish-overlay"
        class="hidden absolute inset-0 bg-zinc-950/65 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
      >
        <div class="w-full max-w-xs rounded-3xl bg-white text-zinc-950 p-5 text-center space-y-3 shadow-2xl">
          <div class="font-mono text-[10px] font-extrabold text-blue-700">5.000M TERCAPAI!</div>
          <h2 class="text-xl font-extrabold">GERBANG HALTE KOTA!</h2>
          <p class="text-xs text-zinc-600">Selamat! Kamu menaklukkan Sudirman Siang, Semanggi Senja &amp; Tol Layang Malam.</p>
          <button
            type="button"
            id="weave-endless-btn"
            class="w-full py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-500 text-zinc-950 text-xs font-extrabold"
          >
            🔥 Lanjut Endless Mode
          </button>
          <button
            type="button"
            id="weave-finish-exit-btn"
            class="w-full py-2.5 rounded-2xl bg-zinc-950 text-white text-xs font-bold"
          >
            Selesai &amp; Simpan Skor
          </button>
        </div>
      </div>

      <!-- GAME OVER OVERLAY -->
      <div
        id="weave-gameover-overlay"
        class="hidden absolute inset-0 bg-zinc-950/70 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
      >
        <div class="w-full max-w-xs rounded-3xl bg-white text-zinc-950 p-5 text-center space-y-3.5 shadow-2xl">
          <div class="font-mono text-[10px] font-bold text-zinc-500">HASIL NARIK · TJ WEAVE 3D</div>
          <h2 class="text-xl font-extrabold">SHIFT BERAKHIR</h2>

          <div class="grid grid-cols-2 gap-2">
            <div class="rounded-2xl bg-zinc-100 p-2.5">
              <div id="weave-go-score" class="font-mono text-base font-extrabold text-zinc-950">0</div>
              <div class="text-[10px] text-zinc-500">Skor Sesi</div>
            </div>
            <div class="rounded-2xl bg-zinc-100 p-2.5">
              <div id="weave-go-best" class="font-mono text-base font-extrabold text-blue-700">0</div>
              <div class="text-[10px] text-zinc-500">Rekor Terbaik</div>
            </div>
            <div class="rounded-2xl bg-zinc-100 p-2.5">
              <div id="weave-go-dist" class="font-mono text-sm font-extrabold text-zinc-950">0m</div>
              <div class="text-[10px] text-zinc-500">Jarak Tempuh</div>
            </div>
            <div class="rounded-2xl bg-zinc-100 p-2.5">
              <div id="weave-go-nearmiss" class="font-mono text-sm font-extrabold text-zinc-950">0</div>
              <div class="text-[10px] text-zinc-500">Near Miss</div>
            </div>
          </div>

          <div id="weave-go-total" class="font-mono text-[10px] text-zinc-500"></div>

          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              id="weave-retry-btn"
              class="py-2.5 rounded-2xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold"
            >
              ↻ Main Lagi
            </button>
            <button
              type="button"
              id="weave-go-exit-btn"
              class="py-2.5 rounded-2xl bg-zinc-950 text-white text-xs font-bold"
            >
              ← Peta TJ
            </button>
          </div>
        </div>
      </div>
    `;

    this.els = {
      playHud: this.rootEl.querySelector("#weave-play-hud"),
      titleOverlay: this.rootEl.querySelector("#weave-title-overlay"),
      pauseOverlay: this.rootEl.querySelector("#weave-pause-overlay"),
      finishOverlay: this.rootEl.querySelector("#weave-finish-overlay"),
      gameOverOverlay: this.rootEl.querySelector("#weave-gameover-overlay"),
      modeGrid: this.rootEl.querySelector("#weave-mode-grid"),
      liveryGrid: this.rootEl.querySelector("#weave-livery-grid"),
      totalChip: this.rootEl.querySelector("#weave-total-score-chip"),
      scoreVal: this.rootEl.querySelector("#weave-score-val"),
      multBadge: this.rootEl.querySelector("#weave-mult-badge"),
      zoneLabel: this.rootEl.querySelector("#weave-zone-label"),
      buswayBadge: this.rootEl.querySelector("#weave-busway-badge"),
      livesPill: this.rootEl.querySelector("#weave-lives-pill"),
      boostBar: this.rootEl.querySelector("#weave-boost-bar"),
      boostBtn: this.rootEl.querySelector("#weave-boost-btn"),
      muteBtn: this.rootEl.querySelector("#weave-mute-btn"),
      goScore: this.rootEl.querySelector("#weave-go-score"),
      goBest: this.rootEl.querySelector("#weave-go-best"),
      goDist: this.rootEl.querySelector("#weave-go-dist"),
      goNearMiss: this.rootEl.querySelector("#weave-go-nearmiss"),
      goTotal: this.rootEl.querySelector("#weave-go-total"),
    };

    // Wire buttons
    this.rootEl.querySelector("#weave-exit-btn")?.addEventListener("click", () => this.handlers.onExitToMap());
    this.rootEl.querySelector("#weave-title-exit")?.addEventListener("click", () => this.handlers.onExitToMap());
    this.rootEl.querySelector("#weave-pause-exit-btn")?.addEventListener("click", () => this.handlers.onExitToMap());
    this.rootEl.querySelector("#weave-go-exit-btn")?.addEventListener("click", () => this.handlers.onExitToMap());
    this.rootEl.querySelector("#weave-start-btn")?.addEventListener("click", () =>
      this.handlers.onStartRun(this.selectedMode, this.selectedLivery)
    );
    this.rootEl.querySelector("#weave-retry-btn")?.addEventListener("click", () =>
      this.handlers.onStartRun(this.selectedMode, this.selectedLivery)
    );
    this.rootEl.querySelector("#weave-pause-btn")?.addEventListener("click", () => this.handlers.onTogglePause());
    this.rootEl.querySelector("#weave-resume-btn")?.addEventListener("click", () => this.handlers.onTogglePause());
    this.rootEl.querySelector("#weave-endless-btn")?.addEventListener("click", () => this.handlers.onContinueEndless());
    this.rootEl.querySelector("#weave-finish-exit-btn")?.addEventListener("click", () => this.handlers.onFinishAndSave());

    this.els.muteBtn?.addEventListener("click", () => {
      const muted = this.handlers.onToggleMute();
      this.els.muteBtn.textContent = muted ? "🔇" : "🔊";
    });

    this.rootEl.querySelector("#weave-tap-left")?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.handlers.onNudgeLane(-1);
    });
    this.rootEl.querySelector("#weave-tap-right")?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.handlers.onNudgeLane(1);
    });
    this.els.boostBtn?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.handlers.onTriggerBoost();
    });

    this.refreshTitleSelectors();
  }

  refreshTitleSelectors() {
    const progress = loadProgress();
    if (this.els.totalChip) {
      this.els.totalChip.textContent = `TOTAL ${progress.totalScore.toLocaleString("id-ID")} PT`;
    }

    // Mode Cards
    this.els.modeGrid.innerHTML = Object.values(GAME_MODES)
      .map((m) => {
        const active = m.id === this.selectedMode;
        return `
          <button
            type="button"
            data-weave-mode="${m.id}"
            class="rounded-2xl p-2.5 text-left border-2 transition ${
              active
                ? "border-blue-700 bg-blue-50"
                : "border-zinc-200 bg-zinc-50 hover:border-zinc-400"
            }"
          >
            <div class="text-xs font-extrabold text-zinc-950">${escapeHtml(m.label)}</div>
            <div class="text-[10px] text-zinc-500 mt-0.5 leading-tight">${escapeHtml(m.subtitle)}</div>
          </button>
        `;
      })
      .join("");

    this.els.modeGrid.querySelectorAll("[data-weave-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.selectedMode = btn.dataset.weaveMode;
        this.refreshTitleSelectors();
      });
    });

    // 4 Unlockable Liveries
    this.els.liveryGrid.innerHTML = BUS_LIVERIES.map((liv) => {
      const unlocked = progress.totalScore >= liv.unlockScore;
      const selected = liv.id === this.selectedLivery && unlocked;
      return `
        <button
          type="button"
          data-weave-livery="${liv.id}"
          ${unlocked ? "" : "disabled"}
          class="rounded-xl p-2 text-left border-2 transition ${
            selected
              ? "border-zinc-950 bg-zinc-950 text-white"
              : unlocked
                ? "border-zinc-200 bg-white hover:border-zinc-400 text-zinc-900"
                : "border-zinc-200 bg-zinc-100 text-zinc-400 opacity-70 cursor-not-allowed"
          }"
        >
          <div class="flex items-center gap-1.5">
            <span class="w-3 h-3 rounded-full shrink-0 border border-black/20" style="background:${liv.accentHex}"></span>
            <span class="text-[10px] font-bold truncate">${escapeHtml(liv.name)}</span>
          </div>
          <div class="font-mono text-[9px] mt-0.5 ${selected ? "text-zinc-300" : "text-zinc-500"}">
            ${unlocked ? (selected ? "DIPILIH" : "TERBUKA") : `🔒 ${(liv.unlockScore / 1000).toFixed(0)}k PT`}
          </div>
        </button>
      `;
    }).join("");

    this.els.liveryGrid.querySelectorAll("[data-weave-livery]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.selectedLivery = btn.dataset.weaveLivery;
        this.handlers.onPreviewLivery(this.selectedLivery);
        this.refreshTitleSelectors();
      });
    });
  }

  setScreen(screen) {
    this.els.playHud.classList.toggle("hidden", screen !== "playing" && screen !== "paused");
    this.els.titleOverlay.classList.toggle("hidden", screen !== "title");
    this.els.pauseOverlay.classList.toggle("hidden", screen !== "paused");
    this.els.finishOverlay.classList.toggle("hidden", screen !== "finish");
    this.els.gameOverOverlay.classList.toggle("hidden", screen !== "gameover");
    if (screen === "title") this.refreshTitleSelectors();
  }

  updatePlayHud(snap) {
    this.els.scoreVal.textContent = Math.floor(snap.score).toLocaleString("id-ID");
    this.els.multBadge.textContent = snap.boosting
      ? `2X BOOST · ×${snap.multiplier}`
      : `×${snap.multiplier}`;
    this.els.multBadge.className = snap.boosting
      ? "font-mono text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-orange-500 text-white animate-pulse shadow"
      : "font-mono text-xs font-extrabold px-2 py-0.5 rounded-full bg-amber-400 text-zinc-950 shadow";

    const pct = Math.min(100, Math.round(((snap.distanceM % FINISH_DISTANCE_M) / FINISH_DISTANCE_M) * 100));
    this.els.zoneLabel.textContent = snap.endless
      ? `ENDLESS · ${(snap.distanceM / 1000).toFixed(1)} KM`
      : `${snap.zoneName} · ${pct}%`;

    this.els.buswayBadge.classList.toggle("hidden", !snap.inBusway);
    this.els.livesPill.textContent = "❤️".repeat(Math.max(0, snap.lives));

    const boostPct = Math.round(snap.boostEnergy);
    this.els.boostBar.style.width = `${boostPct}%`;
    const ready = boostPct >= BOOST_MIN_ACTIVATION;
    if (snap.boosting) {
      this.els.boostBtn.textContent = "⚡ BOOST AKTIF!";
      this.els.boostBtn.className =
        "flex-1 h-12 rounded-full bg-orange-500 text-white border-2 border-white font-mono text-xs font-extrabold tracking-wider shadow-lg animate-pulse";
    } else if (ready) {
      this.els.boostBtn.textContent = `⚡ BOOST (${boostPct}%)`;
      this.els.boostBtn.className =
        "flex-1 h-12 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 border-2 border-white font-mono text-xs font-extrabold tracking-wider shadow-lg active:scale-95 transition";
    } else {
      this.els.boostBtn.textContent = `BOOST (${boostPct}%)`;
      this.els.boostBtn.className =
        "flex-1 h-12 rounded-full bg-zinc-900/70 text-zinc-400 border-2 border-white/20 font-mono text-xs font-extrabold tracking-wider";
    }
  }

  showGameOver(summary) {
    this.els.goScore.textContent = Math.floor(summary.score).toLocaleString("id-ID");
    this.els.goBest.textContent = summary.bestScore.toLocaleString("id-ID");
    this.els.goDist.textContent = `${Math.round(summary.distanceM)}m`;
    this.els.goNearMiss.textContent = String(summary.nearMissCount);
    this.els.goTotal.textContent = `Akumulasi Livery: ${summary.totalScore.toLocaleString("id-ID")} PT`;
    this.setScreen("gameover");
  }

  spawnPopup(text, colorClass = "bg-amber-400 text-zinc-950") {
    if (!this.popupsEl) return;
    const el = document.createElement("div");
    el.className = `weave-popup shadow-lg ${colorClass}`;
    el.textContent = text;
    this.popupsEl.appendChild(el);
    window.setTimeout(() => el.remove(), 960);
  }
}
