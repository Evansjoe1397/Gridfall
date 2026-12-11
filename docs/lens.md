# Lens

**Each Fyrebanks can have up to two Lenses on the board.** Summon Lens and Pocket Lens count toward the same limit for their owner. A successful third summon replaces that player's oldest Lens. An invalid placement leaves all Lenses in place.

Each Lens is a destructible Object with 1 HP, Box-like targeting and push/pull behavior. Its procedural model is convex glass in a gold standing frame, with a thin stripe in the owner's color around its base, a Box-sized footprint and golden/glass destruction pieces. The shared creation hook `summonLens(state, playerId, position)` accepts vacant in-bounds Squares and the Square of the Lens being replaced.

## Summon Lens Perk

The Card is in Fyrebanks' Hotseat Hand and Perk archive. Levels are cumulative:

1. Choose a highlighted adjacent Square and summon Lens there. If you already have two Lenses, a valid choice replaces your oldest Lens.
2. Optionally push the new Lens 1 Square. Use the Force Throw direction rule: the direction may be perpendicular or away from Fyrebanks, and cannot point toward him. On collision, deal 1 Perk Damage and try to push the enemy or movable Object 1 Square in the same direction; Lens takes the vacated Square and survives. Fixed Objects remain in place. A Column, another occupied Square or board edge prevents displacement and Lens stays before the occupied Square. A blocked enemy also receives the ordinary extra 1 collision Damage from hitting its blocker (2 total including the Lens impact). This does not push a chain of Objects. **Keep Lens here** skips this step. Moving from High Ground onto a Slide grants the normal free continuation in the incoming direction, continuing across flooded Pipe water; entering a Slide from low ground grants no extra movement. Displaced targets use the existing forced-movement, Slide and terrain rules.
3. After placement and optional push, arm a single Burning bonus on the next magnified Attack through Lens. A dedicated flame/Lens status icon explains it. The bonus persists across turns and ordinary Attacks, does not stack, and is consumed when a magnified combat is committed. Cancelled target selections preserve it. It is a Perk effect independent of the Attack Card's effects and their cancellation. Burning is applied only after both Cards' post-combat effects and choices finish, including Fire Shield retaliation, Pyrodash movement, and Split placement. It cannot retroactively enable effects in that combat. Normal out-of-combat forced-status protections/copy limits still apply; no Burning is given to a defeated target.

Esc cancels the entire Perk during placement or optional push, restoring the previous board, Card/Spell Echo state, Action and bonus. Normal Perk undo remains available after completion unless information or combat has committed it. Choosing **Keep Lens here** completes the Perk, including Level 3.

Select an Attack Card and hover an enemy or an attackable Object to see the Lens route. An enemy character or replica is attacked through one Lens if possible, then through two Lenses if needed, with a direct Attack as the fallback. An Object is attacked directly if possible. When both Lenses offer a one-Lens route, the preview and Attack prefer an exit along a row, column or exact diagonal. Both Lenses must belong to the attacker. The first Lens must be within the Card's Range and clear line of sight along a row, column or exact diagonal. Dragon Claws is direct melee only. A second Lens can relay the Attack if it is on a straight line within Range 2 and clear line of sight of the first. Each Lens turns to face the next point when the Attack is committed. Its direction persists after combat and movement and is restored by undo. Clicking a Lens itself opens the standard Object Attack confirmation.

Magnification highlights living enemy bodies, including replicas, and attackable Objects within Range 2 and clear line of sight from the Lens. An Object such as a Box or Tomb uses the usual Object Attack confirmation and resolution, with FP calculated along the Lens route. The Attack spends the Card and Attack Action once and leaves the relaying Lenses intact. The Level 3 Burning bonus stays armed until a magnified Attack against an enemy character or replica. Before commitment, Esc or Cancel Lens restores the preceding selection and the entire game state, including movement/Perk undo history.

FP uses the declaration's effective maximum Attack Range. For two Lenses, measure the incoming distance to the first Lens and the target distance from the second.

| Target distance from Lens | Combat FP |
| --- | --- |
| 1 Square | Normal FP against the Lens, plus 1; capped at 3 |
| 2 Squares, adjacent Lens, maximum Attack Range **exactly 3** | 2 |
| 2 Squares, every other case (including maximum Range 2 or 4+) | 1 |

Blocked Focus Lens grants 0 FP. FP remains local to this combat and only powers the Card's defined effects.

Magnified Pyrodash first heads toward the Lens. Crossing it resets the remaining distance to captured combat FP + X, where X is all Burning Cards spent once after combat without Damage, and redirects toward the selected enemy. Burning follows its existing Remove-on-discard rule. Every Lens crossing is free, including unrelated Lenses and repeated crossings; each selected Lens resets and redirects once in route order, without another payment. If the outgoing target is off-axis, choose one of the two highlighted outgoing lanes from the Lens before movement starts; the complete movement then runs automatically. Existing higher-ground/Object/edge reflections, free enemy Squares, Burning/Damage, cancellation and loop safety remain in effect. Patch of Flames grants no Burning during Pyrodash movement.

`npm run check:lens` covers the per-player limit, movement/destruction, both combat modes, cancellation/undo, FP across maximum Ranges 1–5, LOS on both legs, replica targets, Pyrodash reset/turn/lane choices, production board targeting and model disposal.

`npm run check:lens-perk` covers all levels, oldest Lens replacement and restoration, optional push, legal directions/collision, High Ground Slide entry, Action/Spell Echo undo, independent late Burning in both combat modes, deferred defense/movement completion, and the production status composer/board click handler.
