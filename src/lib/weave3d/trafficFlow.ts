import {
  BUSWAY_LANE,
  LANE_WIDTH,
  hasBusway,
  type StageConfig,
  type WeaveModeConfig,
} from "./gameConfig";

export const DIMENSIONS = {
  ojol: { halfW: 0.41, halfL: 0.91 },
  motor: { halfW: 0.41, halfL: 0.91 },
  bajaj: { halfW: 0.65, halfL: 1.07 },
  angkot: { halfW: 0.79, halfL: 1.65 },
  car: { halfW: 0.83, halfL: 1.84 },
  taxi: { halfW: 0.83, halfL: 1.84 },
  truck: { halfW: 0.96, halfL: 2.47 },
  slowBus: { halfW: 0.88, halfL: 2.42 },
};
export type TrafficVehicleType = keyof typeof DIMENSIONS;
export const isBike = (type: TrafficVehicleType) =>
  type === "ojol" || type === "motor";

export interface Driver {
  type: TrafficVehicleType;
  variant: number;
  halfW: number;
  halfL: number;
  x: number;
  z: number;
  speed: number;
  braking: boolean;
  signal: number;
  lateralSpeed: number;
  changed: boolean;
  passed: boolean;
  collided: boolean;
  recovered: boolean;
  lane: number;
  target: number;
  offset: number;
  phase: number;
  changeAt: number;
  turnTime: number;
}

interface Pack {
  z: number;
  speed: number;
  cruise: number;
  phase: number;
  drivers: Driver[];
}

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));
function presetZ(p: Pack, d: Driver, clock: number) {
  const amplitude = !Number.isInteger(d.lane)
    ? 4.4
    : d.type === "angkot"
      ? 2.45
      : 1.55;
  return p.z + d.offset + amplitude * Math.sin(clock * 0.81 + d.phase);
}
const smooth = (n: number) => n * n * (3 - 2 * n);

// Groups travel together through slowdowns. Their center spacing reserves a
// reaction gap, while the individual riders can move ahead of the car queue.
export class TrafficFlow {
  readonly active: Driver[] = [];
  private packs: Pack[] = [];
  private stage!: StageConfig;
  private busy = false;
  private clock = 0;
  private opening = 0;
  private index = 0;
  private spacing = 0;
  private random: () => number;
  constructor(random = Math.random) {
    this.random = random;
  }

  reset(stage: StageConfig, mode: WeaveModeConfig) {
    this.active.length = 0;
    this.packs.length = 0;
    this.stage = stage;
    this.clock = 0;
    this.opening = 0;
    this.index = 0;
    this.busy = mode.id === "sibuk";
    this.spacing = 20 + stage.spawnInterval * mode.spawnMult * 6;
    this.fill();
    this.update(0, 0);
  }

  private pick<T>(values: readonly T[]): T {
    return values[Math.floor(this.random() * values.length)];
  }

  private choose(lane: number): TrafficVehicleType {
    const map = this.stage.id;
    if (map === "skyway" || (hasBusway(map) && lane === BUSWAY_LANE))
      return "slowBus";
    if (map === "becakayu_rain") {
      if (lane < 0)
        return this.pick(["truck", "truck", "car", "car", "slowBus"] as const);
      return this.random() < 0.16 ? "taxi" : "car";
    }
    if (map === "pasar_minggu" && lane === -2)
      return this.pick(["angkot", "angkot", "bajaj", "motor", "ojol"] as const);
    if (lane === -2 && map === "endless" && this.random() < 0.42)
      return this.pick(["angkot", "bajaj", "truck"] as const);
    if (lane === -2 && map === "night_neon" && this.random() < 0.28)
      return "truck";
    const bikeChance = map === "pasar_minggu" ? 0.54 : lane <= 0 ? 0.38 : 0.15;
    if (this.random() < bikeChance)
      return this.random() < 0.58 ? "ojol" : "motor";
    return this.random() < (map === "night_neon" ? 0.38 : 0.21)
      ? "taxi"
      : "car";
  }

  private fill() {
    while (!this.packs.length || this.packs.at(-1)!.z > -136) {
      const prev = this.packs.at(-1);
      const first = !prev;
      const stage = this.stage;
      const market = stage.id === "pasar_minggu",
        toll = stage.id === "becakayu_rain",
        sky = stage.id === "skyway";
      const city = hasBusway(stage.id);
      const z = first ? -17 : prev.z - this.spacing - this.random() * 7;
      const cruise =
        (sky ? 18 : toll ? 16 : market ? 9.5 : 11) +
        (stage.levelNumber - 1) * 0.96 +
        this.random() * 3 -
        (this.busy ? 1.8 : 0);
      const pack: Pack = {
        z,
        speed: cruise,
        cruise,
        phase: this.random() * 6.28,
        drivers: [],
      };
      const lanes = city ? [-2, -1, 0, 1] : [-2, -1, 0, 1, 2];
      // Keep a reachable lane open outside the reserved busway.
      if (!first)
        this.opening = this.pick(
          lanes.filter((l) => Math.abs(l - this.opening) <= 1),
        );
      const free = lanes.filter((l) => l !== this.opening);
      const add = (type: TrafficVehicleType, lane: number, offset: number) => {
        const v: Driver = {
          ...DIMENSIONS[type],
          type,
          variant: Math.floor(this.random() * 6),
          x: lane * LANE_WIDTH,
          z: z + offset,
          speed: cruise,
          offset,
          phase: this.random() * 6.28,
          braking: false,
          signal: 0,
          lateralSpeed: 0,
          changed: false,
          passed: false,
          collided: false,
          recovered: false,
          lane,
          target: lane,
          changeAt: -76 + this.random() * 18,
          turnTime: 0,
        };
        this.active.push(v);
        pack.drivers.push(v);
        return v;
      };
      const take = (lane: number, type = this.choose(lane)) => {
        free.splice(free.indexOf(lane), 1);
        return add(type, lane, this.random() * 10.4 - 5.2);
      };
      const number = sky
        ? this.busy
          ? 2
          : 1
        : this.busy
          ? city
            ? this.random() < 0.25
              ? 2
              : 3
            : 3 + Number(this.random() < 0.45)
          : 2 + Number(this.random() < 0.25);
      if (first && city) {
        const rider = take(-1, "ojol");
        rider.variant = 0;
        rider.offset = 3;
        take(1, "car");
      } else if (market && free.includes(-2) && this.random() < 0.85) take(-2);
      while (pack.drivers.length < number && free.length) take(this.pick(free));
      if (city && this.index % 3 === 1) add("slowBus", BUSWAY_LANE, -9);
      // Filter only through gaps wide enough for the scooter and both mirrors.
      if (city && (first || this.random() < (this.busy ? 0.96 : 0.68))) {
        const gaps = [-1.5, -0.5, 0.5].filter((mid) =>
          pack.drivers.every(
            (d) => Math.abs(d.lane - mid) * LANE_WIDTH > d.halfW + 0.435,
          ),
        );
        if (gaps.length) {
          const mid = this.pick(gaps);
          add(
            first ? "motor" : this.pick(["motor", "ojol"] as const),
            mid,
            this.index % 2 === 0 ? -4 : 4,
          );
          if (this.busy && gaps.length > 1 && this.random() < 0.65)
            add(
              "motor",
              this.pick(gaps.filter((n) => n !== mid)),
              this.index % 2 === 0 ? 4 : -4,
            );
        }
      }
      if (
        !sky &&
        free.length &&
        z < -74 &&
        this.random() < (this.busy ? 0.8 : 0.53)
      ) {
        const choices = pack.drivers.filter(
          (d) =>
            Number.isInteger(d.lane) &&
            !["truck", "slowBus", "angkot", "bajaj"].includes(d.type),
        );
        for (const driver of choices) {
          const target = free.find(
            (l) =>
              Math.abs(driver.lane - l) === 1 &&
              pack.drivers.every(
                (o) =>
                  o === driver ||
                  o.lane < Math.min(l, driver.lane) - 0.5 ||
                  o.lane > Math.max(l, driver.lane) + 0.5,
              ),
          );
          if (target !== undefined) {
            driver.target = target;
            break;
          }
        }
      }
      // Seed the same longitudinal offset used by update, so vehicles never
      // jump several metres in the frame immediately following a spawn.
      for (const d of pack.drivers) d.z = presetZ(pack, d, this.clock);
      this.packs.push(pack);
      this.index++;
    }
  }

  update(dt: number, playerSpeed: number) {
    this.clock += dt;
    // Work front to back so following groups react to the updated leader.
    for (let i = this.packs.length - 1; i >= 0; i--) {
      const p = this.packs[i],
        lead = this.packs[i + 1];
      const queue = this.busy ? 5.6 : 2.6;
      const pulse = Math.max(0, Math.sin(this.clock * 0.88 + p.phase));
      let desired = p.cruise - queue * pulse;
      const old = p.speed;
      if (lead) {
        const room = p.z - lead.z - this.spacing;
        desired = Math.min(desired, lead.speed + Math.max(0, room) * 0.72);
      }
      p.speed += clamp(desired - p.speed, -6 * dt, 3.3 * dt);
      p.z += (playerSpeed - p.speed) * dt;
      if (lead && p.z - lead.z < this.spacing) {
        p.z = lead.z + this.spacing;
        p.speed = Math.min(p.speed, lead.speed);
      }
      for (const d of p.drivers) {
        const prevZ = d.z,
          prevX = d.x;
        const phase = this.clock * 0.81 + d.phase;
        const filter = !Number.isInteger(d.lane);
        const slowdown = d.type === "angkot" && d.lane === -2;
        d.z = presetZ(p, d, this.clock);
        d.speed =
          dt > 0 ? Math.max(0, playerSpeed - (d.z - prevZ) / dt) : p.speed;
        d.braking =
          p.speed < old - dt * 0.9 || (slowdown && Math.cos(phase) > 0.48);
        d.signal = 0;
        let lane = d.lane;
        if (d.lane !== d.target) {
          const dir = Math.sign(d.target - d.lane);
          const duration = isBike(d.type) ? 0.85 : 1.15;
          const warning = 0.81;
          if (d.z >= d.changeAt) {
            // Don't begin a late merge as the player reaches the vehicle.
            const remaining =
              -d.z - Math.max(0, playerSpeed - d.speed) * (duration + warning);
            if (d.turnTime === 0 && remaining < 14) d.target = d.lane;
            else {
              d.turnTime += dt;
              d.signal = dir;
              const t = clamp((d.turnTime - warning) / duration, 0, 1);
              lane += dir * smooth(t);
              if (t === 1) {
                d.changed = true;
                d.lane = d.target;
                d.signal = 0;
              }
            }
          }
        }
        const weaving =
          isBike(d.type) && !filter ? 0.048 * Math.sin(phase * 1.84) : 0;
        const pullOver = slowdown ? 0.144 * (1 + Math.sin(phase)) : 0;
        d.x = lane * LANE_WIDTH + weaving - pullOver;
        if (slowdown && Math.cos(phase) > 0.36) d.signal = -1;
        d.lateralSpeed = dt > 0 ? (d.x - prevX) / dt : 0;
      }
    }
    while (this.packs.length && this.packs[0].z > 26) {
      const p = this.packs.shift()!;
      this.active.splice(0, p.drivers.length);
    }
    this.fill();
  }
}
