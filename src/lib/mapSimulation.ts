import type { SimulatedBus } from "@/types/tj";

export type Graphics = "hemat" | "seimbang" | "detail";
export type Daylight = "siang" | "senja" | "malam";
export type MapOptions = {
  light: "auto" | Daylight;
  rain: boolean;
  cinema: boolean;
};
export function jakartaHour(timestamp: number) {
  return new Date(timestamp + 7 * 3600000).getUTCHours();
}
export function daylight(hour: number): Daylight {
  if (hour === 5 || hour === 17 || hour === 18) return "senja";
  return hour >= 6 && hour < 17 ? "siang" : "malam";
}
// A deterministic visual estimate, not an observed passenger count.
export function crowdLevel(
  hour: number,
  connections: number,
  terminal: boolean,
) {
  const peak = (hour >= 6 && hour < 10) || (hour >= 16 && hour < 20);
  const hub = connections >= 4 || Boolean(terminal);
  if (hour >= 22 || hour < 5) return 0;
  return Number(hub) + Number(peak);
}
const levels: Graphics[] = ["hemat", "seimbang", "detail"];
export function pixelRatio(level: Graphics, dpr: number) {
  return Math.min(dpr, level === "detail" ? 2 : level === "seimbang" ? 1.5 : 1);
}

// Sample native RAF intervals, before our own frame limiter. Fast downgrades
// and slow recovery avoid switching resolution back and forth during pans.
export class AdaptiveGraphics {
  level: Graphics;
  private ceiling: number;
  private elapsed = 0;
  private frames = 0;
  private slow = 0;
  private fast = 0;
  constructor(cores: number, memory?: number) {
    this.ceiling =
      cores <= 2 || (memory ?? 8) <= 2
        ? 0
        : cores <= 4 || (memory ?? 8) <= 4
          ? 1
          : 2;
    this.level = levels[this.ceiling];
  }
  sample(ms: number) {
    if (ms <= 0 || ms > 250) return this.level;
    this.elapsed += ms;
    this.frames++;
    if (this.elapsed < 1000) return this.level;
    const interval = this.elapsed / this.frames;
    this.frames = this.elapsed = 0;
    this.slow = interval > 31 ? this.slow + 1 : 0;
    this.fast = interval < 19 ? this.fast + 1 : 0;
    const i = levels.indexOf(this.level);
    if (this.slow >= 2 || this.fast >= 8) {
      this.level =
        levels[
          Math.max(0, Math.min(this.ceiling, i + (this.slow >= 2 ? -1 : 1)))
        ];
      this.slow = this.fast = 0;
    }
    return this.level;
  }
}

export const CLEARANCE = 16; // centre to centre, metres
export function initialDistance(index: number, count: number, length: number) {
  return (length * index) / Math.max(count, 1);
}

export function followingLimit(
  bus: SimulatedBus,
  fleet: SimulatedBus[],
  length: number,
  hasReturn: boolean,
  dt: number,
) {
  let limit = bus.baseSpeedKmh;
  for (const other of fleet) {
    if (other === bus) continue;
    let gap = other.distanceMeters - bus.distanceMeters;
    if (other.direction !== bus.direction) {
      if (!hasReturn || length - bus.distanceMeters > 80) continue;
      gap += length;
    } else if (gap < 0 || (gap === 0 && other.id < bus.id)) {
      if (hasReturn) continue;
      gap += length;
    }
    if (gap > 160) continue;
    const space = Math.max(0, gap - CLEARANCE);
    const lead = other.speedKmh / 3.6;
    // Match the leader with a time gap, brake for a stationary queue, and
    // never spend more than the available distance during a long frame.
    limit = Math.min(
      limit,
      3.6 *
        Math.min(
          space / Math.max(dt, 0.001),
          Math.sqrt(lead * lead + 2 * 1.25 * space),
          space / 3.5,
          lead + space / 12,
        ),
    );
  }
  return limit;
}
