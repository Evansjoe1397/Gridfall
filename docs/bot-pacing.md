# Bot pacing and deferred HP presentation

Both Hotseat bots use a shared monotonic pacing controller. Commands have a minimum **1000 ms** interval. After movement, attacks, projectiles, damage, relevant effects and queued visual work settle, the controller also waits for a **500 ms** quiet window. Busy presentation is checked every 100 ms; this polling does not issue gameplay commands. State changes reset the quiet window, and a new game resets the pacing clock. Future bots using the shared Hotseat controller inherit this behavior.

Presentation readiness is checked before requesting a Worker decision and again before dispatching its reply. If visuals become busy while planning, the reply cannot bypass the gate; the controller waits and replans. Existing stale-state/revision rejection, player ownership, Worker errors and Retry behavior remain. Combat reveal acknowledgements are permitted through the visual gate because those acknowledgements start the attack presentation; waiting for that future presentation would deadlock combat. Acknowledgements still obey the command interval.

## November 22 evidence

`gridfall-debug-match-2026-11-22T10-32-36-572Z.jsonl` contains complete Hotseat Shinobi-versus-Orkk client events 1–677, no dropped records or intentional gaps. It reports dirty `cd90953`, built at 08:41:46.673 UTC. The user observed 13 displayed Shinobi HP at a defeat where the rule state was already zero.

- Client 312 starts Orkk's attack animation. Client 314 declares another Attack only 510 ms later, before the authored hit at frame 28 / 24 FPS (~1167 ms).
- Client 328 starts another attack presentation; client 330 uses EncouRAGE 497 ms later and client 333 replaces the active animation with Encourage.
- Client 317 samples an intact CharacterAttack at 1.133 / 1.667 seconds with its impact still pending. At 367–369 the recording reports an overdue Orkk impact while Running is active. That wait persists after the character has returned to IdleNoShield.
- Client 651 sets Shinobi HP to 0 and the winner to Orkk. At 675, three Orkk impact callbacks remain pending, 127877 ms overdue; post-combat timing is still infinite, with a pending death and no active projectiles or movement.

The old impact updater waited for `characterAttack.impactReached` whenever an Orkk animation state existed. If another action interrupted/cleared that attack, the updater never used its fallback deadline. Later attacks joined the same orphaned callback list, keeping HP refresh, damage and the death/result sequence deferred. Healthy frame timing continued, so this was a presentation sequencing failure rather than a frozen renderer.

The updater now lets an intact, running authored attack reach its actual hit frame, including slow playback. If the clip has been interrupted, stopped, paused or replaced, its fallback deadline releases callbacks exactly once. Missing model state gets a bounded loading grace. Recovery is recorded on `animation.impact` as `recovered: true`. The existing combat-impact callback then releases queued damage, refreshes HP and lets the death/result sequence proceed. Gameplay HP, damage rules and the planner's tactical choices are not altered.

## November 29: completed Pyro discharge with late damage

`gridfall-debug-match-2026-11-29T09-41-50-771Z.jsonl` contains complete Hotseat Fyrebanks-versus-Orkk client events 1–535, with no gaps or dropped records. Its dirty `cd90953` build is dated 09:35:26.816 UTC. Issue marker 530 reports Orkk stuck.

At 476, Immolate Improved absorbs Flames and produces the third-Charge discharge `6-pyro-discharge-183`, following absorption `6-absorb-flames-182`. Its 2 Damage to Orkk is tagged with that projectile ID. Combat reveal defers damage ingestion, but fire visuals already run. Both combat confirmations finish by 488. At 494, there are no projectiles/firebolts left, yet damage remains queued against the discharge. Orkk's turn starts at 499; at 529/533 that same queue still blocks the presentation gate, with healthy frames, no movement or impact waits and no post-combat delay. The stall persists for over a minute. The isolated earlier long frames do not explain this persistent queue.

The projectile updater now drains late damage whose effect is recorded as completed, every frame, even if no visual completed on that particular frame. It removes the batch before invoking presentation callbacks and uses the normal damage presentation path, including HUD refresh. Active effects keep their normal impact timing; unknown or unstarted effects are not expired. The shared pacing gate and quiet window remain intact. No rules or tactical weights changed. The sanitized recorded turn also produces a legal Orkk planner command independently of presentation.

`check:pyro-discharge-stall` uses a focused sanitized fixture, the actual extracted visual/updater/gate functions and real `FireboltVisual` instances in Node. It covers absorption/discharge sequencing, damage arriving after complete visual disposal, exactly-once release, HP catch-up, bot quiet-window recovery, healthy impact timing and retention of unknown effects. This is a targeted reproduction of the supported race, not deterministic replay of the complete recording.

## Verification

After the December 3 Git pull, the presentation gate also includes upstream's full animation/effect readiness checks and permits Frostmourne's choice before its queued hit. The local command/quiet intervals and pending-damage safeguards remain. An upstream hard deadline additionally bounds a stalled live Orkk attack clip; interrupted clips still use the earlier fallback. `check:bot-presentation-merge` checks the combined gates and actual Frostmourne sequence, and `check:bot-pacing` covers the deadline alongside existing fallback/slow-clip behavior.

## Shinobi Force Throw targeting stall on December 10

The Trench Hotseat dump `gridfall-debug-match-2026-12-10T15-06-33-207Z.jsonl` has a complete client timeline through event 677. In Round 6, events 659–662 show Shinobi legally placing Force Throw into Spell Echo and starting the targeting animation. At events 664–673 he stays in `choosing-force-throw-target`, with the Force pose held and frames still advancing at about 60 FPS. The planner and rules accept a continuation from the recorded state. Select the Box on F3 and throw toward F2, landing the Box on F1. The bot scheduler was also consulting the finishing-blow animation gate, which counted the held pose as active and prevented a request for that targeting choice.

The bot gate now ignores deliberately held power poses while still waiting for the wind-up, throw, and other active effects. `check:bot-presentation-merge` recreates both Force Throw choices and verifies the normal quiet window and post-throw pacing.

`check:bot-pacing` exercises the clock policy and actual extracted presentation functions with Node fakes: minimum intervals, quiet-window reset, queued visuals, combat-reveal deadlock avoidance, the recorded three-callback/13-to-0 HP case, exactly-once release, slow authored impacts and match-end completion. Both bot controller checks cover waiting before requests, animations starting during planning, stale replies, recovery, leaving bot mode and ownership. Existing idle-hold, animation-stall, frame-stall and John fire presentation checks provide integration coverage. Typecheck and production build also pass; browser verification remains manual per AGENTS.md.
