export const BOT_DECISION_GAP_MS = 1000;
export const BOT_PRESENTATION_GAP_MS = 500;
export const BOT_VISUAL_POLL_MS = 100;

/** A command gap plus a quiet presentation window, measured on a monotonic clock. */
export class BotDecisionPacer {
  private lastDecision = -Infinity;
  private quietSince: number | undefined;
  reset() { this.lastDecision = -Infinity; this.quietSince = undefined; }
  stateChanged() { this.quietSince = undefined; }
  committed(now: number) { this.lastDecision = now; this.quietSince = undefined; }
  delay(now: number, presentationBusy: boolean): number {
    if (presentationBusy) { this.quietSince = undefined; return BOT_VISUAL_POLL_MS; }
    this.quietSince ??= now;
    return Math.max(0, this.lastDecision + BOT_DECISION_GAP_MS - now, this.quietSince + BOT_PRESENTATION_GAP_MS - now);
  }
}
