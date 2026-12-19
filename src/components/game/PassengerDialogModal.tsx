"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  LogOut,
  Smartphone,
  X,
} from "lucide-react";
import type {
  NpcScenario,
  RouteChoiceOption,
} from "@/lib/pramusapaGameEngine";
import { getCorridorColor } from "@/lib/pramusapaGameEngine";

interface PassengerDialogModalProps {
  scenario: NpcScenario | null;
  anchorPos?: { xPct: number; yPct: number };
  onOpenPhone: () => void;
  onResolve: (choice: RouteChoiceOption) => void;
  onDismiss: () => void;
}

type WheelSlot =
  | {
      kind: "phone";
      id: string;
      shortLabel: string;
      sublabel: string;
      badgeText: string;
    }
  | {
      kind: "choice";
      id: string;
      choice: RouteChoiceOption;
      shortLabel: string;
      sublabel: string;
      badgeText: string;
      isTransit: boolean;
      corridorCode: string;
    }
  | {
      kind: "dismiss";
      id: string;
      shortLabel: string;
      sublabel: string;
      badgeText: string;
    };

/**
 * Signature 2D Atmospheric Indie UI:
 * 1. Floating 5-Slot Curved Arc Selection Wheel anchored right above the player's head,
 *    with a Retro Dashed Pixel Label Box above the active peak slot.
 * 2. Classic Retro Double-Border Dialogue Box at the bottom with smooth typewriter text
 *    and blinking advance indicator.
 * Preserves 100% of instant auto-resolve mechanics (no extra "Lanjut Layani" click).
 */
export function PassengerDialogModal({
  scenario,
  anchorPos = { xPct: 50, yPct: 48 },
  onOpenPhone,
  onResolve,
  onDismiss,
}: PassengerDialogModalProps) {
  const [activeIdx, setActiveIdx] = useState(2); // Center choice slot by default
  const [picked, setPicked] = useState<RouteChoiceOption | null>(null);
  const [typedCount, setTypedCount] = useState(0);
  const resolveTimerRef = useRef<number | null>(null);

  const slots: WheelSlot[] = useMemo(() => {
    if (!scenario) return [];
    const choiceSlots: WheelSlot[] = scenario.choices.map((c) => {
      const primary = c.corridorBadges[0] ?? "TJ";
      const isTransit = c.corridorBadges.length > 1;
      const badgeText = isTransit
        ? `${primary}⇄`
        : primary === "TJ" || primary === "!"
          ? primary
          : `K${primary}`;
      return {
        kind: "choice",
        id: c.id,
        choice: c,
        shortLabel: c.label,
        sublabel: c.sublabel,
        badgeText,
        isTransit,
        corridorCode: primary,
      };
    });

    return [
      {
        kind: "phone",
        id: "slot-phone",
        shortLabel: "HP Dinas",
        sublabel: "Cek peta 6 koridor & router Dijkstra TJ PULSE",
        badgeText: "HP",
      },
      ...choiceSlots,
      {
        kind: "dismiss",
        id: "slot-dismiss",
        shortLabel: "Tunda",
        sublabel: "Kembali ke peron dulu",
        badgeText: "ESC",
      },
    ];
  }, [scenario]);

  // Reset state & run smooth typewriter reveal whenever scenario changes
  useEffect(() => {
    setPicked(null);
    setActiveIdx(2);
    setTypedCount(0);
    if (resolveTimerRef.current !== null) {
      window.clearTimeout(resolveTimerRef.current);
      resolveTimerRef.current = null;
    }
    if (!scenario) return;

    const fullLen = scenario.questionText.length;
    let cur = 0;
    const interval = window.setInterval(() => {
      cur += 2;
      if (cur >= fullLen) {
        setTypedCount(fullLen);
        window.clearInterval(interval);
      } else {
        setTypedCount(cur);
      }
    }, 22);

    return () => {
      window.clearInterval(interval);
      if (resolveTimerRef.current !== null) {
        window.clearTimeout(resolveTimerRef.current);
        resolveTimerRef.current = null;
      }
    };
  }, [scenario]);

  const executeSlot = (slot: WheelSlot) => {
    if (picked) return;
    if (slot.kind === "phone") {
      onOpenPhone();
      return;
    }
    if (slot.kind === "dismiss") {
      onDismiss();
      return;
    }
    // Choice picked: crisp brief green/red flash then auto-resolve immediately!
    const choice = slot.choice;
    setPicked(choice);
    const delayMs = choice.isCorrect ? 280 : 420;
    resolveTimerRef.current = window.setTimeout(() => {
      resolveTimerRef.current = null;
      setPicked(null);
      onResolve(choice);
    }, delayMs);
  };

  // Keyboard navigation for the Floating Arc Wheel (Left/Right/A/D, Enter/Space, Esc)
  useEffect(() => {
    if (!scenario || slots.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (picked) return;
      const k = e.key.toLowerCase();
      if (k === "arrowleft" || k === "a") {
        e.preventDefault();
        setActiveIdx((prev) => (prev - 1 + slots.length) % slots.length);
      } else if (k === "arrowright" || k === "d") {
        e.preventDefault();
        setActiveIdx((prev) => (prev + 1) % slots.length);
      } else if (k === "enter" || k === " ") {
        e.preventDefault();
        const activeSlot = slots[activeIdx];
        if (activeSlot) executeSlot(activeSlot);
      } else if (k === "escape") {
        e.preventDefault();
        onDismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [scenario, slots, activeIdx, picked]);

  if (!scenario || slots.length === 0) return null;

  const activeSlot = slots[activeIdx] ?? slots[0];
  const isTyping = typedCount < scenario.questionText.length;
  const visibleQuestion = scenario.questionText.slice(0, typedCount);

  // Arrange the 5 slots symmetrically around the active slot (offset -2, -1, 0, +1, +2)
  const orderedArc = [-2, -1, 0, 1, 2].map((rel) => {
    const idx = (activeIdx + rel + slots.length) % slots.length;
    return { rel, idx, slot: slots[idx] };
  });

  // Safe clamped position inside the cinematic frame so top label box never clips!
  const clampedX = Math.max(24, Math.min(76, anchorPos.xPct));
  const clampedY = Math.max(30, Math.min(50, anchorPos.yPct - 4));

  return (
    <div
      className="absolute inset-0 z-30 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Interaksi Penumpang TransJakarta"
    >
      {/* Subtle atmospheric vignette dim while keeping the pixel art halte & characters visible */}
      <div
        onClick={onDismiss}
        className="absolute inset-0 bg-gradient-to-b from-[#05070D]/35 via-transparent to-[#05070D]/75"
      />

      {/* === 1. FLOATING 5-SLOT CURVED ARC SELECTION WHEEL ABOVE PLAYER HEAD === */}
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none"
        style={{
          left: `clamp(146px, ${clampedX}%, calc(100% - 146px))`,
          top: `clamp(112px, ${clampedY}%, 52%)`,
        }}
      >
        {/* Retro Dashed Pixel Label Box above active peak slot */}
        <div className="pointer-events-auto flex items-center gap-1.5 mb-2.5 sm:mb-3">
          <button
            type="button"
            disabled={Boolean(picked)}
            onClick={() =>
              setActiveIdx((prev) => (prev - 1 + slots.length) % slots.length)
            }
            aria-label="Pilihan sebelumnya"
            className="w-6 h-6 bg-[#0B0D14]/90 border border-slate-400/70 text-slate-200 hover:bg-[#1E293B] flex items-center justify-center transition"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div
            className={`pixel-dashed-label px-3 py-1.5 text-center max-w-[215px] sm:max-w-[270px] transition-colors ${
              picked
                ? picked.isCorrect
                  ? "!border-[#4ADE80] text-[#4ADE80]"
                  : "!border-[#F87171] text-[#F87171]"
                : "text-[#F8FAFC]"
            }`}
          >
            <div className="font-pixel text-[10px] sm:text-xs font-bold tracking-wide truncate">
              {picked
                ? picked.isCorrect
                  ? `TEPAT! +${scenario.rewardScore} PTS`
                  : "SALAH · -50 PTS"
                : activeSlot.shortLabel}
            </div>
          </div>

          <button
            type="button"
            disabled={Boolean(picked)}
            onClick={() => setActiveIdx((prev) => (prev + 1) % slots.length)}
            aria-label="Pilihan berikutnya"
            className="w-6 h-6 bg-[#0B0D14]/90 border border-slate-400/70 text-slate-200 hover:bg-[#1E293B] flex items-center justify-center transition"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 5 Curved Arc Bubbles */}
        <div className="relative h-[78px] sm:h-[88px] w-[280px] sm:w-[320px] pointer-events-auto">
          {orderedArc.map(({ rel, idx, slot }) => {
            const isActive = rel === 0;
            const isPickedChoice =
              slot.kind === "choice" && picked?.id === slot.choice.id;
            // Curved arc geometry: center sits highest (y=0), sides curve downward smoothly
            const xOff = rel * 58;
            const yOff = Math.abs(rel) === 0 ? 0 : Math.abs(rel) === 1 ? 14 : 34;
            const scale = isActive ? 1.14 : Math.abs(rel) === 1 ? 0.94 : 0.82;

            let bubbleStyle = isActive
              ? "bg-[#F8FAFC] text-[#0B0D14] border-2 border-[#0B0D14] shadow-[0_0_0_2px_#F8FAFC,0_10px_24px_rgba(0,0,0,0.65)]"
              : "bg-slate-400/55 text-slate-900/85 border-2 border-[#0B0D14]/70 hover:bg-slate-200/80";

            if (isPickedChoice) {
              bubbleStyle = picked.isCorrect
                ? "bg-[#22C55E] text-white border-2 border-white shadow-[0_0_0_2px_#14532D,0_0_24px_rgba(34,197,94,0.85)]"
                : "bg-[#EF4444] text-white border-2 border-white shadow-[0_0_0_2px_#7F1D1D,0_0_24px_rgba(239,68,68,0.85)]";
            }

            const corColor =
              slot.kind === "choice"
                ? getCorridorColor(slot.corridorCode)
                : null;

            return (
              <button
                key={slot.id}
                type="button"
                disabled={Boolean(picked)}
                onMouseEnter={() => {
                  if (!picked) setActiveIdx(idx);
                }}
                onClick={() => {
                  setActiveIdx(idx);
                  executeSlot(slot);
                }}
                aria-label={slot.shortLabel}
                style={{
                  left: `calc(50% + ${xOff}px)`,
                  top: `${yOff}px`,
                  transform: `translateX(-50%) scale(${scale})`,
                  zIndex: isActive ? 20 : 10 - Math.abs(rel),
                }}
                className={`absolute w-12 h-12 sm:w-13 sm:h-13 rounded-full flex flex-col items-center justify-center transition-all duration-150 cursor-pointer ${bubbleStyle}`}
              >
                {isPickedChoice ? (
                  picked.isCorrect ? (
                    <Check className="w-6 h-6 stroke-[3]" />
                  ) : (
                    <X className="w-6 h-6 stroke-[3]" />
                  )
                ) : slot.kind === "phone" ? (
                  <>
                    <Smartphone
                      className={`w-4 h-4 ${
                        isActive ? "text-[#0E3C8C]" : "text-slate-800"
                      }`}
                    />
                    <span className="font-pixel text-[7px] font-bold mt-0.5 leading-none">
                      HP
                    </span>
                  </>
                ) : slot.kind === "dismiss" ? (
                  <>
                    <LogOut
                      className={`w-4 h-4 ${
                        isActive ? "text-slate-900" : "text-slate-800"
                      }`}
                    />
                    <span className="font-pixel text-[7px] font-bold mt-0.5 leading-none">
                      BACK
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className="font-pixel text-[8px] sm:text-[9px] font-bold px-1.5 py-0.5 rounded-sm leading-none"
                      style={
                        isActive && corColor
                          ? { backgroundColor: corColor.bg, color: corColor.text }
                          : {
                              backgroundColor: "rgba(15,23,42,0.78)",
                              color: "#F8FAFC",
                            }
                      }
                    >
                      {slot.badgeText}
                    </span>
                    {slot.isTransit && (
                      <GitBranch
                        className={`w-3 h-3 mt-0.5 ${
                          isActive ? "text-[#0B0D14]" : "text-slate-900/75"
                        }`}
                      />
                    )}
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* === 2. RETRO DOUBLE-BORDER TYPEWRITER DIALOGUE BOX AT BOTTOM === */}
      <div className="absolute bottom-2.5 inset-x-2.5 sm:bottom-4 sm:inset-x-8 max-w-2xl mx-auto">
        {/* Speaker Name Plate */}
        <div className="flex items-center justify-between gap-2 mb-1 px-1">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 border-2 border-[#E2E8F0] shadow-[0_0_0_2px_#0B0D14] ${
              scenario.isEmergencyScenario
                ? "bg-[#B91C1C] text-white"
                : "bg-[#132954] text-[#FACC15]"
            }`}
          >
            {scenario.isEmergencyScenario && (
              <AlertTriangle className="w-3 h-3 text-[#FACC15] shrink-0" />
            )}
            <span className="font-pixel text-[9px] sm:text-[10px] font-bold tracking-wide">
              {scenario.passengerName}
            </span>
          </div>

          <span className="font-pixel text-[8px] sm:text-[9px] text-slate-300 bg-[#0B0D14]/85 px-2 py-0.5 border border-slate-600/80">
            {scenario.isEmergencyScenario
              ? "MODE DARURAT · DETOUR"
              : scenario.kind === "tap_in_help"
                ? "BANTUAN PERON"
                : `LVL ${scenario.level} · RUTE TJ`}
          </span>
        </div>

        {/* Main Retro Pixel Dialogue Frame */}
        <div
          onClick={() => {
            if (isTyping) {
              setTypedCount(scenario.questionText.length);
            }
          }}
          className="pixel-retro-box px-3.5 py-2.5 sm:px-5 sm:py-3.5 cursor-pointer"
        >
          <p className="font-pixel-body text-xl sm:text-[25px] leading-[1.2] text-[#F8FAFC] min-h-[46px] sm:min-h-[54px]">
            &ldquo;{visibleQuestion}&rdquo;
            {isTyping && (
              <span className="inline-block w-2 h-4 bg-[#FACC15] ml-1 align-middle animate-pixel-blink" />
            )}
          </p>

          {/* Active Wheel Option Detail + Blinking Retro Arrow */}
          <div className="mt-2 pt-1.5 border-t border-slate-700/80 flex items-center justify-between gap-2">
            <div className="font-pixel-body text-base sm:text-lg leading-tight truncate text-amber-200/95">
              {picked ? (
                <span
                  className={
                    picked.isCorrect ? "text-emerald-400" : "text-red-400"
                  }
                >
                  {picked.isCorrect
                    ? `✓ Tepat! +${scenario.rewardScore} Poin`
                    : "✕ Salah rute · -50 Poin"}
                </span>
              ) : (
                <span>
                  <strong className="text-[#FACC15]">▸</strong>{" "}
                  {activeSlot.sublabel}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline font-pixel text-[8px] text-slate-400">
                ◀ ▶ GESER · ENTER PILIH
              </span>
              <button
                type="button"
                disabled={Boolean(picked)}
                onClick={(e) => {
                  e.stopPropagation();
                  executeSlot(activeSlot);
                }}
                className="font-pixel text-[9px] text-[#FACC15] hover:text-white inline-flex items-center gap-1"
              >
                <span>PILIH</span>
                <span className="animate-pixel-blink">▼</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
