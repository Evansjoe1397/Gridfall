# Immortality

DEF 2. Printed effect:

> Prevent all combat and effect Damage if you have an active Phylactery, but you have to sacrifice it. Otherwise, if you lose this combat - create a Phylactery within Range.

The Card's additional comment explains that **Otherwise requires both conditions**: Wreckna owned no Phylactery before combat started, and Wreckna lost that combat. Owned Phylactery IDs are captured when the Attack is declared, including Replica Attacks. Losing an existing Phylactery during combat never qualifies for the no-prior-Phylactery branch. Another player's Phylactery does not count.

With a protecting Phylactery, Immortality prevents combat and effect Damage throughout the combat, including before-combat effects and incidental Pyro discharge Damage. After acknowledgement, Wreckna must choose a protecting Phylactery to sacrifice. Only the chosen Object is destroyed. There is no teleport or movement payment. Receiving prevention makes sacrifice mandatory even if an Attack subsequently cancels Defend after-combat effects. If a protecting Object has already been destroyed by an effect, it cannot be selected again.

With no prior owned Phylactery, Immortality gives its normal DEF 2 without Damage immunity. If Wreckna survives and loses by the final combat values, the uncancelled after-combat effect creates a Phylactery: select an eligible uninfused Object within Wreckna's current Attack Range and line of sight, then select Might, Wisdom or Ritual through the existing creation flow. There is no HP, Action or MOV cost. Both choices belong to the defending Wreckna even though it remains the attacker's turn. No creation occurs on a win/tie, after defeat, when cancelled, or without an eligible Object. Required choices cannot be cancelled.

The existing Object-targeting and Phylactery-type controls handle creation; the on-screen prompt identifies Immortality. HINTS > Hotkeys documents the controls. Legacy Test Phylactery still charges its existing 1 HP and retains normal cancellation.

`check:immortality` covers both combat modes, acknowledgement timing, no-teleport sacrifice, ownership/stale/cancel guards, initial-state conditions, mid-combat object removal/creation, enemy ownership, ties/final-value losses/death/no targets, range/LOS/type checks, free infusion, cancellation order and before-combat Card/discharge prevention. Existing combat, Phylactery replacement, undo and bot checks provide integration coverage. Browser verification remains manual.
