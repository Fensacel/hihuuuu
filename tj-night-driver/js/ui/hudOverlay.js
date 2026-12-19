/**
 * Retro HUD Overlay, Corridor Selection Title Screen & End-of-Shift Report Manager
 */

import { CORRIDOR_ROUTES } from "../data/routesData.js";

const HIGH_SCORE_KEY = "tj_night_driver_best_score";

export class HudOverlay {
  constructor(handlers) {
    this.handlers = handlers;
    this.selectedRouteId = "K1";
    this.toastTimer = 0;

    // Cache DOM elements
    this.elTopHud = document.getElementById("topHud");
    this.elTouchControls = document.getElementById("touchControls");
    this.elMenuOverlay = document.getElementById("menuOverlay");
    this.elGameOverOverlay = document.getElementById("gameOverOverlay");
    this.elCorridorGrid = document.getElementById("corridorGrid");
    this.elMenuBest = document.getElementById("menuBestScore");
    this.elEventToast = document.getElementById("eventToast");

    // HUD fields
    this.elCorridorBadge = document.getElementById("hudCorridorBadge");
    this.elNextHalte = document.getElementById("hudNextHalte");
    this.elDistFill = document.getElementById("hudDistFill");
    this.elTimer = document.getElementById("hudTimer");
    this.elScore = document.getElementById("hudScore");
    this.elCombo = document.getElementById("hudCombo");
    this.elBuswayTag = document.getElementById("hudBuswayTag");
    this.elBtnMute = document.getElementById("btnMute");
    this.elBtnHorn = document.getElementById("btnHorn");
    this.elBtnBrake = document.getElementById("btnBrake");
    this.elBtnLeft = document.getElementById("btnLeft");
    this.elBtnRight = document.getElementById("btnRight");

    // Report fields
    this.elReportHeader = document.getElementById("reportHeader");
    this.elReportTitle = document.getElementById("reportTitle");
    this.elReportReason = document.getElementById("reportReason");
    this.elStatScore = document.getElementById("statScore");
    this.elStatDistance = document.getElementById("statDistance");
    this.elStatHalte = document.getElementById("statHalte");
    this.elStatHonked = document.getElementById("statHonked");
    this.elStatBest = document.getElementById("statBestScore");

    this.renderCorridorCards();
    this.bindButtons();
    this.refreshBestScoreDisplay();
  }

  getBestScore() {
    try {
      return Number(window.localStorage.getItem(HIGH_SCORE_KEY) || "0") || 0;
    } catch {
      return 0;
    }
  }

  saveBestScore(score) {
    const prev = this.getBestScore();
    const best = Math.max(prev, Math.floor(score));
    try {
      window.localStorage.setItem(HIGH_SCORE_KEY, String(best));
    } catch {
      // ignore storage quota errors
    }
    return best;
  }

  refreshBestScoreDisplay() {
    const best = this.getBestScore();
    if (this.elMenuBest) this.elMenuBest.textContent = best.toLocaleString("id-ID");
  }

  renderCorridorCards() {
    if (!this.elCorridorGrid) return;
    this.elCorridorGrid.innerHTML = "";
    for (const route of CORRIDOR_ROUTES) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `corridor-card${route.id === this.selectedRouteId ? " selected" : ""}`;
      btn.dataset.routeId = route.id;
      btn.innerHTML = `
        <div class="corridor-top">
          <span class="corridor-pill" style="background:${route.badgeColor}">${route.code}</span>
          <span class="corridor-diff">${route.difficultyLabel}</span>
        </div>
        <div class="corridor-name">${route.name}</div>
        <div class="corridor-desc">${route.description}</div>
      `;
      btn.addEventListener("click", () => {
        this.selectedRouteId = route.id;
        this.renderCorridorCards();
        this.handlers.onSelectRoute(route.id);
      });
      this.elCorridorGrid.appendChild(btn);
    }
  }

  bindButtons() {
    const btnStart = document.getElementById("btnStartShift");
    const btnRestart = document.getElementById("btnRestart");
    const btnChange = document.getElementById("btnChangeRoute");

    btnStart?.addEventListener("click", () => this.handlers.onStart(this.selectedRouteId));
    btnRestart?.addEventListener("click", () => this.handlers.onStart(this.selectedRouteId));
    btnChange?.addEventListener("click", () => this.handlers.onShowMenu());

    this.elBtnMute?.addEventListener("click", () => {
      const muted = this.handlers.onToggleMute();
      this.elBtnMute.textContent = muted ? "MUTE" : "SFX ON";
      this.elBtnMute.classList.toggle("muted", muted);
    });

    // Mobile / On-screen arcade buttons
    const bindTap = (el, fn) => {
      if (!el) return;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        el.classList.add("active");
        fn();
      });
      const clear = () => el.classList.remove("active");
      el.addEventListener("pointerup", clear);
      el.addEventListener("pointercancel", clear);
      el.addEventListener("pointerleave", clear);
    };

    bindTap(this.elBtnLeft, () => this.handlers.onSteer(-1));
    bindTap(this.elBtnRight, () => this.handlers.onSteer(1));
    bindTap(this.elBtnHorn, () => this.handlers.onHorn());

    if (this.elBtnBrake) {
      this.elBtnBrake.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.elBtnBrake.classList.add("active");
        this.handlers.onBrakeChange(true);
      });
      const releaseBrake = () => {
        this.elBtnBrake.classList.remove("active");
        this.handlers.onBrakeChange(false);
      };
      this.elBtnBrake.addEventListener("pointerup", releaseBrake);
      this.elBtnBrake.addEventListener("pointercancel", releaseBrake);
      this.elBtnBrake.addEventListener("pointerleave", releaseBrake);
    }
  }

  setMode(mode, route) {
    this.elMenuOverlay?.classList.toggle("hidden", mode !== "menu");
    this.elGameOverOverlay?.classList.toggle("hidden", mode !== "gameover");
    this.elTopHud?.classList.toggle("hidden", mode !== "playing");
    this.elTouchControls?.classList.toggle("hidden", mode !== "playing");

    if (mode === "menu") {
      this.hideToast();
      this.refreshBestScoreDisplay();
    }

    if (mode === "playing" && route && this.elCorridorBadge) {
      this.elCorridorBadge.textContent = route.code;
      this.elCorridorBadge.style.background = route.badgeColor;
    }
  }

  showToast(text, variant = "warning", durationSec = 2.4) {
    if (!this.elEventToast) return;
    this.toastTimer = durationSec;
    this.elEventToast.textContent = text;
    this.elEventToast.className = `event-toast ${variant}`;
  }

  hideToast() {
    this.toastTimer = 0;
    this.elEventToast?.classList.add("hidden");
  }

  updateHud(dt, state, nextHalte) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.elEventToast?.classList.add("hidden");
      }
    }

    if (this.elNextHalte) {
      this.elNextHalte.textContent = `${nextHalte.name.toUpperCase()} · ${Math.round(nextHalte.distMeters)}M`;
    }
    if (this.elDistFill) {
      this.elDistFill.style.width = `${Math.round(nextHalte.progress * 100)}%`;
    }
    if (this.elTimer) {
      this.elTimer.textContent = `${Math.max(0, state.headwaySec).toFixed(1)}s`;
      this.elTimer.classList.toggle("danger", state.headwaySec <= 10);
    }
    if (this.elScore) {
      this.elScore.textContent = String(Math.floor(state.score)).padStart(5, "0");
    }
    if (this.elCombo) {
      this.elCombo.textContent = `x${state.combo}`;
    }
    if (this.elBuswayTag) {
      this.elBuswayTag.classList.toggle("hidden", !state.inBusway);
    }
    if (this.elBtnHorn) {
      this.elBtnHorn.classList.toggle("cooldown", state.hornCooldown > 0);
      this.elBtnHorn.textContent =
        state.hornCooldown > 0
          ? `ANGIN ${Math.ceil(state.hornCooldown)}s`
          : "KLAKSON";
    }
  }

  showGameOver(report) {
    const best = this.saveBestScore(report.score);
    this.setMode("gameover");
    this.hideToast();

    const isCrash = report.reasonType === "crash";
    if (this.elReportHeader) {
      this.elReportHeader.classList.toggle("danger", isCrash);
    }
    if (this.elReportTitle) {
      this.elReportTitle.textContent = isCrash
        ? "ARMADA TROUBLE!"
        : "WAKTU HEADWAY HABIS";
    }
    if (this.elReportReason) {
      this.elReportReason.textContent = report.reasonText;
    }
    if (this.elStatScore) {
      this.elStatScore.textContent = Math.floor(report.score).toLocaleString("id-ID");
    }
    if (this.elStatDistance) {
      this.elStatDistance.textContent = `${(report.distanceMeters / 1000).toFixed(2)} km`;
    }
    if (this.elStatHalte) {
      this.elStatHalte.textContent = String(report.haltesServed);
    }
    if (this.elStatHonked) {
      this.elStatHonked.textContent = String(report.honkedIntruders);
    }
    if (this.elStatBest) {
      this.elStatBest.textContent = best.toLocaleString("id-ID");
    }
  }
}
