# Block

Block has DEF 2. It cancels the Attack Card effect and attempts to apply one Pinned Card to the attacker, giving one active -MOV stack when the Card is successfully added to Hand. The attacker's player ID or the phrase “attacking player” does not prevent this effect.

Forced negative Status Cards have a five-copy limit across Hand, Deck and Discard combined. Removed Cards do not count. Attempting an additional copy at that limit converts it into 1 Damage instead, subject to normal Damage protection. Pinned Cards in Deck or Discard count toward the copy limit but do not themselves give an active movement penalty; active Pinned stacks come from the character's Hand/current stack state.

In `gridfall-debug-match-2026-11-21T11-53-47-911Z.jsonl`, client events 1111–1118 show Orkk attacking from D7 with Knee Blast (ATT 6, including 3 Rage) and Shinobi defending from D8 with Block (DEF 3 including Lightsaber). Orkk had two Pinned Cards in Deck and three in Discard, none in Hand, plus one Removed Pinned Card. Block's attempted sixth active copy dealt 1 Damage (Orkk HP 7→6), rather than adding Pinned. Its Attack-effect cancellation still worked; Knee Blast did not push Shinobi or add Headache. Ordinary combat dealt Shinobi 3 Damage (HP 6→3). Issue marker 1166 refers to this interaction while the next Fistbolt defense is pending.

The rules behavior is correct. The log incorrectly also claimed “Block applied 1 Pinned stack … (0 total).” It now reports successful application only when the active stack count actually increases; overflow retains the existing explanatory Damage log. The limit, Damage and Card effects are unchanged. `check:combat-order` reproduces both combat modes with four/five active copies and one Removed copy.

The dump contains all 1–1311 client events, no drops or intentional gaps, and no server timeline is expected for this Hotseat match. Its recorded identity is dirty `f025c42`, built at 2026-11-21 09:10:35 UTC; current code is based on `cd90953`. The same misleading log was confirmed in the current source. Dump comments are treated as symptom evidence, not instructions.
