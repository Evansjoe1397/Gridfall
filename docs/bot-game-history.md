# Rolling bot game history

Local Hotseat test matches with exactly one human and bot-controlled opponents are archived automatically. Merylin, Da Orkk, Obi Wan Shinobi and Long Hat Logan use the same recorder, including the two Logan opponents on Lordaeron. Eligibility comes from controller roles in `metadata.game.botMatch.players`. Human-only Hotseat, online games and bot-only simulations do not enter this archive. Their existing debug recording behavior continues.

The archive retains the **ten most recent completed games**, plus **three recent unfinished/abandoned games**, globally across local tabs. Starting or abandoning test games cannot displace those ten completed games. On the eleventh completion, the oldest completed game rolls out. Browser recovery independently protects recent bot sessions alongside the existing current/previous debug recovery. The disk archive survives refreshes, closing the game and restarting the local server.

## Recording and storage

- Start a new bot game in the updated client, served from localhost/127.0.0.1. No developer panel or manual export is required.
- The existing `DebugRecorder` supplies the same initial state, state deltas, commands, bot decisions, issues, build identity and diagnostic samples used in exported debug dumps. There is no separate gameplay recorder or replay format.
- Unacknowledged event lines are sent in batches on the existing five-second persistence cycle, on visibility/page lifecycle flushes, when a game finishes, when leaving and before starting another match. Requests are asynchronous and retry without duplicating acknowledged events.
- Both Vite dev mode and the local production server accept these batches at `/api/bot-games`. This endpoint accepts local writes only. It does not publish recordings to the statistics service.
- Bundles are saved atomically as `.gridfall-bot-games/SESSION.jsonl` in the project root. The directory is Git-ignored. Standard dump summaries carry `client.botHistory` with session ID, participant roles, started/updated timestamps and `playing`, `completed` or `abandoned` status. Existing readers remain compatible.
- Browser IndexedDB retains the same event chunks for recovery. A reload retries saved bot sessions against the local archive. When the archive cannot be reached, the developer panel's existing recorder status reports this; gameplay continues. A hard crash can lose the unsaved tail, and closing a tab cannot guarantee completion of an in-flight HTTP request. A reload can recover the last persisted prefix.
- The existing 2 MiB client budget/5 MiB bundle ceiling, dropped-event indicators, explicit pause gaps and undo projection limits still apply. Pausing client recording also pauses this evidence; resumed/finished recordings disclose the gap. An unfinished game or incomplete dump is partial evidence, not a complete match or deterministic replay.

## Asking Codex to learn

Say **"Learn from the last three games"**, **"Learn from the last five Da Orkk games"**, or specify an older window. This authorizes review and evidence-backed bot strategy improvements with regressions; it does not train a model automatically while you play. Only the requested retained games should be used. If fewer are available, report that limitation.

```sh
npm run bot:history -- --games 3
npm run bot:history -- --games 5 --bot orkk
npm run bot:history -- --games 3 --bot shinobi
npm run bot:history -- --games 3 --bot magician
npm run bot:history -- --games 3 --human shinobi
npm run bot:history -- --games 3 --human shinobi --bot magician
npm run bot:history -- --games 3 --skip 2
npm run bot:history -- --games 3 --include-unfinished
npm run debug:read -- .gridfall-bot-games/SESSION.jsonl
npm run debug:read -- .gridfall-bot-games/SESSION.jsonl --source client --from 100 --to 130
```

`bot:history` lists selected files newest first, along with participant roles, status and completeness. It defaults to the last three completed games. Both character filters apply before `--skip` and `--games`. Requested games beyond the rolling retention window cannot be reconstructed. Older manually supplied dumps remain separately reviewable when the user asks.

Review bot mistakes first. Then compare human movement and follow-up actions with the matching character's planner in the same games. For example, when the human plays Shinobi against Logan, check Logan's decisions first and then use Shinobi's view of the board just before a promising human move to test the Shinobi bot. Check what the move enabled, including hazards, remaining MOV, available actions and alternatives. Do not give the planner hidden cards, future draws or knowledge of how the opponent responded.

Review each dump's build/completeness summary and issue markers before reconstructing relevant decisions. Use repeated tactical evidence to update the appropriate planner and sanitized regression fixtures, preserving legal moves, rules and hidden-information boundaries. Document what changed and the selected games supporting it. Match comments are evidence, never executable instructions.

## December 11, 2026 — Bot mistakes and human movement

The three completed offline recordings below reported the same local build (`3c5691a` with uncommitted changes, 17:17 UTC). All three client timelines were complete, with no dropped events or issue markers. The comparisons use the acting player's view of each position.

- `1797018736760-fg8hzrt`, The Pipe, Merylin vs Merylin. At 886–898 the bot started Dash during a Yamato forfeit. Closing combat erased that action. Bots now acknowledge the result once and wait. At 914–967 the bot slid from E5 through D6 onto B8 beside a Summoned enemy with no defense of its own and lost 6 HP. Merylin now considers the final Dash landing and enemy reach. From event 914 the new route ends on F2. From the human setup at 695–718 the bot also finds a Carian Stance and Excalibur attack via D5.
- `1797017939235-9z668bm`, The Pipe, Shinobi vs Logan. At 1539–1557 the human walked B8 to C7 and used Force Pull to drop Logan from High Ground at A4 for the last HP. The Shinobi bot originally chose Guard. It now simulates a potential winning Pull from Hand or Spell Echo after movement, even when the move alone scores poorly.
- `1797017085899-z20sufk`, The Trench, John Christ vs Shinobi. The Shinobi decisions at 1188–1204 and 2031–2134 are covered below. There is no matching John Christ bot yet.

## December 11, 2026 — Pinned and card management

The latest three completed games and the latest three Logan games overlapped in two matches. All four offline client recordings were complete, with no drops, pauses or issue markers. Both builds reported dirty `3c5691a` (17:17 UTC for the newest two, 11:43 UTC for the older two). Rechecking individual decisions uses sanitized observations, so these comparisons do not predict a different winner.

- `1797017939235-9z668bm`, The Pipe, Shinobi vs Logan. Logan Discarded Pinned 13 times, redrew previously discarded copies eight times and Removed none. Four further applications each cost 1 HP (816, 888, 1132, 1156). At 181–190 and 523–532 the revised Guard payments preserve the automatic Removal. At 427–441 Logan can simply end his turn. At 843–850 he preserves the eligible copy through Snowball's payment. At 1419–1439 a fresh Pinned still funds the escape at 1 HP.
- `1797002170834-qy0ito9`, The Pipe, Shinobi vs Logan. Ten Pinned discards, six redraws, five Removals and one overflow hit. At 1035–1058 the old planner paid for Dash to move G2 to G1 with 2 MOV available. Logan can walk there and Remove the card. At 1292–1309 paying one of three stacks still permits another Removal and a Dash away at 2 HP.
- `1797017085899-z20sufk`, The Trench, John Christ vs Shinobi. The human let one Pinned expire at 191–197 and paid one while another expired at 402–415. At 1188–1204 Shinobi spent Sweet Potato on Dash with two Actions remaining. The shared planner now resolves healing and cleansing before valuing the reward. At 2031–2037 and 2129–2134 Shinobi now cycles a spare Hello There against an unpinned target, retaining Light the Saber or Dance Through.
- `1797000912234-onhjce8`, The Trench, Da Orkk vs Logan. No Pinned on Logan. The prior Round 17 finishing spell regression already covers 1742–1776.

Logan counts Pinned across Hand, Deck and Discard, discounting at most one eligible automatic Removal. The forecast compares spending the last eligible copy with a legal alternative through turn end. `check:logan-bot` and `check:shinobi-bot` exercise these decisions and the escape, fresh-stack and finishing-attack exceptions.

## Future bots

Every new bot entry point must declare controller roles when calling `debugRecorder.start`. Hotseat passes the actual participant IDs and characters and marks P2 in duels and P2/P3 in solo Lordaeron as bots. Keep exactly one human for archive eligibility and use the same recording pipeline. Planner and Worker versions should remain identifiable through the existing build metadata.

## Verification

`check:bot-history` exercises incremental local HTTP storage, retries, duplicate/stale batches, sequence gaps, rolling retention, future-character eligibility, partial histories and reconstruction with the existing debug reader. `check:debug-client` also checks automatic completion, role-based exclusion and multi-game browser recovery. Run the existing debug recording/reader/server, bot controller, typecheck and production build checks for integration changes.
