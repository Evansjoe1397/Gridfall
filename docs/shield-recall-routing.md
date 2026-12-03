# Shield recall routes

Shield recall uses the shortest legal path from the Shield to Da Orkk. A diagonal step cannot squeeze between two Objects occupying both flanking Squares. This also applies to the final step into Da Orkk's Square. Enemy characters and passable enemy Replicas remain valid path crossings.

Among equally short paths, prefer the path crossing the most enemy bodies. Only then prefer fewer diagonal steps, fewer turns and less deviation from the direct line. Do not add distance merely to cross an enemy. Remaining ties are deterministic. Range checks use this legal route length, so an illegal diagonal shortcut cannot make a recall reachable.

Arm da Wiz's preview and authoritative flight use the same pathfinder, as do automatic recalls from Shield Bash, Mana Baryer and Arcane Shield. Existing damage, pulling, Rage, multiple-Shield selection and Object interactions remain. Arm da Wiz may enter and break Tombs; it cannot slip between two Tombs without entering either Square. Combat recalls retain their existing non-breaking Tomb behavior.

`check:shield-recall-routing` covers the crate/column gap in all four orientations and every Arm da Wiz level, minimum detours and range, enemy-first ties, no longer enemy detours, sealed corners, breakable Tomb gaps, multiple enemies, preview mutation/determinism/flight parity and the three automatic combat recalls. Existing Arm da Wiz, Shield placement/rest, bot, combat and undo checks provide integration coverage. Browser verification remains manual.
