# Gridfall multiplayer

The two directions are typed in `shared/protocol.ts`. Client packets are validated before dispatch. The room derives seats from the connection. Only P1 may change Perk Mode before confirmation. A temporary disconnect reserves the seat. An explicit leave or expired reservation releases it. As before, a password holder who then joins can take over the vacated seat, including its hand.

| Direction | Messages | Purpose |
| --- | --- | --- |
| Client → room | ready (no payload), assets-ready | Read current snapshot, acknowledge current loading token |
| Client → room | hover-character, select-character, set-perk-mode | Preview, confirm a character or tournament pair, host configuration |
| Client → room | command | Validated engine action or private combat-stack-submit. Empty list locks None |
| Client → room | match-replay-request, debug-export, debug-ping | Completed replay by ID, diagnostic export, latency |
| Room → client | seat, lobby-state, match-loading | Seat assignment, public lobby, loading barrier |
| Room → client | debug-meta, combat-stack-status, state | Revision, submitted seats when choosing, full current view |
| Room → client | character-activity, orkk-action, wizard-action, spectre-action, perk-used, force-power-action | Live cues before the new state |
| Room → client | match-replay-ready, match-replay-chunk, match-replay-unavailable | Summary and throttled transfer |
| Room → client | debug-pong, debug-export-chunk, debug-export-error, error, notice | Timing, diagnostics, rejections and lifecycle |

## Recovery

The server publishes a new revision only for a game transition. Reading a snapshot reuses the revision. Combat locks can change independently on that revision. Initial publication and recovery send metadata before status and status before state. The UI retains locks through resource preparation and skips duplicate state delivery. Each new connection starts with an empty revision cache.

Before the fix, `npm run check:online-combat` failed at “Returning submitter must stay locked” with an empty list instead of P1. It uses a deterministic three-seat fixture inside an isolated Colyseus server and the real SDK. No test command exists in the production protocol.

## Visibility matrix

| Channel | Owner or acting player | Opponent | Third FFA seat |
| --- | --- | --- | --- |
| Board, HP, movement, statuses, Echo, public discard, zone sizes | Visible | Visible | Visible |
| Hand, spell choices, notices | Own | Public cards and grants to that seat | Public cards and grants to that seat |
| Draw pile | Sorted own composition and authorized known top | Size and public counters | Size and public counters |
| Attack before reveal | Attacker sees card | Hidden until public reveal or defender's Oracle | Hidden until public reveal |
| Declared defense | Own | Public reveal only | Public reveal only |
| Extra Combat Cards | Submitted seats until resolution | Same | Same |
| Movement cancellation and undo | Permission and return square | No snapshot | No snapshot |
| Future draws, serialized continuations, private combat copies, winning decks | Server only | Server only | Server only |
| Diagnostic history and completed replay | Public projection | Public projection | Public projection |

The UI needs own instance IDs for card actions, Oracle, Kamelot and Phase Three. Public status icons, targeting origins, revealed combat values and visual routes remain available. Animation choices use public character events.

## Diagnostic and replay boundaries

The room keeps the full command payloads, rule rejections and engine state history in a separate bounded in-memory recorder. Its contents stay on the server and expire with the room. The exportable recorder starts from public data on every revision. This also applies to historical increments, command metadata and the separate `server.current` checkpoint. Player commands in the export retain their kind, seat, command event and timings. A private Might selection has the same command label as other stack submissions. Errors sent over the network use general messages when a detailed rule failure could expose a card.

The exported server section still has a 2 MiB budget including a 256 KiB reserve for the current checkpoint. Use `npm run debug:read -- "path/to/match.jsonl" --source server --state-at 80` to reconstruct the public state. The client section can include that player's hand, legal reveals and locally submitted commands. Treat dumps as sensitive. Raw engine log lines can contain private draws. The online combat log shows the latest 100 public entries derived from turns, movement, animation cues, revealed combat, HP changes and results. Local play retains its original log.

The replay recorder uses the common view and checks combat finalization against the engine before projecting a frame. Previously completed recordings remain available by ID during the next battle, without any winning deck snapshots or hidden choices. Neither snapshots nor replay requests trigger a new recording, a loading countdown or a result write.

## Compatibility and verification

Ship both ends from the same build. `state` carries `online` metadata and redacted zones, `combat-stack-status` now includes a revision. A new client warns on legacy full-state packets. Old clients cannot reliably render concealed attacks, undo or lock recovery from the new server. Rejoining an expired session requires an explicit join attempt, while transient failures retain the token. A reconnect within the reservation keeps the seat. Online presentation uses local inert defaults for concealed combat and unused series fields. These defaults must never be fed back into rule resolution.

Run `npm run check:online-combat` for SDK delivery, participant status, invalid commands, retry, three-seat privacy, history and exports. Run `npm run check:online-view` for authorized reveals, deck permutation, nested continuations, Kazka, undo and series data. Run `npm run check:match-session` for lobby authority, Force events, stale timers and rematch loading. When adding a rule, review new presentation fields in `server/online-view.ts` and extend the marker tests, especially for nested copies and character-specific choices.

## Snapshot measurements

Run `npm run measure:online-state` on Node. Each pair uses the same seeded starting state and the same engine result after P1's Free Move. The baseline reconstructs the old full-state payload. The current path creates views for each seat. The late duel starts in round 31 with 600 engine messages, 60 HP events and a serialized undo. Initial bytes cover P1's metadata and state. Command totals include activity, metadata and state for all seats. The values are UTF-8 JSON estimates for message tuples. Actual Colyseus encoding, transport framing, compression, network timing and UI rendering are outside this measurement.

| Scenario | Initial bytes, old → new | Command bytes, old → new | Preparation ms, old → new | Serialization ms, old → new |
| --- | ---: | ---: | ---: | ---: |
| Duel | 7,767 → 7,282 | 15,866 → 14,745 | 0.001 → 0.146 | 0.027 → 0.025 |
| FFA | 9,501 → 8,523 | 29,001 → 25,830 | 0.001 → 0.218 | 0.049 → 0.043 |
| Late duel | 109,465 → 17,941 | 106,256 → 36,065 | 0.001 → 0.266 | 0.106 → 0.052 |

Times are sample medians over 100 iterations after 20 warmups. Preparation covers outbound packet construction, public activity text and recipient projections. It excludes the engine transition, diagnostic recording, replay capture and I/O. Serialization includes counting the resulting UTF-8 bytes. Times vary by host.

Two extra `ready` requests still receive two direct snapshots. Both implementations reuse the current publication. The old client path applied both packets again. The new revision guard applied neither. The SDK test measured zero additional revisions, zero extra packets to the other player and zero duplicate state applications. The benchmark models the legacy unconditional handler and calls the new guard directly.

Keep full per-seat snapshots cached for the revision. The added projection cost was under 0.3 ms for these fixtures and the largest command total fell by about 66%. The current turn rate and measurements give little reason to add per-seat patch baselines, recovery on missed patches and removal of previously visible data. Reassess Schema or StateView if real transport measurements show a bottleneck.
