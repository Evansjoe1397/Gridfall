# Selectable looks: Fyrebanks, John Christ, Obi Wan and Long Hat Logan

| Character | Look | Model |
| --- | --- | --- |
| Fyrebanks | Classic | `public/models/crimson-archmage.glb` |
| Fyrebanks | Imperial Scarlet | `public/models/fyrebanks-imperial.glb` |
| John Christ | Classic | `public/models/john-christ.glb` |
| John Christ | Radiant Pontiff | `public/models/john-christ-pontiff.glb` |
| John Christ | The Pope | `public/models/john-christ-pope.glb` (own rig and clips) |
| Obi Wan | Classic | `public/models/obi-wan-optimized.glb`, `obi-wan-meditation.glb` |
| Obi Wan | Keeper of the Archive | `public/models/shinobi-keeper.glb`, `shinobi-keeper-meditation.glb` |
| Obi Wan | Fremen | `public/models/shinobi-fremen.glb` (own rig and clips) |
| Long Hat Logan | Classic | `public/models/celestial-archmage.glb` |
| Long Hat Logan | Comet Chaser | `public/models/long-hat-logan-comet.glb` (own rig and clips) |

Players choose with the MODEL buttons under the character's card on the selection screens, or in the Character Archive. The choice is saved on the device, is shown to opponents and in replays, and never affects rules. Spirit Form has one model for all of John's looks, `public/models/john-christ-justice.glb`.

Except for the Comet Chaser, The Pope and Fremen, look files hold a figure on the original skeleton and no clips. The game plays the classic file's clips on every look, so a new animation is added once. If a look fails to load, the classic model is shown.

The Comet Chaser shows stored Mana as comets instead of orbs: one for each point (the rules allow three), none at zero, violet on the turn he spends it. They are drawn by `src/manaComets.ts` and are not part of the model, so nothing else can make them appear.

Obi Wan meditates as a separate still figure after 20 idle seconds, so each of his looks needs one. Fremen does without: he settles his hood or practises an old form instead.

## Rebuild a model

```
node scripts/looks/build.mjs fyrebanks
node scripts/looks/build.mjs john-christ
node scripts/looks/build.mjs shinobi
node scripts/looks/build.mjs shinobi-meditation
node scripts/looks/build.mjs magician            # the earlier Comet Chaser, see below
```

This needs Blender (set `BLENDER` if it is not in the default folder) and the tools installed by `scripts/optimize-runtime-assets.mjs` (or set `GLTF_TOOLS` to their `node_modules`). Colours, embroidery and props are in `scripts/looks/fyrebanks.py`, `john_christ.py`, `obi_wan.py`, `obi_wan_meditation.py`, `archive.py` (shared by the two), `logan.py` and `art.mjs`. The rest of this section describes the earlier Comet Chaser, `public/models/magician-comet.glb`, which the game no longer loads. Logan's hair is the one exception to props that hang from a single bone: `scripts/looks/hair.py` lays painted strand cards along his head, neck and shoulders, and each card copies the bone weights of the surface below it. The result is one extra skinned mesh, `Look_hair`, on the same skeleton, so new clips move it without any further work. He shaves the right side of his head (`SHAVED` in `logan.py`, as directions round the head in radians); the rest falls over his shoulders (`LONGER` scales its visible length), with dark grey streaks. Locks grow from inside the hat and are made in layers; each one is lifted until it lies on the hair below it (`Hair.above`), so none cuts through another. The whiskers that give his painted beard and brows their depth are in the same mesh and follow the head.

His whole head is sculpted anew in `scripts/looks/logan_face.py` after his portrait and combat art (with the signed-distance kit of `scripts/kazka/sdf.py`) and takes the place of the old one: a second skinned mesh, `Look_face`, with its own painting, plus glowing eyes (`Look_eyes`). The old head, hair and cape were one lump, so `scripts/looks/logan_dress.py` covers the cut with a short shoulder cape and a lining for the hat (`Look_cowl`, skinned, coloured per corner). It also makes the compass that hangs from his right ear (`Look_earring`). `scripts/looks/logan_rings.py` slims the knuckles where rings used to be painted on and forges nine different ones, which hang from his hand bones (`Look_rings-left`, `Look_rings-right`). To change one ring, edit its function there and build again. The Radiant Pontiff also frees the back of the skirt from John's hands, which folded it over in some casts. The Keeper's hood stays with his head, where the classic one lets his cheek through during a swing.

## The Comet Chaser

He is a separate figure with 122 bones and 23 clips, one for each of Logan's 15 cards. `scripts/logan` sculpts, paints, rigs and animates him; `src/loganAnimation.ts` plays him. The board drives him as it drives the classic model, so rules, timing of Damage and replays are unaffected. Clips of the classic file do not reach him.

```
blender -b --factory-startup -P scripts/logan/build.py -- RAW.glb
node scripts/logan/pack.mjs RAW.glb public/models/long-hat-logan-comet.glb --game
npm run check:logan-comet
```

- `--game` thins out cloth, hands and jewellery (241,000 to 188,000 triangles). His face, eyes and hair keep everything. Leave it out for a draft.
- To change a clip, edit its function in `scripts/logan/act.py`. If the moment a spell leaves his hand changes, copy the new second to `LOGAN_CASTS` in `src/loganAnimation.ts`.
- To add a clip for a card, write it in `act.py`, then list it in `LOGAN_CASTS` (a projectile) or `LOGAN_GESTURES` (anything else, started with `playLoganGesture` in `src/main.ts`).
- If the file cannot be loaded, the classic model is shown.

To bring the earlier Comet Chaser back, name `magician-comet` again in both lists of `src/game-asset-catalog.ts` and let `attachLongHatLoganModelImpl` load it as a look on the classic skeleton (commit `7aea025`).

## The Pope and Fremen

Both are separate figures with a clip for each of their 15 cards. `scripts/troupe` sculpts, paints, rigs and animates them with the kit in `scripts/logan`; `src/popeAnimation.ts` and `src/fremenAnimation.ts` hold their cues. The board keeps its usual state for John Christ and Obi Wan, so rules, the moment of Damage and replays are unaffected. Clips of the classic files do not reach them.

```
blender -b --factory-startup -P scripts/troupe/build.py -- john RAW.glb
blender -b --factory-startup -P scripts/troupe/build.py -- obi RAW.glb
node scripts/logan/pack.mjs RAW.glb public/models/john-christ-pope.glb --game
node scripts/logan/pack.mjs RAW.glb public/models/shinobi-fremen.glb --game
npm run check:pope-fremen
```

- Clips are in `scripts/troupe/john/act.py` and `scripts/troupe/obi/act.py`. If the moment of a blow or a cast changes, copy the new second to `POPE_ATTACKS`, `POPE_BLESSINGS`, `FREMEN_ATTACKS` or `FREMEN_POWERS`.
- Cards that need no target are in `POPE_GESTURES` and `FREMEN_GESTURES`, started with `playOwnRigGesture` in `src/main.ts`.
- The two ribbons of the mitre have five bones each. `scripts/troupe/john/ribbons.py` lets them fall over the collar and the hood while a clip is baked, so a new clip needs nothing extra. The check fails if the collar ever covers them.
- The Pope turns into the shared Spirit Form model, described below. Struck down in his own shape, he dies in it; the other looks always leave as a spirit.
- Fremen's blade is drawn by the game on his `Saber` bone. It is lit by Light the Saber, Hello There and High Ground, in Dance Through, and for as long as he has the Lightsaber status. He then stands, walks and runs with it (`Idle_Saber`, `Walk_Saber`, `Running_Saber`).
- Dance Through is in `scripts/troupe/obi/dance.py`: a low dance with his left fist on his hip. The blow ends in the crouch in which the steps begin, at `dance` in `FREMEN_ATTACKS`; the board goes straight on from there, and `FREMEN_DANCE_FADE` sets how long he takes to sink and to rise. `Dance_Step` holds two squares (two cuts, then one low turn) and repeats for the third. His feet are planted for exactly 1.92 m per step of 25/24 s, so keep that pace if the clip changes.
- If a file cannot be loaded, the classic model is shown.

## Spell effects of their own

Long Hat Logan (the Comet Chaser slot), The Pope and Fremen each have 15 spell effects, one for every card. They live in `src/spellEffects`:

- `logan.ts`, `pope.ts` and `fremen.ts` hold the effects; `kit.ts` has the parts they are made of (sparks, ribbons, circles, domes, columns, stone, the big hand). An effect is a pure function of time, in the space of the caster: feet at the origin, the target along +z.
- `cues.ts` has the moments of each clip, in seconds. If a clip changes in `act.py`, copy its new moments here as well.
- `spellShow.ts` plays them on the board. A show follows the time of the clip on the mixer, so a held pose holds its light; if the clip is interrupted, the light plays on by itself and the blow still counts. Damage is shown at `beats` (or the first of `hits`) for Logan and The Pope, and at the `hit` of the clip for Fremen.
- In `src/main.ts`, `startSpellShow` starts an effect by the name of its clip. `spellRigOf` decides who has them: the other looks and the Spirit Form keep the shared effects. For these three the shared effects still run, because they keep time for the game, but in a scene that is never drawn (`sharedSpellScene`).
- To look at an effect without the game: `GL_HOME=folder-with-gl npx tsx scripts/spell-effects/sheet.mts OUT.png logan/magic-hand --at=.4,.8 --cols=2` (groups `logan`, `john`, `obi`).
- `npm run check:spell-effects` plays every effect with the real figures.

## Spirit Form

A ghostly Pope with arms held straight out, 28% taller than John. He floats, has no legs, and glides. His sources are in `scripts/troupe/spirit`, his game code in `src/spiritOfJustice.ts`.

```text
blender -b --factory-startup -P scripts/troupe/build.py -- spirit RAW.glb
node scripts/logan/pack.mjs RAW.glb public/models/john-christ-justice.glb --game
npm run check:spirit-of-justice
```

- Clips: `Idle`, `Glide` (one square), `Rush` (two or more), `Hit`, `Dead`, `Zeal` and five swings. In every one of them his arms stay within 24 degrees of straight; `MOST` in `act.py` enforces it.
- Swings by card: Enforce `Scythe`, Cleanse `Backhand`, Repent `Hammer`, Judgement `Judgement`. Other cards share `Two_Strokes` and the first three. If a blow lands at another second, change `SPIRIT_ATTACKS` too.
- His eyes burn whenever the board announces something good for him: healing, a positive stat change, a Blessing or a Dispel. All of these pass through `blessSpirit` in `src/main.ts`. When he is busy, only the eyes burn; otherwise he plays `Zeal`.
- He has a slight golden tint and a barely visible golden glow: `haunt` in `src/spiritOfJustice.ts` tints his white vestments and lights his outline, and `aura`, `halo` and `pool` are the light around him. The model itself is white, so another colour needs no new file.
- He is see-through only to what stands behind him: `SpiritRig.dress` draws his depth first and his colour second. He is 6.5% transparent (`SPIRIT_BODY`); only the last tatters of his hem fade out, by the model's vertex colours.
- To see him without a browser, run `drafts/spirit-of-justice/sheet.mts`.
- The earlier Spirit Form is still in `public/models/john-christ-spirit.glb`. It is shown if the new file cannot be loaded, and only then downloaded. To bring it back, set `SPIRIT_OF_JUSTICE` to false; to load it before the match as well, put `john-christ-spirit` in place of `john-christ-justice` in John's list in `src/game-asset-catalog.ts`.

## Add a look

1. Add its name to `CHARACTER_LOOKS` in `shared/character-look.ts` and, for a new character, a line to `set-character-look` in `shared/protocol.ts`.
2. Save the model as `public/models/<character>-<look>.glb` and list it in `src/game-asset-catalog.ts`.
3. Add a label and a 144-pixel image in `src/characterLookSwitch.ts`.
4. For a new character, load the figure with `loadCharacterLook`, as `src/fyrebanksModel.ts` does.
5. List what the look adds to the figure in `scripts/check-character-looks.ts`.

Portraits in the HUD and in combat still show the classic look. The HUD and combat screens would need `<character>-<look>` artwork and the look passed to `characterProfile` and `combatPortrait`, as for Da Orkk.

Da Orkk and Merylin have switches of their own (`shared/orkk-look.ts`, `shared/merylin-look.ts`).

```
npm run check:character-looks
npm run check:logan-comet
npm run check:pope-fremen
```
