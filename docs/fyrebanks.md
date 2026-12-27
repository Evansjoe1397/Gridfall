# Fyrebanks · Fire Mage

## Burning resistance

Byrning is retired: no personal reserve, golden Card, substitution or blanket immunity remains. Absorb Flames transfers the original Burning Card from an enemy, preserving its identity and source, or creates ordinary Burning when absorbing a Patch. It still gains a Charge, restores 1 HP and up to 1 spent MOV, without an additional Deck draw.

With the Trait active, Fyrebanks prevents total Burning Card Damage equal to his current Pyro Charges, capped at 2 per turn-end or Dash resolution. Charges are not spent. Damage is **max(0, Burning Cards - min(2, current Charges))**. For example, two Burning Cards deal 0 Damage with two Charges and 1 Damage with one Charge; three Burning Cards deal 1 Damage with two Charges. A third-Charge discharge leaves zero stored Charges and therefore zero resistance until Charges are gained again. Trait blocking disables resistance, as confirmed by the user.

This resistance applies to Burning kept through turn end and Burning paid for Dash, including Fyrestarter's Dash. Turn end retains Burning unless another rule Removes it, such as Shallow Water; Dash Removes all paid Burning Cards. All paid Cards still count for the existing charged Dash MOV bonus. Pyrodash already spends Burning without Damage. Direct fire Attack/Perk Damage and receiving Burning are unaffected.

End-turn Damage resolves once, even when hand-limit or Hot Potato choices require another command to complete the turn. Only actual unresisted HP loss contributes to Damage statistics. Legacy saved Byrning copies in Hand, Deck, Discard or Removed are treated/migrated as ordinary Burning with their instance IDs and sources retained; unused legacy reserves are deleted rather than converted into extra Cards.

## Starting pool

Fyrebanks' base starting pool contains exactly nine Cards, one copy of each:

- Attacks: Dragon Claws, Pyrodash, Arch Beam.
- Defends: Block with Flames, Fire Shield, Counterflame.
- Perks: Evocation, Flame Ward, Summon Lens.

Evocation is the base Perk and always starts in Hand. Normal Hotseat matches now use opening Focus setup, with Evocation plus two random base Cards in Hand and the chosen Focus Card on top of the Deck. The later player receives the usual extra opening draw while leaving that Focus Card on top. The base nine plus the selected Focus Card form the initial ten-card pool. The nine-card factory setup remains available only when tests explicitly bypass opening choices. No default Cards enter either pool. This replaces the temporary latest-five test Hand and supersedes older setup notes below. Applies to both Hotseat seats, arenas and series; future authored Cards do not automatically join the base pool.

The other six Cards complete his standard progression:

| Selection group | Cards |
| --- | --- |
| Attack Focus | Pocket Lens, Immolate Improved |
| Defend Focus | Wall of Fire, Breezy |
| Perk phase | Ray of Fire, Fyrestarter |

Opening Focus offers the four Attack/Defend Cards. Phase 1 offers the unchosen Card of the starting Focus plus both opposite-Focus Cards; Phase 2 offers the two Perks. Phase 3 uses normal duplication/removal. Series deciding matches grant missing phase rewards normally. Perk Mode uses the same roster, starting reserve, sidelined base Perks and phase pools as other completed characters. Fyrebanks is available in both Hotseat and online multiplayer.

Character: 16 HP, Movement Range 2, Attack Range 2. Available for either seat, three-player Free For All and Best-of-Three formats, in Hotseat and online/public multiplayer. Shared character validation and the online lobby roster include Fyrebanks. His procedural model wears red robes and a wizard hat, with a gold-rimmed monocle and chain; it has idle, attack, and defense poses. Character selection, online lobby preview and the archive use his model/profile.

The character card browser retains all 15 authored Fyrebanks Attack/Defend/Perk Cards, including those outside the base starting pool; default Attack 2, Attack 3 and Defend 1 are excluded. The separate Status tab retains Burning, which his effects create during play.

Fyrebanks has three displayed Traits: **Fire Points**, **Pyro Charges** and **Fire Soul**. Their separate icons sit below the fighter's HP bar and appear in character hints. Fire Points uses a flame emblem and explains current-combat FP without a point badge; Pyro Charges keeps its counter, separate three-slot meter and orbiting flameballs; Fire Soul uses a flame shield for Burning resistance and Dash MOV. FP and Pyro Charges remain separate resources; FP never persists between combats.

The displayed descriptions follow the user's concise wording. Fire Soul now reads: "If you have a Pyro Charge stored - block damage from Discarding or withholding Burning cards equal to your stored Pyro Charges (up to 2). Gain +1 MOV per discarded Burning card while Dashing." The user confirmed this wording rather than changing effects. Mechanics remain unchanged: MOV restoration needs previously spent MOV, discharge uses fixed Range 3 and line of sight, and ordinary Burning Dash bonus MOV requires an unblocked Trait and at least one stored Charge.

The [Lens Object and Summon Lens Perk](lens.md) can magnify Attacks and modify combat FP. Summon Lens Level 1 creates a Lens on a chosen adjacent Square. Each Fyrebanks can have two Lenses, and a third summon replaces their oldest. Level 2 optionally pushes the new Lens 1 Square with 1 collision Damage. Level 3 arms independent Burning after the next magnified combat's two post-combat effects finish. A target adjacent to the outgoing Lens grants normal incoming FP plus 1, capped at 3. A target at outgoing distance 2 always grants 1 FP.

For an Attack declared at distance `D` with effective maximum Attack Range `R`:

```text
FP = min(3, R − D + 1)
```

The Trait must be enabled and the target must be within Range. Range upgrades contribute to `R`. FP is recorded on that pending Attack using the involved bodies' declaration positions, including a targeted replica, and expires with the combat. Generic Attack Cards do not automatically gain ATT: only their defined FP effects spend this combat's FP.

| Maximum Range | Melee | Distance 2 | Distance 3 | Distance 4 |
| --- | --- | --- | --- | --- |
| 2 | 2 FP | 1 FP | — | — |
| 3 | 3 FP | 2 FP | 1 FP | — |
| 4 | 3 FP | 3 FP | 2 FP | 1 FP |

**Arch Beam** is an Attack Card with base Value 0 and the exact description: “Before combat: +FP to Attack. Apply Burning to target after combat.” Its FP modifier resolves in the ordered before-combat step, after defensive cancellation, and appears in the combat modifier list. Attack-effect Blocks cancel this bonus and its Burning. Heated Debate cancels only the after-combat Burning. Disabling Focus Lens yields 0 FP but does not itself cancel Arch Beam's Burning. Other normal value modifiers, such as Exhaust, still apply.

Burning is given after combat acknowledgement regardless of win, tie, or loss, using the existing forced-status rules and protections. Arch Beam does not create a Patch of Flames Square.

**Dragon Claws** is an Attack Card with base Value 2 and the exact description: “Can use only in melee Range. Before combat: Deal 1 Damage if target is Burning. After combat: Absorb flames in FP Range.” Only adjacent targets are legal, including diagonals, even after maximum Range increases. This applies to characters, replica bodies and Objects; Yamato moving out of melee evades it. A Burning Card must be in the target's Hand to trigger its single pre-combat Attack Card effect Damage. Card effect cancellation and Damage negation apply normally, and a lethal pre-combat hit ends combat cleanly.

After a resolved combat is acknowledged, Dragon Claws invokes Absorb Flames with the FP captured on that Attack as the Range override, regardless of a win, tie, or loss. The base ATT remains 2; FP changes absorption Range only. At maximum Range 4, a melee Attack still absorbs only within capped FP Range 3. Attack-effect Blocks cancel both effects; Heated Debate preserves the earlier Damage but cancels absorption. An Object Attack can still absorb from a nearby eligible source. Absorption grants a Pyro Charge and healing, and can trigger the third-Charge Fireball. The Card is in Fyrebanks' initial Hotseat Hand and archive.

## Ray of Fire

Ray of Fire is a cumulative three-level Perk:

1. Select a Square in Range. Place Patch of Flames on each Square along the direct path to it, including your Square.
2. Absorb Flames in Range.
3. An enemy on the targeted Square also receives 1 Damage and Burning.

Choose any board Square within current effective Attack Range and normal line of sight, including occupied Squares or Fyrebanks' own Square. The ray uses the same rounded direct line as the game's LOS sampling, including both endpoints; it does not bend around blockers. Columns/other sight blockers and higher intervening ground retain ordinary LOS rules. Water/Shallow Water/Columns/Buttons retain Patch exclusions; a rejected Patch does not cancel other eligible Squares or the independent Level 3 endpoint effect. Placing fire does not itself give Burning to stationary characters; ordinary later entry/departure/turn-start rules apply.

All fire is placed before Level 2 Absorb Flames, using normal caster Range, routed source selection, Charge/healing and discharge. On dry ground this normally absorbs the newly created Patch under Fyrebanks, at distance zero. Level 3 then deals 1 Perk Damage and applies Burning to an enemy on the selected endpoint only, including a replica's owner. Characters on intermediate Squares receive only terrain. Objects are not damaged by this Card. Normal Perk/Status protections and living-target checks apply; a lethal absorption discharge ends the sequence without replaying later effects. Blocked Pyro Trait prevents absorption but not fire creation or the endpoint effect.

Board Squares highlight during selection; click/tap selects the target. Esc or Cancel Ray of Fire restores the Perk, Action and Spell Echo before selection. Standard Perk undo restores deterministic fire/Charge/healing changes after resolution, respecting normal information barriers. Existing Patch animations display the line of fire. `npm run check:ray-of-fire` covers levels, inclusive direct path/Range/LOS/terrain, source ordering, endpoint effects/protection, replicas/Objects, lethal discharge, cancellation and undo.

## Fyrestarter

Fyrestarter is a cumulative three-level Perk:

1. Absorb Flames in Range, then explicitly choose Dash or Skip Dash. You control this Dash regardless of Pyro Charges. Pay the usual Card cost. Burning pays automatically and lets you ignore negative MOV effects during this Dash.
2. Prevent Burning Damage through the end of the current turn, then expire. The user explicitly chose prevention rather than delayed Damage.
3. Leave up to three Patches of Flames behind during this Dash.

Absorption uses the existing shared routing, Charge/healing and discharge rules. Its result is kept when Dash is declined or its cost selection cancelled. No Free Move/draw is automatically performed or required. A non-Burning payment must be an eligible non-Blessing Card, excluding Judgement and Cards that cannot be discarded. Burning payment always Removes the Burning Cards. Fyrestarter never starts or spends movement until Dash is explicitly accepted. Its route is always player-controlled, including zero/missing Charges, immediately after a three-Charge discharge, and when the Trait is blocked. The existing per-Card bonus MOV still requires an active Trait and at least one stored Charge, without spending Charges; zero Charges or a blocked Trait grants no per-Card bonus. Ordinary finishing Burning Dash keeps its usual Charge gate and random movement when that gate is not met. The Burning cost enables movement-penalty immunity during this special Dash, including Pinned, Boomerang, stolen MOV, Panic and water surcharges; it does not Remove those effects or bypass Objects, occupancy, ascent restrictions or Slides.

Spending the last Dash MOV or selecting End Turn starts the landing animation, then runs the usual end-of-turn rules. Finish Fyrestarter Dash, Escape, or another Action stops the Dash and keeps the turn. Ordinary Dash stays unavailable that turn after using Fyrestarter Dash. Skipping Fyrestarter Dash or refunding its cost before moving leaves ordinary Dash available. Dash MOV is spent first, so unused pre-Dash MOV remains when you stop early. Invalid Actions do not stop the Dash, and cancelling Lens targeting restores it. Movement undo before landing restores position, MOV, Burning and the trail budget. Perk undo uses the normal information and randomness restrictions.

Level 3 paints departed Squares, after existing terrain encounters are counted, so newly laid fire does not immediately Burn its creator for the same departure. Revisited fire still uses ordinary Patch rules. Only successful new Patches count toward three; Water/Shallow Water/Columns/Buttons and existing fire do not consume a slot. The trail ends with this Dash. Level 2 remains even when Dash is declined or completed, prevents both Dash-start and end-turn Burning Damage, and survives hand-limit/other end-turn choices until turn finalization. Other Damage remains normal, and Burning can still be acquired or Removed by Water. Buff removal clears the Card effects.

Fyrestarter and player-controlled Burning Dash use the looping Fyrebanks Pilot clip and a world-space fire trail. Firebanks Shoved starts on the penultimate square, just before movement into the last square. End Turn starts the clip immediately at the current position. The fire goes out with a puff of smoke at the end of the clip. Fyrestarter’s Level 3 Patches of Flames are rendered separately and follow their usual rules.

## Immolate Improved

Immolate Improved is an Attack Card with base Value 1:

> Attack Value equals 1 + FP + Pyro Charges gained this turn. Before combat: Absorb Flames in Range, apply Burning to the target, then Absorb Flames again.

Add base Value 1 to the captured combat FP, including Lens magnification, plus the number of successful Charge gains this turn. This is an intrinsic Card value; ordinary combat bonuses/penalties still apply. Blocking Attack effects cancels the absorption/Burning sequence, while the intrinsic value retains its FP and earlier gains. The sequence runs once after defender pre-combat effects, before Combat Card choices. Later Heated Debate cannot undo it. Both absorptions use the caster's current Attack Range and existing nearest-source routing, enemy tie priority, healing and discharge. Lens extends targeting, not absorption Range. A surviving target receives Burning with normal protections between the two attempts; it can immediately be absorbed. Objects have no Hand but both absorption attempts still occur before destruction. A lethal discharge stops the sequence and clears combat normally.

`pyroChargesGainedThisTurn` counts successful shared Charge rewards separately from stored `pyroCharges`. Spending three Charges never subtracts from the earned count. Stored Charges from previous turns do not contribute; ordinary Burning acquisition and failed absorption contribute nothing. Reset the count at each active-player change, before an unused Flame Ward grants its new-turn reward. Undo restores it with the state. For example: one gain on the first Action, then two Immolate gains, plus base Value 1 and 3 FP gives ATT 7, even if the first absorption discharges and only one stored Charge remains. The formula counts actual gains rather than imposing a separate arbitrary value cap.

The Hand displays `1 + FP + N` with the current earned count and any Exhaust penalty; the resolved combat modifier lists the actual sum. `npm run check:immolate-improved` covers both combat modes, the ATT 7/discharge example, earlier Actions, intrinsic value/cancellation, once-only ordering, Breezy, Lens/replicas, absorption Range, Objects, lethal cleanup, turn resets and undo.

## Breezy

Breezy is a Defend Card with Value 1:

> Before combat: if either participant is Burning, negate all Damage you receive during this combat. Remove your Burning if you are Burning; otherwise, Remove the attacker's Burning. After combat: add Exhaust to the attacker's Hand.

The user clarified that the removed effect is Burning, and that Fyrebanks' Burning takes priority if both participants are Burning. Check the two participants' Hands once in the ordered defender pre-combat step. If triggered, Remove all held Burning Cards from the defender if Burning, otherwise from the attacker. Leave the other participant's Burning and any Burning stored in Deck/Discard intact. This is removal into the ordinary Removed Deck, not Absorb Flames: it grants no Pyro Charge or healing. Breezy itself is discarded normally.

Damage prevention is latched for this combat even after Burning is gone. It covers combat Damage, pre-/after-combat Card effect Damage, and deferred combat movement such as Pyrodash and Dance Through. Only the defender is protected; new negative Status Cards and other effects still resolve. Protection expires when this combat and its movement end. Becoming Burning later cannot activate an initially untriggered Breezy. Feint/Blessed Might and attacker Heated Debate can cancel Exhaust but cannot undo the already resolved Burning removal/protection. Trait blocking alone does not disable either Card effect.

After combat, give Exhaust to the living attacker if the defender survives, regardless of whether the Burning condition triggered, with normal status protection and forced-copy limits. `npm run check:breezy` covers both combat modes, Burning sources/priority/stacks/Removed Deck, damage types, late Status Cards, cancellation/protection, deferred movement and expiry.

## Wall of Fire

Wall of Fire is a Defend Card with Value 3:

> Will obtain +1 DEF bonus on HighGround if Attacker is on Low Ground Square. Absorb Flames in Range if you won this combat.

The +1 Card bonus uses the involved bodies' combat Squares: defending from High Ground against a Low Ground attacker gives DEF 4 before other modifiers. High Ground against High Ground gives no bonus, including protected High Ground. The shared value helper supplies the bonus to Hand displays, choice previews and final combat modifiers.

Wall of Fire has no pre-combat effect and creates no Patch or departure Burning guarantee. Its revised effect supersedes the earlier terrain-creation version.

After combat acknowledgement and Attack effects, absorb only if the defender strictly won: final DEF exceeds final ATT. Ties/losses grant no absorption. Use the defender's current Attack Range and shared clear-route/source-priority/Burning-transfer/Charge/healing/discharge rules; a win without an eligible source grants nothing. A defeated defender cannot absorb, and a blocked Pyro Trait prevents absorption while the conditional DEF bonus still works. Normal Defend-effect cancellation, including Feint/Blessed Might and attacker Heated Debate, prevents the after-combat reward.

`npm run check:wall-of-fire` covers both combat modes, unchanged DEF/HUD modifiers, wins/ties/losses, existing-source absorption and timing, no new fire/departure Burning through combat movement, cancellation, Range, Trait blocking and third-Charge discharge.

## Pocket Lens

Pocket Lens is an Attack Card with Value 2:

> After combat: Push out yourself from the enemy in a straight line of FP Squares, then create Lens on a Square you attacked from. If you cannot push out, create Lens on the nearest vacant Square adjacent to both you and the target, if any. If you already have two Lenses, replace your oldest. Return Pocket Lens to your Hand, if you didn't win this combat; otherwise: apply Burning to the target.

It uses this combat's captured FP (maximum 3) and declaration positions. Push the attacker in the opposite compass direction from the Attack; off-axis positions use the same component-sign direction as ordinary pushes. A magnified Attack retreats opposite its incoming caster-to-Lens leg, using magnified combat FP. The retreat is automatic, spends no MOV, and does not end the turn. It respects terrain, Slide entry/continuation, Patch of Flames and Ward movement hooks. Existing Fall Damage applies; this Card adds no collision Damage. Movement stops on fixed Objects, Characters, edges and forbidden Slide/Trench ascents.

On collision with a movable Object, the unused movement after that impact step transfers into the Object, continuing through movable Object chains under normal push rules. This does not push Characters or pull the attacker forward behind the Object. Boxes and other moved Objects also gain Slide continuation on entry from High Ground, including flooded Pipe water. A surviving attacker creates a Lens on the captured starting Square if it is vacant or holds the Lens being replaced, including after partial retreat. If the starting Square is unavailable, choose the nearest vacant Square adjacent to both Fyrebanks and the actual enemy target (the attacked replica body when applicable), counting diagonals as adjacent. Prefer shorter geometric distance from Fyrebanks, then from the target, with stable coordinates settling ties. Existing Objects, including Lenses, exclude fallback Squares. If no candidate exists, all existing Lenses stay in place. A successful third summon replaces the attacker's oldest Lens.

A final Attack total greater than Defense is a win: apply Burning to the living target with normal protections. A tie, loss or missed Attack returns the exact used Card from Discard to Hand. All of these are Attack Card effects, so Blocks and Heated Debate cancel movement, Lens creation and the return/Burning branch. Burning resolves before defensive after-combat reactions such as Fire Shield. An Object Attack also retreats/creates Lens, treats destruction as victory, and cannot apply a Status Card to an Object; if the Object survives, return the Card. No new shortcuts or point counters.

`npm run check:pocket-lens` covers captured FP, both combat modes, outcome/return identity, cancellation, magnification and singleton replacement, blocked origins, Object momentum, character/Object Slide movement, Object Attacks and Fire Shield timing.

## Counterflame

Counterflame is a Defend Card with Value 2:

> Create Patch of Flames on Attacker's Square after combat. If you lost this combat or received a negative effect as a result of it - apply Burning to Attacker.

After combat it creates Patch of Flames on the attacker's current Square (the attacking replica's Square for replica-origin Attacks), including after deferred movement finishes. This happens on wins and ties too; only the direct Burning Card requires the condition below. Normal water, Column and Flood Button restrictions prevent the terrain modification without cancelling the conditional Burning. Creating fire beneath a stationary attacker does not itself grant an entry Burning Card.

Losing means the final Attack total exceeds the final Defense total. A tie alone does not trigger it. It also retaliates after actually receiving a new negative Status Card, effect Damage, forced movement, a stat/MOV reduction, lost buffs, or a forced Card/Spell Echo discard from this combat, even when the defense wins. Existing negative effects, prevented effects, and voluntarily consumed Combat Cards or The Banner do not count. Multiple qualifying conditions still apply only one Burning.

Counterflame follows Attack effects and their required choices, including deferred Pyrodash movement. Summon Lens's independent late Burning remains after both Cards' effects and cannot retroactively trigger Counterflame. Feint/Blessed Might and the attacker's Heated Debate cancel retaliation normally. Trait blocking alone does not cancel this Card. Defeated characters do not retaliate; the attacker must be alive, and normal combat status protections/copy limits apply. Protection forecasts include the deferred retaliation so Blessing: Shield remains selectable when useful. No Pyro Charges are gained from its Burning.

`npm run check:counterflame` covers both combat modes, wins/ties/losses, new/existing/prevented negative effects, ordered pre-combat Damage, forced movement/discards, deferred Pyrodash, Summon Lens ordering, effect cancellation, combat protections, defeat and the current starting Hand.

## Block with Flames

Block with Flames is a Defend Card with Value 1, included in Fyrebanks' initial Hotseat Hand and Defend archive:

> Before combat: cancel the Attack card effect. After combat: gain 1 Pyro Charge if the Attacker is Burning; otherwise, apply Burning to the Attacker.

Its cancellation uses the same ordered timing as existing Blocks: cancel both before- and after-combat Attack Card effects, including Focus Lens bonuses on Arch Beam, Dragon Claws' conditional Damage/absorption, Pyrodash movement, Hex's MOV restoration/Grave Chill, and Attack-based cancellation of its own reward. Base Attack Value and combat Damage still resolve against its 1 DEF; it does not gain ordinary Block's Pinned effect.

The after-combat branch resolves after acknowledgement, whether combat is won, tied or lost. Check for Burning in the attacker's Hand then: if present, gain exactly 1 Charge through the shared healing/discharge rules without transferring/removing Burning or giving Burning to the defender. Otherwise apply one Burning to the attacker using normal defensive status protections; that branch grants no Charge or healing. A third Charge discharges normally and is spent even if no enemy is in Range. A blocked Pyro Trait prevents the Charge/heal reward but does not prevent the Card's cancellation or Burning branch. A defeated defender cannot be revived by the Charge reward. Heated Debate from the attacker cancels the after-combat branch while preserving the earlier Attack-effect cancellation.

## Fire Shield

Fire Shield is a Defend Card with base Value 1, included in Fyrebanks' initial Hotseat Hand and Defend archive:

> If you are Burning, Fire Shield has Value 3. Before combat: Absorb Flames. After combat: if you are Burning, apply Burning to the Attacker.

The defender's pre-combat step invokes Absorb Flames once, before Attack pre-combat effects. It uses the normal nearest-source/routed Range, Burning transfer and Patch removal, Charge, healing and third-Charge discharge rules. If this absorption puts Burning into Fyrebanks' Hand, the Card immediately becomes DEF 3 for this combat. Existing Burning also qualifies without a source to absorb; no Burning means DEF 1. The shared `defenseCardValueBonus` supplies the +2 conditional modifier to final resolution, combat-choice previews and the actual Hand display. Normal modifiers such as Exhaust, Base defense and other bonuses still apply; the archive retains its printed base Value 1. Trait blocking prevents Absorb Flames but does not disable the conditional Card value or retaliation.

After combat acknowledgement, its defensive effect checks whether Fyrebanks is still Burning and applies Burning to a living attacker with normal status protection. It does not consume Burning or grant another Charge. This defensive stage follows Attack after-combat effects: Dragon Claws may absorb the defender's last Burning first, preventing retaliation; Arch Beam may apply Burning first, enabling retaliation without retroactively changing the combat's already-resolved DEF. Heated Debate, Feint and Blessed Might can cancel the after-combat retaliation while preserving earlier absorption and DEF. Fire Shield does not cancel the Attack Card effect.

The pre-combat guard prevents repeated absorption across combat choices/resumption. If a third-Charge discharge defeats the attacker before combat, discard the Defend Card once and finish through ordinary lethal cleanup, without a stuck combat choice or duplicate reward.

## Pyrodash

Pyrodash is an Attack Card with base Value 1, available in Fyrebanks' base deck and archive. After combat, automatically spend all Burning Cards in Hand and dash toward the target for **FP + X paid Squares**, where X is the number spent. FP is captured at declaration and remains capped at 3; X has no additional cap. Payment deals no Damage, grants no MOV or Pyro Charges, and follows the existing Burning Remove-on-discard rule. Pyrodash spends no MOV and does not end the turn. Without Burning, travel for FP; with 0 FP and no Burning, do not move or request a direction. Payment and movement wait for combat acknowledgement; Blocks and Heated Debate cancel both.

Enemy and Lens crossings are free. Every Lens is transparent to Pyrodash, including an unrelated Lens or repeated crossings after reflection; it is not damaged or moved. Crossing the Lens used to magnify this Attack resets the distance budget to the same FP + X and redirects the dash once, without paying again. Unrelated or repeated Lens crossings do not reset or redirect it. The captured X survives any outgoing direction choice and cannot grow from Burning received during movement.

For an exactly horizontal, vertical or diagonal target, movement starts automatically. Otherwise the player chooses between the two compass directions bracketing the target by clicking a highlighted board lane. Cardinal and diagonal lanes use red and blue highlights, extending to their first obstacle; there is no direction popup. Clicking any highlighted Square chooses that heading, not a destination, and the rest of the route is automatic. The target's after-combat position determines the headings, while the original combat's FP determines distance. Object Attacks also invoke the effect, using their original target Square after destruction.

Objects, board edges and climbing to a higher elevation reflect the route without consuming distance. The user explicitly confirmed that equal-elevation and downhill travel are allowed. A diagonal collision with a face reverses the blocked component; a corner reverses both components. A straight collision reverses the direction. Thus B2 toward C1 with 3 FP and one Burning traverses C1, D2, E3, F4; C2 toward C1 traverses C1, C2, C3, C4, provided these are empty Squares. Pyrodash ignores ordinary Slide traversal and movement costs; it cannot destroy obstacles merely by reflecting.

Every Square containing a living enemy body is free, including replicas and repeated crossings. On each pass, apply Burning if that enemy has none in Hand; otherwise deal 1 Attack Card effect Damage. This follows the user's final clarification: the first pass does not both burn and damage. Combat Damage/status protections persist through this deferred movement. New Burning grants no Pyro Charges. A second pass can damage a character burned by the first pass. Empty Squares spend the distance, and the route continues beyond the enemy rather than stopping on their Square.

Before moving, `pyrodashRoute` checks geometry, direction and remaining FP for cycles independently of enemy HP/status changes. A predicted free-movement loop uses at most two outward passes through the first enemy and returns along the route to the original Attack position; this escape permits returning to the starting elevation even when climbing would normally reflect. It overrides the remaining FP distance for that loop only. Both pass effects still respect protection; a non-Burning enemy receives Burning then up to 1 Damage, while an already Burning enemy takes up to 2 Damage. A lethal pass still allows the smoke to finish returning home. A completely blocked origin stays in place. Attack origin is captured before defensive movement, and a return Square occupied by a new obstacle or another living enemy falls back to the dash departure position.

Fyrebanks' body becomes a swirling red-and-blue procedural smoke vortex during the complete reflected route, including loops that end on the starting Square. The existing half-speed animation and route-relative Damage timing remain. Patch of Flames grants no Burning on any Pyrodash entry or departure, including repeated crossings; no terrain Cards are queued. Flame Ward still reacts normally. If Pyrodash stops on fire, subsequent ordinary departure or full turn completion follows the normal unpaid-visit rule. The automatic Attack effect cannot be cancelled through regular movement undo. Visual resources and body visibility restore on completion, exit and model replacement.

## Evocation

Evocation is a leveled Perk in Fyrebanks' starting Hotseat Hand and Perk archive:

1. Draw 1 card.
2. Absorb Flames in Range.
3. Gain 1 Att Range until the end of turn. Draw a card after the next Attack.

Levels are cumulative. On a Level 3 use, apply its Range bonus **before** the Level 2 absorption, as explicitly requested: grant +1 Attack Range and queue the next-Attack draw, execute the Level 1 draw, then absorb using the updated effective Attack Range. Thus a default Range-2 Fyrebanks can absorb a source at routed Range 3 on the same activation; any third-Charge discharge uses its fixed Range 3 independently of this bonus. Spell Echo insertion from Hand executes Level 1 only, and Echo activation follows normal cycling and action/Perk costs.

The Range bonus expires at turn end. The queued draw persists until the next played Attack and is independent of that Attack Card's effect cancellation, hit, win, tie or loss. It draws after combat acknowledgement, or after an Object Attack or lethal pre-combat resolution; an evaded Attack also consumes the reward. A Pyro discharge is not a played Attack. Each activation queues one draw; multiple activations queue multiple Cards for the next Attack. Empty Deck draws use the ordinary draw/Discard reshuffle rules. A status icon shows temporary Range and pending draws. Ordinary buff removal clears these bonuses, and undo snapshots restore them when the activation remains eligible for undo.

## Flame Ward

Flame Ward is a cumulative Perk in Fyrebanks' starting Hotseat Hand and archive:

1. Until the start of your next turn, apply Burning to the first enemy that moves within your current Attack Range and direct line of sight. Triggers once.
2. Also deal 1 Perk Damage to that enemy.
3. Gain +1 Attack Range during enemy turns until the start of your next turn. If the Ward was not triggered, gain 1 Pyro Charge when it expires.

Moving onto or through any qualifying Square triggers the Ward, including walking, Dash, Card movement, teleports (destination only), forced movement and transported replica bodies. Moving while already in Range also qualifies. Activating the Perk, standing still, or moving Fyrebanks toward a stationary enemy does not trigger it. Direct line of sight applies, including blocking Objects and elevated terrain; the Ward does not bend around obstacles. It uses current Range on each step, including other active Range bonuses. Level 3 grants no Range during Fyrebanks' own turn but covers every enemy turn in FFA.

The shield is consumed by the first eligible movement even when Perk/status protections prevent its effects. Triggering grants no Pyro Charge. The Level 3 Range bonus remains after the shield fires, while the unused-Ward reward is cancelled. An unused Ward grants a Charge and the usual 1 HP restoration at the start of the caster's next turn; this can discharge a third-Charge Fireball under the standard rules. The expired Ward's Range does not extend that discharge. Ordinary Burning acquisition still grants no Charges. Trait blocking disables the Charge reward/healing, and buff removal clears the Ward without rewarding it. Movement/Perk undo restores the Ward, Damage, Burning and projectile events together.

A procedural fire shield rotates above Fyrebanks' hat while armed. Level 3 adds a faint blue aura. On triggering, that shield contracts into a fireball launched at the moving enemy; its projectile follows the rendered character until impact, with Damage visuals linked to impact. A dedicated flame-shield status icon in the HUD and overhead strip explains Burning, Damage, duration, Range and the pending unused-Ward reward. After a Level 3 shot, its icon describes the remaining Range bonus.

## Pyro Charges and Absorb Flames

For match statistics, Damage dealt by Burning sourced from Fyrebanks counts as his Attack Damage and Total Damage, whether paid for a finishing Dash or dealt while held at turn end. The original source survives transfers, Patch pickups, absorption and deferred Dash delivery. This changes attribution only; existing Damage protections and self-Damage exclusions remain. Pyrodash's Damage-free Burning payment creates no Damage credit. `check:burning-stats` covers attribution and provenance. Existing recorded matches are not rewritten.

Absorb Flames does not draw an additional Card from Deck or Discard. Gaining a Pyro Charge from Block with Flames or an untriggered Level 3 Flame Ward still draws 1 Card using normal Deck/Discard rules, even at full HP or when the third Charge immediately discharges. No Charge means no bonus draw; ordinary Burning acquisition does not draw. An empty Deck and Discard do not prevent the Charge or healing.

The reusable authoritative effect `absorbFlames(state, playerId, rangeOverride?)` consumes one eligible source. Dragon Claws invokes it after combat with that Attack's captured FP as its Range override. Evocation invokes it at Levels 2/3 using current Attack Range. Arch Beam retains its original effect. `flameAbsorptionSources` exposes the ordered candidates and their paths for Card targeting/previews.

Sources are living enemies with Burning in Hand (including their replica bodies) and active Patch of Flames Squares. The default Range is Fyrebanks' effective Attack Range; a Card can override it. Each candidate uses the shortest eight-direction route around sight-blocking Objects and terrain, without passing through a closed diagonal corner. Each step counts toward Range. The nearest reachable source wins; an enemy wins an equal-distance tie against a Square. Remaining ties use stable board coordinates and body IDs. Non-Burning enemies, extinguished patches and unreachable sources do not qualify.

Absorbing an enemy transfers exactly one existing Burning Card with its identity and original source retained. Absorbing a Square deletes only its Patch of Flames overlay and creates one ordinary Burning Card in Fyrebanks' Hand, attributed to the Patch creator. Visually, the fire gathers at its source for 420 ms and streams as a twisting plume along the reversed route into Fyrebanks' live chest position (`src/absorbFlamesVisual.ts`). Ground fire is drawn in from the Burning Square; fire taken from an enemy leaves that body's chest. Fire absorbed under Fyrebanks winds up around him first. Pre-combat absorption plays alone once the combat reveal closes: the defense and attack animations wait until its plume (and any discharge) arrives. Post-combat absorption follows the hit, and a third-Charge discharge follows the plume's arrival; an absorbed Square stays lit until its plume starts. A successful absorption grants exactly one Pyro Charge, heals 1 HP capped by maximum HP and restores up to 1 previously spent MOV. Restoration never raises maximum movement or exceeds the current effective movement cap; no MOV spent means no restoration, including before Free Move. Fyrebanks' `movementSpentThisTurn` tracks MOV spent by walking, random Dash/Panic movement and MOV payments, less any absorption restoration. Movement and Perk undo restore this ledger; his next turn resets it. Multiple absorptions cannot restore the same MOV twice. This movement reward belongs only to Absorb Flames, not other Charge gains such as Block with Flames or unused Flame Ward. No valid source means no changes. Trait blocking disables absorption. Other Burning sources, including movement onto Fyrebanks' own flames, do not grant Charges, healing or movement restoration.

On reaching 3 Charges, all three are immediately spent. The nearest living visible enemy body within fixed Range 3 and direct line of sight receives a Fireball for 2 Damage and Burning, subject to the normal damage/status protections. Its Range is independent of Attack Range bonuses, penalties and absorption overrides. If no enemy qualifies, Charges are still spent with no hit, as explicitly confirmed by the user. The outgoing fireball is sequenced after the incoming absorption reaches Fyrebanks; damage visuals are linked to its impact.

With his Trait active and at least 1 previously accumulated Pyro Charge still held when paying for Burning Dash, Fyrebanks retains normal Burning Damage first, then Removes all held Burning Cards and grants +1 MOV per Card in addition to ordinary Dash MOV. They never enter Discard or score a discard Quest, and cannot return through reshuffling. This does not spend a Pyro Charge. He chooses his route and can end the turn manually or exhaust the movement. With zero Charges (including after a discharge), missing Charges in an older snapshot, or a blocked Trait, he uses ordinary random Burning Dash with normal Burning removal and no per-Card bonus MOV. Fyrestarter is an exception for route control only: its optional Dash is always player-controlled, while this bonus MOV gate still applies. The paid Burning/Damage cannot be refunded by cancelling Dash; ordinary movement cancellation can restore a movement segment. Patch encounters during Dash retain the shared deferred-Burning rule: new Cards arrive after turn completion and grant neither Pyro Charges nor additional Dash MOV. Other characters retain their existing Burning Dash rules.

Until the full roster and Focus/Perk choices are defined, Fyrebanks uses a temporary Hotseat test setup: Hand contains Arch Beam, Dragon Claws, Pyrodash, Block with Flames, Fire Shield, Evocation, Flame Ward, two basic Defend Cards and one basic Attack; the draw Deck has two basic Attacks and two basic Defends. He skips opening Focus, Perk Mode pools and ordinary Phase reward selection, following the incomplete-character setup path. His Attack, Defend, Perk and Burning archive entries are available.

Verification: `node --experimental-strip-types scripts/check-fyrebanks.ts` (or `npm run check:fyrebanks` where `tsx` can spawn) covers Hotseat arenas/series, online exclusion, 30 Range/distance combats in both combat modes, effect/trait cancellation, post-combat Burning, consecutive Attacks, modified Range, replica bodies, Exhaust, the model structure and the actual HUD trait composer. Browser verification remains the user's responsibility under `AGENTS.md`.

`node --experimental-transform-types scripts/check-pyro-charges.ts` (or `npm run check:pyro-charges`) checks source routing/priority, transfers and identity, healing, charge discharge and no-target spending, ordinary Burning isolation, controlled Dash, actual HUD markup and visual lifecycle. Transform-types is needed for the existing Firebolt visual's TypeScript parameter properties.


`node --experimental-strip-types scripts/check-evocation.ts` (or `npm run check:evocation`) checks cumulative levels, Level 3 Range-first ordering, immediate versus queued draws, Range expiry and Focus Lens FP, later-turn persistence, effect cancellation, repeated use, discharge isolation, Objects, lethal pre-combat cleanup, evasion and undo.

`node --experimental-transform-types scripts/check-flame-ward.ts` (or `npm run check:flame-ward`) checks cumulative levels, direct LOS, traversed Squares, forced movement/replicas, cancellation and Perk undo, expiry/healing/discharge/no target, FFA duration and lethal movement, protection, actual status markup, and shield/fireball visual lifecycle.

`node --experimental-strip-types scripts/check-pyrodash.ts` (or `npm run check:pyrodash`) checks both user reflection examples, faces/corners/Objects/elevation, highlighted-lane eligibility and the production board click handler, popup suppression, captured FP, combat acknowledgement/cancellation, free and repeated enemy crossings, protections, Object Attacks, same-Square routes, preflight loop detection/two-pass returns, blocked routes, terrain/Ward interactions, lethal cleanup and smoke lifecycle. It also reproduces the October 23 dump's controlled Dash arithmetic: 1 remaining MOV + 2 normal Dash MOV + 1 discarded Burning bonus = 4 MOV.

`node --experimental-strip-types scripts/check-block-with-flames.ts` (or `npm run check:block-with-flames`) covers setup, cancellation timing, both after-combat branches, acknowledgement/idempotence, healing/third-Charge discharge/no-target spending, Heated Debate, Feint/Blessed Might cancellation priority, trait blocking, lethal cleanup and Hex. The combat-order matrix also treats it as a blocker.

`node --experimental-strip-types scripts/check-fire-shield.ts` (or `npm run check:fire-shield`) covers same-combat DEF 3 after absorption, existing/no Burning, Patch absorption, Charge/healing/discharge, lethal pre-combat cleanup, retaliation ordering and cancellation, trait blocking, Exhaust choice resumption/idempotence and the production Hand value formatter. Existing Feed the Spirit and combat-order checks cover compatibility of the shared conditional-value helper.

## October 25 dump review (reused filename)

The file named `gridfall-debug-match-2026-10-23T10-11-55-075Z.jsonl` now contains a different recording: export `2026-10-25T13:41:12.636Z`, dirty build `f7f0928`, 1109 client events, no dropped records or intentional gaps. Missing server history is expected for Hotseat. Issue text was treated as diagnostic evidence under the user's fix request.

- Issue 621: client state 562 advances to Fyrebanks' Round 6 but leaves E8/D8/C8/D7 burning and grants turn-start Burning on E8. Reconstructed issue state 621 confirms all four Patches remain. Added creator metadata and expiry at that creator's next turn, before turn-start effects. User clarified this must be creator-specific with multiple Fyrebanks. Every creation Card supplies its actual caster, including defensive Cards; absorption/water/flood cleanup and undo preserve the lifecycle.
- Issue 1106: client command 703/result 704/state 705 shows four held Burning Cards moved into Discard for a controlled Dash, despite correct 2 normal +4 bonus =6 MOV and 4 Burning Damage. They also increased The Gambler's discard progress. Dash now Removes them into the Removed Deck, preserving the movement/Charge gate and preventing discard rewards/reshuffling. Shared discard handling also routes Burning to removal. Fyrestarter uses the same fix. Descriptions, tooltip and Hotkeys now say Remove.

`check:flames-lifecycle` reproduces the two markers with compact fixtures, tests defensive ownership, three-player expiry, refresh/cleanup/legacy metadata, The Gambler, reshuffling and movement undo. The earlier review below describes the previous contents at the same filename; its event numbers refer to that older recording.

## Historical October 23 recording review

Historical evidence from the previous contents of `gridfall-debug-match-2026-10-23T10-11-55-075Z.jsonl`: complete Hotseat client recording with no dropped records or intentional gaps. Server diagnostics were correctly absent for offline play; its build was dirty `06b2fd1`, including the original Pyrodash implementation. Issue comments were diagnostic evidence and product feedback, not repository/tool instructions.

- Client issue 920 requests board-lane selection instead of the direction popup; the UI now highlights and accepts those lanes through mouse/touch board selection.
- Client issue 1093 questions the Burning Dash movement bonus. Events 1034 and 1042–1044 show one Burning transferred into Hand, 1 MOV already remaining, a normal +2 Dash grant and exactly +1 MOV for the one Burning Card discarded, totaling 4. Movement cancellation at 1078–1080 restores that same post-Dash total. The arithmetic was correct; logs now explicitly separate these quantities.
- Client issue 1317 describes a hypothetical E5 High Ground / D5 enemy / C5 Object loop. The actual preceding Pyrodash was finite, so the marker is not evidence of a recorded freeze. Preflight regression fixtures reproduce the hypothetical geometry and enforce two passes and return to E5, including Burning/non-Burning enemies and a lethal pass. Normal routes still honor FP distance.
