/** A gesture owns one pointer. Use target lanes so fast swipes queue while the bus is moving. */
export class LaneSwipe {
  readonly pointerId: number;
  private readonly startY: number;
  private readonly step: number;
  private readonly threshold: number;
  private anchor: number;
  private lane: number;
  private direction = 0;
  private vertical = false;

  constructor(
    pointerId: number,
    x: number,
    y: number,
    width: number,
    lane: number,
  ) {
    this.pointerId = pointerId;
    this.anchor = x;
    this.startY = y;
    this.lane = Math.round(lane);
    this.step = Math.max(48, Math.min(80, width * 0.16));
    this.threshold = Math.round(this.step * 0.38);
  }

  move(pointerId: number, x: number, y: number) {
    if (this.pointerId !== pointerId || this.vertical) return this.lane;
    const dx = x - this.anchor;
    const dy = Math.abs(y - this.startY);
    if (!this.direction && dy > 14 && dy > Math.abs(dx)) {
      this.vertical = true;
      return this.lane;
    }
    const dir = Math.sign(dx);
    if (this.lane === 2 * dir && dir !== 0) {
      this.anchor = x;
      return this.lane;
    }
    const first = dir === this.direction ? this.step : this.threshold;
    if (Math.abs(dx) < first) return this.lane;
    const extra = Math.floor((Math.abs(dx) - first) / this.step);
    this.direction = dir;
    this.lane = Math.min(2, Math.max(-2, this.lane + dir * (1 + extra)));
    this.anchor =
      this.lane === dir * 2
        ? x
        : this.anchor + dir * (first + extra * this.step);
    return this.lane;
  }
}
