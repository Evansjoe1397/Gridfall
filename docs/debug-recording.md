# Match debug dumps

For online games, the server timeline and `server.current` contain only the common view. A reconstructed server state omits private hands, draw order, submitted card IDs, undo payloads and private decisions. Client records can include the recording player's own cards and inputs. See [Multiplayer visibility and diagnostics](colyseus.md#diagnostic-and-replay-boundaries).

Recording starts automatically when a local game starts or an online connection is attempted. It continues with the developer panel closed. This is a diagnostic recording, not a deterministic replay or a video.

## Player workflow

Hotseat tests against bots also keep a rolling local history automatically: ten completed games plus three unfinished games, using these same recordings. See [Rolling bot game history](bot-game-history.md) for storage, future bot roles and reviewing the last N games. Ordinary human-only Hotseat and online matches do not enter that archive.

- **Ctrl+D** opens the developer panel. **Mark issue** opens an optional comment field inside the panel; **Save issue marker** captures diagnostic context and confirms the saved event number. Export the debug dump to download the marker. Cancel closes the field without saving. Markers work while client recording is paused; start a game or connect online first. Send screenshots separately alongside the dump.
- **Ctrl+Shift+D** downloads the current `.jsonl` dump, during play or after the match. The export includes whatever server history can be retrieved; a disconnected server does not prevent a client export.
- **Ctrl+Shift+R** pauses/resumes **client** recording. Previous events remain available, and the gap is marked. Shared multiplayer server history continues for the other players. Export still works while paused.
- **Export previous** retrieves the last saved client recording after a refresh/crash. Browser storage is saved in batches; the unsaved tail can be lost. This recovery does not include server history.

Shortcuts are disabled while typing and override the corresponding browser shortcuts. The panel reports recording size, incomplete history, recovery availability, and export status. HINTS → Hotkeys is the shortcut reference.

## Size and performance policy

Exports are capped at **5 MiB of uncompressed UTF-8 text**, not compressed download size. This is a ceiling, not a target. Each source has a separate budget of about 2 MiB, with remaining space for the export envelope and current-state appendix. A full source stops retaining new gameplay records and declares its incomplete prefix; it does not silently evict early actions. Routine telemetry yields space before gameplay does. Omitted sections/current state and dropped records are disclosed in the export.

An initial projected state plus JSON Pointer deltas captures state evolution. Growing combat/damage logs use incremental changes instead of repeating the accumulated history. Undo `stateJson` bodies contain nested duplicate snapshots and are replaced by their character counts; the undo action and resulting state remain recorded. State projection also excludes credentials and bounds unusual values. Therefore the dump is not a byte-for-byte serialized runtime.

No meshes, textures, callback objects, raw pointer movement streams, or per-frame state snapshots are recorded. The per-frame hook updates scalar counters and fixed-size timing windows. Detailed clock and queue observations normally occur four times per second and stay in a bounded in-memory history. Frame summaries and full diagnostic sampling run about every five seconds, with latency probes about every ten seconds. Diagnostic samples use deltas, repeated errors are grouped, and long tasks are aggregated. IndexedDB persistence appends batched event lines, retaining current and previous recordings per tab. Large export assembly occurs only on request.

## Investigating a stall

1. Find the relevant `issue`, `performance.trace-anomaly`, `performance.frame-gap`, error or network event in the client index. Read the preceding command, visual launch, network metadata and following events. Save an issue marker promptly if the symptom is visible. Export the affected client's dump even if the game recovers.
2. Read `performance.trace-anomaly` or the manual `performance.trace` alongside the closest full diagnostic sample. A trace contains its own `columns` labels for the compact arrays. Its 16 windows show roughly four seconds of history. `frameMs` gives the newest animation frame timestamp relative to client recording start. Subtract `agoMs` to locate a window and `peakAgoMs` for its highest measured CPU work. Each window gives the frame count, maximum interval, peak work, stages and counters for that peak, then clips and waits observed at the window's end. The gap preceding a frame may belong to the previous frame's work. Trace serialization is deferred. `observedMs` and `afterEvent` identify the capture point even if the event line arrived later.
3. Follow each player's active slot, stage and clip. Compare `mixerS` with `clipS`, duration, scales, weight and flags. A running one-shot stationary for about one second while the mixer moves can trigger `clip-stationary`. An unchanged mixer and clip can trigger `mixer-stationary`. Paused, stopped, disabled, zero-scale and explicitly held poses are excluded. Repeating clips can return to the same time between samples. For those, a constant clip time alone is insufficient. A gap of at least 250 ms breaks clock comparisons.
4. Match wait IDs and details to launch, impact, release, movement, damage and death records. `remainingMs` is relative to the expected deadline if supplied. `observedMs` on a wait is the time since it was first sampled continuously. `wait-overdue` signals more than one second past the deadline or five seconds of observation for a wait without a deadline. A wait can legitimately outlast the estimate. The detector only records evidence and never triggers gameplay.
5. Check `page.visibility`, `performance.long-tasks`, `render.long-frame`, `render.program-growth`, `render.shader-warmup`, `network.latency` and the linked server events. Where the Resource Timing API is available, `performance.resources` counts completed same-origin model and image requests and lists up to three slowest filenames with start time, duration and transfer bytes. It excludes queries and directory paths. Zero bytes may reflect a cache hit. Network resource timing cannot establish decode or upload time. Render submission measures CPU time. Program growth, heap changes, draw calls and triangle counts alone cannot establish GPU or garbage collection stalls.

Automatic traces trigger on frame intervals or CPU work of at least 100 ms (one per ten seconds), new visual signals (one per three seconds) and sampled anomalies. There are at most two pending traces. Further automatic captures stop after retained traces have reached 128 KiB. Each observation is capped at eight clips and twelve waits, with `omitted` counting additional entries. Manual markers and exports capture the latest distinct trace if telemetry space remains. Loading, lobby, hidden tab and recording gaps reset the frame baseline and short history. A previously captured anomaly survives these resets. The index, sampling and telemetry budgets can all omit evidence.

## Comparing measurements

Online lighting preparation can submit small batches when the browser offers idle time and parallel shader compilation. `render.idle-shader-submit` records the number of batches, light variants and representative meshes, cumulative CPU submission time, the longest batch and wall time including idle waits. Completion means submission to Three.js. The driver can still have work outstanding. Offline loading emits `render.shader-warmup`.

The periodic sample's `presentation` section records the acting seat, local control eligibility, deferred combat UI, pending online dance step, results phase and local bot worker/presentation state. Local control only checks seat ownership, replay mode and pending Blessings. Individual actions can still be unavailable under the rules. `renderer.visibleMaterials` counts distinct visible materials on the camera's layers before frustum culling. This count excludes pooled effects off the scene and cannot measure driver memory.

Combat card timing starts on closing the reveal. Attack and defense share the visual ID and can overlap. Perks use the presentation event and object attacks use the push ID where available. The visual ID can recur when a card returns to the hand. Use `startEvent` to identify each play. An `animation.route-interrupted`, `animation.object-interrupted`, `animation.cast-fallback`, `animation.attack-interrupted`, `animation.targeting-ended` or `animation.death-fallback` record describes a client-side presentation decision. Check the state revision and actual impact before interpreting it as a missing gameplay effect.

- `performance.frames` and `performance.frame-gap` include mean, maximum, nearest-rank p50/p95/p99 frame intervals, CPU work and stage maxima in milliseconds. The 60 Hz budget is 16.67 ms. `overMs` counts all intervals **strictly above** 33, 50, 100, 250 and 500 ms. The legacy `gapsMs` holds the first 16 intervals of **at least** 250 ms. `percentileCount` states how many recent intervals were used for percentiles, up to 2,048 per summary. Threshold counts and maxima cover the entire summary interval.
- At instrumented presentation launches, `animation.card-start` records player, character, card, optional visual ID and observed play number per character and card within the recording. Match `performance.card.startEvent` to that event's `n`. Compare the first and later two-second windows under similar conditions. They include the first interval crossing the launch and up to 512 recent intervals for percentiles. Discard overlapping and incomplete windows for isolated comparisons. At most 12 windows can be active or waiting for the next summary, with up to 256 character/card keys. These are observed launches and can include other scene work.
- The frame summary's `recorder` reports the incremental record/state work, peak state, full sample and trace provider costs for the interval, plus cumulative trace bytes and any sampling failures, traces suppressed by capacity, or omitted card windows. Some measurements overlap. Use header and footer drop counts to assess available history. Node benchmark timings do not characterize browser frames or GPU work.

## Evidence and limits

The server records player command attempts and acceptance/rejection, combat-stack submissions/resolution, state changes, room joins/drops/reconnects/leaves, and build identity. The client records input selections, sent commands, received presentation events, applied state changes, connection lifecycle, runtime/asset errors, visibility changes, frame gaps, render counts, available heap statistics, and selected animation/impact events. Periodic samples include active clip clocks, overlapping actions, movement queues, and overdue waits.

Automatic rule effects are visible through resulting state/log changes; this is not an instruction-by-instruction trace of every internal rule function. Animation samples may miss short-lived problems, and suspected stalled clocks are clues rather than proof. A blocked main thread cannot record while blocked; a later frame can reveal the gap, while a permanent crash only leaves previously persisted evidence. Full history from before recording was implemented cannot be recovered.

Client and server timelines each use monotonic sequence numbers and relative timestamps. `network.debug-meta` links received state to an authoritative recording ID, revision, and event. Their clocks must not be treated as synchronized. Client state is captured at export request; the server responds later. The server's current-state appendix may therefore be newer.

A client dump cannot contain another device's rendering history. If only one player sees an animation bug, collect that player's dump. Server records remain in the live room; server process/room destruction loses them. Recovery retains client data in this browser only. Recorded game states can contain hands/decks and issue comments; share them as debugging artifacts.

## Reading without loading the whole file into model context

The file is JSONL: one JSON record per line. A short dump header/index comes first, followed by chronological client and server sections, then the current-state appendix and a completeness footer. Read the summary before choosing a source/event range. Event numbers are source-local.

```sh
npm run debug:read -- path/to/dump.jsonl
npm run debug:read -- path/to/dump.jsonl --source client --from 100 --to 150
npm run debug:read -- path/to/dump.jsonl --source client --from 100 --to 150 --kind performance.trace --limit 1
npm run debug:read -- path/to/dump.jsonl --source client --sample-at 145
npm run debug:read -- path/to/dump.jsonl --source server --from 20 --to 80 --kind command
npm run debug:read -- path/to/dump.jsonl --source server --state-at 80
```

The default prints headers/footers only. Range output defaults to at most 100 matching events; use `--limit` to adjust. `--state-at` reconstructs the projected state through the specified source event, without replaying random rules. Inspect completeness markers before relying on reconstructed state. State deltas use `p` for an escaped JSON Pointer, `v` for replacement (missing `v` means deletion), and `s` for `[start, deleteCount, insertedItems]` array splices.

`--sample-at` reconstructs the latest client diagnostic sample at or before an event, reporting `lastSampleEvent`. It applies `performance.sample.delta` to periodic checkpoints and treats a manual `diagnostic.sample` as an independent observation. It can read earlier version 1 recordings. A full sample can be several seconds older than the event of interest. Use the trace for shorter intervals.

## Verification

Use `npm run check:debug-recording`, `npm run check:debug-client`, `npm run check:debug-server`, `npm run check:debug-reader`, `npm run typecheck`, and `npm run build`. The server check launches its own isolated local process and real WebSocket clients; it never connects to the user's active game. Client lifecycle checks use lightweight DOM/storage fakes in Node. Browser verification remains manual per project instructions.
