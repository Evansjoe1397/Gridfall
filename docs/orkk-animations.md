# Adding an animation to Da Orkk

All of Da Orkk's looks (Classic, Professor, Stargazer, Runebinder) share one skeleton. The game takes every clip from the Classic file, `public/models/da-orkh-optimized-skill03.glb`, and plays it on whichever look is shown. A new animation is therefore added once. The other look files contain no clips.

## 1. Make the animation

Animate or retarget it on Da Orkk's own rig in Blender (`public/models/da-orkh.glb` is the editable source), then export a `.glb` that includes the mesh and the armature. Do not rename bones or edit their rest pose.

## 2. Add it

Check the file first. This changes nothing:

```
npm run orkk:add-animation -- path/to/file.glb --dry-run
```

Then add and register it:

```
npm run orkk:add-animation -- path/to/file.glb --as Taunt
```

`--as` is the name the code uses. The command adds the clip to the Classic file, saves the previous file in `output/orkk-animations/`, and writes a row in `src/orkkAnimations.ts`.

| Option | Purpose |
| --- | --- |
| `--list` | List the clips in the file |
| `--clip NAME` | Choose one if the file has several |
| `--name NAME` | Rename the clip inside Da Orkk's file |
| `--loop` | Repeat it. Without this it plays once and he returns to idle |
| `--speed 1.2` | Change the playback speed |
| `--in-place` | Remove forward travel, for moves where the board moves him |
| `--replace` | Overwrite an existing clip of the same name |

A clip for a different skeleton is refused with the bones that differ. Different export units are converted.

To improve an animation the game already uses, replace its clip and leave the table alone:

```
npm run orkk:add-animation -- path/to/file.glb --name DaOrkh_Skill_01 --replace
```

## 3. Look at it

In the development game (`npm run dev`), open Character Archive, choose Da Orkk and press the animation's button under his looks. Switch looks and try again: hats, halos, books and wands differ in size, so check that nothing passes through him. These buttons do not appear in the production build.

## 4. Use it in a match

This is the one step that needs code, because only the game's rules know when the animation should happen.

- One-off moves: `playOrkkOneShot(playerId, 'Taunt')` in `src/main.ts`.
- Perks and thrown objects that opponents and replays must also see: return the name from `orkkVisualIntentForAction`. The event that triggers it is created by `orkkActionEventForCommand` in `shared/game.ts`.
- Movement and idles: choose them in `updateOrkkAnimation`.
- Attacks: damage waits for a hit frame. See `playOrkkCharacterAttack` and `ORKK_CHARACTER_ATTACK_IMPACT_FRAME`.

## 5. Check

```
npm run check:orkk-animations
npm run check:orkk-looks
npm run typecheck
```

This applies to Da Orkk only. Merylin's Starweaver look has a skeleton and clips of its own.
