import { LoopOnce, type AnimationAction, type AnimationMixer } from 'three';

const stages = ['worldMs', 'movementMs', 'charactersMs', 'effectsMs', 'hudMs', 'renderMs', 'postMs'] as const;
const counters = ['calls', 'triangles', 'programs', 'textures', 'geometries', 'effects', 'objects', 'pendingDamage', 'pendingDeaths', 'queuedMovement'] as const;
export type DebugFrameMetrics = Partial<Record<typeof stages[number] | typeof counters[number], number>>;
export interface VisualTraceWriter {
  clip(playerId: string, slot: string, name: string, mixer: AnimationMixer, action: AnimationAction | null | undefined,
    stage?: string, expectedHold?: boolean): void;
  wait(playerId: string, kind: string, remainingMs?: number, detail?: string, id?: string | number): void;
}
export type VisualTraceProvider = (trace: VisualTraceWriter, now: number) => void;
const ms = (n: number) => Math.round(n * 100) / 100;
const seconds = (n: number) => Math.round(n * 1000) / 1000;
const thresholds = [33, 50, 100, 250, 500] as const;

/** Constant space even if the summary timer is delayed for a long time. */
export class FrameWindow {
  private durations: Float64Array;
  private over = new Uint32Array(thresholds.length);
  private peaks = new Float64Array(stages.length);
  private total = 0;
  private workTotal = 0;
  private workMax = 0;
  private gaps: number[] = [];
  count = 0;
  max = 0;

  constructor(capacity = 2048) { this.durations = new Float64Array(capacity); }

  add(duration: number, work: number, metrics?: DebugFrameMetrics) {
    this.durations[this.count++ % this.durations.length] = duration;
    this.total += duration;
    this.max = Math.max(this.max, duration);
    this.workTotal += work;
    this.workMax = Math.max(this.workMax, work);
    for (let i = 0; i < thresholds.length && duration > thresholds[i]; i++) this.over[i]++;
    if (duration >= 250 && this.gaps.length < 16) this.gaps.push(Math.round(duration));
    if (metrics) for (let i = 0; i < stages.length; i++) this.peaks[i] = Math.max(this.peaks[i], metrics[stages[i]] ?? 0);
  }

  summary() {
    const sorted = this.durations.slice(0, this.count).sort();
    const p = (q: number) => ms(sorted[Math.ceil(sorted.length * q) - 1] ?? 0);
    return {
      count: this.count, meanMs: ms(this.total / (this.count || 1)), maxMs: ms(this.max),
      meanWorkMs: ms(this.workTotal / (this.count || 1)), maxWorkMs: ms(this.workMax), gapsMs: this.gaps,
      p50Ms: p(.5), p95Ms: p(.95), p99Ms: p(.99), percentileCount: sorted.length,
      overMs: Object.fromEntries(thresholds.map((value, i) => [value, this.over[i]])),
      stageMaxMs: Object.fromEntries(stages.map((key, i) => [key, ms(this.peaks[i])])),
    };
  }

  reset() {
    this.count = this.total = this.max = this.workTotal = this.workMax = 0;
    this.gaps = [];
    this.over.fill(0);
    this.peaks.fill(0);
  }
}

type Clip = {
  playerId: string; slot: string; name: string; stage?: string; mixer: number; time?: number;
  mixerScale: number; scale?: number; weight?: number; duration?: number; flags: string; stillMs: number;
};
type Wait = { playerId: string; kind: string; remainingMs?: number; detail?: string; id?: string | number; since: number };
type Point = {
  time: number; count: number; gapMs: number; peakMs: number; peakAt: number; peak: DebugFrameMetrics;
  clips: Clip[]; waits: Wait[]; omitted: number; signal?: string;
};
const point = (): Point => ({ time: 0, count: 0, gapMs: 0, peakMs: 0, peakAt: 0, peak: {}, clips: [], waits: [], omitted: 0 });
const columns = {
  stageMs: stages, counters,
  clips: ['player', 'slot', 'clip', 'stage', 'mixerS', 'clipS', 'durationS', 'mixerScale', 'scale', 'weight', 'flags', 'stillMs'],
  waits: ['player', 'kind', 'id', 'detail', 'remainingMs', 'observedMs'],
};

/** Keep short-lived scalar observations only. No Actions, scene nodes or callbacks survive a sample. */
export class FrameTrace implements VisualTraceWriter {
  private history: Point[] = [];
  private window = point();
  private lastFrameSignal = -Infinity;
  private lastVisualSignal = -Infinity;
  private reportedSignal?: string;
  private lastCaptured?: Point;
  failures = 0;
  maxProviderMs = 0;
  suppressed = 0;

  clear() {
    this.history.length = 0;
    this.window = point();
    this.lastCaptured = undefined;
    this.reportedSignal = undefined;
    this.lastFrameSignal = this.lastVisualSignal = -Infinity;
  }

  observe(time: number, duration: number, work: number, metrics?: DebugFrameMetrics, provider?: VisualTraceProvider) {
    const sample = this.window;
    sample.gapMs = Math.max(sample.gapMs, duration);
    if (++sample.count === 1 || work >= sample.peakMs) {
      sample.peakMs = work;
      sample.peakAt = time;
      if (metrics) Object.assign(sample.peak, metrics);
    }
    const previous = this.history.at(-1);
    const long = duration >= 100 || work >= 100;
    const captureFrame = long && time - this.lastFrameSignal >= 10_000;
    if (!captureFrame && previous && time - previous.time < 250) return;
    sample.time = time;
    if (provider) {
      const started = performance.now();
      try { provider(this, time); }
      catch { this.failures++; }
      this.maxProviderMs = Math.max(this.maxProviderMs, performance.now() - started);
    }
    if (this.history.length >= 16) this.history.shift();
    this.history.push(sample);
    this.window = point();
    if (!sample.signal) this.reportedSignal = undefined;
    else if (sample.signal !== this.reportedSignal && time - this.lastVisualSignal >= 3000) {
      this.lastVisualSignal = time;
      this.reportedSignal = sample.signal;
      return sample.signal;
    }
    if (captureFrame) {
      this.lastFrameSignal = time;
      return duration >= 100 ? 'frame-gap' : 'frame-work';
    }
  }

  clip(playerId: string, slot: string, name: string, mixer: AnimationMixer, action: AnimationAction | null | undefined,
    stage?: string, expectedHold = false) {
    const sample = this.window;
    if (sample.clips.length >= 8) { sample.omitted++; return; }
    const flags = !action ? 'missing' : expectedHold ? 'hold' : !action.enabled ? 'disabled' : action.paused ? 'paused'
      : !mixer.timeScale || !action.timeScale || !action.getEffectiveTimeScale() ? 'zero-scale' : !action.isRunning() ? 'stopped' : 'running';
    const previous = this.history.at(-1);
    let stillMs = 0;
    // Repeating clips can alias the sampling interval. An unchanged local time
    // alone is evidence only for one-shots. Check both clocks independently.
    if (action && flags === 'running' && previous && sample.gapMs < 250) {
      const before = previous.clips.find(c => c.playerId === playerId && c.slot === slot && c.name === name);
      if (before?.flags === 'running' && action.time === before.time && (action.loop === LoopOnce || mixer.time === before.mixer)) {
        stillMs = before.stillMs + sample.time - previous.time;
        if (stillMs >= 1000) sample.signal = mixer.time === before.mixer ? 'mixer-stationary' : 'clip-stationary';
      }
    }
    sample.clips.push({ playerId, slot, name: name.slice(0, 80), stage: stage?.slice(0, 80),
      mixer: mixer.time, mixerScale: mixer.timeScale, time: action?.time, duration: action?.getClip().duration,
      scale: action?.getEffectiveTimeScale(), weight: action?.getEffectiveWeight(), flags, stillMs });
  }

  wait(playerId: string, kind: string, remainingMs?: number, detail?: string, id?: string | number) {
    const sample = this.window;
    if (sample.waits.length >= 12) { sample.omitted++; return; }
    if (typeof id === 'string') id = id.slice(0, 80);
    const before = this.history.at(-1)?.waits.find(w => w.playerId === playerId && w.kind === kind && w.id === id);
    const since = before?.since ?? sample.time;
    sample.waits.push({ playerId, kind, id, detail: detail?.slice(0, 96), remainingMs, since });
    if (remainingMs === undefined ? sample.time - since >= 5000 : remainingMs < -1000) sample.signal ??= 'wait-overdue';
  }

  /** Freeze just the list of immutable points. Pack only when draining outside the render loop. */
  capture(reason: string, epoch: number) {
    const last = this.history.at(-1);
    if (!last || this.lastCaptured === last) return;
    this.lastCaptured = last;
    const points = this.history.slice();
    return () => ({
      reason, frameMs: Math.round(last.time - epoch), columns,
      windows: points.map(p => ({
        agoMs: ms(last.time - p.time), frames: p.count, maxGapMs: ms(p.gapMs),
        peakWorkMs: ms(p.peakMs), peakAgoMs: ms(last.time - p.peakAt),
        stageMs: stages.map(key => ms(p.peak[key] ?? 0)), counters: counters.map(key => p.peak[key]),
        clips: p.clips.map(c => [c.playerId, c.slot, c.name, c.stage, seconds(c.mixer),
          c.time === undefined ? null : seconds(c.time), c.duration === undefined ? null : seconds(c.duration),
          c.mixerScale, c.scale, c.weight === undefined ? null : seconds(c.weight), c.flags, ms(c.stillMs)]),
        waits: p.waits.map(w => [w.playerId, w.kind, w.id, w.detail,
          w.remainingMs === undefined ? null : Math.round(w.remainingMs), Math.round(p.time - w.since)]),
        signal: p.signal, omitted: p.omitted || undefined,
      })),
    });
  }
}
