export class MinHeap<T extends { cost: number }> {
  private items: T[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: T): void {
    this.items.push(item);
    let idx = this.items.length - 1;
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      if (this.items[parentIdx].cost <= this.items[idx].cost) break;
      const tmp = this.items[parentIdx];
      this.items[parentIdx] = this.items[idx];
      this.items[idx] = tmp;
      idx = parentIdx;
    }
  }

  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let idx = 0;
      const len = this.items.length;
      while (true) {
        const left = idx * 2 + 1;
        const right = idx * 2 + 2;
        let smallest = idx;
        if (left < len && this.items[left].cost < this.items[smallest].cost) {
          smallest = left;
        }
        if (right < len && this.items[right].cost < this.items[smallest].cost) {
          smallest = right;
        }
        if (smallest === idx) break;
        const tmp = this.items[smallest];
        this.items[smallest] = this.items[idx];
        this.items[idx] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}
