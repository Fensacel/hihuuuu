export const DWELL_SECONDS = 5;
const highDoors = [-3.75, 3.75] as const;
const lowDoors = [0] as const;

export function doorCenters(brt: boolean) {
  return brt ? highDoors : lowDoors;
}

// Local coordinates measured from the centreline of the bus towards the platform.
export function accessLayout(brt: boolean) {
  return brt
    ? { edge: 6.05, width: 1.65, offset: 2.5, deck: 1.04, steps: 6 }
    : { edge: 4.45, width: 1.24, offset: 2.925, deck: 0.21, steps: 2 };
}

export function accessPath(brt: boolean, entering: boolean, progress: number) {
  const { edge, deck, steps, offset } = accessLayout(brt);
  const p = entering ? 1 - progress : progress;
  const corner = brt ? 0.34 : 0.53;
  const turn = smooth(p, 0, corner);
  const x =
    (entering ? 3.17 : 2.7) +
    (edge + steps * 0.31 - (entering ? 3.17 : 2.7)) *
      smooth(p, corner * 0.65, 1);
  const z = (entering ? 1 : -1) * (0.86 + (offset - 0.86) * turn);
  const y = deck * (1 - Math.max(0, Math.min(1, (x - edge) / (steps * 0.31))));
  return { x, y, z, turn };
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
    exit:
      active && stop.dropoff
        ? Math.max(0, Math.min(1, (elapsed - 2.36) / 2.62))
        : 0,
    enter:
      active && stop.pickup
        ? Math.max(0, Math.min(1, (elapsed - 0.05) / 4.3))
        : 0,
  };
}

export function doorTravel(
  side: number,
  platformSide: number,
  frame: ReturnType<typeof boardingFrame>,
) {
  return side === platformSide ? frame.open : 0;
}
