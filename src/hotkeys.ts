// HINTS > Hotkeys is rendered from this catalog. Update it whenever an input
// binding is added, changed, or removed (including mouse/touch shortcuts).
type Shortcut = { keys: readonly string[]; action: string; detail?: string };
type ShortcutSection = { title: string; shortcuts: readonly Shortcut[] };

export const HOTKEY_LOADING_RESTRICTION = 'Game keyboard, mouse and touch controls are unavailable while resources are preparing or the match is waiting for other Players to finish loading.';
export const HOTKEY_BOT_RESTRICTION = 'In a Hotseat match against Tactical Bots, keyboard, mouse and touch actions control Player 1 only. Each bot chooses its own turns, defense, Combat Cards and required choices. Your Hand stays visible between turns. Retry bot restarts a failed planner decision.';

export const HOTKEY_SECTIONS: readonly ShortcutSection[] = [
  {
    title: 'Turn actions and Cards',
    shortcuts: [
      { keys: ['Click / tap'], action: 'Place Necronomicon\'s optional additional Tomb.', detail: 'After Level 2 or 3 teleports Wreckna into the infused Tomb, select an empty highlighted adjacent Square. Skip Tomb declines only the extra Tomb; teleport and infusion remain.' },
      { keys: ['Click / tap'], action: 'Choose Da Orkk’s Krash Landin target.', detail: 'After using Krash Landin (Perk Mode only), select a highlighted visible enemy or Spectre Replica in a straight horizontal, vertical or diagonal line, their Square, or any highlighted Square of the flight path. The Perk is refused, and not spent, without a reachable target. Characters and Objects other than Wooden Boxes block Krash Landin; terrain and Boxes do not, but the landing Square must be empty. Escape cancels before selection. While Stunned, Defend Cards are disabled and only Take the Hit is available.' },
      { keys: ['Combat Stack / Immortality choices'], action: 'Choose whether to sacrifice a Phylactery when you defend with Immortality.', detail: 'Once both Cards are revealed, click a Phylactery to sacrifice it for Damage prevention, select a Combat Card, or choose None. If you lose without sacrificing, click a visible eligible Object within Range 3 after the combat result, then select its Phylactery type. Creation costs no HP.' },
      { keys: ['Click / tap a Hand Card'], action: 'Pay for Phylactery of Wisdom.', detail: 'After using an active Phylactery of Wisdom on defense and drawing 1 Card, select a Status Card to Remove it or another eligible Card to discard it. The payment grants +1 DEF if you play a Defend Card in that combat.' },
      { keys: ['Double-click Grave Chill'], action: 'Remove Grave Chill by losing 1 unspent MOV.', detail: 'Your active turn only, during the active phase. Requires at least 1 remaining MOV; costs no Action and does not reduce maximum MOV. Greyed out without enough MOV. When taking another Grave Chill, the previous copy is Discarded automatically.' },
      { keys: ['Space'], action: 'End your turn.', detail: 'Starts landing immediately during Fyrestarter or Fyrebanks’ player-controlled Burning Dash. Otherwise opens the finishing-move reminder when applicable. Unavailable during the landing and the combat reveal.' },
      { keys: ['F'], action: 'Free Move + Draw Card.', detail: 'Available when the Free Move button is enabled.' },
      { keys: ['G'], action: 'Guard.', detail: 'Draw a Card, discard a Card, then end your turn.' },
      { keys: ['R'], action: 'Dash.', detail: 'Discard a non-Blessing Card and move again to finish your turn. Unavailable during and after Fyrestarter Dash for the rest of the turn. Fyrebanks prevents Burning Damage up to his current Pyro Charges (maximum 2 total per Dash or turn-end resolution), without spending Charges; a blocked Trait disables resistance. With Burning, Fyrebanks applies Charge resistance to the total Dash Damage, Removes the Burning Cards, gains +1 MOV per Card, and chooses his route only with an active Trait and at least 1 previously accumulated Pyro Charge. This does not spend a Charge. With no Charges, or for other characters, ordinary Burning Dash movement is random. Fyrestarter offers a separate optional, player-controlled Dash at any Pyro Charge count through its Dash / Skip Dash buttons; another Action ends that Dash without ending the turn.' },
      { keys: ['C'], action: 'Cancel the latest movement segment.', detail: 'Available when the Cancel movement button is shown and enabled. The button is hidden while selecting or resolving a Perk. Movement before a Perk becomes cancellable after undoing that Perk.' },
      { keys: ['Ctrl', 'Z'], action: 'Undo the latest movement segment or Perk.', detail: 'During your turn, in online and local games, while not typing. Undo movement first, then the latest Perk, then earlier movement. Another Perk replaces the previous Perk checkpoint. Attacking, Guard, Dash, ending the turn, other actions, opponent choices, Card draws/reveals, and random results commit earlier history.' },
      { keys: ['Alt', '1–9'], action: 'Activate a Hand Card by its position from left to right.', detail: 'Performs the same action as clicking that Card, including selecting it for a discard. Number row and numpad both work; disabled Cards cannot be activated. In online games, Hand Cards are disabled while waiting for another Player; your own defense and required discard choices remain available during an opponent’s turn.' },
      { keys: ['1–3'], action: 'Activate your Spell Echo slot 1, 2, or 3.', detail: 'Number row and numpad both work; the slot must be enabled during your active turn, with no pending drawn-Perk choices. With a leveled Perk selected from Hand, insert it at Level 1. Targeting an occupied Level 2 or 3 discards that Perk and shifts the lower Perks up one level.' },
    ],
  },
  {
    title: 'Interface and choices',
    shortcuts: [
      { keys: ['I'], action: 'Show or hide contextual turn tips.', detail: 'Enabled by default; the preference is saved on this device. I works in a match with no modifiers while not typing and with Statistics closed. Tips show remaining Actions, Perk uses (including extra uses), and F when Free Move + Draw Card is enabled, during your active turn. Current action instructions replace these tips in the same row and remain visible even with Tips off. Hover, tap or focus underlined Actions, Spell Echo and Directly for short explanations.' },
      { keys: ['Ctrl', 'D'], action: 'Show or hide the developer diagnostics panel.', detail: 'Available in the lobby and matches while not typing, with no other modifier keys. Shows FPS, frame timing, board-renderer statistics, and game / connection state; includes debug dump export and issue markers. Recording continues with the panel closed. Overrides the browser bookmark shortcut.' },
      { keys: ['Ctrl', 'Shift', 'D'], action: 'Download the current debug dump.', detail: 'Available in the lobby and matches while not typing, without Alt or Meta. Works while client recording is paused. Includes available server history in online games. Overrides the browser bookmark-all-tabs shortcut.' },
      { keys: ['Ctrl', 'Shift', 'R'], action: 'Pause or resume client debug recording.', detail: 'Available in the lobby and matches while not typing, without Alt or Meta. Preserves recorded history and marks the recording gap. Shared multiplayer server history continues. Overrides the browser hard-reload shortcut.' },
      { keys: ['Tab'], action: 'Show or hide the combat summary.', detail: 'Toggles the current summary during combat, or reopens the last summary after combat.' },
      { keys: ['H'], action: 'Show or hide Character HP bars on the board.' },
      { keys: ['J'], action: 'Enable or disable Perk-use labels.' },
      { keys: ['T'], action: 'Toggle movement path previews and MOV-cost labels.', detail: 'Disabled by default. Available in the game with no modifier keys, while not typing in a text field. Includes automatic Slides and collision outcomes. Arm da Wiz’s Shield path preview remains enabled independently.' },
      { keys: ['Hold Alt'], action: 'Temporarily show movement path previews and MOV-cost labels.', detail: 'Either Alt key works while held in the game, outside text fields and Statistics. Releasing Alt restores the T toggle setting. Arm da Wiz’s Shield preview does not require Alt.' },
      { keys: ['K'], action: 'Toggle Compact Hand.' },
      { keys: ['Esc'], action: 'Close the current popup or cancel an available choice.', detail: 'Closes Statistics, HINTS, the Discard Deck, the end-turn reminder, Quick Attack, or Object Attack confirmation. On the Mortal Kombat ladder, goes back unless the next duel is loading. Gameplay shortcuts are suspended while Statistics or the ladder is open. Cancels Wooden Box relocation, Card targeting, Phylactery replacement, or Dash; ends Dance Through between completed tile animations; declines Feed Spirit or Anguish status removal. Gameplay choices cannot be cancelled during the combat reveal.' },
      { keys: ['←', '→'], action: 'Cycle Spectre’s Perk origin.', detail: 'While choosing an origin, cycle between eligible Replicas and Spectre where allowed.' },
      { keys: ['Enter'], action: 'Confirm Spectre’s selected Perk origin.' },
      { keys: ['Ctrl', 'C'], action: 'Copy the selected Room ID.', detail: 'In the online lobby, click the Room ID to select it first.' },
    ],
  },
  {
    title: 'Camera',
    shortcuts: [
      { keys: ['W / S'], action: 'Move the camera forward or backward.', detail: 'Hold the key to move continuously.' },
      { keys: ['A / D'], action: 'Move the camera left or right.', detail: 'Hold the key to move continuously.' },
      { keys: ['Q / E'], action: 'Rotate the camera around the board.', detail: 'Hold the key to rotate continuously.' },
      { keys: ['Home'], action: 'Reset the camera angle and zoom to fit the arena.' },
      { keys: ['Left or right mouse drag'], action: 'Rotate and tilt the board camera.', detail: 'Motion is smoothed per frame and settles briefly after release.' },
      { keys: ['Middle mouse drag'], action: 'Pan the board camera.', detail: 'Motion is smoothed per frame.' },
      { keys: ['Mouse wheel'], action: 'Zoom the camera in or out.', detail: 'Smooth zoom supports mouse wheels and trackpad pinch gestures; distance limits are unchanged.' },
      { keys: ['One-finger drag'], action: 'Rotate and tilt the board camera on a touch screen.' },
      { keys: ['Two-finger drag / pinch'], action: 'Pan / zoom the board camera on a touch screen.' },
    ],
  },
  {
    title: 'Replays',
    shortcuts: [
      { keys: ['Esc'], action: 'Exit Match Replay or close Saved Replays.', detail: 'Works while either replay window is open, including while the replay battlefield is loading.' },
    ],
  },
  {
    title: 'Visual settings',
    shortcuts: [
      { keys: ['Shift', 'V'], action: 'Toggle visual polish.', detail: 'Enabled by default, including polished Nagrand tiles. The Pipe remains unchanged.' },
      { keys: ['Shift', 'B'], action: 'Toggle filmic tone mapping.' },
      { keys: ['Ctrl', 'K'], action: 'Toggle dawn arena lighting.' },
      { keys: ['Alt', '+ / ='], action: 'Increase dawn light level.', detail: 'Requires dawn lighting. Numpad + also works.' },
      { keys: ['Alt', '−'], action: 'Decrease dawn light level.', detail: 'Requires dawn lighting. Numpad − also works.' },
      { keys: ['Ctrl', 'L'], action: 'Switch between original and new Nagrand textures.', detail: 'Nagrand only. Turn visual polish off first with Shift+V.' },
      { keys: ['Ctrl', 'B'], action: 'Show or hide the surrounding Nagrand landscape.', detail: 'Nagrand only.' },
    ],
  },
  {
    title: 'Mouse shortcuts and browsing',
    shortcuts: [
      { keys: ['Hover / tap a reference or info icon', 'Enter / Space'], action: 'Show an effect description, referenced Card or extra Card information.', detail: 'Underlined references appear in Card rules, including archive and combat views. The info icon appears on in-game Cards with extra information. Tab focuses the reference or icon; Enter or Space opens it. Nested references open additional popups while keeping the previous ones visible, with at most one popup per unique Card or effect. Repeated references do not open duplicates. Move between the references and any popup to keep the chain open; move onto free space to close the whole chain. Clicking a reference or icon does not play its containing Card. Touch and keyboard popups stay open until you tap outside, move focus away, or press Esc.' },
      { keys: ['Click / tap a highlighted movement Square'], action: 'Choose a movement destination.', detail: 'Obi Wan’s Dance Through waits for each single-tile animation to finish before accepting another move or gameplay action. Extra clicks during the step are ignored, including while waiting for an online move response.' },
      { keys: ['Click / tap a Hand Perk', 'Play Directly'], action: 'Play a Perk without levels immediately, or choose how to play a leveled Perk.', detail: 'During your active turn, Perks without levels (including Monarch’s Flush, Portal and Firebolt) play directly on click or tap, opening target selection if needed. For a leveled Perk, choose an enabled Spell Echo slot or click Play Directly. Normal Action and Perk-use costs and restrictions apply. Board clicks cannot play a selected Hand Perk; choose targets after starting its direct play or confirming its Spell Echo destination. Esc cancels selection or cancellable targeting.' },
      { keys: ['Click / tap your Spell Echo'], action: 'Place a selected Hand Perk in Spell Echo at Level 1.', detail: 'Select a Perk with levels during your active turn. In any game mode, click any occupied slot to discard its Perk, shift all lower Perks up one level, and insert the selected Perk at Level 1. Higher Perks stay in place. Empty Level 1 is also available; empty higher levels cannot be targeted. Normal Action and Perk-use costs apply. Hover or tap the underlined SPELL ECHO heading on either Player’s panel to read how the slots work; keyboard focus also opens the explanation.' },
      { keys: ['Hover a green movement Square'], action: 'Preview the Character’s route and MOV cost, including automatic Slides and collisions.', detail: 'Hold Alt or enable movement previews with T (disabled by default). Available while choosing your movement destination, including Dash and special movement. Mouse or pen only; hidden while dragging the camera. Step-by-step movement previews the next step. Free Slides and Card-granted movement do not add MOV cost. Orange markers show pushes, damage, or destruction.' },
      { keys: ['Click a target Square or Tomb'], action: 'Throw the Iron Shield with ARKANE AROW.', detail: 'Da Orkk only, while choosing an ARKANE AROW target within Range. The Shield damages a Tomb it hits, or breaks a Tomb that is already damaged. Esc cancels.' },
      { keys: ['Hover an eligible Iron Shield'], action: 'Preview Arm da Wiz’s Shield recall path.', detail: 'Always enabled independently of T and Alt. Da Orkk only, while choosing a Shield to recall with Arm da Wiz. Mouse or pen only; hidden while dragging the camera. The path highlights Tombs that will break and enemies that can be pulled. Level 2+ also shows predicted damage.' },
      { keys: ['Click a highlighted Iron Shield'], action: 'Recall and equip that Shield with Arm da Wiz.', detail: 'Da Orkk only, after choosing Recall Shield. Click the Shield on the board or its Square; only your Shields with a valid recall path are selectable. Hover to preview the route and damage first. Esc cancels.' },
      { keys: ['Click an enemy'], action: 'Open Quick Attack, then choose a Card to attack immediately.', detail: 'Available with no Card selected or while moving, when at least one Attack Card can target that enemy.' },
      { keys: ['Click a highlighted Pyrodash lane'], action: 'Choose Fyrebanks’ Pyrodash direction.', detail: 'After combat, when the target lies between two compass directions and FP + Burning Cards spent is greater than zero. All Burning Cards are spent automatically without Damage before choosing; there is no payment shortcut. A magnified Attack chooses the outgoing lane from the Lens before movement starts. Click any highlighted Square along the red or blue lane; the reflected dash then runs automatically. Touch selection uses the same lanes.' },
      { keys: ['Dash / Skip Dash', 'Esc'], action: 'Choose or finish Fyrestarter Dash.', detail: 'After Fyrestarter absorbs, choose Dash or Skip Dash. Esc skips the Dash and keeps absorption. If you accept, pay with Burning automatically or select an eligible Hand Card. You choose the route at any Pyro Charge count. The +1 MOV per Burning Card still requires an active Trait and a stored Charge. Spending all Dash MOV or selecting End Turn starts the landing and ends your turn. Finish Fyrestarter Dash, Esc, or another Action stops the Dash and keeps the turn and unused pre-Dash MOV. C / Ctrl+Z can cancel a movement segment before landing starts.' },
      { keys: ['Click / tap a highlighted Square', 'Esc'], action: 'Aim or cancel Ray of Fire.', detail: 'After using Fyrebanks’ Ray of Fire, select a visible Square within Attack Range, including your own. Fire follows the direct line through both endpoints. Higher levels then absorb flames and affect an enemy on the target. Esc or Cancel Ray of Fire restores the Perk and Action before selection.' },
      { keys: ['Hover an Attack target', 'Click / tap the target'], action: 'Preview or make Fyrebanks’ Attack through Lens.', detail: 'Against an enemy or enemy replica, the game prioritizes a route through one or two of the attacker’s Lenses. The first Lens must be in Card Range and aligned on a row, column or diagonal; Dragon Claws must be adjacent to it. Past a Lens the target is 1 Square straight ahead, or 2 Squares ahead or one Square beside that. Attacking an Object, including a Lens, prioritizes a direct route.' },
      { keys: ['Click adjacent Square / push direction'], action: 'Use Summon Lens, then optionally push it at Level 2 or 3.', detail: 'Fyrebanks only. Choose a highlighted adjacent Square to summon a Lens. If you already have two Lenses, replace your oldest. Then choose a highlighted direction away from Fyrebanks to push 1 Square. Keep Lens here skips the push. Esc or Cancel Summon Lens cancels the Perk and restores your Lenses.' },
      { keys: ['Click a highlighted enemy'], action: 'Select a target for Kazka’s chosen Narration effect.', detail: 'Available after choosing an enemy Narration effect. Only visible enemies in Range with a valid effect are selectable; unchanged HP and starting positions cannot be reverted. A lone living enemy is selected automatically. Use Cancel effect to decline; Holograms are visual markers only.' },
      { keys: ['Double-click a Wooden Box'], action: 'Select a Wooden Box for test relocation.', detail: 'During the active phase, then click an empty Square to teleport it. Esc cancels.' },
      { keys: ['Hover a Compact Hand Card'], action: 'Show its full Card preview.' },
      { keys: ['Click outside a popup'], action: 'Close Quick Attack or Object Attack confirmation.', detail: 'Click the backdrop to close HINTS or the Discard Deck.' },
      { keys: ['Mouse wheel over Perks'], action: 'Scroll through Perks in the Character browser.' },
      { keys: ['Drag / wheel on Character preview'], action: 'Rotate / zoom the Character model in the browser.', detail: 'Left mouse drag rotates; mouse wheel or middle mouse drag zooms. On touch screens, one finger rotates and a two-finger pinch zooms.' },
    ],
  },
];
