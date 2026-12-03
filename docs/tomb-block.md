# Tomb Block

DEF 2. Printed effect:

> Can be used from within the Tomb. Before combat: cancel the Attack Card effect. After combat: create a Tomb on a random adjacent Square, if you used Tomb Block from outside of the Tomb.

Tomb Block can defend from an occupied Tomb without Necronomicon. Its existing Attack-effect cancellation remains. The game records whether Wreckna was inside a Tomb when the Defend Card's pre-combat effects resolved. After combat acknowledgement, only a use from outside creates an adjacent Tomb. Losing the occupied Tomb during combat does not change that recorded origin or grant a replacement Tomb.

When an occupied Tomb takes Damage, the first point breaks it and remaining Damage reduces Wreckna's Hit Points. See [Tomb Damage](tomb-damage.md).

Existing adjacent-Square eligibility, random selection and replacement priorities are preserved: prefer empty Squares, then non-Tomb Objects without Phylacteries, retaining existing last-resort behavior. The effect resolves once.

`check:tomb-block` covers the exact description/DEF, both combat modes, innate inside-Tomb eligibility, Attack cancellation, acknowledgement timing, outside-only creation on ties/losses, destroyed occupied Tombs and the existing replacement priorities. Tomb transit, Necronomicon, Object combat, combat ordering and undo checks provide integration coverage. Browser verification remains manual.
