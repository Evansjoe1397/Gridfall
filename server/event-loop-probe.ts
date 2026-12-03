/** Timer lateness measures server event-loop stalls, not network round-trip time. */
export class EventLoopProbe {
  private previous: number;
  constructor(now: number, readonly intervalMs = 250, readonly thresholdMs = 100) {
    this.previous = now;
  }
  sample(now: number) {
    const delayMs = Math.max(0, now - this.previous - this.intervalMs);
    this.previous = now;
    return delayMs >= this.thresholdMs ? Math.round(delayMs * 100) / 100 : undefined;
  }
}
