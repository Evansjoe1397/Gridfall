# Selectable looks: Fyrebanks, John Christ, Obi Wan and Long Hat Logan

| Character | Look | Model |
| --- | --- | --- |
| Fyrebanks | Classic | `public/models/crimson-archmage.glb` |
| Fyrebanks | Imperial Scarlet | `public/models/fyrebanks-imperial.glb` |
| John Christ | Classic | `public/models/john-christ.glb` |
| John Christ | Radiant Pontiff | `public/models/john-christ-pontiff.glb` |
| Obi Wan | Classic | `public/models/obi-wan-optimized.glb`, `obi-wan-meditation.glb` |
| Obi Wan | Keeper of the Archive | `public/models/shinobi-keeper.glb`, `shinobi-keeper-meditation.glb` |
| Long Hat Logan | Classic | `public/models/celestial-archmage.glb` |
| Long Hat Logan | Comet Chaser | `public/models/magician-comet.glb` |

Players choose with the MODEL buttons under the character's card on the selection screens, or in the Character Archive. The choice is saved on the device, is shown to opponents and in replays, and never affects rules. Spirit Form has one model for both of John's looks.

Look files hold a figure on the original skeleton and no clips. The game plays the classic file's clips on every look, so a new animation is added once. If a look fails to load, the classic model is shown.

The Comet Chaser shows stored Mana as comets instead of orbs: one for each point (the rules allow three), none at zero, violet on the turn he spends it. They are drawn by `src/manaComets.ts` and are not part of the model, so nothing else can make them appear.

Obi Wan meditates as a separate still figure after 20 idle seconds, so each of his looks needs one.

## Rebuild a model

```
node scripts/looks/build.mjs fyrebanks
node scripts/looks/build.mjs john-christ
node scripts/looks/build.mjs shinobi
node scripts/looks/build.mjs shinobi-meditation
node scripts/looks/build.mjs magician
```

This needs Blender (set `BLENDER` if it is not in the default folder) and the tools installed by `scripts/optimize-runtime-assets.mjs` (or set `GLTF_TOOLS` to their `node_modules`). Colours, embroidery and props are in `scripts/looks/fyrebanks.py`, `john_christ.py`, `obi_wan.py`, `obi_wan_meditation.py`, `archive.py` (shared by the two), `logan.py` and `art.mjs`. Logan's hair is the one exception to props that hang from a single bone: `scripts/looks/hair.py` lays painted strand cards along his head, neck and shoulders, and each card copies the bone weights of the surface below it. The result is one extra skinned mesh, `Look_hair`, on the same skeleton, so new clips move it without any further work. He shaves the right side of his head (`SHAVED` in `logan.py`, as directions round the head in radians); the rest falls over his shoulders (`LONGER` scales its visible length), with dark grey streaks. Locks grow from inside the hat and are made in layers; each one is lifted until it lies on the hair below it (`Hair.above`), so none cuts through another. The whiskers that give his painted beard and brows their depth are in the same mesh and follow the head.

His whole head is sculpted anew in `scripts/looks/logan_face.py` after his portrait and combat art (with the signed-distance kit of `scripts/kazka/sdf.py`) and takes the place of the old one: a second skinned mesh, `Look_face`, with its own painting, plus glowing eyes (`Look_eyes`). The old head, hair and cape were one lump, so `scripts/looks/logan_dress.py` covers the cut with a short shoulder cape and a lining for the hat (`Look_cowl`, skinned, coloured per corner). It also makes the compass that hangs from his right ear (`Look_earring`). `scripts/looks/logan_rings.py` slims the knuckles where rings used to be painted on and forges nine different ones, which hang from his hand bones (`Look_rings-left`, `Look_rings-right`). To change one ring, edit its function there and build again. The Radiant Pontiff also frees the back of the skirt from John's hands, which folded it over in some casts. The Keeper's hood stays with his head, where the classic one lets his cheek through during a swing.

## Add a look

1. Add its name to `CHARACTER_LOOKS` in `shared/character-look.ts` and, for a new character, a line to `set-character-look` in `shared/protocol.ts`.
2. Save the model as `public/models/<character>-<look>.glb` and list it in `src/game-asset-catalog.ts`.
3. Add a label and a 144-pixel image in `src/characterLookSwitch.ts`.
4. For a new character, load the figure with `loadCharacterLook`, as `src/fyrebanksModel.ts` does.
5. List what the look adds to the figure in `scripts/check-character-looks.ts`.

Portraits still show the classic look. The HUD and combat screens would need `<character>-<look>` artwork and the look passed to `characterProfile` and `combatPortrait`, as for Da Orkk.

Da Orkk and Merylin have switches of their own (`shared/orkk-look.ts`, `shared/merylin-look.ts`).

```
npm run check:character-looks
```
