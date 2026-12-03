import type { DebugRecorder } from '../shared/debug-recording.ts';
import { BOT_HISTORY_ENDPOINT, type BotHistoryBatch, type BotGameHistory, type BotGameStatus, type BotParticipant } from '../shared/bot-game-history.ts';

export async function uploadBotHistory(batch: BotHistoryBatch): Promise<number> {
  const response = await fetch(BOT_HISTORY_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(batch), signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw Error(`Local archive HTTP ${response.status}`);
  const result = await response.json();
  if (!Number.isSafeInteger(result.through) || result.through < batch.through) throw Error('Invalid archive acknowledgement');
  return result.through;
}

/** Reuses recorder deltas; only unacknowledged event lines cross the local connection. */
export class BotHistoryWriter {
  readonly history: BotGameHistory;
  status = 'waiting for local archive';
  private acknowledged = 0;
  private savedStatus = '';
  private pending = Promise.resolve();
  private extra = { intentionalGaps: 0, paused: false };
  constructor(private recorder: DebugRecorder, id: string, participants: BotParticipant[],
    private upload = uploadBotHistory) {
    this.history = { id, participants, status: 'playing', startedAt: recorder.snapshot().startedAt, updatedAt: Date.now() };
  }
  finish(status: Exclude<BotGameStatus, 'playing'>) {
    if (this.history.status === 'completed') return;
    this.history.status = status; this.history.updatedAt = Date.now();
  }
  flush(extra?: { intentionalGaps: number; paused: boolean }): Promise<void> {
    if (extra) this.extra = { ...extra };
    this.pending = this.pending.then(async () => {
      const summary = { ...this.recorder.snapshot(), ...this.extra };
      if (summary.lastSequence === this.acknowledged && this.savedStatus === this.history.status) return;
      const batch: BotHistoryBatch = { id: this.history.id, header: this.recorder.exportHeaderLine(), summary,
        lines: this.recorder.exportEventLinesAfter(this.acknowledged), after: this.acknowledged, through: summary.lastSequence,
        history: { ...this.history, updatedAt: Date.now() } };
      try {
        this.acknowledged = await this.upload(batch); this.savedStatus = batch.history.status;
        this.status = `saved locally (${batch.history.status})`;
      } catch { this.status = 'local archive unavailable; retaining browser recovery and retrying'; }
    });
    return this.pending;
  }
}
