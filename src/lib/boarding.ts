export const DWELL_SECONDS = 5;
const highDoors = [-3.75, 3.75] as const;
const lowDoors = [0] as const;

export function doorCenters(brt: boolean) {
  return brt ? highDoors : lowDoors;
}

function smooth(t: number, start: number, end: number) {
  const p = Math.min(1, Math.max(0, (t - start) / (end - start)));
  return p * p * (3 - 2 * p);
}

// The simulation clock is the sole animation clock. Panning, pausing, or
// showing a bus halfway through a stop must not restart a boarding sequence.
export function boardingFrame(
  remaining: number,
  stop: { pickup: boolean; dropoff: boolean },
) {
  const elapsed = DWELL_SECONDS - remaining;
  const active = remaining > 0 && (stop.pickup || stop.dropoff);
  return {
    open: active ? smooth(Math.min(elapsed, remaining), 0.05, 0.55) : 0,
    off: active && stop.dropoff ? smooth(elapsed, 0.6, 2.36) : 0,
    on:
      active && stop.pickup
        ? smooth(elapsed, stop.dropoff ? 2.4 : 0.6, 4.36)
        : 0,
    exit: active && stop.dropoff ? smooth(elapsed, 2.36, 4.36) : 0,
  };
}

export function doorTravel(
  side: number,
  platformSide: number,
  frame: ReturnType<typeof boardingFrame>,
) {
  return side === platformSide ? frame.open : 0;
}
