# Tomb graveyards and collisions

## Collisions

A Tomb survives its first collision and breaks on the second, exactly like a Box. It makes no difference whether the Tomb is the moving Object or the one that is struck, or whether it is occupied. One impact costs one stage. When two Tombs meet, both lose a stage. A damaged Tomb still shelters Wreckna and keeps its Phylactery.

Infusing a damaged Tomb as a Phylactery restores it: it looks healthy again and takes two more collisions to destroy. This applies to every card that creates a Phylactery. Other infused Objects, such as Boxes, keep their damage.

This covers Force Throw, Magic Hand, Kyk, Slides, Smart Push, Lens and other pushes, Arcane Barrier, and Da Orkk's thrown Shield (ARKANE AROW).

Force Pull drags a Tomb straight at the caster. An Object on the next Square is hit, both take a stage and the Tomb stays where it is. Other targets are still routed around obstacles.

These still destroy a Tomb at once: Attack Cards and combat Damage ([tomb-damage.md](tomb-damage.md)), the Shield recalled by Arm da Wiz (its card says so), level 3 Kyk for the Object it pushes, sacrifices, and replacing a Tomb.

A damaged Tomb has `hp` 1 of `maxHp` 2. The rules live in `collideWithBreakableObject` in `shared/game.ts`. Its `boxDamaged` event delays the change of model until the impact is shown.

## Entering a Tomb

| Active Phylacteries | Cost |
| --- | --- |
| 0 | 2 MOV |
| 1 | 1 MOV |
| 2 | free, even with no MOV left |

Only Wreckna's own Phylacteries count, on any Object and at any distance. Moving between adjacent Tombs stays free. The price covers one direct step: a Tomb that can only be reached by a detour, such as one up a Trench wall, still costs 2 MOV. The rule lives in `wrecknaTombMoveCost` in `shared/game.ts`, which the board highlights also use. `npm run check:tomb-entry` covers it.

## Damaged models

There are three: a shoulder of the coffin is smashed off, the lid has snapped and something inside is holding on, or one flank is stove in and the coffin leans. The number in the Tomb's id picks one, so all players see the same model. Each is recognizable from the front, the back and both sides, and its light gutters.

## Fence

Tombs that touch orthogonally, at least two of them, share one fence. Owners do not matter and diagonal contact does not count. The fence is only visual: it blocks neither movement nor clicks. It has one gate, posts where panels meet, and follows the height of each Square. It rises when a new coffin lands and sinks when a Tomb moves away or breaks.

## Decorations

A group has as many decorations as Tombs, seven at most, and no kind repeats. There are ten kinds: skulls and bones, rats, bats, a web with a spider, ghostly arms that hug the coffin, a raven on a headstone, candles, a clawing hand, a dead tree with a lantern, and glowing mushrooms with wisps. The oldest Tomb of the group decides the order. A growing yard therefore keeps what it has.

The arms come in two pairs: one embraces the coffin round its shoulders, the other reaches out of the soil and clutches its back. They are bent, slanted and pale green on purpose. Smooth blue loops around a Tomb would look like the shackles of a Phylactery of Wisdom.

## Files

- `src/tomb-graveyard.ts`: groups, fence layout, decorations and their motion.
- `src/wreckna-tomb.ts`: coffin, damage variants and the impact effect.
- `scripts/wreckna/tomb.py`, `ruin.py`, `graveyard.py`: generate `public/models/wreckna-tomb.glb`. `preview-graveyard.py` renders a layout.
- `npm run check:tomb-graveyard`, `check:tomb-transit`, `check:wreckna-tomb-model`.
