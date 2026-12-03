# Sacrifice

Wreckna's Defend Card has Value 1:

> If you lose combat, make the enemy lose 1 HP and get Grave Chill to their Hand, then create a Tomb within your Attack Range.

After combat acknowledgement, an uncancelled Sacrifice on a lost combat makes the attacker lose 1 HP, then adds Grave Chill to their Hand through normal Status protection and replacement rules. HP loss is not Damage and does not generate Rage or Damage statistics. A defeated attacker receives no Status Card.

Wreckna then chooses an eligible empty Square within Attack Range for an ordinary Tomb. No eligible Square means no Tomb. A finished match skips the placement; in a continuing multiplayer match Wreckna can still place the Tomb after defeating the attacker. Ties and won combats do not trigger Sacrifice.

`npm run check:sacrifice` covers both combat modes, acknowledgement timing, HP loss, Grave Chill source/replacement, cancellation, ties, lethal and multiplayer resolution, and Tomb choice ownership/range/occupancy.
