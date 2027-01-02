import { z } from 'zod';
import type { ChallengeTrackedCards } from './bot-challenge.ts';
import type { GameStateWithMerylinLooks, MerylinLooks } from './merylin-look.ts';
import type { GameStateWithOrkkLooks, OrkkLooks } from './orkk-look.ts';
import type { CharacterLooks, GameStateWithCharacterLooks } from './character-look.ts';
import { fyrebanksShovedDelay } from './fyrebanks-dash.ts';
import { DUEL_ARENAS, type DuelArenaId, LORDAERON_ARENA, NAGRAND_ARENA, THE_PIPE_ARENA, THE_TRENCH_ARENA, randomLordaeronHighgroundBoxSpawn, randomLordaeronInteriorBoxSpawns, randomNagrandBoxSpawns, randomPipeBoxSpawns, randomTrenchBoxSpawns, type ArenaDefinition, type ArenaId } from './arenas.ts';

export const PlayerIdSchema = z.enum(['P1', 'P2', 'P3']);
export type PlayerId = z.infer<typeof PlayerIdSchema>;
export const CharacterIdSchema = z.enum(['shinobi', 'orkk', 'magician', 'john-christ', 'spectre', 'wreckna', 'merylin', 'fyrebanks']);
export type CharacterId = z.infer<typeof CharacterIdSchema>;
export type HotseatCharacterId = CharacterId | 'kazka' | 'vesper' | 'tsuru';
export type SlideSection = { entryIndex: number; exitIndex: number; collided: boolean };
export const BOARD_SIZE = 8;
export const CellSchema = z.object({ x: z.number().int().min(1).max(11), y: z.number().int().min(0).max(10) });
export type Cell = z.infer<typeof CellSchema>;
export const CardTypeIdSchema = z.enum(['falling-heron', 'wheeling-wing', 'piercing-bill', 'still-water', 'feather-veil', 'reed-parry', 'crane-wheel', 'attack-2', 'attack-3', 'defend-1', 'judgement', 'carian-stance', 'excalibur', 'sting', 'moonlight', 'lightbringer', 'frostmourne', 'decisive-block', 'redirect', 'tactician', 'yamato', 'oracle', 'windwalker-stance', 'barbarian-stance', 'kamelot-stance', 'spellsinger-stance', 'hot-potato', 'sweet-potato', 'hex', 'tomb-block', 'test-phylactery', 'shadow-barter', 'enfeeble', 'finger-of-death', 'drain-strength', 'bone-chill', 'brain-freeze', 'sacrifice', 'immortality', 'graveyard', 'lichdom', 'dakkoth', 'sap', 'necronomicon', 'decay', 'blessed-light', 'cleanse', 'repent', 'enforce', 'blessed-might', 'blessed-prayer', 'blessing-light', 'blessing-prayer', 'blessing-might', 'echo-pulse', 'fireball', 'firebolt', 'portal', 'portal-perk', 'vicious-mockery', 'vicious-mockery-1', 'banner', 'mythril-helmet', 'boomerang', 'monarch-flush', 'monarch-flush-perk', 'banner-draw', 'preparation', 'arcane-missle', 'chain-lightning', 'magic-hand', 'shizzle', 'arcane-bolt', 'snowball-effect', 'mana-blast', 'mana-barrage', 'grimoire-cleanse', 'spellblock', 'mana-shield', 'arcane-barrier', 'counterspell', 'blink', 'light-the-saber', 'dance-through', 'force-disarm', 'cut-them-legs', 'hello-there', 'block', 'flurry-defensive-strikes', 'calmness', 'not-a-shinobi', 'double-jump', 'higround-advantage', 'force-throw', 'force-pull', 'swiftform', 'mind-tricks', 'arkane-arow', 'arm-da-wiz', 'encourage', 'kyk', 'consume-rage', 'charge', 'fistbolt', 'chain-punchin', 'teef-strike', 'chip-cast', 'shield-bash', 'knee-blast', 'da-blokk', 'double', 'arcane-shield', 'countaspell', 'bak-door', 'mana-baryer', 'replicate', 'relocate', 'shadow-dagger', 'consume-replica', 'haunt', 'solitude', 'deja-vu', 'echo-strike', 'soul-strike', 'displace', 'devour', 'split', 'anguish', 'dispersion', 'accumulate', 'grave-chill', 'pinned', 'headache', 'exhaust', 'burning', 'byrning', 'panic', 'blessed-block', 'blessing-shield', 'feed-the-spirit', 'thorns', 'blessed-swiftness', 'blessing-swiftness', 'resurrection', 'fear-the-justice', 'inner-peace', 'blessing-faith', 'mind-blast', 'spirit-guardian', 'zenith', 'mantle', 'once-upon-a-time', 'qombucha', 'heated-debate', 'escalation', 'mockingjay', 'overpower', 'perk-draw', 'arch-beam', 'dragon-claws', 'evocation', 'flame-ward', 'pyrodash', 'block-with-flames', 'fire-shield', 'lens', 'counterflame', 'pocket-lens', 'wall-of-fire', 'breezy', 'immolate-improved', 'fyrestarter', 'ray-of-fire']);
export type CardTypeId = z.infer<typeof CardTypeIdSchema> | 'helmet' | 'boomerang-draw' | 'feint' | 'weak-feint';

export const GameCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('move'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('press-pipe-button'), playerId: PlayerIdSchema, buttonId: z.string() }),
  z.object({ type: z.literal('ready-series-match'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('cancel-movement'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('undo-last-action'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('combat-stack-choice'), playerId: PlayerIdSchema, cardInstanceId: z.string().nullable() }),
  z.object({ type: z.literal('attack'), playerId: PlayerIdSchema, cardInstanceId: z.string(), targetId: z.string(), targetKind: z.enum(['player', 'object']).optional(), swapBeforeCombat: z.boolean().optional() }),
  z.object({ type: z.literal('spectre-attack'), playerId: PlayerIdSchema, cardInstanceId: z.string(), origin: z.enum(['spectre', 'replica']), targetId: z.string(), targetKind: z.enum(['player', 'replica', 'object']) }),
  z.object({ type: z.literal('play-free-action'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('sweet-potato-choice'), playerId: PlayerIdSchema, choice: z.enum(['heal', 'cleanse', 'cancel']) }),
  z.object({ type: z.literal('frostmourne-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('lightbringer-swap-decision'), playerId: PlayerIdSchema, swap: z.boolean() }),
  z.object({ type: z.literal('blessed-prayer-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('inner-peace-status-choice'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('spirit-guardian-square'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('spectre-replica-square'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('spectre-perk-origin-select'), playerId: PlayerIdSchema, origin: z.enum(['spectre', 'replica']), replicaId: z.string().nullable().optional() }),
  z.object({ type: z.literal('spectre-perk-origin-confirm'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('spectre-shadow-direction'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('spectre-status-choice'), playerId: PlayerIdSchema, cardInstanceId: z.string().nullable() }),
  z.object({ type: z.literal('boomerang-target'), playerId: PlayerIdSchema, targetId: z.string(), targetKind: z.enum(['player', 'replica']).optional() }),
  z.object({ type: z.literal('defend'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('pass-defense'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('oracle-reveal'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('yamato-move'), playerId: PlayerIdSchema, to: CellSchema.nullable() }),
  z.object({ type: z.literal('free-move'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('guard'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('dash'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('fyrestarter-dash'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('cancel-dash'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('play-perk'), playerId: PlayerIdSchema, cardInstanceId: z.string(), destination: z.enum(['direct', 'echo']), replaceExisting: z.boolean().optional(), echoPosition: z.number().int().min(1).max(3).optional() }),
  z.object({ type: z.literal('use-echo-perk'), playerId: PlayerIdSchema, position: z.number().int().min(1).max(3) }),
  z.object({ type: z.literal('end-dance'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('ack-combat'), playerId: PlayerIdSchema, combatExpiresAt: z.number().optional() }),
  z.object({ type: z.literal('pyrodash-direction'), playerId: PlayerIdSchema, dx: z.number().int().min(-1).max(1), dy: z.number().int().min(-1).max(1) }),
  z.object({ type: z.literal('force-throw-target'), playerId: PlayerIdSchema, targetKind: z.enum(['player', 'object']), targetId: z.string() }),
  z.object({ type: z.literal('lens-square'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('ray-of-fire-square'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('lens-push'), playerId: PlayerIdSchema, to: CellSchema.nullable() }),
  z.object({ type: z.literal('force-throw-direction'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('force-pull-target'), playerId: PlayerIdSchema, targetKind: z.enum(['player', 'object']), targetId: z.string() }),
  z.object({ type: z.literal('charge-target'), playerId: PlayerIdSchema, targetId: z.string(), targetKind: z.enum(['player', 'replica']).optional() }),
  z.object({ type: z.literal('arkane-arow-target'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('arm-da-wiz-choice'), playerId: PlayerIdSchema, choice: z.enum(['recall', 'create']) }),
  z.object({ type: z.literal('arm-da-wiz-create-payment'), playerId: PlayerIdSchema, payment: z.enum(['hp', 'rage']) }),
  z.object({ type: z.literal('wreckna-wisdom-choice'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('wreckna-wisdom-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('wreckna-might-choice'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('wreckna-phylactery-choice'), playerId: PlayerIdSchema, phylacteryType: z.enum(['might', 'wisdom', 'ritual']) }),
  z.object({ type: z.literal('wreckna-phylactery-replace'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('wreckna-phylactery-decline'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('immortality-phylactery-choice'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('test-phylactery-target'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('lichdom-target'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('lichdom-decline-phylactery'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('lichdom-copy-choice'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('dakkoth-tomb-square'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('sacrifice-tomb-square'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('necronomicon-extra-tomb-square'), playerId: PlayerIdSchema, to: CellSchema.nullable() }),
  z.object({ type: z.literal('dakkoth-tomb-sacrifice'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('dakkoth-phylactery-target'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('sap-target'), playerId: PlayerIdSchema, targetId: z.string(), targetKind: z.enum(['player', 'replica']).optional() }),
  z.object({ type: z.literal('sap-defend-reveal'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('necronomicon-tomb-target'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('decay-target'), playerId: PlayerIdSchema, targetId: z.string(), targetKind: z.enum(['player', 'replica']).optional() }),
  z.object({ type: z.literal('decay-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('shadow-barter-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('shadow-barter-tomb-square'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('arm-da-wiz-target'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('debug-teleport-object'), playerId: PlayerIdSchema, objectId: z.string(), to: CellSchema }),
  z.object({ type: z.literal('kyk-target'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('kyk-direction'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('exhaust-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('blessing-light-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('blessing-might-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('blessing-shield-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('blessing-faith-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('feed-spirit-decision'), playerId: PlayerIdSchema, cardInstanceId: z.string().nullable() }),
  z.object({ type: z.literal('mythril-helmet-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('mana-barrage-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('cancel-targeting'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('force-disarm-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('flurry-pay'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('flurry-decline'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('flurry-enemy-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('discard-card'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('remove-status'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('weaver-choice'), playerId: PlayerIdSchema, choice: z.enum(['draw', 'discard']), cardInstanceId: z.string().optional() }),
  z.object({ type: z.literal('kamelot-remove'), playerId: PlayerIdSchema, cardInstanceId: z.string().nullable() }),
  z.object({ type: z.literal('spellsinger-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('narrative-choice'), playerId: PlayerIdSchema, effect: z.enum(['enemy-position', 'enemy-hp', 'copy-status', 'self-position', 'self-hp', 'refuse']), targetId: PlayerIdSchema.optional() }),
  z.object({ type: z.literal('mockingjay-defense-choice'), playerId: PlayerIdSchema, choice: z.enum(['discard', 'draw']) }),
  z.object({ type: z.literal('mockingjay-narrative-choice'), playerId: PlayerIdSchema, cardInstanceId: z.string().nullable() }),
  z.object({ type: z.literal('once-upon-return'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('mana-choice'), playerId: PlayerIdSchema, consume: z.boolean() }),
  z.object({ type: z.literal('minimize-mana-choice'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('preparation-teleport'), playerId: PlayerIdSchema, objectId: z.string() }),
  z.object({ type: z.literal('bak-door-choice'), playerId: PlayerIdSchema, to: CellSchema.nullable() }),
  z.object({ type: z.literal('blink-teleport'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('blink-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('place-character'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('choose-focus'), playerId: PlayerIdSchema, focus: z.enum(['attack', 'defend']) }),
  z.object({ type: z.literal('back-focus-choice'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('choose-drawn-perk'), playerId: PlayerIdSchema, cardId: CardTypeIdSchema }),
  z.object({ type: z.literal('choose-focus-card'), playerId: PlayerIdSchema, cardId: CardTypeIdSchema }),
  z.object({ type: z.literal('phase-card-choice'), playerId: PlayerIdSchema, cardId: CardTypeIdSchema }),
  z.object({ type: z.literal('phase-three-operation'), playerId: PlayerIdSchema, cardInstanceId: z.string(), operation: z.enum(['duplicate', 'remove']) }),
  z.object({ type: z.literal('phase-three-finish'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('phase-card-destination'), playerId: PlayerIdSchema, destination: z.enum(['hand', 'shuffle']) }),
  z.object({ type: z.literal('fireball-target'), playerId: PlayerIdSchema, targetId: z.string(), targetKind: z.enum(['player', 'replica']).optional() }),
  z.object({ type: z.literal('portal-teleport'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('vicious-mockery-decision'), playerId: PlayerIdSchema, use: z.boolean() }),
  z.object({ type: z.literal('preparation-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('arcane-missle-target'), playerId: PlayerIdSchema, targetId: z.string(), targetKind: z.enum(['player', 'replica']).optional() }),
  z.object({ type: z.literal('chain-lightning-target'), playerId: PlayerIdSchema, targetId: z.string(), targetKind: z.enum(['player', 'replica', 'object']).optional() }),
  z.object({ type: z.literal('magic-hand-target'), playerId: PlayerIdSchema, targetKind: z.enum(['player', 'object']), targetId: z.string() }),
  z.object({ type: z.literal('magic-hand-direction'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('shizzle-destination'), playerId: PlayerIdSchema, to: CellSchema }),
  z.object({ type: z.literal('snowball-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('mana-blast-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('mana-blast-refuse'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('grimoire-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('mind-tricks-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('mind-tricks-finish'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('mind-tricks-enemy-discard'), playerId: PlayerIdSchema, cardInstanceId: z.string() }),
  z.object({ type: z.literal('end-turn'), playerId: PlayerIdSchema }),
  z.object({ type: z.literal('finish-fyrebanks-dash'), playerId: PlayerIdSchema }),
]);
export type GameCommand = z.infer<typeof GameCommandSchema>;

export type Card = { id: CardTypeId; name: string; kind: 'attack' | 'defend' | 'perk' | 'status' | 'free-action' | 'combat'; value: number; negative?: true; narrative?: boolean; levelEffects?: readonly string[]; effectText?: string; consumeText?: string; specialEffectText?: string; extraInfo?: string; canDefendInsideTomb?: boolean; canDiscardForHandLimit?: boolean; cannotBeDiscarded?: boolean; canRemoveAsAction?: boolean };
export type CardInstance = { swampReward?: boolean; instanceId: string; cardId: CardTypeId; revealedToOpponent?: boolean; revealedToPlayerIds?: PlayerId[]; sourcePlayerId?: PlayerId; environmentalBurning?: boolean; byrningOwnerId?: PlayerId; oneTimeCopy?: boolean; oracleValue?: number; soulStrikeForcedUse?: 'attack' | 'defend' };
export function isBurningCard(card: Pick<CardInstance, 'cardId'>): boolean { return card.cardId === 'burning' || card.cardId === 'byrning'; }
export const BURNING_CARD_EFFECT = "Deals 1 Damage if remains in your Hand through the end of your Turn. Removed with a Finishing Move: Dash: you will receive 1 Damage and spend your Dash movement uncontrollably. Can't be Discarded.";

export const MAX_LIGHTSABER_STACKS = 2;
export const LIGHTSABER_DESCRIPTION = 'While Shinobi has at least 1 Lightsaber stack, he gains +1 ATT, +1 DEF, and +1 MOV. His abilities that grant Lightsaber and ending his turn without moving each give 1 stack, up to 2. Movement from his own abilities or Portal is exempt. On his turn, spending MOV to move or being forcibly moved while holding a stack costs 1 stack at turn end. At the start of his turn, he loses 1 stack if he has 2 stacks or was forcibly moved while holding a stack between turns. These start-of-turn conditions remove at most 1 stack together.';

export const BLESSING_HAND_LIMIT_DESCRIPTION = 'John may hold only one copy of each Blessing. Receiving another copy Removes the held copy and replaces it with a fresh one. Creating the new Blessing can grant Stoic Shell normally.';
export const CARDS: readonly Card[] = [
  { id: 'arch-beam', name: 'Arch Beam', kind: 'attack', value: 0, effectText: 'Before combat: +FP to Attack. Apply Burning to target after combat.' },
  { id: 'immolate-improved', name: 'Immolate Improved', kind: 'attack', value: 1, effectText: 'Attack Value equals 1 + FP + Pyro Charges gained this turn. Before combat: Absorb Flames in Range, apply Burning to the target, then Absorb Flames again.' },
  { id: 'fyrestarter', name: 'Fyrestarter', kind: 'perk', value: 1, levelEffects: ['Absorb Flames in Range, then you may Dash. Pay the usual Dash cost and choose your route regardless of Pyro Charges. Ignore MOV penalties if Burning paid for Dash. Spending all Dash MOV or selecting End Turn ends your turn.', 'Prevent Burning Damage through the end of this turn.', 'Leave up to 3 Patches of Flames behind as you Dash.'] },
  { id: 'ray-of-fire', name: 'Ray of Fire', kind: 'perk', value: 1, levelEffects: ['Select a Square in Range. Place Patch of Flames on each Square along the direct path to it, including your Square.', 'Absorb Flames in Range.', 'An enemy on the targeted Square also receives 1 Damage and Burning.'] },
  { id: 'dragon-claws', name: 'Dragon Claws', kind: 'attack', value: 2, effectText: 'Attack in melee Range or through a Lens you own adjacent to you. Before combat: Deal 1 Damage if target is Burning. After combat: Absorb flames in FP Range.' },
  { id: 'block-with-flames', name: 'Block with Flames', kind: 'defend', value: 1, effectText: 'Gain +1 DEF if you have not stored Pyro Charges. Before combat: cancel the Attack card effect. After combat: gain 1 Pyro Charge if the Attacker is Burning.' },
  { id: 'fire-shield', name: 'Fire Shield', kind: 'defend', value: 1, effectText: 'If you are Burning, Fire Shield has Value 3. Before combat: Absorb Flames. After combat: if you are Burning, apply Headache to the Attacker.' },
  { id: 'pyrodash', name: 'Pyrodash', kind: 'attack', value: 1, effectText: 'After combat: Dash towards the target in a straight line for FP+X Squares, where X is the Burning Cards you Discard. Discarding Burning Cards does not deal Damage during Pyrodash. Reflect from Objects, higher ground and board edges. Passing through an enemy is free: apply Burning, or deal 1 Damage if already Burning.' },
  { id: 'lens', name: 'Summon Lens', kind: 'perk', value: 1, levelEffects: ['Summon Lens on an adjacent Square. If you already have two Lenses, replace your oldest.', 'Then you may push Lens 1 Square. On collision: deal 1 Damage and push the enemy or Object 1 Square; Lens takes its place if possible.', 'Apply Burning after the next Attack through Lens, after both Cards’ post-combat effects.'] },
  { id: 'pocket-lens', name: 'Pocket Lens', kind: 'attack', value: 2, effectText: "After combat: Push out yourself from the enemy in a straight line of FP Squares, then create Lens on a Square you attacked from. If you cannot push out, create Lens on the nearest vacant Square adjacent to both you and the target, if any. If you already have two Lenses, replace your oldest. Return Pocket Lens to your Hand, if you didn't win this combat; otherwise: apply Burning to the target." },
  { id: 'breezy', name: 'Breezy', kind: 'defend', value: 1, effectText: "Before combat: if either participant is Burning, negate all Damage you receive during this combat. Remove your Burning if you are Burning; otherwise, Remove the attacker's Burning. After combat: add Exhaust to the attacker's Hand." },
  { id: 'wall-of-fire', name: 'Wall of Fire', kind: 'defend', value: 3, effectText: 'Will obtain +1 DEF bonus on HighGround if Attacker is on Low Ground Square. Absorb Flames in Range if you won this combat.' },
  { id: 'counterflame', name: 'Counterflame', kind: 'defend', value: 2, effectText: "Create Patch of Flames on Attacker's Square after combat." },
  { id: 'evocation', name: 'Evocation', kind: 'perk', value: 1, levelEffects: ['Draw 1 card', 'Absorb Flames in Range', 'Gain 1 Att Range until the end of turn. Draw a card after the next Attack.'] },
  { id: 'flame-ward', name: 'Flame Ward', kind: 'perk', value: 1, levelEffects: ['Apply Burning if an enemy moves within Attack Range and line of sight, until the start of your next turn. Triggers once.', 'Also deal 1 Damage to this enemy.', 'Gain +1 Attack Range during enemy turns until the start of your next turn. Gain 1 Pyro Charge if the Ward was not triggered.'] },
  { id: 'perk-draw', name: 'PERK', kind: 'perk', value: 0, cannotBeDiscarded: true, effectText: 'When drawn, Remove this Card and choose one remaining character Perk to add to your Hand. This Card cannot be played.' },
  { id: 'attack-2', name: 'Attack Card 1', kind: 'attack', value: 2 },
  { id: 'attack-3', name: 'Attack Card 2', kind: 'attack', value: 3 },
  { id: 'feint', name: 'Feint', kind: 'attack', value: 2, effectText: 'Before combat: cancel the Defend Card effects, unless this effect is blocked. Removed on use or Discard.' },
  { id: 'weak-feint', name: 'Weak Feint', kind: 'attack', value: 2, effectText: 'Removed on use or Discard.' },
  { id: 'zenith', name: 'Zenith', kind: 'perk', value: 1, levelEffects: ['Gain 1 Movement. Draw 1 Card.', 'Gain 1 more Movement.', 'Draw 1 more Card.'] },
  { id: 'mantle', name: 'Mantle', kind: 'defend', value: 2 },
  { id: 'falling-heron', name: 'Falling Heron', kind: 'attack', value: 3, effectText: 'After combat: push the target 1 Square away.' },
  { id: 'wheeling-wing', name: 'Wheeling Wing', kind: 'attack', value: 2, effectText: 'After combat: step 1 Square straight back from the target, if that Square is free.' },
  { id: 'piercing-bill', name: 'Piercing Bill', kind: 'attack', value: 3, effectText: '+1 ATT if Tsuru already played one of her named Attack Cards this turn.' },
  { id: 'still-water', name: 'Still Water', kind: 'defend', value: 3 },
  { id: 'feather-veil', name: 'Feather Veil', kind: 'defend', value: 2, effectText: 'After combat: step 1 Square straight back from the attacker, if that Square is free.' },
  { id: 'reed-parry', name: 'Reed Parry', kind: 'defend', value: 2, effectText: 'After combat: push the attacker 1 Square away.' },
  { id: 'crane-wheel', name: 'Crane Wheel', kind: 'perk', value: 1, levelEffects: ['Push each adjacent enemy 1 Square away.', 'Push each adjacent enemy 2 Squares, instead.', 'Also deal 1 Damage to each of them.'] },
  { id: 'defend-1', name: 'Defend Card', kind: 'defend', value: 1 },
  { id: 'carian-stance', name: 'Carian Stance', kind: 'perk', value: 1, levelEffects: ['Draw 1 Card. Summon', '+1 DEF while Summoned', 'Next Defend Card played is returned to your Hand'] },
  { id: 'once-upon-a-time', name: '(Once upon a time)', kind: 'perk', value: 1, narrative: true, levelEffects: ['Draw 2 Cards, then return one of those Cards to the top of your Deck.', 'Trigger a Narrative effect after returning a Card.', 'Keep both drawn Cards instead of returning one. Gain +1 Attack Range until the end of this turn.'] },
  { id: 'qombucha', name: 'Qombucha', kind: 'attack', value: 1, effectText: "This Card has 2 ATT if the enemy has no negative Status Cards in their Hand, Deck, or Discard. After combat: if you didn't win the combat, create (Heated Debate)." },
  { id: 'heated-debate', name: '(Heated Debate)', kind: 'combat', value: 0, narrative: true, effectText: "Use in combat to cancel the enemy Card's post-combat effects. Remove when Discarded." },
  { id: 'escalation', name: '(Escalation)', kind: 'attack', value: 2, narrative: true, effectText: "Before combat: deal 1 Damage to the target if Headache is on top of their Removed Deck or in their Hand. After combat: add Headache to the target's Hand, then trigger a Narration effect." },
  { id: 'mockingjay', name: 'Mockingjay', kind: 'attack', value: 1, effectText: 'Before combat: unless Blocked, the target chooses to discard their chosen Defend Card or let Kazka draw 1 Card after combat.', specialEffectText: 'After combat: you may discard a Narrative Card from your Hand to trigger a Narrative effect.' },
  { id: 'windwalker-stance', name: 'Windwalker Stance', kind: 'perk', value: 1, levelEffects: ['Restore 1 spent MOV. Summon until end of turn', '+2 MOV, instead', 'Move between adjacent Squares across any terrain for 1 MOV. May pass through enemies and Objects, but not Wall Objects. Finish on an unoccupied Square. Ignore negative movement effects.'] },
  { id: 'barbarian-stance', name: 'Barbarian Stance', kind: 'perk', value: 1, levelEffects: ['Lose 1 MOV, then gain +1 ATT for your next Attack', '+1 ATT. Summon', 'Restore all MOV. Your next Attack applies Headache to its target'] },
  { id: 'kamelot-stance', name: 'Kamelot Stance', kind: 'perk', value: 1, levelEffects: ['Turn a Square you occupy into your Base Square or add +1 to its value. Maximum 3 changes.', 'Summon', 'Remove up to 2 negative cards. Gain 1 Overpower for each card you didn’t remove.'] },
  { id: 'overpower', name: 'Overpower', kind: 'combat', value: 1, effectText: 'Add +1 to Attack Card value when attacking a diagonal enemy. Discard automatically. Remove when Discarded.' },
  { id: 'spellsinger-stance', name: 'Spellsinger Stance', kind: 'perk', value: 1, levelEffects: ['Smart push 1 Square, when hitting an enemy. Can use another Perk this turn.', 'Gain extra Attack', 'Draw a card from Discard. Summon.'] },
  { id: 'excalibur', name: 'Excalibur', kind: 'attack', value: 3, effectText: "Can reach a target at Range 2; if so, Attack Value is 4. After combat: add Headache to the target's Hand." },
  { id: 'moonlight', name: 'Moonlight', kind: 'attack', value: 3, effectText: 'After combat: create a two-Square moonwave directly behind the target. Deal 1 Damage on the first Square and 2 Damage on the second. Destroy Objects crossed by the wave.' },
  { id: 'sting', name: 'Sting', kind: 'attack', value: 2, effectText: 'Restore 1 MOV before combat. After combat: if an enemy Character is within 2 Squares, Summon and draw 1 Card; otherwise, return Sting to your Hand.' },
  { id: 'lightbringer', name: 'Lightbringer', kind: 'attack', value: 4, effectText: 'Before combat: you may swap places with the target. High Ground bonus is doubled during this combat.' },
  { id: 'frostmourne', name: 'Frostmourne', kind: 'attack', value: 5, effectText: "After combat: add Exhaust on top of the target's Deck. Then, (once during this turn) you may sacrifice 1 Hit Point to put Frostmourne on top of your Deck, gain 1 Action, and Summon." },
  { id: 'decisive-block', name: 'Decisive Block', kind: 'defend', value: 3, effectText: 'Before combat: cancel the Attack Card effect.' },
  { id: 'redirect', name: 'Redirect', kind: 'defend', value: 2, effectText: 'Before combat: prepare adjacent Objects to absorb, in order, 1 combat Damage, 1 Attack Card effect Damage, then 1 applied Status effect or Status Card. Destroy each Object when it absorbs.' },
  { id: 'tactician', name: 'Tactician', kind: 'defend', value: 1, effectText: "Value is 3 if Merylin is orthogonally adjacent to a Column, or if she is on a non-High Ground Square orthogonally adjacent to a High Ground Square. Otherwise, add Exhaust on top of the attacker's Deck." },
  { id: 'yamato', name: 'Yamato', kind: 'defend', value: 2, effectText: 'Before combat: you may move 1 Square. If you lose combat, deal 2 Damage to each adjacent enemy. After combat: Summon.' },
  { id: 'oracle', name: 'Oracle', kind: 'defend', value: 1, effectText: "Gain +1 DEF when defending on a painted Square. Reveal Oracle to see the Attack Card, or use it to Defend. Each reveal adds +1 Defend Value until Oracle is played or discarded. Oracle returns to 1 DEF when drawn again. If it starts combat at 3+ DEF with bonuses, it must Defend. After combat: reveal 1 random Card in the attacker's Hand." },
  { id: 'hex', name: 'Hex', kind: 'attack', value: 2, effectText: "Before combat: Restore 1 MOV, then after combat: add Grave Chill to target's Hand." },
  { id: 'tomb-block', name: 'Tomb Block', kind: 'defend', value: 2, canDefendInsideTomb: true, effectText: 'Can be used from within the Tomb. Before combat: cancel the Attack Card effect. After combat: create a Tomb on a random adjacent Square, if you used Tomb Block from outside of the Tomb.' },
  { id: 'test-phylactery', name: 'Test Phylactery', kind: 'perk', value: 1, levelEffects: ['Sacrifice 1 HP to create a Phylactery', 'Sacrifice 1 HP to create a Phylactery', 'Sacrifice 1 HP to create a Phylactery'] },
  { id: 'shadow-barter', name: 'Shadow Barter', kind: 'attack', value: 0, effectText: 'Draw 1 Card, then the enemy Discards 1 Card. Create a Tomb within Range.' },
  { id: 'enfeeble', name: 'Enfeeble', kind: 'attack', value: 2, effectText: "After combat, add Exhaust to the target's Hand and they Discard 1 random Attack Card. If they have none, add Grave Chill to their Hand.", specialEffectText: 'Exhaust is added in either case, whether or not the target has an Attack Card to Discard.' },
  { id: 'finger-of-death', name: 'Finger of Death', kind: 'attack', value: 2, effectText: "Value is 4 if Phylactery of Might is active. After combat, add Headache on top of the target's Deck." },
  { id: 'drain-strength', name: 'Drain Strength', kind: 'attack', value: 3, effectText: "Before combat, force the target to Discard a Defend Card from Hand. If they cannot, this Card's Attack Value becomes 1 and you steal 2 MOV from the target." },
  { id: 'bone-chill', name: 'Bone Chill', kind: 'attack', value: 3, effectText: "Value is 4 at melee Range. Before combat: restore 1 HP and MOV if this target is Chilled. Otherwise: add Grave Chill to target's Discard.", specialEffectText: 'Chilled means the target has Grave Chill in their Hand. Grave Chill in Discard does not make the target Chilled.' },
  { id: 'brain-freeze', name: 'Brain Freeze', kind: 'defend', value: 2, effectText: "The Attacker can't use Combat Cards or Combat Effects in this combat or until the end of this turn. Add Grave Chill to Attacker's Hand after combat." },
  { id: 'sacrifice', name: 'Sacrifice', kind: 'defend', value: 1, effectText: "If you lose combat, make the enemy lose 1 HP and get Grave Chill to their Hand, then create a Tomb within your Attack Range." },
  { id: 'immortality', name: 'Immortality', kind: 'defend', value: 2, effectText: 'You may prevent all combat and effect Damage if you have an active Phylactery, but you have to sacrifice it. Otherwise, if you lose this combat - create a Phylactery within Range 3.' },
  { id: 'graveyard', name: 'Graveyard', kind: 'defend', value: 3, canDefendInsideTomb: true, effectText: 'Value is 4 while adjacent to or inside a Tomb. You can use this Card from inside a Tomb.' },
  { id: 'lichdom', name: 'Lichdom', kind: 'perk', value: 1, levelEffects: ['Draw 1 Card', 'May sacrifice 1 Hit Point to create a Phylactery', 'Choose a Card in Hand to create a one-time copy'] },
  { id: 'dakkoth', name: 'Dakkoth', kind: 'perk', value: 1, levelEffects: ['Gain +1 Attack Range until the start of your next turn. Create a Tomb within Range', 'Sacrifice one of your Tombs, then infuse another Object as a Phylactery. Phylactery of Ritual waives the Tomb sacrifice, but not the sacrifice of an existing Phylactery when replacing it', 'Gain 1 Attack, +1 Attack Range and 1 Movement.'] },
  { id: 'sap', name: 'Sap', kind: 'perk', value: 1, levelEffects: ['A target in Range chooses a Defend Card to reveal', "+2 Range, add Grave Chill to target's Hand", 'Force the target to discard the highest occupied Perk from Spell Echo.'] },
  { id: 'necronomicon', name: 'Necronomicon', kind: 'perk', value: 1, levelEffects: ['Infuse a Tomb to create a Phylactery', 'Teleport into the infused Tomb. You may create another Tomb adjacent to it.', 'Restore 1 HP and draw 1 Card'] },
  { id: 'decay', name: 'Curse', kind: 'perk', value: 1, levelEffects: ['Steal 1 MOV from the target', "Add Grave Chill to target's Discard", "Block the target's Trait until the end of their turn. Create a Tomb on a random Square."] },
  { id: 'blessed-light', name: 'Blessed Light', kind: 'attack', value: 2, effectText: "Shuffle Exhaust into the target's Deck. Create Blessing: Light." },
  { id: 'cleanse', name: 'Cleanse', kind: 'attack', value: 1, effectText: "Before combat: remove the target's active buffs and all Blessing Cards from their Hand. After combat: apply a Burning Status Card to the target's Hand." },
  { id: 'repent', name: 'Repent!', kind: 'attack', value: 1, effectText: 'After combat: deal 1 Damage to John. If he survives, deal 2 Damage to each adjacent enemy.' },
  { id: 'enforce', name: 'Enforce', kind: 'attack', value: 2, effectText: "After combat, apply Panic and add Headache to the target's Hand." },
  { id: 'judgement', name: 'Judgement', kind: 'attack', value: 1, effectText: 'After combat: gain Stoic Shell if you win this combat. Removed whenever it leaves your Hand or at the end of your turn.' },
  { id: 'blessed-might', name: 'Blessed Might', kind: 'attack', value: 3, effectText: 'Before combat: cancel the played Defend Card effect unless this Attack effect is Blocked. Create Blessing: Might after combat.' },
  { id: 'blessed-prayer', name: 'Blessed Prayer', kind: 'perk', value: 1, levelEffects: ['Create Blessing: Prayer', 'Gain 1 MOV until end of turn', 'Choose and draw a Card from Discard'] },
  { id: 'blessed-block', name: 'Blessed Block', kind: 'defend', value: 2, effectText: "Before combat: cancel the played Attack Card's effect. At the beginning of John's next eligible turn, create Blessing: Shield." },
  { id: 'feed-the-spirit', name: 'Feed the Spirit', kind: 'defend', value: 0, effectText: 'Defend value is 1 in Spirit Form. After combat, if John entered Spirit Form, restore 2 Hit Points. Then, you may Remove a Blessing Card to restore Hit Points equal to those lost to combat Damage in this combat.' },
  { id: 'thorns', name: 'Thorns', kind: 'defend', value: 2, effectText: "Deal 1 Damage to the Attacker before combat. After combat: if John entered Spirit Form, annul the Attacker's unspent movement." },
  { id: 'blessed-swiftness', name: 'Blessed Swiftness', kind: 'defend', value: 3, effectText: "Annul the opponent's unspent MOV. At the beginning of John's next eligible turn, create Blessing: Swiftness." },
  { id: 'resurrection', name: 'Resurrection', kind: 'defend', value: 0, effectText: "Negate all Damage and teleport to your Base. Draw 1 Card. Don't negate Damage if the teleport is impossible. If John has Stoic Shell, remove it after teleportation." },
  { id: 'fear-the-justice', name: 'Fear the Justice', kind: 'perk', value: 1, levelEffects: ['Enter Spirit Form', 'Apply Panic to each adjacent enemy', 'Affected enemies Discard 1 Defend Card'] },
  { id: 'inner-peace', name: 'Inner Peace', kind: 'perk', value: 1, levelEffects: ['Exit Spirit Form. Remove 1 negative Status Card from Hand, if possible', 'Remove 1 additional random negative Status Card, preferring Hand, then Deck, then Discard', 'Create Blessing: Faith'] },
  { id: 'mind-blast', name: 'Mind Blast', kind: 'perk', value: 1, levelEffects: ['Force the target to Discard 1 Card', 'Deal 1 Damage', "Add 2 Headache Cards on top of the target's Deck"] },
  { id: 'spirit-guardian', name: 'Spirit Guardian', kind: 'perk', value: 1, levelEffects: ['Create a Guardian at Range 2. While adjacent, gain +1 DEF and block 1 Perk Damage per Action.', 'Guardian becomes an immovable Heavy Wall Object.', 'Adjacent enemies have -1 Attack and Defend Card Value'] },
  { id: 'blessing-light', name: 'Blessing: Light', kind: 'status', value: 1, effectText: "Decrease the value of the enemy's Defend Card by 1 in combat.", extraInfo: BLESSING_HAND_LIMIT_DESCRIPTION, canDiscardForHandLimit: true },
  { id: 'blessing-prayer', name: 'Blessing: Prayer', kind: 'status', value: 1, effectText: 'As a Free Action: lose 1 MOV to draw 1 Card. Expires at the end of this turn.', extraInfo: BLESSING_HAND_LIMIT_DESCRIPTION, canDiscardForHandLimit: true },
  { id: 'blessing-might', name: 'Blessing: Might', kind: 'status', value: 2, effectText: 'Apply during combat to increase the Attack Value of your played Card by 2.', extraInfo: BLESSING_HAND_LIMIT_DESCRIPTION, canDiscardForHandLimit: true },
  { id: 'blessing-shield', name: 'Blessing: Shield', kind: 'status', value: 1, effectText: 'Absorb 1 Damage from combat or an Attack or Defend Card effect. Block 1 negative Status effect that would be applied to you in this combat.', extraInfo: BLESSING_HAND_LIMIT_DESCRIPTION, canDiscardForHandLimit: true },
  { id: 'blessing-swiftness', name: 'Blessing: Swiftness', kind: 'status', value: 1, effectText: '+1 MOV while in Hand. Discard automatically at the end of turn if you have more than 5 Cards in Hand.', extraInfo: BLESSING_HAND_LIMIT_DESCRIPTION, canDiscardForHandLimit: true },
  { id: 'blessing-faith', name: 'Blessing: Faith', kind: 'status', value: 1, effectText: 'Apply in combat to negate all Damage dealt to both sides. Expires at the beginning of your Turn.', extraInfo: BLESSING_HAND_LIMIT_DESCRIPTION, canDiscardForHandLimit: true },
  { id: 'echo-pulse', name: 'Echo Pulse', kind: 'perk', value: 1, levelEffects: ['Draw 1 Card', 'Gain 1 Action', 'Restore 2 HP'] },
  { id: 'fireball', name: 'Fireball', kind: 'perk', value: 2, effectText: "As an Action at Range 3: deal 2 Damage and add Burning to the target's Hand. Does not count as the Perk used this turn. Remove Fireball from the game after use or discard." },
  { id: 'firebolt', name: 'Firebolt', kind: 'perk', value: 1, effectText: "Deal 1 Damage to a target at Range 3 and add Burning to the target's Hand. Remove Firebolt from the game after use or discard." },
  { id: 'portal', name: 'Portal', kind: 'free-action', value: 1, effectText: 'Play as a Free Action. Teleport to an empty Square currently visible from the caster. Removed on use or Discard.' },
  { id: 'portal-perk', name: 'Portal', kind: 'perk', value: 1, effectText: 'Use as a Perk. Teleport to an empty Square currently visible from the caster.' },
  { id: 'hot-potato', name: 'Hot Potato', kind: 'status', value: 0, effectText: 'Cannot be Discarded. Discard 1 Card at the end of your turn. Lose Hot Potato to the Attacker if they win combat.', cannotBeDiscarded: true },
  { id: 'sweet-potato', name: 'Sweet Potato', kind: 'perk', value: 1, effectText: 'As an Action: restore 2 Hit Points or Remove all negative Status Cards from your Hand, Deck and Discard.' },
  { id: 'vicious-mockery', name: 'Vicious Mockery +2', kind: 'perk', value: 2, effectText: 'Optionally apply during combat for +2 ATT or DEF. Then Remove this Card from the game.' },
  { id: 'vicious-mockery-1', name: 'Vicious Mockery +1', kind: 'perk', value: 1, effectText: 'Optionally apply during combat for +1 ATT or DEF. Then Remove this Card from the game.' },
  { id: 'banner', name: 'The Banner', kind: 'status', value: 1, effectText: '+1 MOV while this Card is in Hand. Apply as +1 in Combat, then Remove this Card. Automatically Discard this Card whenever you are required to Discard a Card. Remove when Discarded for any reason.', canDiscardForHandLimit: true },
  { id: 'banner-draw', name: 'The Banner', kind: 'status', value: 1, effectText: '+1 MOV while this Card is in Hand. Automatically Discard this Card whenever you are required to Discard a Card. Remove when Discarded for any reason.', canDiscardForHandLimit: true },
  { id: 'helmet', name: 'Helmet', kind: 'status', value: 2, effectText: 'Combat Card: add +2 to the Defend Value of your played Card. Then, Remove from the Deck.' },
  { id: 'mythril-helmet', name: 'Mythril Helmet', kind: 'status', value: 1, effectText: 'Apply during combat to negate all Damage. Then, Remove from the Deck.', canDiscardForHandLimit: true },
  { id: 'boomerang', name: 'Boomerang', kind: 'free-action', value: 1, effectText: 'Discard on top of your Deck. -1 MOV while not in Hand. Use as a Free Action for 1 Damage at Range 3, or automatically use as an Action for 2 Damage at melee Range 1 and Remove this Card.' },
  { id: 'boomerang-draw', name: 'Boomerang', kind: 'free-action', value: 1, effectText: 'Draw Reward. -1 MOV while not in Hand. Use as a Free Action for 1 Damage at Range 3, or automatically use as an Action for 2 Damage at melee Range 1. Shuffle this Card into your Deck after use.' },
  { id: 'monarch-flush', name: 'Monarch Flush', kind: 'free-action', value: 0, effectText: 'Play as a Free Action. All opponents Reveal their Hands. Then Remove this Card from the game.' },
  { id: 'monarch-flush-perk', name: "Monarch's Flush", kind: 'perk', value: 0, effectText: 'Use as a Perk. All opponents Reveal their Hands. Then Remove this Card from the game.' },
  { id: 'preparation', name: 'Preparation', kind: 'perk', value: 1, levelEffects: ['Draw 1 Card', 'Gain 1 additional Mana Point', 'Draw 2 Cards, then discard 1 Card from your Hand'], effectText: 'Consume: Can swap places with a visible Object.' },
  { id: 'arcane-missle', name: 'Arcane Missile', kind: 'perk', value: 1, levelEffects: ['Deal 1 Damage to an enemy within Range and line of sight', 'Can maneuver around obstacles within Range 4', 'Global Range'], effectText: 'Consume: +1 Damage.' },
  {
    id: 'chain-lightning', name: 'Chain Lightning', kind: 'perk', value: 1,
    levelEffects: [
      'Target an enemy or Object in Range. Deal 1 Damage to the enemy or destroy the Object, then bounce once to an adjacent enemy or destructible Object.',
      '+1 Bounce',
      '+1 Bounce',
    ],
    effectText: 'Each bounce deals 1 Damage to an enemy or destroys an Object. Consume: +1 Bounce. Bounce Range is 2, with line of sight calculated from the previous target.',
    extraInfo: 'Chain Lightning favors longer chains that destroy Objects and hit enemies repeatedly. Columns and Flood Buttons can be targeted but remain intact.',
  },
  { id: 'magic-hand', name: 'Magic Hand', kind: 'perk', value: 1, levelEffects: ['Move an Object up to 3 Squares in a straight line to the chosen Square. Target Range 5', 'Global target Range', 'Can push enemies; global movement distance. Move the target to the chosen Square, transferring unused travel distance to a collided Object or character'], effectText: 'Consume: Gain 1 Action.' },
  { id: 'shizzle', name: 'Shizzle', kind: 'perk', value: 1, levelEffects: ['Dash in a straight line up to 2 Squares through characters and board Objects. Ignore Slide effects. Climbing directly from the Trench is blocked', 'Deal 1 Damage to each enemy passed through', 'Increase the maximum Dash distance by 1 Square, up to 3'], effectText: 'Consume: Complete the Dash one Square at a time in any direction (3 Squares at Level 3).' },
  { id: 'arcane-bolt', name: 'Arcane Bolt', kind: 'attack', value: 2, effectText: 'Gain +1 ATT until the end of the turn.', consumeText: 'Consume: Gain +2 ATT until the end of the turn instead.' },
  { id: 'snowball-effect', name: 'Snowball Effect', kind: 'attack', value: 1, effectText: "After combat, return this Card to Logan's Hand.", consumeText: 'Consume: After combat, draw 1 Card, then discard 1 Card.' },
  { id: 'mana-blast', name: 'Mana Blast', kind: 'attack', value: 1, effectText: 'The target may discard 1 Card. Gain 1 Mana Point if they refuse.', consumeText: 'Consume: +2 ATT. Gain 3 MP if the target refuses to discard.' },
  { id: 'mana-barrage', name: 'Mana Barrage', kind: 'attack', value: 3, effectText: 'During combat, you may spend 1 Mana Point to deal 1 Damage to the target.', consumeText: 'Consume: Deal 2 guaranteed Damage after combat instead.' },
  { id: 'grimoire-cleanse', name: 'Grimoire Cleanse', kind: 'attack', value: 3, effectText: 'After combat: The target Removes 1 Card of their choice from their Hand per combat Damage dealt (maximum 2). Only Cards that can be Discarded are eligible.', consumeText: 'Consume: Gain +1 MOV per Card Removed.' },
  { id: 'spellblock', name: 'SpellBlock', kind: 'defend', value: 2, effectText: 'Before combat: cancel the Attack Card effect. Generate Mana Points equal to the amount of Damage blocked in combat.' },
  { id: 'mana-shield', name: 'Mana Shield', kind: 'defend', value: 2, effectText: 'Before combat: remove all stored Mana Points to create a Mana Shield that absorbs an equal amount of combat or Perk Damage. New shields replace existing ones; effects do not stack. The shield breaks after absorbing any Damage. Using Shizzle or Dash removes the shield.' },
  { id: 'arcane-barrier', name: 'Arcane Barrier', kind: 'defend', value: 2, effectText: "Push the adjacent Attacker 1 Square away. Deal 1 Damage if they can't be pushed." },
  { id: 'counterspell', name: 'Counterspell', kind: 'defend', value: 3, effectText: "If Logan has any stored Mana Points, deal 1 Damage to the attacking Player. Place a Headache Card on top of the enemy's Deck." },
  { id: 'blink', name: 'Blink', kind: 'defend', value: 0, effectText: 'Spend 1 Mana. At 0 Mana, discard another Card from Hand. The Attack misses and you teleport to a visible empty Square within Range.' },
  { id: 'light-the-saber', name: 'Light the Saber', kind: 'attack', value: 2, effectText: 'After combat, add 1 -MOV stack to the target and gain 1 Lightsaber stack.' },
  { id: 'dance-through', name: 'Dance Through', kind: 'attack', value: 2, effectText: 'After combat, move Shinobi 1 Square three times. Can move through enemies, Objects, and Wall Objects; apply 1 -MOV stack to each enemy passed through. Must finish on an unoccupied Square.' },
  { id: 'force-disarm', name: 'Force Disarm', kind: 'attack', value: 1, effectText: 'Force the enemy to discard 1 Attack Card. If they have no Attack Cards, reveal their Hand and add an Exhaust Card to it.' },
  { id: 'cut-them-legs', name: 'Cut Them Legs', kind: 'attack', value: 3, effectText: "Add 1 -MOV stack after combat. If this Card wins combat, return it to Shinobi's Hand." },
  { id: 'hello-there', name: 'Hello There', kind: 'attack', value: 1, effectText: "Deal 2 additional Damage per -MOV stack. After combat, add a Headache Status Card to the opponent's Hand." },
  { id: 'block', name: 'Block', kind: 'defend', value: 2, effectText: 'Before combat: cancel the Attack Card effect. Apply 1 -MOV stack to the attacker.' },
  { id: 'flurry-defensive-strikes', name: 'Flurry', kind: 'defend', value: 1, effectText: 'If the Attacker is on an adjacent Square, deal 1 Damage to them before combat. You may lose 1 HP to force the Attacker to Discard 1 Card.' },
  { id: 'calmness', name: 'Calmness', kind: 'defend', value: 1, effectText: 'During this combat negate all damage if the attacker has -MOV stacks.' },
  { id: 'not-a-shinobi', name: 'Not a Shinobi You Looking For', kind: 'defend', value: 3, effectText: 'After combat: Clear negative statuses and remove negative Status Cards from Shinobi. Block new ones until the next turn starts. Restore 1 Hit Point if any Status Cards were blocked in this combat.' },
  { id: 'double-jump', name: 'Double Jump', kind: 'defend', value: 2, effectText: 'Add 1 DEF per -MOV stack on the attacker. After combat, move Shinobi 1 Square twice. Can move through enemies, Objects, and Wall Objects; apply 1 -MOV stack to each enemy passed through. Must finish on an unoccupied Square.' },
  { id: 'higround-advantage', name: 'Higround Advantage', kind: 'perk', value: 1, levelEffects: ['Draw a Card from your Deck', 'Gain 1 Lightsaber stack', 'Return the next Attack Card played to your Hand'] },
  { id: 'force-throw', name: 'Force Throw', kind: 'perk', value: 1, levelEffects: ['Push an Object 3 Squares within Range 4. Deal 1 Damage if it collides with an enemy', 'Increase the push distance by 1 Square', 'Can push enemies. A pushed enemy takes 1 Damage when colliding with anything; if both colliding targets are enemies, both take 1 Damage'] },
  { id: 'force-pull', name: 'Force Pull', kind: 'perk', value: 1, levelEffects: ['Pull an enemy or Object within Range 3 one Square toward Shinobi', 'Increase Pull distance and Range by 1 Square', 'Apply 1 -MOV stack to the target'] },
  { id: 'swiftform', name: 'Swiftform', kind: 'perk', value: 1, levelEffects: ['Gain +1 MOV until your next turn. Can move through enemies', 'Gain +2 MOV instead', 'Apply 1 -MOV stack when moving through each enemy. Gain 1 Lightsaber stack at the end of the turn'] },
  { id: 'mind-tricks', name: 'Mind Tricks', kind: 'perk', value: 1, levelEffects: ['Shinobi may reveal 1 Card; then each enemy discards 1 Card', "Shuffle a Headache Card into each enemy's Deck", 'May reveal up to 2 Cards; then each enemy discards up to 2 Cards'] },
  { id: 'arkane-arow', name: 'ARKANE AROW', kind: 'perk', value: 1, levelEffects: ['Target a Square within Range 3 and throw your Shield at it. Deal 1 Damage to an exposed enemy on collision', '+1 collision Damage', "Push an enemy 1 Square on collision. Deal 1 additional Damage if the enemy cannot be pushed"] },
  { id: 'arm-da-wiz', name: 'Arm da Wiz', kind: 'perk', value: 1, levelEffects: ['Recall a chosen Shield from anywhere on the Gaming Board or create a new one without removing existing Shields. Equip the Shield. Destroy each Tomb the Shield passes through and pull each enemy passed through 1 Square toward Da Orkk', 'Deal 1 Damage if the Shield passes through an enemy during the Recall', 'Gain 1 Rage Stack and +2 Rage Stacks for each crossed enemy'] },
  { id: 'encourage', name: 'EncouRAGE', kind: 'perk', value: 1, levelEffects: ['Draw a Card from your Deck', 'Gain 1 Rage stack', 'Set Rage to 3, if below. Also draw 1 random Card from your Discard'] },
  { id: 'kyk', name: 'Kyk', kind: 'perk', value: 1, levelEffects: ['Push an adjacent Object or enemy 3 Squares. Enemy collisions deal 1 Damage; remaining movement transfers to the collided target when possible', 'Increase the push distance by 1 Square', 'Deal 3 Damage on collision, but destroy the pushed Object'] },
  { id: 'consume-rage', name: 'Consume Rage', kind: 'perk', value: 1, levelEffects: ['Consume 1 Rage Stack to heal 1 HP', 'Consume 1 additional Rage Stack to heal 1 additional HP', "Add an Exhaust Card to each adjacent enemy's Hand. Remove all negative Status Cards"] },
  { id: 'charge', name: 'Krash Landin', kind: 'perk', value: 1, levelEffects: ['Leap in a straight line at a visible enemy and land next to them. If your Shield is equipped, drop it on your starting Square and gain 1 Rage Stack', 'Apply Concussion until the end of the turn', 'Apply Stun until the end of the turn'] },
  { id: 'fistbolt', name: 'Fistbolt', kind: 'attack', value: 2, effectText: 'If Da Orkk has no Rage, generate 1 Rage Stack before combat. Generate 1 Rage Stack after combat.' },
  { id: 'chain-punchin', name: 'Chain Punchin', kind: 'attack', value: 1, effectText: 'Generate an extra Action if the Shield was not equipped before combat; otherwise, drop the Shield and draw a Card after combat.' },
  { id: 'teef-strike', name: 'Teef Strike', kind: 'attack', value: 1, effectText: "After combat, add an Exhaust Status Card to the enemy's Hand and force them to discard 1 Defend Card." },
  { id: 'chip-cast', name: 'Chip-cast', kind: 'attack', value: 2, effectText: "Add 1 Headache per Rage Stack to the enemy's Discard. Then shuffle all Exhaust and Headache Cards into that enemy's Deck." },
  { id: 'shield-bash', name: 'Shield Bash', kind: 'attack', value: 2, effectText: 'If a Shield is unequipped, Recall and equip the one whose optimal route crosses the most enemies; break ties by choosing the nearest. Deal 2 Damage if the Shield passes through an enemy while being Recalled. Otherwise, generate 1 Rage Stack after combat.' },
  { id: 'knee-blast', name: 'Knee Blast', kind: 'attack', value: 2, effectText: 'After combat, push the enemy X Squares, where X is the number of Rage Stacks. Deal 1 Damage and add Headache to their Hand if target collides with anything.' },
  { id: 'da-blokk', name: 'Da Blokk', kind: 'defend', value: 1, effectText: 'Cancel the Attack Card effect. Generate 2 Rage Stacks if Da Orkk receives Damage in this combat.' },
  { id: 'double', name: 'Double!', kind: 'defend', value: 1, effectText: "Double all Rage received during this combat and for the remainder of the attacking Player's turn." },
  { id: 'arcane-shield', name: 'Arcane Shield', kind: 'defend', value: 2, effectText: 'Deal 1 Damage to each adjacent enemy if your Shield is equipped. Otherwise, Recall your Shield.' },
  { id: 'countaspell', name: 'CountaSpell', kind: 'defend', value: 3, effectText: "After combat: automatically spend up to 3 Rage. For each Rage spent, add 1 Headache Card to the Attacker's Discard." },
  { id: 'bak-door', name: 'Bak Door', kind: 'defend', value: 2, effectText: 'After combat: you may swap positions with your Shield and generate 1 Rage, if it\'s not equipped. Otherwise, you may drop your Shield and teleport to a Square that is adjacent to the Attacker, then add Headache to their Hand.' },
  { id: 'mana-baryer', name: 'Mana Baryer', kind: 'defend', value: 2, effectText: 'Defend Value is 5 if Shield is equipped. Otherwise, Recall the Shield whose optimal route crosses the most enemies, breaking ties by choosing the nearest, and deal 2 Damage to any enemy it passes through.' },
  { id: 'replicate', name: 'Replicate', kind: 'perk', value: 1, levelEffects: ['Create a replica on an empty visible Square or a Box within Range 2, then draw 1 Card. Replace existing replicas', '+1 Range. Pull each enemy within Range 2 one Square toward the replica', "+1 Range. After the pull, add a Panic Card to every adjacent enemy's Hand and deal 1 Damage to them"] },
  { id: 'relocate', name: 'Relocate', kind: 'perk', value: 1, levelEffects: ["Swap places with the replica. A twitching line remains between them until the end of the turn. Deal 1 Damage initially and whenever Spectre's movement makes the line newly intersect an enemy Square", 'Remove 1 negative Status Card from your Hand and gain +1 MOV', 'Gain 1 Action'] },
  { id: 'shadow-dagger', name: 'Shadow Dagger', kind: 'perk', value: 1, levelEffects: ["Throw a dagger in a straight line to the board edge. Until the end of the turn, Spectre gains +1 MOV and may follow its trail through forbidden terrain (including characters). Crossing forbidden terrain doesn't cost MOV. Spectre may climb onto boxes along the trail and use them as High Ground.", 'Enemies hit by the dagger receive 1 Damage', 'Enemies hit by the dagger get -1 DEF until end of turn'] },
  { id: 'consume-replica', name: 'Shadow Cloak', kind: 'perk', value: 1, levelEffects: ['Destroy all replicas. Gain Spell Immunity until the beginning of your next turn and add Headache to your Hand', 'Remove all negative Status Cards and effects from your Hand', 'Gain +1 ATT until end of turn for each effect removed'] },
  { id: 'haunt', name: 'Haunt', kind: 'perk', value: 1, levelEffects: ['Create a replica behind each enemy based on their facing. A replica may stand atop a Box; if that space is unavailable, use the best adjacent space. Gain +1 ATT until end of turn. Replace existing replicas', 'All enemies reveal 1 random Block Card from their Hand privately to Spectre. They must use that Card to Block.', 'Gain 1 Action'] },
  { id: 'solitude', name: 'Solitude', kind: 'attack', value: 3, effectText: 'If the target has no adjacent Objects or characters, excluding Spectre, her replica, and any non-Box Object Spectre is currently traversing with Shadow Dagger, Attack Value is 5.' },
  { id: 'deja-vu', name: 'Deja Vu', kind: 'attack', value: 1, effectText: 'If you control a replica, gain 1 Action and draw 1 Card. Otherwise, return Deja Vu to your Hand.' },
  { id: 'echo-strike', name: 'Echo Strike', kind: 'attack', value: 2, effectText: 'After combat, deal 1 Damage to every enemy character adjacent to any of your replicas.' },
  { id: 'soul-strike', name: 'Soul Strike', kind: 'attack', value: 3, effectText: "If the enemy has no Cards in Hand, deal 2 additional Damage. Otherwise, reveal 1 random Perk, Attack, or Block Card from their Hand privately to Spectre. If it is a Perk, discard it. If it is an Attack or Block, the enemy must use that Card first when they next Attack or Block (they may still take the hit)." },
  { id: 'displace', name: 'Displace', kind: 'attack', value: 2, effectText: 'Push the enemy 1 Square away from the attacking body: Spectre or her replica. If they cannot be pushed, deal 1 additional Damage.' },
  { id: 'devour', name: 'Devour', kind: 'defend', value: 1, effectText: 'Destroy a replica. Prevent all Damage, negative effects, and Status Cards from this combat. Add Headache to your Hand.' },
  { id: 'split', name: 'Split', kind: 'defend', value: 2, effectText: 'After combat, create a replica on an empty Square within Range 1 of Spectre.' },
  { id: 'anguish', name: 'Anguish', kind: 'defend', value: 2, effectText: "After combat: if you suffered Damage, draw 1 Card. Then, you may transfer 1 chosen negative Status Card from your Hand to the attacker's Hand." },
  { id: 'dispersion', name: 'Dispersion', kind: 'defend', value: 2, effectText: 'After combat, deal the combat Damage you received, up to 4, to each enemy adjacent to the attacked body.' },
  { id: 'accumulate', name: 'Accumulate', kind: 'defend', value: 2, effectText: 'During your next turn, gain ATT equal to the combat Damage you received, up to +3. Multiple uses stack.' },
  { id: 'pinned', name: 'Pinned', kind: 'status', negative: true, value: 1, effectText: "While this Card is in your Hand, decrease your Character's movement Range by 1. Remove 1 Pinned Card at the end of your turn, except a Pinned Card gained during that same turn. Cannot be discarded due to overstacking." },
  { id: 'headache', name: 'Headache', kind: 'status', negative: true, value: 0, effectText: 'This Card does nothing except fill your Hand. Can be Removed as an Action. Cannot be Discarded.', cannotBeDiscarded: true, canRemoveAsAction: true },
  { id: 'grave-chill', name: 'Grave Chill', kind: 'status', negative: true, value: 0, effectText: 'You may Remove this card by losing 1 unspent MOV. Discard this Grave Chill from Hand, if you take another Grave Chill.' },
  { id: 'exhaust', name: 'Exhaust', kind: 'status', negative: true, value: 0, effectText: 'Your Cards have -1 Attack and Defend Value. Can be Discarded normally. Can be Removed by attaching it to a played Attack or Defend Card during combat for -2 Value.', canDiscardForHandLimit: true },
  { id: 'burning', name: 'Burning', kind: 'status', negative: true, value: 0, effectText: BURNING_CARD_EFFECT, cannotBeDiscarded: true },
  { id: 'panic', name: 'Panic', kind: 'status', negative: true, value: 0, effectText: "Can't move voluntarily or use Attack or Perk Cards while this Status is in Hand. Self-movement granted by Cards and effects is skipped, but enemies can still Push or Pull you. Free Move Removes all Panic, then spends all currently available movement through random legal adjacent empty Squares.", cannotBeDiscarded: true },
] as const;
// Add Obi Wan Shinobi's unique cards here in creation order. His newest three
// cards become the test opening Hand; older cards remain in his Deck.
const OBI_WAN_CARD_IDS: readonly CardTypeId[] = ['light-the-saber', 'dance-through', 'force-disarm', 'cut-them-legs', 'hello-there', 'block', 'flurry-defensive-strikes', 'calmness', 'not-a-shinobi', 'double-jump', 'higround-advantage', 'force-throw', 'force-pull', 'swiftform', 'mind-tricks'];
const DA_ORKK_STARTING_PERK_IDS: readonly CardTypeId[] = ['arkane-arow', 'arm-da-wiz', 'encourage', 'kyk', 'consume-rage'];
const DA_ORKK_CARD_IDS: readonly CardTypeId[] = [...DA_ORKK_STARTING_PERK_IDS, 'fistbolt', 'chain-punchin', 'teef-strike', 'shield-bash', 'knee-blast', 'da-blokk', 'double', 'arcane-shield', 'bak-door', 'mana-baryer'];
const LOGAN_CARD_IDS: readonly CardTypeId[] = ['preparation', 'arcane-missle', 'chain-lightning', 'magic-hand', 'shizzle', 'arcane-bolt', 'snowball-effect', 'mana-blast', 'mana-barrage', 'grimoire-cleanse', 'spellblock', 'mana-shield', 'arcane-barrier', 'counterspell', 'blink'];
const JOHN_CHRIST_CARD_IDS: readonly CardTypeId[] = ['blessed-light', 'cleanse', 'repent', 'enforce', 'blessed-might', 'blessed-prayer', 'blessed-block', 'feed-the-spirit', 'thorns', 'blessed-swiftness', 'resurrection', 'fear-the-justice', 'inner-peace', 'mind-blast', 'spirit-guardian'];
const SPECTRE_CARD_IDS: readonly CardTypeId[] = ['replicate', 'relocate', 'shadow-dagger', 'consume-replica', 'haunt', 'solitude', 'deja-vu', 'echo-strike', 'soul-strike', 'displace', 'devour', 'split', 'anguish', 'dispersion', 'accumulate'];
const WRECKNA_CARD_IDS: readonly CardTypeId[] = ['hex', 'shadow-barter', 'enfeeble', 'finger-of-death', 'bone-chill', 'tomb-block', 'brain-freeze', 'sacrifice', 'immortality', 'graveyard', 'sap', 'dakkoth', 'lichdom', 'necronomicon', 'decay'];
const MERYLIN_CARD_IDS: readonly CardTypeId[] = ['carian-stance', 'excalibur', 'moonlight', 'sting', 'lightbringer', 'frostmourne', 'decisive-block', 'redirect', 'tactician', 'yamato', 'oracle', 'windwalker-stance', 'barbarian-stance', 'kamelot-stance', 'spellsinger-stance'];
export const VESPER_CARD_IDS: readonly CardTypeId[] = ['zenith', 'attack-2', 'attack-3', 'defend-1', 'mantle'];
export const TSURU_CARD_IDS: readonly CardTypeId[] = ['falling-heron', 'wheeling-wing', 'piercing-bill', 'still-water', 'feather-veil', 'reed-parry', 'crane-wheel'];
export const TSURU_TRAIT_DESCRIPTION = "Wing's Edge: +2 ATT when attacking a Character exactly 2 Squares away in a straight line, including diagonals.";
const KAZKA_CARD_IDS: readonly CardTypeId[] = ['once-upon-a-time', 'qombucha', 'escalation', 'mockingjay'];
const FYREBANKS_CARD_IDS: readonly CardTypeId[] = ['arch-beam', 'dragon-claws', 'evocation', 'flame-ward', 'pyrodash', 'block-with-flames', 'fire-shield', 'lens', 'counterflame', 'pocket-lens', 'wall-of-fire', 'breezy', 'immolate-improved', 'fyrestarter', 'ray-of-fire'];
export const FOCUS_LENS_DESCRIPTION = 'Gain FP during combat, capped at 3. Fire Points improve your Attack card effects. Gain 1 Fire Point at maximum Attack Range, gain Fire Points equal to the maximum Attack Range at Melee Range.';
export const FYREBANKS_BASE_DECK: readonly CardTypeId[] = ['dragon-claws', 'pyrodash', 'arch-beam', 'block-with-flames', 'fire-shield', 'counterflame', 'evocation', 'flame-ward', 'lens'];
export const FYREBANKS_BASE_PERK: CardTypeId = 'evocation';

type StartingDeckDefinition = { defaults: CardTypeId[]; reserve: CardTypeId; attackFocus: CardTypeId[]; defendFocus: CardTypeId[]; perkPhase: CardTypeId[]; /** Offered only through the Perk Mode pool. */ perkModeOnly?: CardTypeId[] };
export const STARTING_DECKS: Record<CharacterId, StartingDeckDefinition> = {
  fyrebanks: {
    defaults: [...FYREBANKS_BASE_DECK], reserve: FYREBANKS_BASE_PERK,
    attackFocus: ['pocket-lens', 'immolate-improved'], defendFocus: ['wall-of-fire', 'breezy'], perkPhase: ['ray-of-fire', 'fyrestarter'],
  },
  shinobi: {
    defaults: ['light-the-saber', 'dance-through', 'force-disarm', 'block', 'flurry-defensive-strikes', 'calmness', 'force-throw', 'force-pull', 'higround-advantage'],
    reserve: 'higround-advantage', attackFocus: ['cut-them-legs', 'hello-there'], defendFocus: ['not-a-shinobi', 'double-jump'], perkPhase: ['swiftform', 'mind-tricks'],
  },
  orkk: {
    defaults: ['fistbolt', 'teef-strike', 'chain-punchin', 'da-blokk', 'double', 'arcane-shield', 'arkane-arow', 'arm-da-wiz', 'encourage'],
    reserve: 'encourage', attackFocus: ['shield-bash', 'knee-blast'], defendFocus: ['bak-door', 'mana-baryer'], perkPhase: ['kyk', 'consume-rage'], perkModeOnly: ['charge'],
  },
  magician: {
    defaults: ['arcane-bolt', 'mana-blast', 'snowball-effect', 'spellblock', 'mana-shield', 'arcane-barrier', 'shizzle', 'magic-hand', 'preparation'],
    reserve: 'preparation', attackFocus: ['mana-barrage', 'grimoire-cleanse'], defendFocus: ['counterspell', 'blink'], perkPhase: ['arcane-missle', 'chain-lightning'],
  },
  'john-christ': {
    defaults: ['cleanse', 'blessed-light', 'repent', 'blessed-block', 'feed-the-spirit', 'thorns', 'blessed-prayer', 'fear-the-justice', 'inner-peace'],
    reserve: 'blessed-prayer', attackFocus: ['enforce', 'blessed-might'], defendFocus: ['blessed-swiftness', 'resurrection'], perkPhase: ['mind-blast', 'spirit-guardian'],
  },
  spectre: {
    defaults: ['displace', 'deja-vu', 'echo-strike', 'devour', 'split', 'anguish', 'replicate', 'relocate', 'shadow-dagger'],
    reserve: 'replicate', attackFocus: ['soul-strike', 'solitude'], defendFocus: ['dispersion', 'accumulate'], perkPhase: ['consume-replica', 'haunt'],
  },
  wreckna: {
    defaults: ['hex', 'shadow-barter', 'enfeeble', 'tomb-block', 'brain-freeze', 'sacrifice', 'sap', 'dakkoth', 'lichdom'],
    reserve: 'lichdom', attackFocus: ['finger-of-death', 'bone-chill'], defendFocus: ['immortality', 'graveyard'], perkPhase: ['necronomicon', 'decay'],
  },
  merylin: {
    defaults: ['excalibur', 'sting', 'moonlight', 'tactician', 'decisive-block', 'redirect', 'kamelot-stance', 'windwalker-stance', 'carian-stance'],
    reserve: 'carian-stance', attackFocus: ['lightbringer', 'frostmourne'], defendFocus: ['yamato', 'oracle'], perkPhase: ['barbarian-stance', 'spellsinger-stance'],
  },
};

export type PlayerState = {
  /** Granted after combat and cleared before the next player starts their turn. */
  /** `rewarded` closes the heal: it was given, or the defended Attack is over. */
  shinobiTurnProtection?: { rewarded: boolean };
  /** Legacy snapshots only; removed at the next command boundary. */
  byrningReserve?: CardInstance[];
  lensBurningReady?: boolean;
  evocationRangeBonus?: number;
  evocationNextAttackDraws?: number;
  flameWard?: { level: number; triggered: boolean; castId?: string };
  pyroCharges?: number;
  pyroChargesGainedThisTurn?: number;
  fyrestarter?: { level: number; stage: 'offered' | 'paying' | 'active'; ignorePenalties?: boolean; patchesCreated: number; savedMovement: number };
  fyrestarterDashUsedThisTurn?: boolean;
  fyrestarterBurningProtection?: boolean;
  rayOfFire?: { level: number };
  manaShieldAbsorption?: number;
  perkMode?: { remaining: CardTypeId[]; pendingChoices: number };
  id: PlayerId; name: string; character: HotseatCharacterId | 'dummy'; hp: number; maxHp: number; moveRange: number; attackRange: number; position: Cell;
  /** Narrative effects use these turn-start records. */
  turnStartRecord?: { position: Cell; hp: number; round: number };
  weaverHologramExpired?: boolean;
  removedDeck?: CardInstance[];
  weaverRemovedAtLastChoice?: number;
  onceUponRangeBonus?: number;
  defeatedAnnounced?: boolean;
  deck: CardInstance[]; hand: CardInstance[]; discard: CardInstance[];
  knownTopCardId: CardTypeId | null;
  knownTopCardIds?: CardTypeId[];
  spellEcho: [CardInstance | null, CardInstance | null, CardInstance | null];
  actionsRemaining: number; perkUsed: boolean; freeMoveUsed: boolean; movementRemaining: number; movementSpentThisTurn?: number;
  movedThisTurn: boolean; lightsaberBuff: boolean; lightsaberStacks: number; highgroundAdvantageBuff: boolean;
  movedWithLightsaber?: boolean;
  lightsaberMovementProtection?: boolean; // Present in saved states with the previous duration rules.
  appleMovementRemaining?: number;
  pinnedStacks: number; pinnedGainedThisTurn: number; turnEndPinnedRemoved: boolean; turnEndBurningResolved?: boolean; swiftformMoveBonus: number; grimoireMoveBonus: number; swiftformCanPassEnemies: boolean; swiftformPinsPassedEnemies: boolean; swiftformLightsaberAtTurnEnd: boolean; swiftformEnemyUnderfoot: PlayerId | null; swiftformPinnedEnemyIds: PlayerId[];
  movementAnnulledByBlessedSwiftness: boolean;
  rageStacks: number; shieldEquipped: boolean; rageGainLocked: boolean; doubleRageUntilEnemyTurnEnd: boolean;
  manaPoints: number; manaMode: 'generate' | 'consume'; manaConsumeEventId: string | null; arcaneBoltAttackBonus: number; damagedDuringEnemyTurn: boolean;
  blinkRangeBoosted?: boolean;
  spiritForm: boolean; spiritEnemyUnderfoot: PlayerId | null; spiritObjectUnderfoot: string | null; spiritSiphonedEnemyIds: PlayerId[]; spiritSiphonedMovement: number; johnCumulativeMovementRemaining: number; spiritMovementDepleted: boolean; spiritMovementSpentThisTurn: boolean; stoicShell: boolean; stoicShellStacks: number; queuedBlessingCardIds: CardTypeId[]; stoicShellHealedTurn: number | null; stoicShellHealEventId: string | null; stoicShellHealAmount: number;
  wrecknaInsideTombId?: string | null;
  necronomiconTombDefenseActive?: boolean;
  spectreAttackBonus?: number; spectreShadowCloakActive?: boolean; spectreAphoticShieldRemaining?: number; spectreAphoticAttackBonus?: number; spectreAccumulateStored?: number; spectreAccumulateActive?: number; spectreShadowMoveBonus?: number; spectreShadowDefensePenalty?: number; spectreOnBoxId?: string | null; spectreRelocateTetherReplicaId?: string | null;
  panicAnimationSourceIds?: PlayerId[];
  hexMovementBonus?: number; hexMovementPenalty?: number; hexMovementStolenBy?: Partial<Record<PlayerId, number>>;
  brainFreezeCombatBlocked?: boolean;
  /** Da Orkk's Krash Landin. Stun includes every Concussion restriction; both end with the current turn. */
  chargeDebuff?: 'concussion' | 'stun' | null;
  brainFreezeMovementBonus?: number;
  dakkothRangeBonus?: number;
  frostmourneSacrificedThisTurn?: boolean;
  mortalKombatChampion?: true;
  merylinSummonActive?: boolean;
  traitBlocked?: boolean;
  merylinSummonedDefenseBonus?: number;
  carianReturnNextDefend?: boolean;
  windwalkerActive?: boolean;
  windwalkerMoveBonus?: number;
  windwalkerUnrestrictedMovement?: boolean;
  barbarianNextAttackBonus?: number;
  barbarianNextAttackHeadache?: boolean;
  spellsingerExtraPerkUses?: number;
  spellsingerExtraAttacks?: number;
  spellsingerSmartPush?: boolean;
  decayMovementBonus?: number;
  visualMovement?: { animationId?: string; doubleJumpStep?: 1 | 2; dash?: boolean; fyrebanksDash?: boolean; fastRun?: boolean; from: Cell; path: Cell[]; slideEffectsIgnored?: boolean; slideSections?: SlideSection[]; triggerAnimationId?: string; triggerRouteProgress?: number; kind?: 'replicate-pull' | 'relocate' | 'lightbringer-swap'; source?: Cell; tetherSource?: Cell; sourceObjectId?: string; sourcePlayerId?: PlayerId; sourceCardId?: CardTypeId; delayMs?: number; durationMs?: number };
  visualMovementCause?: 'voluntary' | 'own-card' | 'enemy-ability' | 'movement-cancelled';
  matchStats?: MatchStats;
  challengeCards?: ChallengeTrackedCards;
};
export type MatchStats = { squaresMoved: number; attackDamage: number; perkDamage: number; defensiveRetaliationDamage: number; totalDamage: number; hitPointsHealed: number; combatDamageBlocked: number; objectsDestroyed: number };
export type CombatModifier = { value: number; source: string; kind?: 'extra-damage' | 'rage'; timing?: 'during combat' | 'after combat' };
export type SoulStrikeResult = { cardId?: CardTypeId; outcome: 'damage' | 'discarded-perk' | 'forced-attack' | 'forced-defend' | 'no-eligible' | 'prevented'; damage?: number };
export type PendingAttack = { oracleInstanceId?: string; oracleRequiredInstanceIds?: string[]; oracleAttackRevealed?: boolean; shinobiProtection?: { prevented: boolean; rewarded?: boolean }; breezyNegatesDamage?: boolean; lensBurning?: boolean; lensAttack?: LensAttackRoute; pyrodashOrigin?: Cell; fyrePoints?: number; manaShieldCreated?: boolean; attackerId: PlayerId; defenderId: PlayerId; cardId: CardTypeId; cardInstanceId: string; attackValue: number; attackModifiers?: CombatModifier[]; returnToHandAfterCombat: boolean; barbarianHeadache?: boolean; attackerPosition?: Cell; defenderPosition?: Cell; attackerBody?: 'character' | 'replica'; defenderBody?: 'character' | 'replica'; attackerReplicaId?: string; defenderReplicaId?: string; boneChillSteal?: number; defenderTombId?: string; graveyardDefenseBonus?: number; wisdomDefenseBonus?: number; wrecknaMightApplied?: boolean; shieldEquippedAtStart?: boolean; rageSpent?: number; generatesMana?: boolean; attackerUsedManaConsume?: boolean; attackerWasInSpiritForm?: boolean; defenderWasInSpiritForm?: boolean; grimoireDiscardsRemaining?: number; manaBarrageManaApplied?: boolean; blessingLightApplied?: boolean; blessingMightApplied?: boolean; blessingShieldApplied?: boolean; blessingShieldPlayerId?: PlayerId; blessingShieldPlayerIds?: PlayerId[]; blessingShieldStatusPlayerIds?: PlayerId[]; blessingFaithApplied?: boolean; blessingFaithDecidedPlayerIds?: PlayerId[]; blessedBlockResolved?: boolean; blessedSwiftnessResolved?: boolean; blessingShieldHeldBeforeBlessedBlock?: boolean; feedSpiritOffered?: boolean; feedSpiritResumePhase?: GamePhase; feedSpiritCombatDamage?: number; resurrectionNegatesDamage?: boolean; immortalityNegatesDamage?: boolean; mythrilHelmetApplied?: boolean; devourProtectionPlayerId?: PlayerId; soulStrikeResolved?: boolean; soulStrikeResult?: SoulStrikeResult; redirect?: { usedObjectIds: string[]; effectDamageRedirected: boolean; statusRedirected: boolean }; combatStackResolved?: boolean; combatStackPreCombatResolved?: boolean; combatStackDefenseCommand?: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>; combatStackDefenderAttachedExhaust?: boolean; combatStackDefenderMockery?: number; combatStackDefenderBanner?: boolean; combatStackDefenderHelmet?: boolean; combatStackApplied?: Partial<Record<PlayerId, CardTypeId[]>>; combatResolutionCommitted?: boolean; heatedDebateStackOnly?: boolean; heatedDebatePlayerIds?: PlayerId[]; mockingjayResolved?: boolean; mockingjayDefenseCommand?: Extract<GameCommand, { type: 'defend' }>; mockingjayDefenseDiscarded?: boolean; mockingjayDrawAfterCombat?: boolean; mockingjayBannerResolved?: boolean };
type PendingAttackWithCalmness = PendingAttack & { calmnessNegatesDamage?: boolean };
export type PhylacteryType = 'might' | 'wisdom' | 'ritual';
export const WISDOM_DESCRIPTION = 'Before choosing a Defend Card, draw 1 Card and then discard 1 Card or remove a Status Card. Gain +1 DEF in this combat if you chose to do this.';
// Legacy Swamp loot is still rendered in recorded matches.
export type SwampReward = 'draw' | 'special' | 'trap';
export type SwampPickup = { id: string; position: Cell; reward: SwampReward };
export type BoardObject = { boxReward?: SwampReward | 'empty'; id: string; name: string; hp: number; maxHp: number; position: Cell; lensFacing?: Cell; kind?: 'wooden-box' | 'lens' | 'orkk-shield' | 'wall-pillar' | 'spirit-guardian' | 'spectre-replica' | 'tomb' | 'pipe-button'; ownerId?: PlayerId; guardianLevel?: number; heavy?: boolean; phylacteryType?: PhylacteryType; phylacteryOwnerId?: PlayerId; spectreOnBoxId?: string | null; respawnEligible?: boolean; pipePressCount?: number };
export type ObjectPushAnimation = { swampCardCrushIds?: string[]; sweetPotato?: { playerId: PlayerId; choice: 'heal' | 'cleanse' }; swiftness?: { spirit: boolean; targetId: PlayerId; annulledMovement: number }; thorns?: { spirit: boolean; source: Cell }; id: string; objectId: string; from: Cell; to: Cell; dx: number; dy: number; collided: boolean; path?: Cell[]; afterBarrierAnimationId?: string; arcaneBarrier?: { defenderPosition: Cell; targetPlayerId?: PlayerId; targetObjectId?: string; afterPyrodash?: PlayerState['visualMovement'] }; collisionAt?: Cell; collisionTargetKind?: 'player' | 'object'; collisionTargetId?: string; removeOnComplete?: boolean; destroy?: boolean; boxDamaged?: boolean; shadowDissolve?: boolean; attackAnimationPlayerId?: PlayerId; attackCardId?: CardTypeId; attackLensWaypoints?: Cell[]; attackerWasInSpiritForm?: boolean; waitForAnimationId?: string; triggerAnimationId?: string; triggerRouteProgress?: number; equipPlayerId?: PlayerId; teleport?: boolean; instantSwap?: boolean; fastSwap?: boolean; parachute?: boolean; damage?: { playerId: PlayerId; amount: number; collision: boolean; fatal?: boolean; effect?: boolean; presentationTiming?: 'flurry' | 'mana-barrage-combat' | 'mana-barrage-bonus'; triggerAnimationId?: string; triggerRouteProgress?: number }; healing?: { playerId: PlayerId; amount: number }; statEffect?: { playerId: PlayerId; amount: number; stat: 'MOV' | 'ATT' | 'DEF' }; callout?: { playerId: PlayerId; text: 'Slide' | 'Fall' }; objectCallout?: { text: string } };
export type BlessingAnimationSource = 'attack' | 'block' | 'perk';
export type BlessingAnimation = { id: string; playerId: PlayerId; cardId: CardTypeId; cardInstanceId: string; source: BlessingAnimationSource; playAttackFirst: boolean; revealStoicShell: boolean };
export type SpellProjectile = { flameWardLevel?: number; afterProjectileId?: string; id: string; casterId: PlayerId; targetId: string; from: Cell; to: Cell; path: Cell[]; count: number; damage: number; style?: 'fireball' | 'firebolt' | 'absorb-flames' | 'pyro-discharge' | 'flame-ward' | 'flame-ward-cast' | 'evocation-cast' | 'ray-of-fire' | 'pocket-lens' | 'missile' | 'lightning' | 'boomerang' | 'holy-fire' | 'repent-fire' | 'cleanse-immolate' | 'burning-ignite' | 'burning-extinguish' | 'moonwave' | 'mind-blast' };
export type GamePhase = 'choosing-charge-target' | 'choosing-necronomicon-extra-tomb' | 'choosing-ray-of-fire-square' | 'choosing-fyrestarter-dash' | 'choosing-lens-square' | 'choosing-lens-push' | 'choosing-pyrodash-direction' | 'active' | 'choosing-spellsinger-discard' | 'choosing-mockingjay-defense' | 'choosing-mockingjay-narrative' | 'choosing-narrative' | 'choosing-narrative-target' | 'choosing-kamelot-removal' | 'choosing-weaver-story' | 'choosing-frostmourne' | 'choosing-spectre-perk-origin' | 'choosing-spirit-guardian-square' | 'choosing-boomerang-target' | 'choosing-focus' | 'choosing-focus-card' | 'choosing-phase-card' | 'choosing-phase-three-card' | 'choosing-phase-destination' | 'choosing-base-placement' | 'choosing-mana-mode' | 'choosing-preparation-teleport' | 'choosing-bak-door' | 'choosing-blink-teleport' | 'choosing-blink-discard' | 'choosing-preparation-discard' | 'choosing-blessed-prayer-discard' | 'choosing-arcane-missle-target' | 'choosing-chain-lightning-target' | 'choosing-magic-hand-target' | 'choosing-magic-hand-direction' | 'choosing-shizzle-destination' | 'shizzle-move' | 'choosing-fireball-target' | 'choosing-portal-target' | 'choosing-snowball-discard' | 'mana-blast-offer' | 'choosing-grimoire-discard' | 'wreckna-wisdom-offer' | 'wreckna-wisdom-discard' | 'choosing-shadow-barter-discard' | 'shadow-barter-tomb-offer' | 'choosing-shadow-barter-tomb-square' | 'choosing-test-phylactery-target' | 'choosing-sacrifice-tomb-square' | 'choosing-lichdom-target' | 'choosing-lichdom-copy' | 'choosing-wreckna-phylactery' | 'choosing-immortality-phylactery' | 'choosing-graveyard-tomb' | 'choosing-sap-defend' | 'defending' | 'choosing-combat-stack' | 'choosing-exhaust' | 'choosing-vicious-mockery' | 'choosing-blessing-light' | 'choosing-blessing-might' | 'choosing-blessing-faith' | 'choosing-mythril-helmet' | 'choosing-mana-barrage' | 'choosing-guard-discard' | 'choosing-dash-discard' | 'choosing-end-discard' | 'choosing-force-disarm-discard' | 'choosing-force-throw-target' | 'choosing-force-throw-direction' | 'choosing-force-pull-target' | 'choosing-arkane-arow-target' | 'choosing-arm-da-wiz-choice' | 'choosing-arm-da-wiz-create-payment' | 'choosing-arm-da-wiz-target' | 'choosing-kyk-target' | 'choosing-kyk-direction' | 'choosing-mind-tricks-discard' | 'choosing-mind-tricks-enemy-discard' | 'flurry-offer' | 'choosing-flurry-enemy-discard' | 'dashing' | 'finishing-fyrebanks-dash' | 'dance-through' | 'double-jump' | 'choosing-once-upon-return' | 'finished';
export type CombatReveal = { counterspell?: { empowered: boolean }; attackCardId: CardTypeId; defendCardId: CardTypeId | null; attackBase: number; attackTotal: number; defendBase: number; defendTotal: number; attackModifiers?: CombatModifier[]; defendModifiers?: CombatModifier[]; combatWinnerId?: PlayerId; combatDamage?: number; afterCombatAttackDamage?: number; combatStackApplied?: Partial<Record<PlayerId, CardTypeId[]>>; soulStrikeResult?: SoulStrikeResult; expiresAt: number; acknowledged: PlayerId[]; deferredAfterCombatState?: string; exhaust?: { defenseCommand: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>; eligible: PlayerId[]; decided: PlayerId[]; attached: PlayerId[]; defenderMockery: number }; viciousMockery?: { defenseCommand: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>; eligible: PlayerId[]; decided: PlayerId[]; applied: PlayerId[]; appliedValues: Partial<Record<PlayerId, number>> }; manaBarrage?: { defenseCommand: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>; playerId: PlayerId }; blessingLight?: { defenseCommand: Extract<GameCommand, { type: 'defend' }>; playerId: PlayerId }; blessingMight?: { defenseCommand: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>; playerId: PlayerId }; blessingFaith?: { defenseCommand: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>; playerId: PlayerId }; mythrilHelmet?: { defenseCommand: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>; playerId: PlayerId } };
export type DamageLogEntry = { eventType: 'damage' | 'healing'; turn: number; targetId: PlayerId; sourceId: PlayerId; sourceKind: 'attack' | 'perk' | 'defense' | 'other'; amount: number; hpAfter: number; collision: boolean };
type DashCancellation = {
  previousMovementRemaining: number;
  previousJohnCumulativeMovementRemaining?: number;
  discardedCard: CardInstance | null;
  payment?: {
    handIndex: number;
    pinnedStacks: number;
    appleMovementRemaining?: number;
    knownTopCardId: CardTypeId | null;
    gambler?: { announcedRound: number; progress?: number };
  };
};
export type PerkTargetingUndo = { challengeCards?: ChallengeTrackedCards; deck: CardInstance[]; hand: CardInstance[]; discard: CardInstance[]; spellEcho: [CardInstance | null, CardInstance | null, CardInstance | null]; actionsRemaining: number; perkUsed: boolean; manaPoints: number; dakkothRangeBonus?: number; spellsingerExtraPerkUses?: number };
export type GameState = SquareModificationState & { charge?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null } | null } & { fyrebanksShovedDelayMs?: number; fyrebanksControlledBurningDash?: boolean } & { countaSpell?: { playerId: PlayerId; attackerId: PlayerId; combat: PendingAttack }; bakDoor?: { combat: PendingAttack } } & { swampPickups?: SwampPickup[]; appleObjects?: { id: string; kind: 'apple'; position: Cell }[]; pendingCounterflame?: { combat: PendingAttack }; lensPerk?: { casterId: PlayerId; level: number; lensId?: string }; pendingLensBurning?: { casterId: PlayerId; targetId: PlayerId }; pyrodash?: { playerId: PlayerId; fp: number; burningDiscarded?: number; target: Cell; returnTo?: Cell; lens?: LensAttackRoute; combat?: PendingAttack }; pendingArcaneBarrier?: { combat: PendingAttack; afterPyrodash?: PlayerState['visualMovement'] }; perkMode?: boolean; matchStartedAt?: number; matchEndedAt?: number; boardSize: number; turn: number; activePlayerId: PlayerId; phase: GamePhase; players: Record<PlayerId, PlayerState>; objects: BoardObject[]; elevations: Record<string, number>; series?: BestOfThreeState; pipeTurnIndex?: number; pipeFloodUntil?: Partial<Record<1 | 2, number>>; objectPushAnimations: ObjectPushAnimation[]; spellProjectiles: SpellProjectile[]; blessingAnimations: BlessingAnimation[]; pendingAttack: PendingAttack | null; weaverChoice?: { targetId: PlayerId; kazkaId: PlayerId }; weaverChoiceLastRound?: number; combatReveal: CombatReveal | null; pendingPerkUseEvent?: PerkUseEvent | null; boomerang?: { casterId: PlayerId; cardInstanceId: string } | null; perkUndo?: { playerId: PlayerId; stateJson: string } | null; perkUndoRevision?: number; movementUndo?: { playerId: PlayerId; stateJson: string; actionsRemaining: number; perkUsed: boolean; route?: Cell[] } | null; dashCancellation: DashCancellation | null; danceThrough: { combat?: PendingAttack; breezyCombat?: PendingAttack; playerId?: PlayerId; stepsRemaining: number; enemyUnderfoot: PlayerId | null; damagePrevented: boolean } | null; doubleJump: { playerId: PlayerId; stepsRemaining: number; enemyUnderfoot: PlayerId | null; resumePhase: GamePhase } | null; forceThrow: { casterId: PlayerId; level: number; distance: number; targetRange: number; targetKind: 'player' | 'object' | null; targetId: string | null; undo: PerkTargetingUndo | null } | null; forcePull: { casterId: PlayerId; level: number; distance: number; targetRange: number; undo: PerkTargetingUndo | null } | null; arkaneArow: { casterId: PlayerId; level: number; range: number; undo: PerkTargetingUndo | null } | null; armDaWiz: { casterId: PlayerId; level: number; range: number; canCreate: boolean; canRecall: boolean; undo: PerkTargetingUndo | null } | null; preparation: { casterId: PlayerId; consume: boolean; undo: PerkTargetingUndo | null } | null; arcaneMissle: { casterId: PlayerId; level: number; damage: number; undo: PerkTargetingUndo | null } | null; chainLightning: { casterId: PlayerId; level: number; bounces: number; bounceRange: number; undo: PerkTargetingUndo | null } | null; magicHand: { casterId: PlayerId; level: number; distance: number; consume: boolean; targetKind: 'player' | 'object' | null; targetId: string | null; undo: PerkTargetingUndo | null } | null; shizzle: { casterId: PlayerId; level: number; stepsRemaining: number; consume: boolean; enemyUnderfoot: PlayerId | null; started: boolean; undo: PerkTargetingUndo | null } | null; mindTricks: { casterId: PlayerId; level: number; maxDiscards: number; discarded: number; revealedInstanceIds: string[]; enemyId: PlayerId; remainingEnemyIds?: PlayerId[]; enemyDiscardsRemaining: number; undo: PerkTargetingUndo | null } | null; forceDisarm: { targetId: PlayerId; cardKind?: 'attack' | 'defend'; source?: 'force-disarm' | 'teef-strike' } | null; flurry: { defenderId: PlayerId; attackerId: PlayerId; resumePhase: GamePhase; resumeDefenseCommand?: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>; remainingEnemyDiscards: number } | null; pendingManaChoice: PlayerId | null; winner: PlayerId | null; log: string[] };

// Keep ready for saved-state compatibility; Base DEF depends only on ownership and position.
export type KamelotChange = { label: string; ownerId: PlayerId; value: 1 | 2 | 3; ready: boolean };
export type GameStateWithKamelot = GameState & { kamelotChanges?: KamelotChange[] };
export type GameStateWithKamelotRemoval = GameState & { kamelotRemoval?: { playerId: PlayerId; remaining: number } | null };
export type NarrativeEffect = 'enemy-position' | 'enemy-hp' | 'copy-status' | 'self-position' | 'self-hp' | 'refuse';
export type GameStateWithNarrative = GameState & { narrativeChoice?: { id: string; kazkaId: PlayerId; resumePhase: GamePhase; selectedEffect?: 'enemy-position' | 'enemy-hp' | 'copy-status'; queuedKazkaIds?: PlayerId[] } | null };
export type GameStateWithOnceUpon = GameState & { onceUponReturn?: { playerId: PlayerId; level: number; drawnInstanceIds: string[] } | null };
export type GameStateWithMockingjay = GameState & { mockingjayNarrativeSpend?: { playerId: PlayerId; resumePhase: GamePhase } | null };
type GameStateWithManaChoiceQueue = GameState & { queuedManaChoice?: boolean };
export type BestOfThreeMode = 'duel' | 'tournament';
export type SeriesArena = Extract<ArenaId, 'nagrand' | 'trench' | 'pipe'>;
export type SeriesArenaOrder = readonly [SeriesArena, SeriesArena, SeriesArena];
export type SeriesCharacters = Record<'P1' | 'P2', readonly [HotseatCharacterId, HotseatCharacterId]>;
export type SeriesWinningSnapshot = { perkMode?: PlayerState['perkMode']; character: HotseatCharacterId; cards: CardInstance[]; spellEcho: PlayerState['spellEcho']; phase: number; usedQuestIds: string[]; progression?: QuestPhaseState['progression'][PlayerId] };
export type SeriesMatchResult = {
  match: 1 | 2 | 3; durationMs?: number; arenaId: SeriesArena; winnerId: 'P1' | 'P2'; phase: number; round: number;
  players: Record<'P1' | 'P2', { name: string; character: HotseatCharacterId; matchStats: MatchStats }>;
};
export type BestOfThreeState = {
  perkMode?: boolean;
  merylinLooks?: MerylinLooks;
  orkkLooks?: OrkkLooks;
  characterLooks?: CharacterLooks;
  startedAt?: number; endedAt?: number; mode: BestOfThreeMode; arenaOrder: SeriesArenaOrder; hotseat: boolean; match: 1 | 2 | 3;
  characters: SeriesCharacters; wins: Record<'P1' | 'P2', number>; ready: PlayerId[];
  results: SeriesMatchResult[];
  winningSnapshots: Partial<Record<'P1' | 'P2', SeriesWinningSnapshot>>;
  catchupQueue?: { playerId: PlayerId; phase: 1 | 2 | 3 }[];
};
export type CommandResult = { ok: true; state: GameState } | { ok: false; state: GameState; error: string };
export type OrkkActionEvent =
  | { playerId: PlayerId; action: 'perk-used'; cardId: 'encourage' | 'consume-rage' }
  | { playerId: PlayerId; action: 'shield-thrown'; target: Cell };
export type WizardActionEvent =
  | { playerId: PlayerId; action: 'spell-targeted'; spell: 'magic-hand' | 'arcane-missle' | 'chain-lightning' | 'fireball'; target: Cell; hold: boolean; targetKind?: 'player' | 'object'; targetId?: string }
  | { playerId: PlayerId; action: 'spell-resolved'; spell: 'magic-hand' }
  | { playerId: PlayerId; action: 'targeting-cancelled'; spell: 'magic-hand' };
export type ForcePowerActionEvent =
  | { playerId: PlayerId; action: 'power-started'; perk: 'force-throw' | 'force-pull' }
  | { playerId: PlayerId; action: 'target-confirmed'; perk: 'force-throw' | 'force-pull'; target: Cell; targetKind: 'player' | 'object'; targetId: string; resolves: boolean }
  | { playerId: PlayerId; action: 'power-resolved'; perk: 'force-throw' }
  | { playerId: PlayerId; action: 'targeting-cancelled'; perk: 'force-throw' | 'force-pull' };
export type SpectreActionEvent = { playerId: PlayerId; action: 'consume-replica' };
export type PerkUseEvent = { playerId: PlayerId; cardId: CardTypeId; name: string; level?: 1 | 2 | 3; targetId?: PlayerId };

export function perkUseEventForCommand(state: GameState, command: GameCommand): PerkUseEvent | null {
  const player = state.players[command.playerId];
  if (!player) return null;
  let instance: CardInstance | null = null;
  let level: 1 | 2 | 3 | undefined;
  if (command.type === 'play-perk') {
    instance = player.hand.find((card) => card.instanceId === command.cardInstanceId) ?? null;
    const definition = instance ? cardDefinition(instance) : null;
    if (definition?.levelEffects) level = 1;
  } else if (command.type === 'use-echo-perk') {
    instance = player.spellEcho[command.position - 1];
    const definition = instance ? cardDefinition(instance) : null;
    if (definition?.levelEffects) level = command.position as 1 | 2 | 3;
  } else if (command.type === 'play-free-action') {
    const candidate = player.hand.find((card) => card.instanceId === command.cardInstanceId) ?? null;
    if (candidate?.cardId === 'portal') instance = candidate;
  }
  if (!instance) return null;
  const definition = cardDefinition(instance);
  if (definition.kind !== 'perk' && instance.cardId !== 'portal') return null;
  return level
    ? { playerId: player.id, cardId: instance.cardId, name: definition.name, level }
    : { playerId: player.id, cardId: instance.cardId, name: definition.name };
}

export function spectreActionEventForCommand(state: GameState, command: GameCommand): SpectreActionEvent | null {
  const player = state.players[command.playerId];
  if (!player || player.character !== 'spectre') return null;
  if (command.type !== 'play-perk' && command.type !== 'use-echo-perk') return null;
  const card = command.type === 'play-perk'
    ? player.hand.find((entry) => entry.instanceId === command.cardInstanceId)
    : player.spellEcho[command.position - 1];
  return card?.cardId === 'consume-replica' ? { playerId: command.playerId, action: 'consume-replica' } : null;
}

export function orkkActionEventForCommand(state: GameState, command: GameCommand): OrkkActionEvent | null {
  const player = state.players[command.playerId];
  if (!player || player.character !== 'orkk') return null;
  if (command.type === 'arkane-arow-target') return { playerId: command.playerId, action: 'shield-thrown', target: { ...command.to } };
  if (command.type !== 'play-perk' && command.type !== 'use-echo-perk') return null;
  const card = command.type === 'play-perk'
    ? player.hand.find((entry) => entry.instanceId === command.cardInstanceId)
    : player.spellEcho[command.position - 1];
  return card?.cardId === 'encourage' || card?.cardId === 'consume-rage'
    ? { playerId: command.playerId, action: 'perk-used', cardId: card.cardId }
    : null;
}

export function wizardActionEventForCommand(state: GameState, command: GameCommand): WizardActionEvent | null {
  const player = state.players[command.playerId];
  if (!player || player.character !== 'magician') return null;
  const playerTarget = (targetId: PlayerId) => state.players[targetId]?.position;
  const objectTarget = (targetId: string) => state.objects.find((object) => object.id === targetId)?.position;
  if (command.type === 'magic-hand-target') {
    const target = command.targetKind === 'player' ? playerTarget(command.targetId as PlayerId) : objectTarget(command.targetId);
    return target ? { playerId: command.playerId, action: 'spell-targeted', spell: 'magic-hand', target: { ...target }, hold: true, targetKind: command.targetKind, targetId: command.targetId } : null;
  }
  if (command.type === 'magic-hand-direction') return { playerId: command.playerId, action: 'spell-resolved', spell: 'magic-hand' };
  if (command.type === 'cancel-targeting' && state.magicHand?.casterId === command.playerId) return { playerId: command.playerId, action: 'targeting-cancelled', spell: 'magic-hand' };
  if (command.type === 'arcane-missle-target' || command.type === 'chain-lightning-target' || command.type === 'fireball-target') {
    const objectHit = command.targetKind === 'replica' || command.targetKind === 'object';
    const target = objectHit ? objectTarget(command.targetId) : playerTarget(command.targetId as PlayerId);
    if (!target) return null;
    const spell = command.type === 'arcane-missle-target' ? 'arcane-missle' : command.type === 'chain-lightning-target' ? 'chain-lightning' : 'fireball';
    return { playerId: command.playerId, action: 'spell-targeted', spell, target: { ...target }, hold: false, targetKind: objectHit ? 'object' : 'player', targetId: command.targetId };
  }
  return null;
}

export function forcePowerActionEventForCommand(state: GameState, command: GameCommand): ForcePowerActionEvent | null {
  const player = state.players[command.playerId];
  if (!player || player.character !== 'shinobi') return null;
  const playerTarget = (targetId: PlayerId) => state.players[targetId]?.position;
  const objectTarget = (targetId: string) => state.objects.find((object) => object.id === targetId)?.position;
  if (command.type === 'play-perk' || command.type === 'use-echo-perk') {
    const card = command.type === 'play-perk'
      ? player.hand.find((entry) => entry.instanceId === command.cardInstanceId)
      : player.spellEcho[command.position - 1];
    return card?.cardId === 'force-throw' || card?.cardId === 'force-pull'
      ? { playerId: command.playerId, action: 'power-started', perk: card.cardId }
      : null;
  }
  if (command.type === 'force-throw-target' || command.type === 'force-pull-target') {
    const target = command.targetKind === 'player' ? playerTarget(command.targetId as PlayerId) : objectTarget(command.targetId);
    if (!target) return null;
    const perk = command.type === 'force-throw-target' ? 'force-throw' : 'force-pull';
    return { playerId: command.playerId, action: 'target-confirmed', perk, target: { ...target }, targetKind: command.targetKind, targetId: command.targetId, resolves: perk === 'force-pull' };
  }
  if (command.type === 'force-throw-direction') return { playerId: command.playerId, action: 'power-resolved', perk: 'force-throw' };
  if (command.type === 'cancel-targeting') {
    if (state.forceThrow?.casterId === command.playerId) return { playerId: command.playerId, action: 'targeting-cancelled', perk: 'force-throw' };
    if (state.forcePull?.casterId === command.playerId) return { playerId: command.playerId, action: 'targeting-cancelled', perk: 'force-pull' };
  }
  return null;
}

let instanceSequence = 0;
type CombatCardForecast = { damage: Partial<Record<PlayerId, number>>; statuses: Partial<Record<PlayerId, number>>; objectHp: Record<string, number>; winnerId?: PlayerId };
const combatCardForecasts = new WeakMap<GameState, CombatCardForecast>();
let combatForecastDepth = 0;
let rulesRandomSequence = 0;
let cardDrawSequence = 0;
let planningRandomState: number | undefined;
function rulesRandom(): number {
  rulesRandomSequence++;
  if (planningRandomState === undefined) return Math.random();
  planningRandomState = (Math.imul(planningRandomState, 1664525) + 1013904223) >>> 0;
  return planningRandomState / 0x100000000;
}
function combatRandom(): number { return combatForecastDepth > 0 ? 0.5 : rulesRandom(); }
const discardBaselineByCommand = new WeakMap<GameState, Partial<Record<PlayerId, Set<string>>>>();
function woodenBox(id: string, position: Cell): BoardObject {
  return { id, name: 'Wooden Box', kind: 'wooden-box', hp: 2, maxHp: 2, position, respawnEligible: true };
}

function createInitialStateWithPlaceholder(lineup: 'orkk-vs-dummy' | 'shinobi-vs-orkk' = 'orkk-vs-dummy'): GameState {
  const legacy = lineup === 'shinobi-vs-orkk';
  const p1 = createPlayer('P1', legacy ? 'Obi Wan Shinobi' : 'Da Orkk', legacy ? 'shinobi' : 'orkk', { x: 1, y: 3 });
  const p2 = createPlayer('P2', legacy ? 'Da Orkk' : 'Obi Wan Shinobi', legacy ? 'orkk' : 'shinobi', { x: BOARD_SIZE, y: 4 });
  if (legacy) drawCards(p1, 3);
  else p2.hand.push(...p2.deck.splice(0));
  const lineupLog = legacy ? [`Da Orkk enters with his spiked iron shield equipped.`, `Obi Wan Shinobi drew an opening Hand of ${p1.hand.length} cards.`] : [`Nagrand Arena loaded: an 8 by 8 battlefield.`, `Da Orkk and Obi Wan Shinobi each enter with all 15 unique Cards in Hand.`];
  const boxSpawns = randomNagrandBoxSpawns();
  const objects: BoardObject[] = [
    ...NAGRAND_ARENA.pillars.map((label, index) => ({ id: `nagrand-pillar-${index + 1}`, name: 'Pillar - Nagrand', kind: 'wall-pillar' as const, hp: 999, maxHp: 999, position: cellFromLabel(label) })),
    ...[...NAGRAND_ARENA.boxes, ...boxSpawns].map((label, index) => woodenBox(`nagrand-box-${index + 1}`, cellFromLabel(label))),
  ];
  const elevations = Object.fromEntries(NAGRAND_ARENA.highground.map((label) => [label, 1]));
  return { matchStartedAt: Date.now(), boardSize: BOARD_SIZE, turn: 1, activePlayerId: 'P1', phase: 'active', objects, elevations, objectPushAnimations: [], spellProjectiles: [], blessingAnimations: [], pendingAttack: null, combatReveal: null, dashCancellation: null, danceThrough: null, doubleJump: null, forceThrow: null, forcePull: null, arkaneArow: null, armDaWiz: null, preparation: null, arcaneMissle: null, chainLightning: null, magicHand: null, shizzle: null, mindTricks: null, forceDisarm: null, flurry: null, pendingManaChoice: null, winner: null, players: { P1: p1, P2: p2, P3: p2 }, log: [...lineupLog, 'Nagrand Arena test duel initialized. Player 1 begins.'] };
}

function characterDisplayName(character: PlayerState['character']): string {
  if (character === 'orkk') return 'Da Orkk';
  if (character === 'shinobi') return 'Obi Wan Shinobi';
  if (character === 'magician') return 'Long Hat Logan';
  if (character === 'john-christ') return 'John Christ';
  if (character === 'spectre') return 'Spectre';
  if (character === 'wreckna') return 'Wreckna';
  if (character === 'merylin') return 'Merylin Pendragon';
  if (character === 'tsuru') return 'Tsuru';
  if (character === 'vesper') return 'Vesper';
  if (character === 'kazka') return 'Kazka';
  if (character === 'fyrebanks') return 'Fyrebanks';
  return 'Test Dummy';
}

export function createInitialState(lineup: 'orkk-vs-dummy' | 'shinobi-vs-orkk' = 'orkk-vs-dummy'): GameState {
  const state = createInitialStateWithPlaceholder(lineup);
  delete (state.players as Partial<Record<PlayerId, PlayerState>>).P3;
  (state as GameState & { roundFirstPlayerId?: PlayerId }).roundFirstPlayerId = 'P1';
  return state;
}

function lordaeronStartingObjects(): BoardObject[] {
  const boxSquares = [...LORDAERON_ARENA.boxes, randomLordaeronHighgroundBoxSpawn(rulesRandom), ...randomLordaeronInteriorBoxSpawns(rulesRandom)];
  return [
    ...LORDAERON_ARENA.pillars.map((label, index) => ({ id: `lordaeron-pillar-${index + 1}`, name: 'Pillar - Lordaeron', kind: 'wall-pillar' as const, hp: 999, maxHp: 999, position: cellFromLabel(label) })),
    ...boxSquares.map((label, index) => woodenBox(`lordaeron-box-${index + 1}`, cellFromLabel(label))),
  ];
}

export function createHotseatTestState(includeAllCharacterCards = false, playerCharacter: HotseatCharacterId = 'magician', playerCount: 2 | 3 = 3, opponentCharacter: HotseatCharacterId | 'dummy' = 'dummy'): GameState {
  const state = createInitialState();
  const characterName = characterDisplayName(playerCharacter);
  if (playerCount === 2) {
    const opponentName = characterDisplayName(opponentCharacter);
    state.players.P1 = createPlayer('P1', characterName, playerCharacter, cellFromLabel(NAGRAND_ARENA.startingSquares.P1!));
    state.players.P2 = createPlayer('P2', opponentName, opponentCharacter, cellFromLabel(NAGRAND_ARENA.startingSquares.P2!));
    delete (state.players as Partial<Record<PlayerId, PlayerState>>).P3;
    if (opponentCharacter === 'dummy') drawCards(state.players.P2, 5);
    state.activePlayerId = 'P1';
    state.log = [`${characterName} faces ${opponentName} in a 1 versus 1 hotseat match.`, 'Nagrand Arena hotseat duel initialized.'];
    if (!includeAllCharacterCards) {
      const setupPlayers = (opponentCharacter === 'dummy' ? ['P1'] : ['P1', 'P2']) as PlayerId[];
      const eligible = setupPlayers.filter((id) => state.players[id].character !== 'kazka' && state.players[id].character !== 'vesper' && state.players[id].character !== 'tsuru');
      if (eligible.length > 0) beginOpeningSetup(state, eligible, 'active');
      else announceActionQuest(state, 1);
    }
    return state;
  }
  state.boardSize = LORDAERON_ARENA.height;
  state.objects = lordaeronStartingObjects();
  state.elevations = Object.fromEntries(LORDAERON_ARENA.highground.map((label) => [label, 1]));
  state.players.P1 = createPlayer('P1', characterName, playerCharacter, cellFromLabel(LORDAERON_ARENA.startingSquares.P1!));
  const opponentName = characterDisplayName(opponentCharacter);
  state.players.P2 = createPlayer('P2', opponentName, opponentCharacter, cellFromLabel(LORDAERON_ARENA.startingSquares.P2!));
  state.players.P3 = createPlayer('P3', opponentCharacter === 'dummy' ? 'Test Dummy 2' : opponentName,
    opponentCharacter, cellFromLabel(LORDAERON_ARENA.startingSquares.P3!));
  if (opponentCharacter === 'dummy') {
    drawCards(state.players.P2, 5);
    drawCards(state.players.P3, 5);
  }
  state.activePlayerId = 'P1';
  state.log = [`${characterName} faces ${opponentCharacter === 'dummy' ? 'two Test Dummies' : `two ${opponentName} opponents`} in a three-player hotseat match.`, 'Lordaeron Arena hotseat test initialized.'];
  if (!includeAllCharacterCards) {
    const eligible = (Object.values(state.players)).filter(player => player.character !== 'dummy' && player.character !== 'kazka' && player.character !== 'vesper' && player.character !== 'tsuru');
    if (eligible.length) beginOpeningSetup(state, eligible.map(player => player.id), 'active');
    else announceActionQuest(state, 1);
  }
  return state;
}

const swampSquares = Array.from({ length: DUEL_ARENAS.swamp.width * DUEL_ARENAS.swamp.height }, (_, i) =>
  cellLabel({ x: i % DUEL_ARENAS.swamp.width + 1, y: Math.floor(i / DUEL_ARENAS.swamp.width) }))
  .filter(label => !Object.values(DUEL_ARENAS.swamp.bases).some(base => base.includes(label)));

function swampBoxes() {
  const arena = DUEL_ARENAS.swamp;
  const quarters: Cell[][] = [[], [], [], []];
  for (const label of shuffle([...swampSquares])) {
    const cell = cellFromLabel(label);
    const quarter = Number(cell.x > arena.width / 2) + 2 * Number(cell.y >= arena.height / 2);
    quarters[quarter].push(cell);
  }
  shuffle(quarters);

  // Keep the density even across the field. Diagonal neighbors can form turns
  // in the paths between boxes, while shared edges would form solid clumps.
  const boxesPerQuarter = [4, 4, 3, 3];
  const boxes: Cell[] = [];
  function place(quarter: number, remaining: number, start: number): boolean {
    if (quarter === quarters.length) return true;
    if (!remaining) return place(quarter + 1, boxesPerQuarter[quarter + 1] ?? 0, 0);
    const candidates = quarters[quarter];
    for (let i = start; i <= candidates.length - remaining; i++) {
      const cell = candidates[i];
      if (boxes.some(box => Math.abs(box.x - cell.x) + Math.abs(box.y - cell.y) === 1)) continue;
      boxes.push(cell);
      if (place(quarter, remaining - 1, i + 1)) return true;
      boxes.pop();
    }
    return false;
  }
  place(0, boxesPerQuarter[0], 0);
  return boxes.map((cell, index) => woodenBox(`swamp-box-${index + 1}`, cell));
}

export function createSwampTestState(includeAllCharacterCards = false, playerCharacter: HotseatCharacterId = 'magician', opponentCharacter: HotseatCharacterId | 'dummy' = 'dummy'): GameState {
  const state = createHotseatTestState(includeAllCharacterCards, playerCharacter, 2, opponentCharacter);
  const arena = DUEL_ARENAS.swamp;
  (state as GameState & { arenaId?: ArenaId }).arenaId = arena.id;
  state.boardSize = arena.height;
  state.objects = swampBoxes();
  state.elevations = {};
  for (const id of ['P1', 'P2'] as const) {
    state.players[id].position = cellFromLabel(arena.startingSquares[id]!);
    recordTurnStart(state.players[id], state.turn);
  }
  state.log = ['The Swamp loaded with 14 Boxes.'];
  return state;
}

export function createTrenchTestState(includeAllCharacterCards = false, playerCharacter: HotseatCharacterId = 'magician', opponentCharacter: HotseatCharacterId | 'dummy' = 'dummy'): GameState {
  const state = createHotseatTestState(includeAllCharacterCards, playerCharacter, 2, opponentCharacter);
  const boxSpawns = randomTrenchBoxSpawns();
  (state as GameState & { arenaId?: ArenaId }).arenaId = THE_TRENCH_ARENA.id;
  state.boardSize = THE_TRENCH_ARENA.height;
  state.objects = [
    ...THE_TRENCH_ARENA.pillars.map((label, index) => ({
      id: `trench-column-${index + 1}`, name: 'Pillar - Lordaeron', kind: 'wall-pillar' as const,
      hp: 999, maxHp: 999, position: cellFromLabel(label),
    })),
    ...boxSpawns.map((label, index) => woodenBox(`trench-box-${index + 1}`, cellFromLabel(label))),
  ];
  state.elevations = Object.fromEntries(THE_TRENCH_ARENA.highground.map((label) => [label, 1]));
  state.players.P1.position = cellFromLabel(THE_TRENCH_ARENA.startingSquares.P1!);
  state.players.P2.position = cellFromLabel(THE_TRENCH_ARENA.startingSquares.P2!);
  recordTurnStart(state.players.P1, state.turn);
  recordTurnStart(state.players.P2, state.turn);
  state.log = ['The Trench loaded: an 8 by 8 battlefield with 4 Boxes.', `${state.players.P1.name} starts at D1; ${state.players.P2.name} starts at E8.`];
  return state;
}

function pipeObjects(): BoardObject[] {
  return [
    ...THE_PIPE_ARENA.pillars.map((label, index) => ({ id: `pipe-column-${index + 1}`, name: 'Pipe Column', kind: 'wall-pillar' as const, hp: 999, maxHp: 999, position: cellFromLabel(label) })),
    ...THE_PIPE_ARENA.buttonSquares!.map((label, index) => ({ id: `pipe-button-${index + 1}`, name: 'Flood Button', kind: 'pipe-button' as const, hp: 999, maxHp: 999, position: cellFromLabel(label) })),
    ...[...THE_PIPE_ARENA.boxes, ...randomPipeBoxSpawns()].map((label, index) => woodenBox(`pipe-box-${index + 1}`, cellFromLabel(label))),
  ];
}

export function createPipeTestState(includeAllCharacterCards = false, playerCharacter: HotseatCharacterId = 'magician', opponentCharacter: HotseatCharacterId | 'dummy' = 'dummy'): GameState {
  const state = createHotseatTestState(includeAllCharacterCards, playerCharacter, 2, opponentCharacter);
  (state as GameState & { arenaId?: ArenaId }).arenaId = 'pipe';
  state.objects = pipeObjects();
  state.elevations = Object.fromEntries(THE_PIPE_ARENA.highground.map((label) => [label, 1]));
  state.players.P1.position = cellFromLabel(THE_PIPE_ARENA.startingSquares.P1!);
  state.players.P2.position = cellFromLabel(THE_PIPE_ARENA.startingSquares.P2!);
  recordTurnStart(state.players.P1, state.turn);
  recordTurnStart(state.players.P2, state.turn);
  state.pipeTurnIndex = 0;
  state.pipeFloodUntil = {};
  state.log = ['The Pipe loaded: six Boxes, two dry Trench zones, and two Flood Buttons.'];
  return state;
}

export function createMultiplayerState(characters: Record<PlayerId, CharacterId>, arenaId: DuelArenaId = 'nagrand'): GameState {
  // Reuse Nagrand's terrain setup while keeping its deliberately oversized test
  // hands completely separate from a real multiplayer match.
  const state = createInitialState();
  (state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack = true;
  const arena = DUEL_ARENAS[arenaId];
  const characterName = (character: CharacterId) => characterDisplayName(character);
  (state as GameState & { arenaId?: ArenaId }).arenaId = arena.id;
  state.boardSize = arena.height;
  state.objects = arena.id === 'swamp' ? swampBoxes() : arena.id === 'pipe' ? pipeObjects() : arena.id === 'trench'
    ? [
      ...arena.pillars.map((label, index) => ({ id: `trench-column-${index + 1}`, name: 'Pillar - Lordaeron', kind: 'wall-pillar' as const, hp: 999, maxHp: 999, position: cellFromLabel(label) })),
      ...randomTrenchBoxSpawns().map((label, index) => woodenBox(`trench-box-${index + 1}`, cellFromLabel(label))),
    ]
    : state.objects;
  state.elevations = Object.fromEntries(arena.highground.map((label) => [label, 1]));
  if (arena.id === 'pipe') { state.pipeTurnIndex = 0; state.pipeFloodUntil = {}; }
  state.players.P1 = createPlayer('P1', characterName(characters.P1), characters.P1, cellFromLabel(arena.startingSquares.P1!));
  state.players.P2 = createPlayer('P2', characterName(characters.P2), characters.P2, cellFromLabel(arena.startingSquares.P2!));
  state.activePlayerId = rulesRandom() < 0.5 ? 'P1' : 'P2';
  (state as GameState & { roundFirstPlayerId?: PlayerId }).roundFirstPlayerId = state.activePlayerId;
  state.log = [`${state.players.P1.name} and ${state.players.P2.name} enter ${arena.name}.`, `${state.players[state.activePlayerId].name} won the opening turn roll.`];
  beginOpeningSetup(state, ['P1', 'P2'], 'active');
  return state;
}

function createSeriesBattle(series: BestOfThreeState, characters: Record<'P1' | 'P2', HotseatCharacterId>): GameState {
  const arenaId = series.arenaOrder[series.match - 1];
  const state = series.hotseat
    ? arenaId === 'pipe' ? createPipeTestState(false, characters.P1, characters.P2)
      : arenaId === 'trench' ? createTrenchTestState(false, characters.P1, characters.P2)
      : createHotseatTestState(false, characters.P1, 2, characters.P2)
    : createMultiplayerState(characters as Record<PlayerId, CharacterId>, arenaId);
  (state as GameState & { arenaId: SeriesArena }).arenaId = arenaId;
  state.series = series;
  if (series.perkMode) enablePerkMode(state);
  if (series.merylinLooks) (state as GameState & GameStateWithMerylinLooks).merylinLooks = series.merylinLooks;
  if (series.orkkLooks) (state as GameState & GameStateWithOrkkLooks).orkkLooks = series.orkkLooks;
  if (series.characterLooks) (state as GameState & GameStateWithCharacterLooks).characterLooks = series.characterLooks;
  return state;
}

export function createBestOfThreeState(mode: BestOfThreeMode, characters: SeriesCharacters, hotseat = false, perkMode = false): GameState {
  if (mode === 'tournament' && (characters.P1[0] === characters.P1[1] || characters.P2[0] === characters.P2[1])) throw new Error('Tournament Players must choose two different Characters.');
  const arenaOrder = shuffle<SeriesArena>(['nagrand', 'trench', 'pipe']) as [SeriesArena, SeriesArena, SeriesArena];
  const series: BestOfThreeState = { startedAt: Date.now(), mode, arenaOrder, hotseat, perkMode, match: 1, characters, wins: { P1: 0, P2: 0 }, ready: [], results: [], winningSnapshots: {} };
  return createSeriesBattle(series, { P1: characters.P1[0], P2: characters.P2[0] });
}

function seriesComplete(series: BestOfThreeState): boolean {
  return series.match === 3 && series.results.length === 3 || series.results.length >= 2 && (series.wins.P1 === 2 || series.wins.P2 === 2);
}

function recordSeriesVictory(state: GameState): void {
  const series = state.series;
  const winnerId = state.winner;
  if (!series || state.phase !== 'finished' || !winnerId || (winnerId !== 'P1' && winnerId !== 'P2') || series.results.length >= series.match) return;
  const winner = state.players[winnerId];
  const phase = Math.min(3, Math.floor((state.turn - 1) / PHASE_LENGTH_ROUNDS));
  series.results.push({
    match: series.match, durationMs: state.matchStartedAt !== undefined && state.matchEndedAt !== undefined ? Math.max(0, state.matchEndedAt - state.matchStartedAt) : undefined, arenaId: series.arenaOrder[series.match - 1], winnerId, phase, round: state.turn,
    players: Object.fromEntries((['P1', 'P2'] as const).map((id) => [id, {
      name: state.players[id].name,
      character: state.players[id].character as HotseatCharacterId,
      matchStats: structuredClone(state.players[id].matchStats ?? { squaresMoved: 0, attackDamage: 0, perkDamage: 0, defensiveRetaliationDamage: 0, totalDamage: 0, hitPointsHealed: 0, combatDamageBlocked: 0, objectsDestroyed: 0 }),
    }])) as SeriesMatchResult['players'],
  });
  series.wins[winnerId] += 1;
  if (seriesComplete(series)) series.endedAt ??= state.matchEndedAt;
  series.ready = [];
  series.winningSnapshots[winnerId] = {
    character: winner.character as HotseatCharacterId,
    cards: structuredClone([...winner.deck, ...winner.hand, ...winner.discard].filter(canCarrySeriesCard)),
    spellEcho: structuredClone(winner.spellEcho),
    phase,
    usedQuestIds: [...questPhases(state).usedQuestIds],
    progression: structuredClone(questPhases(state).progression[winnerId]),
    perkMode: winner.perkMode ? structuredClone(winner.perkMode) : undefined,
  };
  state.log.unshift(`Best-of-Three: ${winner.name} won Match ${series.match}. Series ${series.wins.P1}-${series.wins.P2}.`);
}

function canCarrySeriesCard(card: CardInstance): boolean {
  return !isNegativeStatusCard(card) && !isBlessingCard(card) && card.cardId !== 'judgement'
    && (!card.oneTimeCopy || card.cardId === 'monarch-flush-perk');
}

function startDecidingMatch(state: GameState): void {
  state.turn = 1;
  state.activePlayerId = (state as GameStateWithRound).roundFirstPlayerId ?? 'P1';
  state.phase = 'active';
  delete state.series!.catchupQueue;
  state.log.unshift('Match 3 begins at Round 1 with a fresh five-Action-Quest limit.');
  announceActionQuest(state, 1);
}

function prepareDecidingMatch(state: GameState): void {
  const series = state.series!;
  const snapshots = series.winningSnapshots;
  const latestPhase = Math.max(snapshots.P1?.phase ?? 0, snapshots.P2?.phase ?? 0);
  state.turn = latestPhase * PHASE_LENGTH_ROUNDS + 1;
  const opening = state as GameStateWithOpening;
  delete opening.openingSetup;
  state.phase = 'active';
  state.activePlayerId = (state as GameStateWithRound).roundFirstPlayerId ?? 'P1';
  const phases = questPhases(state);
  phases.usedQuestIds = [];
  phases.currentQuest = null;
  phases.lastQuestWinners = [];
  delete phases.lastQuestResult;
  phases.actionDamageByPlayer = {};
  phases.turnStartedOnHighGround = {};
  phases.captureTheFlag = null;
  phases.hotPotato = null;
  for (const playerId of ['P1', 'P2'] as const) {
    const snapshot = snapshots[playerId]!;
    const player = state.players[playerId];
    // Filter again for snapshots from saved series created before this rule.
    player.deck = structuredClone(snapshot.cards.filter(canCarrySeriesCard));
    if (snapshot.perkMode) player.perkMode = { ...structuredClone(snapshot.perkMode), pendingChoices: 0 };
    player.hand = [];
    player.discard = [];
    player.spellEcho = structuredClone(snapshot.spellEcho.map((card) => card && canCarrySeriesCard(card) ? card : null)) as PlayerState['spellEcho'];
    for (const card of [...player.deck, ...player.spellEcho]) if (card) delete card.soulStrikeForcedUse;
    player.knownTopCardId = null;
    if (snapshot.progression) phases.progression[playerId] = structuredClone(snapshot.progression);
    for (let index = 0; index < 3; index++) shuffle(player.deck);
    const openingDraws = playerId === state.activePlayerId ? 3 : 4;
    drawCards(player, openingDraws);
    state.log.unshift(`${player.name} returned with ${player.deck.length + player.hand.length} Cards from their winning match and drew ${openingDraws} opening Cards.`);
  }
  series.catchupQueue = (['P1', 'P2'] as const).flatMap((playerId) => {
    if (state.players[playerId].character === 'kazka' || state.players[playerId].character === 'vesper' || state.players[playerId].character === 'tsuru') return [];
    const previousPhase = snapshots[playerId]!.phase;
    return Array.from({ length: latestPhase - previousPhase }, (_, index) => ({ playerId, phase: (previousPhase + index + 1) as 1 | 2 | 3 }));
  });
  const first = series.catchupQueue.shift();
  if (first) startPhaseReward(state, first.phase, [first.playerId]);
  else startDecidingMatch(state);
}

function readySeriesMatch(state: GameState, playerId: PlayerId): CommandResult {
  const series = state.series;
  if (!series || state.phase !== 'finished' || seriesComplete(series) || !['P1', 'P2'].includes(playerId)) return fail(state, 'No series match is waiting for readiness.');
  if (series.ready.includes(playerId)) return fail(state, 'This Player is already ready.');
  series.ready.push(playerId);
  if (series.ready.length < 2) return ok(state);
  const replay = series.results.length < series.match;
  if (replay) {
    series.ready = [];
    const characters = series.match === 3
      ? { P1: series.winningSnapshots.P1!.character, P2: series.winningSnapshots.P2!.character }
      : { P1: series.characters.P1[series.match - 1], P2: series.characters.P2[series.match - 1] };
    const next = createSeriesBattle(series, characters);
    if (series.match === 3) prepareDecidingMatch(next);
    next.log.unshift(`Best-of-Three Match ${series.match} is replayed after a draw.`);
    return ok(next);
  }
  const nextMatch = (series.match + 1) as 2 | 3;
  series.match = nextMatch;
  series.ready = [];
  const characters = nextMatch === 2
    ? { P1: series.characters.P1[1], P2: series.characters.P2[1] }
    : { P1: series.winningSnapshots.P1!.character, P2: series.winningSnapshots.P2!.character };
  const next = createSeriesBattle(series, characters);
  if (nextMatch === 3) prepareDecidingMatch(next);
  next.log.unshift(`Best-of-Three Match ${nextMatch} begins. Series ${series.wins.P1}-${series.wins.P2}.`);
  return ok(next);
}

export type LordaeronPlacementState = {
  order: PlayerId[];
  currentIndex: number;
  availableBaseIds: ('P1' | 'P2' | 'P3')[];
  claims: Partial<Record<PlayerId, 'P1' | 'P2' | 'P3'>>;
};
export type LordaeronGameState = GameState & { lordaeronPlacement?: LordaeronPlacementState };
export type OpeningSetupState = {
  pendingPlayerIds: PlayerId[];
  focusByPlayer: Partial<Record<PlayerId, 'attack' | 'defend'>>;
  after: 'active' | 'placement';
  firstPlayerId: PlayerId;
  roundOrder: PlayerId[];
};
export type GameStateWithOpening = LordaeronGameState & { openingSetup?: OpeningSetupState };
type GameStateWithRound = GameState & { roundFirstPlayerId?: PlayerId };
export type ActionQuestDefinition = {
  id: string;
  name: string;
  condition: string;
  reward: string;
  durationRounds: number;
  determineWinners?: (state: GameState, progress: Partial<Record<PlayerId, number>>) => PlayerId[];
  grantReward?: (state: GameState, winnerId: PlayerId) => void;
};
function progressLeaders(state: GameState, progress: Partial<Record<PlayerId, number>>): PlayerId[] {
  const alive = (Object.keys(state.players) as PlayerId[]).filter((id) => state.players[id].hp > 0);
  const best = Math.max(...alive.map((id) => progress[id] ?? 0));
  return alive.filter((id) => (progress[id] ?? 0) === best);
}

export const ACTION_QUEST_POOL: readonly ActionQuestDefinition[] = [
  { id: 'damage-contest', name: 'Damage Contest', condition: 'Who deals the most Damage in the next 3 Rounds.', reward: 'Fireball Card', durationRounds: 3, determineWinners: progressLeaders },
  { id: 'rabbit-run', name: 'Rabbit Run', condition: 'Most distance moved. Teleports count as 1.', reward: 'Portal Card', durationRounds: 5, determineWinners: progressLeaders },
  { id: 'provocateur', name: 'Provocateur', condition: 'Spend the most Rounds starting and ending the same turn on High Ground during the next 5 Rounds.', reward: 'Vicious Mockery +2', durationRounds: 5, determineWinners: progressLeaders },
  { id: 'capture-the-flag', name: 'The Conqueror', condition: "Take an enemy Flag and start a turn on one of your original Base Squares during the next 5 Rounds. At the Round limit, any enemy Flag carrier on an original Base Square qualifies. Kamelot-created Base Squares do not count. Multiple qualifiers draw. A defeated carrier drops the Flag on their Square.", reward: 'The Banner', durationRounds: 5 },
  { id: 'tank-junior', name: 'Tank Junior', condition: 'Block the most Damage in combat during the next 4 Rounds. Defend Value and damage prevented by Defend Card effects both count.', reward: 'Mythril Helmet', durationRounds: 4, determineWinners: progressLeaders, grantReward: (state, winnerId) => state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'mythril-helmet', revealedToOpponent: true }) },
  { id: 'the-elephant', name: 'The Elephant', condition: 'Destroy the most Objects during the next 4 Rounds.', reward: 'Boomerang', durationRounds: 4, determineWinners: progressLeaders, grantReward: (state, winnerId) => state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'boomerang' }) },
  { id: 'the-gambler', name: 'The Gambler', condition: 'Add the most Cards to your Discard Deck by any means during the next 3 Rounds. Removed Cards do not count.', reward: 'Monarch Flush', durationRounds: 3, determineWinners: progressLeaders, grantReward: (state, winnerId) => state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'monarch-flush' }) },
  { id: 'the-spy', name: 'The Spy', condition: 'Finish the most turns on an enemy Base Square during the next 4 Rounds.', reward: 'Feint', durationRounds: 4, determineWinners: progressLeaders, grantReward: (state, winnerId) => state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'feint', revealedToOpponent: false }) },
  { id: 'hot-potato', name: 'The Hot Potato', condition: 'Steal Potato with a successful Attack. Last one with Potato in 4 Rounds wins.', reward: 'Sweet Potato', durationRounds: 4, determineWinners: (state) => { const carrierId = questPhases(state).hotPotato?.carrierId; return carrierId && state.players[carrierId]?.hp > 0 ? [carrierId] : []; } },
];
export type QuestPhaseState = {
  actionDamageByPlayer: Partial<Record<PlayerId, number>>;
  usedQuestIds: string[];
  currentQuest: { id: string; announcedRound: number; endsAfterRound: number; winners: PlayerId[]; progress: Partial<Record<PlayerId, number>> } | null;
  lastQuestWinners: PlayerId[];
  lastQuestResult?: { questId: string; winners: PlayerId[]; turn: number; activePlayerId: PlayerId };
  progression: Partial<Record<PlayerId, { initialFocus: 'attack' | 'defend'; chosenFocusCard: CardTypeId }>>;
  phaseReward: {
    phase: 1 | 2 | 3;
    pendingPlayerIds: PlayerId[];
    completedPlayerIds?: PlayerId[];
    playerProgress?: Partial<Record<PlayerId, {
      selectedCardId?: CardTypeId;
      selectedCardInstanceId?: string;
      phaseThreeDuplicated?: boolean;
      phaseThreeRemoved?: boolean;
    }>>;
    /** Legacy single-player fields retained for in-progress saved states. */
    selectedCardId?: CardTypeId;
    selectedCardInstanceId?: string;
    phaseThreeDuplicated?: boolean;
    phaseThreeRemoved?: boolean;
  } | null;
  turnStartedOnHighGround: Partial<Record<PlayerId, boolean>>;
  captureTheFlag?: { flags: { id: string; ownerId: PlayerId; homeSquares: [Cell, Cell]; homeAnchor: { x: number; y: number }; status: 'home' | 'carried' | 'dropped' | 'captured'; carrierId: PlayerId | null; droppedAt: Cell | null; grabbedFromHome: boolean }[] } | null;
  objectEffectsThisTurn?: Record<string, number>;
  objectRespawns?: { dueRound: number | null }[];
  hotPotato?: { anchor: { x: number; y: number }; carrierId: PlayerId | null; endDiscardCompletedTurn?: string } | null;
};

export const PHASE_LENGTH_ROUNDS = 5;
export const MAX_ACTION_QUESTS = 5;
function completedPhaseAtRoundStart(round: number): number | null {
  if (round <= 1 || (round - 1) % PHASE_LENGTH_ROUNDS !== 0) return null;
  return (round - 1) / PHASE_LENGTH_ROUNDS;
}
export type GameStateWithQuestPhases = GameStateWithOpening & { questPhases?: QuestPhaseState };

function questPhases(state: GameState): QuestPhaseState {
  const extended = state as GameStateWithQuestPhases;
  const phases = extended.questPhases ??= { actionDamageByPlayer: {}, usedQuestIds: [], currentQuest: null, lastQuestWinners: [], progression: {}, phaseReward: null, turnStartedOnHighGround: {}, captureTheFlag: null };
  phases.turnStartedOnHighGround ??= {};
  phases.captureTheFlag ??= null;
  if (phases.captureTheFlag && !Array.isArray((phases.captureTheFlag as { flags?: unknown }).flags)) phases.captureTheFlag = { flags: createCaptureFlags(state) };
  phases.objectEffectsThisTurn ??= {};
  phases.objectRespawns ??= [];
  phases.hotPotato ??= null;
  return phases;
}

function createCaptureFlags(state: GameState): NonNullable<QuestPhaseState['captureTheFlag']>['flags'] {
  return (Object.keys(state.players) as PlayerId[])
    .filter((id) => state.players[id].hp > 0 && state.players[id].character !== 'dummy')
    .flatMap((ownerId) => {
      const squares = [...originalOwnedBaseSquares(state, ownerId)].map(cellFromLabel);
      if (squares.length < 2) return [];
      const homeSquares: [Cell, Cell] = [{ ...squares[0] }, { ...squares[1] }];
      return [{ id: `capture-flag-${ownerId}`, ownerId, homeSquares, homeAnchor: { x: (homeSquares[0].x + homeSquares[1].x) / 2, y: (homeSquares[0].y + homeSquares[1].y) / 2 }, status: 'home' as const, carrierId: null, droppedAt: null, grabbedFromHome: false }];
    });
}

function updateCaptureTheFlag(state: GameState, playerId: PlayerId, destination: Cell) {
  const phases = questPhases(state);
  const capture = phases.currentQuest?.id === 'capture-the-flag' ? phases.captureTheFlag : null;
  if (!capture) return;
  for (const flag of capture.flags) {
    if (flag.status === 'carried' || flag.status === 'captured') continue;
    const atHomeSquare = flag.ownerId !== playerId && flag.status === 'home' && !flag.grabbedFromHome && flag.homeSquares.some((cell) => cell.x === destination.x && cell.y === destination.y);
    const atDroppedSquare = flag.status === 'dropped' && flag.droppedAt?.x === destination.x && flag.droppedAt.y === destination.y;
    if (!atHomeSquare && !atDroppedSquare) continue;
    flag.status = 'carried'; flag.carrierId = playerId; flag.droppedAt = null; flag.grabbedFromHome = true;
    phases.currentQuest!.progress[playerId] = 1;
    state.log.unshift(`${state.players[playerId].name} grabbed ${state.players[flag.ownerId].name}'s Flag and must return it to their Base.`);
  }
}

function resolveCaptureTheFlagAtTurnStart(state: GameState) {
  const phases = questPhases(state);
  if (phases.currentQuest?.id !== 'capture-the-flag' || !phases.captureTheFlag) return;
  const qualifyingFlags = phases.captureTheFlag.flags.filter((flag) => {
    if (flag.status !== 'carried' || !flag.carrierId || flag.ownerId === flag.carrierId) return false;
    const carrier = state.players[flag.carrierId];
    return Boolean(carrier?.hp > 0 && originalOwnedBaseSquares(state, carrier.id).has(cellLabel(carrier.position)));
  });
  const reachedRoundLimit = state.turn > phases.currentQuest.endsAfterRound;
  if (!reachedRoundLimit && !qualifyingFlags.some((flag) => flag.carrierId === state.activePlayerId)) return;
  const winners = [...new Set(qualifyingFlags.map((flag) => flag.carrierId!))];
  if (winners.length === 0) return;
  for (const flag of qualifyingFlags) {
    flag.status = 'captured';
    flag.carrierId = null;
  }
  phases.currentQuest.winners = winners;
  for (const winnerId of winners) phases.currentQuest.progress[winnerId] = 2;
  state.log.unshift(winners.length > 1
    ? `${winners.map((id) => state.players[id].name).join(' and ')} carried enemy Flags on their own Bases at ${reachedRoundLimit ? 'the Round-limit' : 'a turn-start'} check, drawing The Conqueror.`
    : `${state.players[winners[0]].name} carried an enemy Flag on their Base at ${reachedRoundLimit ? 'the Round-limit' : 'a turn-start'} check and completed The Conqueror.`);
  resolveCurrentActionQuest(state);
}

function recordQuestMovement(state: GameState, playerId: PlayerId, amount: number, teleport = false, destination?: Cell) {
  if (!teleport && amount > 0 && state.players[playerId]) ensureMatchStats(state.players[playerId]).squaresMoved += amount;
  const current = questPhases(state).currentQuest;
  if (destination) updateCaptureTheFlag(state, playerId, destination);
  if (destination && !teleport) collectHotPotato(state, playerId, destination);
  if (current?.id !== 'rabbit-run' || amount <= 0) return;
  current.progress[playerId] = (current.progress[playerId] ?? 0) + (teleport ? 1 : amount);
}

function isGuardianWall(object: BoardObject): boolean { return object.kind === 'spirit-guardian' && (object.guardianLevel ?? 1) >= 2; }
function isWallObject(object: BoardObject): boolean { return object.kind === 'wall-pillar' || object.kind === 'orkk-shield' || object.kind === 'spectre-replica' || object.kind === 'tomb' || isGuardianWall(object); }
export function spectreReplica(state: GameState, ownerId: PlayerId): BoardObject | undefined {
  return state.objects.find((object) => object.kind === 'spectre-replica' && object.ownerId === ownerId);
}
export function spectreReplicas(state: GameState, ownerId: PlayerId): BoardObject[] {
  return state.objects.filter((object) => object.kind === 'spectre-replica' && object.ownerId === ownerId);
}

type CharacterBody = { kind: 'player' | 'replica'; id: string; ownerId: PlayerId; position: Cell; name: string };

function characterBodies(state: GameState): CharacterBody[] {
  const players = Object.values(state.players)
    .filter((player) => player.hp > 0)
    .map((player): CharacterBody => ({ kind: 'player', id: player.id, ownerId: player.id, position: player.position, name: player.name }));
  const replicas = state.objects
    .filter((object) => object.kind === 'spectre-replica' && object.ownerId && state.players[object.ownerId]?.hp > 0)
    .map((object): CharacterBody => ({ kind: 'replica', id: object.id, ownerId: object.ownerId!, position: object.position, name: object.name }));
  return [...players, ...replicas];
}

function enemyBodies(state: GameState, ownerId: PlayerId): CharacterBody[] {
  return characterBodies(state).filter((body) => body.ownerId !== ownerId);
}

function characterBody(state: GameState, kind: 'player' | 'replica' | undefined, id: string): CharacterBody | undefined {
  return characterBodies(state).find((body) => body.kind === (kind ?? 'player') && body.id === id);
}
export function isShadowCloakedPerkTarget(state: GameState, kind: 'player' | 'replica' | 'object', id: string): boolean {
  const replica = kind === 'player' ? undefined : state.objects.find((object) => object.id === id && object.kind === 'spectre-replica');
  const owner = kind === 'player' ? state.players[id as PlayerId] : replica?.ownerId ? state.players[replica.ownerId] : undefined;
  return Boolean(owner?.spectreShadowCloakActive);
}

function enemyBodyAt(state: GameState, ownerId: PlayerId, cell: Cell): CharacterBody | undefined {
  return enemyBodies(state, ownerId).find((body) => body.position.x === cell.x && body.position.y === cell.y);
}

function damageCharacterBody(state: GameState, body: CharacterBody, amount: number, collision: boolean, sourceId: PlayerId, sourceKind: 'attack' | 'perk' | 'defense' | 'other', bypassTombProtection = false): number {
  const target = state.players[body.ownerId];
  return dealDamage(state, target, amount, collision, sourceId, sourceKind, false, bypassTombProtection);
}

function combatDamageCharacterBody(state: GameState, body: CharacterBody, amount: number, sourceId: PlayerId, sourceKind: 'attack' | 'defense', collision = false, bypassTombProtection = false): number {
  return dealCombatCardEffectDamage(state, state.players[body.ownerId], amount, sourceId, sourceKind, collision, bypassTombProtection);
}

function pushEntityForBody(body: CharacterBody): PushEntity {
  return { kind: body.kind === 'replica' ? 'object' : 'player', id: body.id, position: body.position };
}
function attackedSpectreReplica(state: GameState, pending: PendingAttack): BoardObject | undefined {
  if (pending.defenderBody !== 'replica') return undefined;
  const replicas = spectreReplicas(state, pending.defenderId);
  return replicas.find((replica) => replica.id === pending.defenderReplicaId)
    ?? replicas.find((replica) => pending.defenderPosition && replica.position.x === pending.defenderPosition.x && replica.position.y === pending.defenderPosition.y)
    ?? replicas[0];
}
function attackingSpectreReplica(state: GameState, pending: PendingAttack): BoardObject | undefined {
  if (pending.attackerBody !== 'replica') return undefined;
  const replicas = spectreReplicas(state, pending.attackerId);
  return replicas.find((replica) => replica.id === pending.attackerReplicaId)
    ?? replicas.find((replica) => pending.attackerPosition && replica.position.x === pending.attackerPosition.x && replica.position.y === pending.attackerPosition.y)
    ?? replicas[0];
}
function echoStrikeVictims(state: GameState, ownerId: PlayerId): CharacterBody[] {
  const replicas = spectreReplicas(state, ownerId);
  return enemyBodies(state, ownerId).filter((body) =>
    replicas.some((replica) => distance(body.position, replica.position) === 1)
  );
}
function createSpectreReplica(state: GameState, ownerId: PlayerId, position: Cell, spectreOnBoxId: string | null = null): BoardObject {
  const replica: BoardObject = { id: `${ownerId}-spectre-replica-${++instanceSequence}`, name: `${state.players[ownerId].name}'s Replica`, kind: 'spectre-replica', ownerId, hp: 999, maxHp: 999, position: { ...position }, spectreOnBoxId };
  state.objects.push(replica);
  return replica;
}
function moveBoardObject(state: GameState, object: BoardObject, position: Cell, path: Cell[] = [position]) {
  if (isImmovableObject(object)) return;
  if (object.kind === 'spectre-replica' && object.ownerId) {
    for (const cell of path) {
      if (cellLabel(object.position) === cellLabel(cell)) continue;
      object.position = { ...cell };
      resolveFlameWardMovement(state, { kind: 'replica', id: object.id, ownerId: object.ownerId, position: object.position, name: object.name });
      if (state.players[object.ownerId].hp <= 0 || state.phase === 'finished') return;
    }
  }
  object.position = { ...position };
  if (object.kind === 'tomb') {
    for (const player of Object.values(state.players)) if (player.wrecknaInsideTombId === object.id) moveCharacterTo(state, player, position, path);
  }
  for (const replica of state.objects.filter((candidate) => candidate.kind === 'spectre-replica' && candidate.spectreOnBoxId)) {
    const support = state.objects.find((candidate) => candidate.id === replica.spectreOnBoxId && candidate.kind === 'wooden-box');
    if (!support || support.position.x !== replica.position.x || support.position.y !== replica.position.y) replica.spectreOnBoxId = null;
  }
}
function createOrReplaceSpectreReplica(state: GameState, ownerId: PlayerId, position: Cell, spectreOnBoxId: string | null = null): BoardObject {
  state.objects = state.objects.filter((object) => object.kind !== 'spectre-replica' || object.ownerId !== ownerId);
  return createSpectreReplica(state, ownerId, position, spectreOnBoxId);
}
function segmentIntersectsTileInterior(from: Cell, to: Cell, tile: Cell): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return false;
  let entry = 0;
  let exit = 1;
  for (const [origin, delta, min, max] of [[from.x, dx, tile.x - 0.5, tile.x + 0.5], [from.y, dy, tile.y - 0.5, tile.y + 0.5]] as const) {
    if (delta === 0) {
      if (origin <= min || origin >= max) return false;
      continue;
    }
    const first = (min - origin) / delta;
    const second = (max - origin) / delta;
    entry = Math.max(entry, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
  }
  return entry < exit && exit > 0 && entry < 1;
}

function enemiesBetweenCells(state: GameState, playerId: PlayerId, from: Cell, to: Cell): CharacterBody[] {
  return enemyBodies(state, playerId).filter((enemy) => segmentIntersectsTileInterior(from, to, enemy.position));
}

function characterBodyKey(body: CharacterBody): string {
  return `${body.kind}:${body.id}`;
}

function resolveRelocateTetherMovementDamage(state: GameState, player: PlayerState, origin: Cell, movementCells: Cell[]): void {
  const replicaId = player.spectreRelocateTetherReplicaId;
  if (player.character !== 'spectre' || !replicaId || movementCells.length === 0) return;
  const replica = state.objects.find((object) => object.id === replicaId && object.kind === 'spectre-replica' && object.ownerId === player.id);
  if (!replica) return;
  let intersecting = new Set(enemiesBetweenCells(state, player.id, origin, replica.position).map(characterBodyKey));
  const damagedNames: string[] = [];
  for (const cell of movementCells) {
    const victims = enemiesBetweenCells(state, player.id, cell, replica.position);
    for (const victim of victims) {
      const key = characterBodyKey(victim);
      if (intersecting.has(key)) continue;
      damageCharacterBody(state, victim, 1, false, player.id, 'perk');
      damagedNames.push(victim.name);
    }
    intersecting = new Set(victims.map(characterBodyKey));
  }
  if (damagedNames.length > 0) state.log.unshift(`Relocate's moving tether dealt 1 Damage to ${damagedNames.join(', ')} when it newly intersected ${damagedNames.length === 1 ? 'their tile' : 'their tiles'}.`);
}
function destroySpectreReplica(state: GameState, ownerId: PlayerId): Cell | null {
  const replica = spectreReplica(state, ownerId);
  if (!replica) return null;
  state.objects = state.objects.filter((object) => object.id !== replica.id);
  return { ...replica.position };
}
function destroySpectreReplicaById(state: GameState, ownerId: PlayerId, replicaId: string): Cell | null {
  const replica = state.objects.find((object) => object.id === replicaId && object.kind === 'spectre-replica' && object.ownerId === ownerId);
  if (!replica) return null;
  state.objects = state.objects.filter((object) => object.id !== replica.id);
  return { ...replica.position };
}
type SpectreTargetingState = GameState & {
  spectreReplicaPlacement?: { casterId: PlayerId; level: number; range: number; source: 'replicate' | 'split'; origin?: Cell; undo: PerkTargetingUndo | null } | null;
  spectrePerkOrigin?: { casterId: PlayerId; perkId: 'shadow-dagger' | 'relocate' | 'devour'; level: number; origin: 'spectre' | 'replica'; replicaId: string | null; undo: PerkTargetingUndo | null } | null;
  spectreShadow?: { casterId: PlayerId; level: number; origin?: 'spectre' | 'replica'; originPosition?: Cell; trail: Cell[]; undo: PerkTargetingUndo | null } | null;
  spectreStatusChoice?: { playerId: PlayerId; mode: 'relocate' | 'anguish'; attackerId?: PlayerId } | null;
  pendingAnguish?: { defenderId: PlayerId; attackerId: PlayerId; sufferedDamage: boolean } | null;
  pendingSplit?: { defenderId: PlayerId; origin: Cell } | null;
};
export function activeWrecknaPhylactery(state: GameState, playerId: PlayerId, type: PhylacteryType): BoardObject | undefined {
  if (state.players[playerId]?.traitBlocked) return undefined;
  return state.objects.find((object) => object.phylacteryOwnerId === playerId && object.phylacteryType === type);
}
const MAX_ACTIVE_PHYLACTERIES = 2;
const TOMB_ENTRY_COST = 2;
export type NecronomiconPlacementState = { necronomiconExtraTomb?: { casterId: PlayerId; origin: Cell } | null };
export function availableNecronomiconTombSquares(state: GameState): Cell[] {
  const choice = (state as GameState & NecronomiconPlacementState).necronomiconExtraTomb;
  if (!choice) return [];
  const squares: Cell[] = [];
  for (let x = 1; x <= boardWidth(state); x++) for (let y = 0; y < boardHeight(state); y++) {
    const cell = { x, y };
    if (distance(choice.origin, cell) !== 1) continue;
    if (state.objects.some(object => distance(object.position, cell) === 0)) continue;
    if (Object.values(state.players).some(player => distance(player.position, cell) === 0)) continue;
    squares.push(cell);
  }
  return squares;
}
function activeWrecknaPhylacteryCount(state: GameState, playerId: PlayerId): number {
  return state.objects.filter((object) => object.phylacteryOwnerId === playerId && Boolean(object.phylacteryType)).length;
}
/** Each active Phylactery makes entering a Tomb 1 MOV cheaper: 2, then 1, then free. */
export function wrecknaTombEntryCost(state: GameState, playerId: PlayerId): number {
  return Math.max(0, TOMB_ENTRY_COST - activeWrecknaPhylacteryCount(state, playerId));
}
/** MOV to enter the Tomb on an adjacent Square, or null when Wreckna cannot step in. Moving between adjacent Tombs is always free. */
export function wrecknaTombMoveCost(state: GameState, player: PlayerState, to: Cell): number | null {
  if (player.character !== 'wreckna' || player.traitBlocked || distance(player.position, to) !== 1) return null;
  const tomb = state.objects.find((object) => object.kind === 'tomb' && distance(object.position, to) === 0);
  if (!tomb || tomb.id === player.wrecknaInsideTombId) return null;
  const inside = state.objects.some((object) => object.id === player.wrecknaInsideTombId && object.kind === 'tomb');
  if (inside && !isForbiddenHighGroundStep(state, player.position, to)) return 0;
  const path = movementPath(state, player, to);
  // A Tomb that needs a detour, such as one up a Trench wall, keeps the full price: Phylacteries never pay for walking.
  return path.length === 0 ? null : path.length === 1 ? wrecknaTombEntryCost(state, player.id) : TOMB_ENTRY_COST;
}
function isEmptyTombSquare(state: GameState, position: Cell): boolean {
  return !state.objects.some((object) => distance(object.position, position) === 0)
    && !Object.values(state.players).some((player) => distance(player.position, position) === 0);
}

export function createWrecknaTomb(state: GameState, ownerId: PlayerId, position: Cell): BoardObject | null {
  if (!isEmptyTombSquare(state, position)) return null;
  const tomb: BoardObject = { id: `${ownerId}-tomb-${++instanceSequence}`, name: "Wreckna's Tomb", kind: 'tomb', ownerId, hp: 3, maxHp: 3, position: { ...position }, heavy: true };
  state.objects.push(tomb);
  state.log.unshift(`${state.players[ownerId].name} created a Tomb at ${cellLabel(position)}.`);
  return tomb;
}

function createRandomWrecknaTomb(state: GameState, ownerId: PlayerId): void {
  const squares: Cell[] = [];
  for (let x = 1; x <= boardWidth(state); x++) for (let y = 0; y < boardHeight(state); y++) {
    const position = { x, y };
    if (isEmptyTombSquare(state, position)) squares.push(position);
  }
  if (squares.length === 0) {
    state.log.unshift('Curse could not create a Tomb because no empty Square was available.');
    return;
  }
  createWrecknaTomb(state, ownerId, squares[Math.floor(rulesRandom() * squares.length)]);
}
function availableWrecknaTombSquares(state: GameState, ownerId: PlayerId): Cell[] {
  const owner = state.players[ownerId];
  const squares: Cell[] = [];
  for (let x = 1; x <= boardWidth(state); x++) for (let y = 0; y < boardHeight(state); y++) {
    const position = { x, y };
    if (!wrecknaPerkTargetInRange(state, owner, position)) continue;
    if (state.objects.some((object) => object.position.x === x && object.position.y === y)) continue;
    if (Object.values(state.players).some((player) => player.hp > 0 && player.position.x === x && player.position.y === y)) continue;
    squares.push(position);
  }
  return squares;
}
type WrecknaChoiceState = GameState & { wrecknaWisdom?: { playerId: PlayerId } | null; wrecknaPhylacteryChoice?: { casterId: PlayerId; objectId: string; availableTypes: PhylacteryType[]; sacrificeHp: number; sacrificeTombId?: string; replacementRequired?: boolean; selectedType?: PhylacteryType; dakkothTombCost?: boolean; resumePhase?: GamePhase } | null; testPhylactery?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null; resumePhase?: GamePhase; source?: 'immortality' } | null; sacrificeTomb?: { casterId: PlayerId; resumePhase: GamePhase } | null; lichdom?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null; stage: 'target' | 'phylactery' | 'copy' } | null; dakkoth?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null; stage: 'tomb' | 'sacrifice' | 'replacement-sacrifice' | 'target' | 'phylactery'; replacementTombCost?: boolean } | null; sap?: { casterId: PlayerId; level: number; range: number; targetId?: PlayerId; targetKind?: 'player' | 'replica'; undo: PerkTargetingUndo | null } | null; necronomicon?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null; stage: 'tomb' | 'phylactery'; tombObjectId?: string } | null; decay?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null; targetId?: PlayerId; remaining: number } | null };

/** Dakkoth level 2 creates another Tomb instead of infusing: by choice with two active Phylacteries, otherwise only when no Object in range can be infused. */
export function dakkothExtraTombAvailable(state: GameState): boolean {
  const pending = (state as WrecknaChoiceState).dakkoth;
  if ((state.phase as string) !== 'choosing-dakkoth-phylactery-target' || pending?.stage !== 'target') return false;
  const caster = state.players[pending.casterId];
  return activeWrecknaPhylacteryCount(state, caster.id) >= MAX_ACTIVE_PHYLACTERIES
    || !state.objects.some((object) => testPhylacteryObjectCanBeInfused(object) && wrecknaPerkTargetInRange(state, caster, object.position));
}

type PrivateNoticeState = GameState & { privateNotice?: { id: string; playerId: PlayerId; message: string; createdAt: number } | null };
export function beginWrecknaPhylacteryChoice(state: GameState, casterId: PlayerId, objectId: string, sacrifice: { hp?: number; tombObjectId?: string } = {}): CommandResult {
  const caster = state.players[casterId];
  const object = state.objects.find((entry) => entry.id === objectId);
  if (caster?.character !== 'wreckna') return fail(state, 'Only Wreckna can create a Phylactery.');
  if (!object || isFixedWallObject(object) || object.kind === 'spirit-guardian' || object.kind === 'orkk-shield' || object.phylacteryType) return fail(state, 'A Phylactery requires an uninfused Object other than a Column, Flood Button, or Da Orkk\'s Shield.');
  const replacementRequired = activeWrecknaPhylacteryCount(state, casterId) >= MAX_ACTIVE_PHYLACTERIES;
  // Dakkoth may also move one of the two active powers to the new Object.
  const canTransfer = replacementRequired && (state as WrecknaChoiceState).dakkoth?.casterId === casterId;
  const availableTypes = (['might', 'wisdom', 'ritual'] as PhylacteryType[]).filter((type) => canTransfer || !state.objects.some((entry) => entry.phylacteryOwnerId === casterId && entry.phylacteryType === type));
  if (availableTypes.length === 0) {
    state.log.unshift(`${caster.name} already has all three Phylactery types active; no new Object was infused.`);
    return ok(state);
  }
  const ritualActive = Boolean(activeWrecknaPhylactery(state, casterId, 'ritual'));
  if (!ritualActive && !replacementRequired) {
    const hpCost = Math.max(0, sacrifice.hp ?? 0);
    if (hpCost >= caster.hp) return fail(state, 'Wreckna cannot sacrifice enough HP to defeat himself.');
    const tomb = sacrifice.tombObjectId ? state.objects.find((entry) => entry.id === sacrifice.tombObjectId && entry.kind === 'tomb' && entry.ownerId === casterId) : null;
    if (sacrifice.tombObjectId && !tomb) return fail(state, 'That Tomb cannot be sacrificed.');
    caster.hp -= hpCost;
    if (tomb) destroyObject(state, tomb.id, casterId, 'a Phylactery sacrifice');
  } else if (ritualActive) state.log.unshift(`Phylactery of Ritual ignored the Phylactery creation HP or Tomb sacrifice; replacing an active Phylactery still requires destroying it.`);
  const extended = state as WrecknaChoiceState;
  extended.wrecknaPhylacteryChoice = { casterId, objectId, availableTypes, sacrificeHp: ritualActive ? 0 : Math.max(0, sacrifice.hp ?? 0), sacrificeTombId: ritualActive ? undefined : sacrifice.tombObjectId, replacementRequired, dakkothTombCost: replacementRequired && Boolean(extended.dakkoth?.replacementTombCost) };
  state.phase = 'choosing-wreckna-phylactery';
  return ok(state);
}

function resolveWrecknaPhylacteryChoice(state: GameState, playerId: PlayerId, type: PhylacteryType): CommandResult {
  const extended = state as WrecknaChoiceState;
  const choice = extended.wrecknaPhylacteryChoice;
  if (state.phase !== 'choosing-wreckna-phylactery' || !choice || choice.casterId !== playerId) return fail(state, 'No Phylactery type choice is pending.');
  if (!choice.availableTypes.includes(type)) return fail(state, 'That Phylactery type is already active.');
  if (choice.replacementRequired) {
    const source = state.objects.find((entry) => entry.phylacteryOwnerId === playerId && entry.phylacteryType === type);
    if (source) return transferWrecknaPhylactery(state, playerId, source, type);
    choice.selectedType = type;
    state.phase = 'choosing-wreckna-phylactery-replace' as GamePhase;
    state.log.unshift(`Choose one of ${state.players[playerId].name}'s active Phylacteries anywhere on the board to destroy, or cancel creation.`);
    return ok(state);
  }
  return finishWrecknaPhylacteryChoice(state, playerId, type);
}

/** The old Object stays on the board without its power. Infusing the new one keeps Dakkoth's usual Tomb cost. */
function transferWrecknaPhylactery(state: GameState, playerId: PlayerId, source: BoardObject, type: PhylacteryType): CommandResult {
  const extended = state as WrecknaChoiceState;
  const choice = extended.wrecknaPhylacteryChoice!;
  const caster = state.players[playerId];
  if (choice.dakkothTombCost && !state.objects.some((entry) => entry.kind === 'tomb' && entry.ownerId === playerId && entry.id !== choice.objectId && wrecknaPerkTargetInRange(state, caster, entry.position))) return fail(state, 'Dakkoth needs another Tomb within range for its creation cost.');
  delete source.phylacteryType;
  delete source.phylacteryOwnerId;
  state.log.unshift(`${caster.name} drew the Phylactery of ${type[0].toUpperCase()}${type.slice(1)} out of ${source.name} at ${cellLabel(source.position)} to transfer it.`);
  if (!choice.dakkothTombCost) return finishWrecknaPhylacteryChoice(state, playerId, type);
  choice.selectedType = type;
  extended.dakkoth!.stage = 'replacement-sacrifice';
  state.phase = 'choosing-dakkoth-tomb-sacrifice' as GamePhase;
  return ok(state);
}

function finishWrecknaPhylacteryChoice(state: GameState, playerId: PlayerId, type: PhylacteryType): CommandResult {
  const extended = state as WrecknaChoiceState;
  const choice = extended.wrecknaPhylacteryChoice;
  if (!choice || choice.casterId !== playerId) return fail(state, 'No Phylactery choice is pending.');
  if (activeWrecknaPhylacteryCount(state, playerId) >= MAX_ACTIVE_PHYLACTERIES) return fail(state, `Wreckna can have no more than ${MAX_ACTIVE_PHYLACTERIES} active Phylacteries.`);
  const object = state.objects.find((entry) => entry.id === choice.objectId);
  if (!object || object.phylacteryType || isFixedWallObject(object) || object.kind === 'spirit-guardian' || object.kind === 'orkk-shield') return fail(state, 'The Object selected for infusion is unavailable.');
  object.phylacteryType = type; object.phylacteryOwnerId = playerId;
  const restored = object.kind === 'tomb' && object.hp < object.maxHp;
  if (restored) object.hp = object.maxHp = 3;
  const resumePhase = choice.resumePhase ?? 'active';
  extended.wrecknaPhylacteryChoice = null; state.phase = resumePhase;
  state.log.unshift(`${state.players[playerId].name} infused ${object.name} as a Phylactery of ${type[0].toUpperCase()}${type.slice(1)}${restored ? ' and restored the damaged Tomb' : ''}.`);
  if (extended.lichdom?.casterId === playerId && extended.lichdom.stage === 'phylactery') completeLichdomAfterPhylactery(state, playerId);
  if (extended.dakkoth?.casterId === playerId && extended.dakkoth.stage === 'phylactery') completeDakkoth(state, playerId);
  if (extended.necronomicon?.casterId === playerId && extended.necronomicon.stage === 'phylactery') completeNecronomiconAfterPhylactery(state, playerId);
  return ok(state);
}

function declineWrecknaPhylacteryChoice(state: GameState, playerId: PlayerId): CommandResult {
  const extended = state as WrecknaChoiceState;
  if ((state.phase as string) === 'choosing-dakkoth-phylactery-target' && extended.dakkoth?.casterId === playerId && extended.dakkoth.replacementTombCost !== undefined) {
    state.log.unshift(`${state.players[playerId].name} declined Dakkoth's Phylactery replacement.`);
    completeDakkoth(state, playerId);
    return ok(state);
  }
  const choice = extended.wrecknaPhylacteryChoice;
  if (!choice?.replacementRequired || choice.casterId !== playerId || !['choosing-wreckna-phylactery', 'choosing-wreckna-phylactery-replace'].includes(state.phase)) return fail(state, 'No replacement Phylactery can be cancelled.');
  extended.wrecknaPhylacteryChoice = null;
  state.phase = choice.resumePhase ?? 'active';
  state.log.unshift(`${state.players[playerId].name} cancelled Phylactery creation; both active Phylacteries remain.`);
  if (extended.lichdom?.casterId === playerId && extended.lichdom.stage === 'phylactery') completeLichdomAfterPhylactery(state, playerId);
  if (extended.dakkoth?.casterId === playerId && extended.dakkoth.stage === 'phylactery') completeDakkoth(state, playerId);
  if (extended.necronomicon?.casterId === playerId && extended.necronomicon.stage === 'phylactery') completeNecronomiconAfterPhylactery(state, playerId);
  return ok(state);
}

function replaceWrecknaPhylactery(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  const choice = extended.wrecknaPhylacteryChoice;
  if ((state.phase as string) !== 'choosing-wreckna-phylactery-replace' || !choice?.replacementRequired || !choice.selectedType || choice.casterId !== playerId) return fail(state, 'No Phylactery replacement is pending.');
  const old = state.objects.find((entry) => entry.id === objectId && entry.phylacteryOwnerId === playerId && Boolean(entry.phylacteryType));
  if (!old || old.id === choice.objectId) return fail(state, 'Choose one of your existing Phylacteries to destroy.');
  const target = state.objects.find((entry) => entry.id === choice.objectId);
  if (!target || target.phylacteryType || isFixedWallObject(target) || target.kind === 'spirit-guardian' || target.kind === 'orkk-shield') return fail(state, 'The Object selected for infusion is unavailable.');
  const caster = state.players[playerId];
  if (choice.sacrificeHp >= caster.hp) return fail(state, 'Wreckna cannot sacrifice enough HP to defeat himself.');
  if (choice.dakkothTombCost && !state.objects.some((entry) => entry.kind === 'tomb' && entry.ownerId === playerId && entry.id !== old.id && entry.id !== choice.objectId && wrecknaPerkTargetInRange(state, caster, entry.position))) return fail(state, 'Dakkoth needs another Tomb within range for its creation cost.');
  if (choice.sacrificeTombId && !state.objects.some((entry) => entry.id === choice.sacrificeTombId && entry.kind === 'tomb' && entry.ownerId === playerId && entry.id !== old.id && entry.id !== choice.objectId)) return fail(state, 'The Tomb creation cost is unavailable.');
  destroyObject(state, old.id, playerId, 'Phylactery replacement');
  state.log.unshift(`${caster.name} sacrificed an active Phylactery to create a replacement.`);
  if (choice.dakkothTombCost) {
    extended.dakkoth!.stage = 'replacement-sacrifice';
    state.phase = 'choosing-dakkoth-tomb-sacrifice' as GamePhase;
    return ok(state);
  }
  if (choice.sacrificeTombId) destroyObject(state, choice.sacrificeTombId, playerId, 'a Phylactery sacrifice');
  caster.hp -= choice.sacrificeHp;
  return finishWrecknaPhylacteryChoice(state, playerId, choice.selectedType);
}

function completeLichdomAfterPhylactery(state: GameState, playerId: PlayerId) {
  const extended = state as WrecknaChoiceState;
  const pending = extended.lichdom;
  if (!pending || pending.casterId !== playerId) return;
  const player = state.players[playerId];
  const drawn = drawCards(player, 1);
  state.log.unshift(`Lichdom level 1: ${player.name} drew ${drawn} Card.`);
  if (pending.level >= 3 && player.hand.length > 0) {
    pending.stage = 'copy';
    state.phase = 'choosing-lichdom-copy';
    state.log.unshift(`Lichdom level 3: ${player.name} must choose a Card in Hand to create a one-time copy.`);
  } else {
    extended.lichdom = null;
    state.phase = 'active';
  }
}

function resumesAttackChoice(phase: GamePhase): boolean {
  return phase === 'choosing-grimoire-discard' || phase === 'mana-blast-offer' || phase === 'choosing-shadow-barter-discard';
}

function resolveImmortalityPhylacteryChoice(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  if (state.phase === 'choosing-combat-stack') return submitLocalCombatStackChoice(state, playerId, { immortalityPhylacteryId: objectId });
  // Complete an already-resolved combat restored from the former choice flow.
  const extended = state as GameState & { immortality?: { playerId: PlayerId; objectIds: string[]; resumePhase: GamePhase } | null };
  const choice = extended.immortality;
  if (state.phase !== 'choosing-immortality-phylactery' || !choice || choice.playerId !== playerId) return fail(state, 'Immortality is not waiting for a Phylactery choice.');
  if (!choice.objectIds.includes(objectId)) return fail(state, 'That Phylactery is not available to sacrifice.');
  const phylactery = state.objects.find((object) => object.id === objectId && object.phylacteryOwnerId === playerId && object.phylacteryType);
  if (!phylactery) return fail(state, 'That Phylactery no longer exists.');
  const player = state.players[playerId];
  const type = phylactery.phylacteryType!;
  destroyObject(state, phylactery.id, playerId, 'Immortality');
  if (player.wrecknaInsideTombId === phylactery.id) player.wrecknaInsideTombId = null;
  if (!resumesAttackChoice(choice.resumePhase)) state.pendingAttack = null;
  state.phase = choice.resumePhase;
  extended.immortality = null;
  state.log.unshift(`Immortality sacrificed ${player.name}'s Phylactery of ${type[0].toUpperCase()}${type.slice(1)}.`);
  return ok(state);
}

export function isFixedWallObject(object: BoardObject): boolean { return object.kind === 'wall-pillar' || object.kind === 'pipe-button'; }

export function isImmovableObject(object: BoardObject): boolean { return isFixedWallObject(object) || isGuardianWall(object); }

export const SPIRIT_GUARDIAN_RANGE = 2;

export function spiritGuardianSquareInRange(state: GameState, caster: PlayerState, to: Cell): boolean {
  return to.x >= 1 && to.x <= boardWidth(state) && to.y >= 0 && to.y < boardHeight(state)
    && distance(caster.position, to) <= SPIRIT_GUARDIAN_RANGE;
}

function ownedGuardian(state: GameState, playerId: PlayerId): BoardObject | undefined {
  return state.objects.find((object) => object.kind === 'spirit-guardian' && object.ownerId === playerId);
}

export function spiritGuardianDefenseBonus(state: GameState, player: PlayerState): number {
  const guardian = ownedGuardian(state, player.id);
  return guardian && distance(player.position, guardian.position) === 1 ? 1 : 0;
}

type GuardianPerkDamageState = GameState & { guardianPerkActionSequence?: number; currentGuardianPerkActionId?: number | null };
type GuardianProtectedPlayer = PlayerState & { guardianBlockedPerkActionId?: number | null };

function beginGuardianPerkDamageAction(state: GameState) {
  const guardianState = state as GuardianPerkDamageState;
  guardianState.guardianPerkActionSequence = (guardianState.guardianPerkActionSequence ?? 0) + 1;
  guardianState.currentGuardianPerkActionId = guardianState.guardianPerkActionSequence;
}

function inEnemyGuardianAura(state: GameState, player: PlayerState): boolean {
  return !player.spectreShadowCloakActive && state.objects.some((object) => object.kind === 'spirit-guardian' && object.ownerId !== player.id && (object.guardianLevel ?? 1) >= 3 && distance(player.position, object.position) === 1);
}

export function spiritGuardianEnemyPenalty(state: GameState, player: PlayerState): number {
  return Number(!player.shinobiTurnProtection && inEnemyGuardianAura(state, player));
}

function removeOwnedGuardian(state: GameState, playerId: PlayerId, reason: string): boolean {
  const guardian = ownedGuardian(state, playerId);
  if (!guardian) return false;
  state.objects = state.objects.filter((object) => object.id !== guardian.id);
  state.log.unshift(`${state.players[playerId].name}'s Spirit Guardian was Removed ${reason}.`);
  return true;
}

function randomObjectRespawnDelay(): number {
  return 2 + Math.floor(rulesRandom() * 4);
}

function activateNextObjectRespawn(state: GameState): number | null {
  const queue = questPhases(state).objectRespawns!;
  const next = queue[0];
  if (!next || next.dueRound !== null) return null;
  const delay = randomObjectRespawnDelay();
  next.dueRound = state.turn + delay;
  return delay;
}

function enqueueObjectRespawn(state: GameState): number | null {
  const queue = questPhases(state).objectRespawns!;
  queue.push({ dueRound: null });
  return queue.length === 1 ? activateNextObjectRespawn(state) : null;
}

function destroyObject(state: GameState, objectId: string, playerId: PlayerId, reason: string): boolean {
  const index = state.objects.findIndex((object) => object.id === objectId);
  const redirected = reason.startsWith('Redirected ');
  if (index < 0) return false;
  if (state.objects[index].kind === 'pipe-button') return false;
  const object = state.objects[index];
  const redirectedEffect = reason.slice('Redirected '.length);
  const redirectDetail = redirectedEffect === 'combat Damage' ? '1 damage'
    : redirectedEffect === 'effect Damage' ? '1 effect damage' : redirectedEffect;
  const objectName = object.kind === 'wooden-box' ? 'Box' : object.kind === 'wall-pillar' ? 'Column' : object.name;
  const objectCallout = redirected ? { text: `Redirect (${objectName}, ${redirectDetail})` } : undefined;
  if (object.kind === 'wall-pillar') {
    if (!redirected) return false;
    const column = state.objects[index];
    state.objectPushAnimations.push({
      id: `${state.turn}-redirect-column-${column.id}-${++instanceSequence}`,
      objectId: column.id,
      from: { ...column.position },
      to: { ...column.position },
      dx: 0,
      dy: 0,
      collided: false,
      objectCallout,
    });
    return true;
  }
  const [destroyed] = state.objects.splice(index, 1);
  if (state.players[playerId]) ensureMatchStats(state.players[playerId]).objectsDestroyed += 1;
  if (destroyed.kind === 'wooden-box') {
    if (arenaForState(state).id === 'lordaeron') {
      (state.appleObjects ??= []).push({ id: `apple-${++instanceSequence}`, kind: 'apple', position: { ...destroyed.position } });
      state.log.unshift(`An Apple appeared at ${cellLabel(destroyed.position)}.`);
    }
    const spectreOnBox = Object.values(state.players).find((player) => player.character === 'spectre' && player.hp > 0 && player.spectreOnBoxId === destroyed.id);
    if (spectreOnBox) {
      spectreOnBox.spectreOnBoxId = null;
      dealDamage(state, spectreOnBox, 1, false, playerId, 'other');
      state.log.unshift(`${spectreOnBox.name} fell from the destroyed Box and received 1 Damage.`);
    }
    const replicasOnBox = state.objects.filter((object) => object.kind === 'spectre-replica' && object.spectreOnBoxId === destroyed.id);
    for (const replica of replicasOnBox) {
      replica.spectreOnBoxId = null;
      const owner = replica.ownerId ? state.players[replica.ownerId] : undefined;
      if (owner?.hp) {
        dealDamage(state, owner, 1, false, playerId, 'other');
        state.log.unshift(`${owner.name}'s Replica fell from the destroyed Box; ${owner.name} received 1 Damage.`);
      }
    }
  }
  const entombedWreckna = Object.values(state.players).find((player) => player.wrecknaInsideTombId === destroyed.id);
  if (entombedWreckna) {
    entombedWreckna.position = { ...destroyed.position };
    entombedWreckna.wrecknaInsideTombId = null;
    state.log.unshift(`${entombedWreckna.name} was exposed when the Tomb was destroyed.`);
  }
  state.objectPushAnimations.push({
    id: `${state.turn}-destroy-${destroyed.id}-${++instanceSequence}`,
    objectId: destroyed.id, from: { ...destroyed.position }, to: { ...destroyed.position },
    dx: 0, dy: 0, collided: true, removeOnComplete: true, destroy: true,
    objectCallout,
  });
  const phases = questPhases(state);
  if (phases.currentQuest?.id === 'the-elephant') phases.currentQuest.progress[playerId] = (phases.currentQuest.progress[playerId] ?? 0) + 1;
  if (destroyed.kind === 'spirit-guardian') {
    state.log.unshift(`${state.players[playerId].name} destroyed ${destroyed.name} at ${cellLabel(destroyed.position)}${reason ? ` with ${reason}` : ''}.`);
    return true;
  }
  if (destroyed.kind === 'tomb') {
    if (destroyed.phylacteryType && destroyed.phylacteryOwnerId) state.log.unshift(`${state.players[destroyed.phylacteryOwnerId].name}'s Phylactery of ${destroyed.phylacteryType[0].toUpperCase()}${destroyed.phylacteryType.slice(1)} was deactivated.`);
    state.log.unshift(`${state.players[playerId].name} destroyed ${destroyed.name} at ${cellLabel(destroyed.position)}${reason ? ` with ${reason}` : ''}.`);
    return true;
  }
  if (destroyed.kind === 'orkk-shield') {
    if (destroyed.phylacteryType && destroyed.phylacteryOwnerId) state.log.unshift(`${state.players[destroyed.phylacteryOwnerId].name}'s Phylactery of ${destroyed.phylacteryType[0].toUpperCase()}${destroyed.phylacteryType.slice(1)} was deactivated.`);
    state.log.unshift(`${state.players[playerId].name} destroyed ${destroyed.name} at ${cellLabel(destroyed.position)}${reason ? ` with ${reason}` : ''}.`);
    return true;
  }
  if (destroyed.phylacteryType && destroyed.phylacteryOwnerId) state.log.unshift(`${state.players[destroyed.phylacteryOwnerId].name}'s Phylactery of ${destroyed.phylacteryType[0].toUpperCase()}${destroyed.phylacteryType.slice(1)} was deactivated.`);
  const respawnDelay = destroyed.respawnEligible ? enqueueObjectRespawn(state) : null;
  const respawnMessage = !destroyed.respawnEligible
    ? ''
    : respawnDelay === null
      ? ' It entered the respawn queue and will receive a timer after the Objects ahead of it return.'
      : ` It will respawn in ${respawnDelay} Rounds.`;
  state.log.unshift(`${state.players[playerId].name} destroyed ${destroyed.name} at ${cellLabel(destroyed.position)}${reason ? ` with ${reason}` : ''}.${respawnMessage}`);
  return true;
}

function hasCollisionDurability(object: BoardObject): boolean {
  return object.kind === 'wooden-box' || object.kind === 'spirit-guardian' || object.kind === 'tomb';
}

// Every physical impact costs one stage, including impacts without character Damage.
function collideWithBreakableObject(state: GameState, object: BoardObject, playerId: PlayerId, waitForAnimationId?: string): boolean {
  if (!hasCollisionDurability(object)) return false;
  if (object.hp < object.maxHp) {
    if (!destroyObject(state, object.id, playerId, 'a second collision')) return false;
    if (waitForAnimationId) state.objectPushAnimations.at(-1)!.waitForAnimationId = waitForAnimationId;
    return true;
  }
  // Older snapshots can have a different full HP value.
  object.maxHp = 2;
  object.hp = 1;
  // Boxes and Tombs change their model at the impact. A Guardian only has the callout.
  const showsDamage = object.kind !== 'spirit-guardian';
  const label = object.kind === 'wooden-box' ? 'box' : object.kind === 'tomb' ? 'tomb' : 'guardian';
  state.objectPushAnimations.push({
    id: `${state.turn}-${label}-damaged-${++instanceSequence}`, objectId: object.id,
    boxDamaged: showsDamage, objectCallout: showsDamage ? undefined : { text: 'Damaged (1 collision left)' },
    from: { ...object.position }, to: { ...object.position }, dx: 0, dy: 0, collided: true, waitForAnimationId,
  });
  state.log.unshift(`${object.kind === 'tomb' ? '' : 'The '}${object.name} at ${cellLabel(object.position)} was damaged. Another collision will destroy it.`);
  return false;
}

function recordObjectEffect(state: GameState, objectId: string, playerId: PlayerId, effectName: string): boolean {
  const object = state.objects.find((entry) => entry.id === objectId);
  if (!object || object.kind === 'wooden-box' || isWallObject(object) || object.kind === 'spirit-guardian' || object.kind === 'pipe-button') return false;
  const phases = questPhases(state);
  const key = `${playerId}:${objectId}`;
  phases.objectEffectsThisTurn![key] = (phases.objectEffectsThisTurn![key] ?? 0) + 1;
  return phases.objectEffectsThisTurn![key] >= 2 && destroyObject(state, objectId, playerId, `two Object effects in one turn (${effectName})`);
}

function boardQuarter(state: GameState, cell: Cell): number {
  return (cell.y < boardHeight(state) / 2 ? 0 : 2) + (cell.x <= boardWidth(state) / 2 ? 1 : 2);
}

function replacementSquares(state: GameState): string[] {
  if (arenaForState(state).id === 'swamp') {
    const occupied = new Set([...state.objects, ...Object.values(state.players)]
      .map(entry => cellLabel(entry.position)));
    return swampSquares.filter(label => !occupied.has(label));
  }
  const arena = isLordaeron(state) ? LORDAERON_ARENA : NAGRAND_ARENA;
  const groups = arena.boxSpawnLocations ?? { highground: arena.highground, highgroundProtected: arena.highgroundProtected, lowground: arena.boxes };
  const ordinaryObjects = state.objects.filter((object) => !isWallObject(object));
  const emptyQuarters = [1, 2, 3, 4].filter((quarter) => !ordinaryObjects.some((object) => boardQuarter(state, object.position) === quarter));
  const quarterPool = emptyQuarters.length > 0 ? emptyQuarters : [1, 2, 3, 4];
  const quarter = quarterPool[Math.floor(rulesRandom() * quarterPool.length)];
  const typedGroups = [groups.highground, groups.highgroundProtected, groups.lowground];
  const counts = typedGroups.map((labels) => ordinaryObjects.filter((object) => labels.includes(cellLabel(object.position))).length);
  const least = Math.min(...counts);
  const preferred = typedGroups.filter((_, index) => counts[index] === least).flat().filter((label) => boardQuarter(state, cellFromLabel(label)) === quarter);
  const fallback = typedGroups.flat().filter((label) => boardQuarter(state, cellFromLabel(label)) === quarter);
  return (preferred.length > 0 ? preferred : fallback).filter((label) => {
    const cell = cellFromLabel(label);
    return !state.objects.some((object) => cellLabel(object.position) === label) && !Object.values(state.players).some((player) => player.position.x === cell.x && player.position.y === cell.y);
  });
}

function spawnReplacementBox(state: GameState): boolean {
  const available = replacementSquares(state);
  if (available.length === 0) return false;
  const position = cellFromLabel(available[Math.floor(rulesRandom() * available.length)]);
  const objectId = `respawn-box-${state.turn}-${++instanceSequence}`;
  state.objects.push(woodenBox(objectId, position));
  state.objectPushAnimations.push({ id: `${objectId}-parachute`, objectId, from: position, to: position, dx: 0, dy: 0, collided: false, parachute: true });
  state.log.unshift(`A replacement Wooden Box descended by parachute onto ${cellLabel(position)}.`);
  return true;
}

function ensureMatchStats(player: PlayerState): MatchStats {
  const stats = player.matchStats ??= { squaresMoved: 0, attackDamage: 0, perkDamage: 0, defensiveRetaliationDamage: 0, totalDamage: 0, hitPointsHealed: 0, combatDamageBlocked: 0, objectsDestroyed: 0 };
  stats.defensiveRetaliationDamage ??= 0;
  stats.objectsDestroyed ??= 0;
  return stats;
}

function collectHotPotato(state: GameState, playerId: PlayerId, destination: Cell) {
  const phases = questPhases(state);
  const potato = phases.currentQuest?.id === 'hot-potato' ? phases.hotPotato : null;
  if (!potato || potato.carrierId) return;
  const adjacentSquares = [
    { x: Math.floor(potato.anchor.x), y: Math.floor(potato.anchor.y) },
    { x: Math.ceil(potato.anchor.x), y: Math.floor(potato.anchor.y) },
    { x: Math.floor(potato.anchor.x), y: Math.ceil(potato.anchor.y) },
    { x: Math.ceil(potato.anchor.x), y: Math.ceil(potato.anchor.y) },
  ];
  if (!adjacentSquares.some((cell) => cell.x === destination.x && cell.y === destination.y)) return;
  const player = state.players[playerId];
  player.hand.push({ instanceId: `${playerId}-hot-potato-${++instanceSequence}`, cardId: 'hot-potato', revealedToOpponent: true });
  potato.carrierId = playerId;
  state.log.unshift(`${player.name} picked up the Hot Potato.`);
}

function removeHotPotatoCard(player: PlayerState) {
  player.hand = player.hand.filter((card) => card.cardId !== 'hot-potato');
  player.deck = player.deck.filter((card) => card.cardId !== 'hot-potato');
  player.discard = player.discard.filter((card) => card.cardId !== 'hot-potato');
}

function recordCombatDamageBlocked(state: GameState, defender: PlayerState, amount: number): number {
  const blocked = Math.max(0, amount);
  if (blocked === 0) return 0;
  ensureMatchStats(defender).combatDamageBlocked += blocked;
  const currentQuest = questPhases(state).currentQuest;
  if (currentQuest?.id === 'tank-junior') currentQuest.progress[defender.id] = (currentQuest.progress[defender.id] ?? 0) + blocked;
  return blocked;
}

function mythrilHelmetDefenseBonus(player: PlayerState): number {
  return 0;
}

function healPlayer(state: GameState, player: PlayerState, amount: number): number {
  const healed = Math.min(Math.max(0, amount), player.maxHp - player.hp);
  player.hp += healed;
  ensureMatchStats(player).hitPointsHealed += healed;
  if (healed > 0) {
    const damageState = state as GameState & { damageLog?: DamageLogEntry[] };
    (damageState.damageLog ??= []).push({ eventType: 'healing', turn: state.turn, targetId: player.id, sourceId: player.id, sourceKind: 'perk', amount: healed, hpAfter: player.hp, collision: false });
    state.objectPushAnimations.push({ id: `${state.turn}-healing-${player.id}-${state.objectPushAnimations.length}`, objectId: '', from: { ...player.position }, to: { ...player.position }, dx: 0, dy: 0, collided: false, healing: { playerId: player.id, amount: healed } });
  }
  return healed;
}

function showStatEffect(state: GameState, player: PlayerState, amount: number, stat: 'MOV' | 'ATT' | 'DEF') {
  if (!amount) return;
  state.objectPushAnimations.push({
    id: `${state.turn}-stat-${player.id}-${stat}-${state.log.length}-${state.objectPushAnimations.length}`,
    objectId: '',
    from: { ...player.position },
    to: { ...player.position },
    dx: 0,
    dy: 0,
    collided: false,
    statEffect: { playerId: player.id, amount, stat },
  });
}

function showLightsaberStats(state: GameState, player: PlayerState) {
  showStatEffect(state, player, 1, 'ATT');
  showStatEffect(state, player, 1, 'DEF');
  showStatEffect(state, player, 1, 'MOV');
}

export function determineTimedMatchWinner(state: GameState): PlayerId | null {
  const candidates = (Object.keys(state.players) as PlayerId[]).filter((id) => state.players[id].hp > 0 && state.players[id].character !== 'dummy');
  const ordered = [...candidates].sort((leftId, rightId) => {
    const left = state.players[leftId];
    const right = state.players[rightId];
    const leftStats = ensureMatchStats(left);
    const rightStats = ensureMatchStats(right);
    return rightStats.totalDamage - leftStats.totalDamage
      || rightStats.attackDamage - leftStats.attackDamage
      || rightStats.perkDamage - leftStats.perkDamage
      || right.hp - left.hp
      || rightStats.objectsDestroyed - leftStats.objectsDestroyed
      || rightStats.squaresMoved - leftStats.squaresMoved
      || candidates.indexOf(leftId) - candidates.indexOf(rightId);
  });
  return ordered[0] ?? null;
}

function finishTimedMatch(state: GameState): boolean {
  const winnerId = determineTimedMatchWinner(state);
  state.winner = winnerId;
  state.phase = 'finished';
  if (winnerId) {
    const winner = state.players[winnerId];
    const stats = ensureMatchStats(winner);
    state.log.unshift(`Five Action Quests are complete. ${winner.name} wins by match statistics with ${stats.totalDamage} Total Damage.`);
  } else state.log.unshift('Five Action Quests are complete, but no eligible Player remains.');
  return false;
}

function announceActionQuest(state: GameState, round: number): boolean {
  if (ACTION_QUEST_POOL.length === 0) return true;
  const questState = questPhases(state);
  if (questState.usedQuestIds.length >= MAX_ACTION_QUESTS) return finishTimedMatch(state);
  const available = ACTION_QUEST_POOL.filter((quest) => !questState.usedQuestIds.includes(quest.id));
  if (available.length === 0) return finishTimedMatch(state);
  const selected = available[Math.floor(rulesRandom() * available.length)];
  questState.usedQuestIds.push(selected.id);
  questState.currentQuest = { id: selected.id, announcedRound: round, endsAfterRound: round + selected.durationRounds - 1, winners: [], progress: {} };
  if (selected.id === 'provocateur') questState.turnStartedOnHighGround[state.activePlayerId] = isHighGround(state, state.players[state.activePlayerId].position);
  if (selected.id === 'capture-the-flag') {
    const flags = createCaptureFlags(state);
    questState.captureTheFlag = flags.length > 0 ? { flags } : null;
    // A character may already be occupying an enemy Base square when this
    // quest is announced, so evaluate their current position as well as
    // later movement destinations.
    for (const player of Object.values(state.players)) {
      if (player.hp > 0 && player.character !== 'dummy') updateCaptureTheFlag(state, player.id, player.position);
    }
  } else questState.captureTheFlag = null;
  if (selected.id === 'hot-potato') questState.hotPotato = { anchor: { x: (boardWidth(state) + 1) / 2, y: (boardHeight(state) - 1) / 2 }, carrierId: null };
  else questState.hotPotato = null;
  state.log.unshift(`Action Quest announced: ${selected.name}. ${selected.condition}`);
  return true;
}

function resolveCurrentActionQuest(state: GameState): void {
  const questState = questPhases(state);
  const active = questState.currentQuest;
  if (active) {
    const definition = ACTION_QUEST_POOL.find((quest) => quest.id === active.id);
    const winners = active.winners.length > 0 ? active.winners : definition?.determineWinners?.(state, active.progress) ?? [];
    questState.lastQuestWinners = [...new Set(winners)];
    questState.lastQuestResult = { questId: active.id, winners: [...questState.lastQuestWinners], turn: state.turn, activePlayerId: state.activePlayerId };
    const tied = questState.lastQuestWinners.length > 1;
    const drawRewardId: CardTypeId | null = active.id === 'damage-contest' ? 'firebolt' : active.id === 'rabbit-run' ? 'portal-perk' : active.id === 'provocateur' ? 'vicious-mockery-1' : active.id === 'capture-the-flag' ? 'banner-draw' : active.id === 'tank-junior' ? 'helmet' : active.id === 'the-elephant' ? 'boomerang-draw' : active.id === 'the-gambler' ? 'monarch-flush-perk' : active.id === 'the-spy' ? 'weak-feint' : null;
    for (const winnerId of questState.lastQuestWinners) {
      if (tied) {
        if (drawRewardId) state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: drawRewardId, revealedToOpponent: drawRewardId === 'weak-feint' ? false : true, oneTimeCopy: drawRewardId === 'monarch-flush-perk' });
        continue;
      }
      definition?.grantReward?.(state, winnerId);
      if (active.id === 'damage-contest') state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'fireball', revealedToOpponent: true });
      if (active.id === 'rabbit-run') state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'portal', revealedToOpponent: true });
      if (active.id === 'provocateur') state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'vicious-mockery', revealedToOpponent: true });
      if (active.id === 'capture-the-flag') state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'banner', revealedToOpponent: true });
      if (active.id === 'hot-potato') {
        removeHotPotatoCard(state.players[winnerId]);
        state.players[winnerId].hand.push({ instanceId: `${winnerId}-${++instanceSequence}`, cardId: 'sweet-potato', revealedToOpponent: true });
      }
    }
    state.log.unshift(questState.lastQuestWinners.length > 0
      ? tied
        ? `${questState.lastQuestWinners.map((id) => state.players[id].name).join(' and ')} drew ${definition?.name ?? active.id}${drawRewardId ? ` and each received ${cardDefinition({ instanceId: '', cardId: drawRewardId }).name}` : '; no Draw Reward has been defined yet'}.`
        : `${questState.lastQuestWinners.map((id) => state.players[id].name).join(' and ')} completed ${definition?.name ?? active.id} and received its main Reward.`
      : `${definition?.name ?? active.id} ended without a Winner or Reward.`);
    questState.currentQuest = null;
    questState.captureTheFlag = null;
    for (const player of Object.values(state.players)) removeHotPotatoCard(player);
    questState.hotPotato = null;
    if (state.series?.match === 3 && questState.usedQuestIds.length >= MAX_ACTION_QUESTS) finishTimedMatch(state);
  }
}

function beginOpeningSetup(state: GameState, playerIds: PlayerId[], after: 'active' | 'placement') {
  const setupState = state as GameStateWithOpening;
  const allPlayerIds = Object.keys(state.players) as PlayerId[];
  const placementOrder = setupState.lordaeronPlacement?.order;
  const firstIndex = allPlayerIds.indexOf(state.activePlayerId);
  const roundOrder = placementOrder ?? Array.from({ length: allPlayerIds.length }, (_, offset) => allPlayerIds[(firstIndex + offset) % allPlayerIds.length]);
  setupState.openingSetup = { pendingPlayerIds: [...playerIds], focusByPlayer: {}, after, firstPlayerId: state.activePlayerId, roundOrder };
  questPhases(state);
  for (const id of playerIds) { state.players[id].deck = []; state.players[id].hand = []; state.players[id].discard = []; }
  state.activePlayerId = playerIds[0];
  state.phase = 'choosing-focus';
  state.log.unshift(`${state.players[playerIds[0]].name} must choose Attack or Defend Focus.`);
}

/** Apply before opening Focus choices. Each series battle keeps the selected mode. */
export function enablePerkMode(state: GameState): void {
  state.perkMode = true;
  if (state.series) state.series.perkMode = true;
  for (const player of Object.values(state.players)) {
    if (player.character === 'dummy' || player.character === 'kazka' || player.character === 'vesper' || player.character === 'tsuru') continue;
    const definition = STARTING_DECKS[player.character];
    const sidelinedPerks = definition.defaults.filter((id) => id !== definition.reserve && cardDefinition({ instanceId: '', cardId: id }).kind === 'perk');
    player.perkMode = { remaining: [...sidelinedPerks, ...definition.attackFocus, ...definition.defendFocus, ...definition.perkPhase, ...(definition.perkModeOnly ?? [])], pendingChoices: 0 };
  }
}

export function drawnPerkCandidates(player: PlayerState): CardTypeId[] {
  return player.perkMode?.remaining.filter((id) => cardDefinition({ instanceId: '', cardId: id }).kind === 'perk') ?? [];
}

export function hasPendingPerkChoice(state: GameState): boolean {
  return state.phase !== 'finished' && Object.values(state.players).some((player) => player.hp > 0 && (player.perkMode?.pendingChoices ?? 0) > 0);
}

function resolveDrawnPerk(state: GameState, playerId: PlayerId, cardId: CardTypeId): CommandResult {
  const player = state.players[playerId];
  if (!player || state.phase === 'finished' || player.hp <= 0 || !player.perkMode?.pendingChoices || !drawnPerkCandidates(player).includes(cardId)) return fail(state, 'Choose an available Perk for a drawn PERK Card.');
  player.perkMode.remaining = player.perkMode.remaining.filter((id) => id !== cardId);
  player.perkMode.pendingChoices--;
  player.hand.push({ instanceId: `${player.id}-${++instanceSequence}`, cardId });
  if (!drawnPerkCandidates(player).length) player.perkMode.pendingChoices = 0;
  state.log.unshift(`${player.name} exchanged PERK for ${cardDefinition({ instanceId: '', cardId }).name}.`);
  return ok(state);
}

function focusCandidates(player: PlayerState, focus: 'attack' | 'defend'): CardTypeId[] {
  if (player.character === 'dummy' || player.character === 'kazka' || player.character === 'vesper' || player.character === 'tsuru') return [];
  const definition = STARTING_DECKS[player.character];
  return focus === 'attack' ? definition.attackFocus : definition.defendFocus;
}

function canChooseOpeningFocus(opening: OpeningSetupState, playerId: PlayerId): boolean {
  return opening.after === 'placement' ? opening.pendingPlayerIds.includes(playerId) : opening.pendingPlayerIds[0] === playerId;
}

function resolveFocusChoice(state: GameState, playerId: PlayerId, focus: 'attack' | 'defend'): CommandResult {
  const opening = (state as GameStateWithOpening).openingSetup;
  if (state.phase !== 'choosing-focus' || !opening || !canChooseOpeningFocus(opening, playerId)) return fail(state, 'This Player is not choosing Focus now.');
  opening.focusByPlayer[playerId] = focus;
  state.phase = opening.after === 'placement' ? 'choosing-focus' : 'choosing-focus-card';
  state.log.unshift(`${state.players[playerId].name} chose ${focus === 'attack' ? 'Attack' : 'Defend'} Focus and must choose one sidelined Card.`);
  return ok(state);
}

function returnToFocusChoice(state: GameState, playerId: PlayerId): CommandResult {
  const opening = (state as GameStateWithOpening).openingSetup;
  if (!['choosing-focus', 'choosing-focus-card'].includes(state.phase) || !opening || !canChooseOpeningFocus(opening, playerId) || !opening.focusByPlayer[playerId]) return fail(state, 'This Player cannot return to Focus choice now.');
  delete opening.focusByPlayer[playerId];
  state.phase = 'choosing-focus';
  state.log.unshift(`${state.players[playerId].name} returned to the Attack or Defend Focus choice.`);
  return ok(state);
}

function drawAdditionalOpeningCard(player: PlayerState): number {
  const focusCard = player.deck.pop();
  const drawn = drawCards(player, 1);
  if (focusCard) player.deck.push(focusCard);
  player.knownTopCardId = focusCard?.cardId ?? null;
  return drawn;
}

function resolveFocusCardChoice(state: GameState, playerId: PlayerId, cardId: CardTypeId): CommandResult {
  const setupState = state as GameStateWithOpening;
  const opening = setupState.openingSetup;
  let focus = opening?.focusByPlayer[playerId];
  if (state.phase === 'choosing-focus' && opening && canChooseOpeningFocus(opening, playerId)) {
    const player = state.players[playerId];
    if (focusCandidates(player, 'attack').includes(cardId)) focus = 'attack';
    else if (focusCandidates(player, 'defend').includes(cardId)) focus = 'defend';
    if (focus) opening.focusByPlayer[playerId] = focus;
  }
  if (!['choosing-focus', 'choosing-focus-card'].includes(state.phase) || !opening || !canChooseOpeningFocus(opening, playerId) || !focus) return fail(state, 'This Player is not choosing a Focus Card now.');
  if (!focusCandidates(state.players[playerId], focus).includes(cardId)) return fail(state, 'That Card is not an available Focus choice.');
  const player = state.players[playerId];
  const definition = STARTING_DECKS[player.character as keyof typeof STARTING_DECKS];
  const shuffledNonReserve = shuffle(definition.defaults.filter((id) => id !== definition.reserve && (!state.perkMode || cardDefinition({ instanceId: '', cardId: id }).kind !== 'perk')).map((id) => ({ instanceId: `${player.id}-${++instanceSequence}`, cardId: id })));
  player.hand = [shuffledNonReserve.pop()!, shuffledNonReserve.pop()!, { instanceId: `${player.id}-${++instanceSequence}`, cardId: definition.reserve }];
  const chosen = { instanceId: `${player.id}-${++instanceSequence}`, cardId };
  player.deck = [...shuffledNonReserve, chosen];
  if (player.challengeCards) {
    player.challengeCards.focusInstanceId = chosen.instanceId;
    challengeCardCounts(player.challengeCards, chosen.cardId).focusPicks = 1;
  }
  if (player.perkMode) {
    player.perkMode.remaining = player.perkMode.remaining.filter((id) => id !== cardId);
    const focusCard = player.deck.pop()!;
    player.deck = [...shuffle([...player.deck, ...Array.from({ length: 2 }, () => ({ instanceId: `${player.id}-${++instanceSequence}`, cardId: 'perk-draw' as const }))]), focusCard];
  }
  player.knownTopCardId = cardId;
  questPhases(state).progression[playerId] = { initialFocus: focus, chosenFocusCard: cardId };
  opening.pendingPlayerIds = opening.pendingPlayerIds.filter((pendingPlayerId) => pendingPlayerId !== playerId);
  state.log.unshift(`${player.name} placed ${cardDefinition({ instanceId: '', cardId }).name} on top of the Deck and added Reserve Card ${cardDefinition({ instanceId: '', cardId: definition.reserve }).name} to the opening Hand.`);
  if (opening.pendingPlayerIds.length > 0) {
    state.activePlayerId = opening.pendingPlayerIds[0];
    state.phase = 'choosing-focus';
  } else {
    for (const laterPlayerId of opening.roundOrder.slice(1)) {
      const laterPlayer = state.players[laterPlayerId];
      if (!laterPlayer) continue;
      const drawn = drawAdditionalOpeningCard(laterPlayer);
      state.log.unshift(`${laterPlayer.name} does not go first in Round 1 and drew ${drawn} additional opening Card${drawn === 1 ? '' : 's'} while keeping the selected Focus Card on top of the Deck.`);
    }
    state.activePlayerId = opening.firstPlayerId;
    state.phase = opening.after === 'placement' ? 'choosing-base-placement' : 'active';
    delete setupState.openingSetup;
    if (state.phase === 'active') announceActionQuest(state, 1);
  }
  return ok(state);
}

function startPhaseReward(state: GameState, phase: 1 | 2 | 3, playerIds?: PlayerId[]) {
  const alive = (playerIds ?? (Object.keys(state.players) as PlayerId[])).filter((id) => state.players[id].hp > 0 && state.players[id].character !== 'dummy' && state.players[id].character !== 'kazka' && state.players[id].character !== 'vesper' && state.players[id].character !== 'tsuru');
  if (alive.length === 0) return;
  const reward = questPhases(state);
  reward.phaseReward = { phase, pendingPlayerIds: alive, completedPlayerIds: [], playerProgress: {} };
  state.activePlayerId = alive[0];
  state.phase = phase === 3 ? 'choosing-phase-three-card' : 'choosing-phase-card';
  state.log.unshift(`Phase ${phase} ended. All eligible Players choose their Phase rewards simultaneously.`);
}

export function phaseCardCandidates(state: GameState, playerId: PlayerId): CardTypeId[] {
  const reward = questPhases(state).phaseReward!;
  const player = state.players[playerId];
  if (player.character === 'kazka' || player.character === 'vesper' || player.character === 'tsuru' || player.character === 'dummy') return [];
  const definition = STARTING_DECKS[player.character as keyof typeof STARTING_DECKS];
  if (reward.phase === 2) return player.perkMode ? [...player.perkMode.remaining] : definition.perkPhase;
  const progression = questPhases(state).progression[playerId];
  const initialFocus = progression?.initialFocus ?? 'attack';
  const oppositeFocusCards = initialFocus === 'attack' ? definition.defendFocus : definition.attackFocus;
  const remainingInitialFocusCard = focusCandidates(player, initialFocus).filter((cardId) => cardId !== progression?.chosenFocusCard);
  const candidates = [...oppositeFocusCards, ...remainingInitialFocusCard];
  return player.perkMode ? [...candidates.filter((id) => player.perkMode!.remaining.includes(id)), ...(drawnPerkCandidates(player).length ? ['perk-draw' as const] : [])] : candidates;
}

function addPhaseCard(player: PlayerState, cardId: CardTypeId, destination: 'hand' | 'shuffle') {
  if (player.perkMode) player.perkMode.remaining = player.perkMode.remaining.filter((id) => id !== cardId);
  const instance = { instanceId: `${player.id}-${++instanceSequence}`, cardId };
  if (destination === 'hand') takeCardIntoHand(player, instance);
  else { player.deck = shuffle([...player.deck, instance]); player.knownTopCardId = null; }
}

function phaseRewardPlayerProgress(reward: NonNullable<QuestPhaseState['phaseReward']>, playerId: PlayerId) {
  reward.playerProgress ??= {};
  const progress = reward.playerProgress[playerId] ??= {};
  if (reward.pendingPlayerIds[0] === playerId) {
    progress.selectedCardId ??= reward.selectedCardId;
    progress.selectedCardInstanceId ??= reward.selectedCardInstanceId;
    progress.phaseThreeDuplicated ??= reward.phaseThreeDuplicated;
    progress.phaseThreeRemoved ??= reward.phaseThreeRemoved;
    reward.selectedCardId = undefined;
    reward.selectedCardInstanceId = undefined;
    reward.phaseThreeDuplicated = undefined;
    reward.phaseThreeRemoved = undefined;
  }
  return progress;
}

function finishPhasePlayer(state: GameState, playerId: PlayerId) {
  const questState = questPhases(state);
  const reward = questState.phaseReward!;
  reward.completedPlayerIds = [...new Set([...(reward.completedPlayerIds ?? []), playerId])];
  reward.pendingPlayerIds = reward.pendingPlayerIds.filter((id) => id !== playerId);
  if (reward.pendingPlayerIds.length > 0) {
    state.phase = reward.phase === 3 ? 'choosing-phase-three-card' : 'choosing-phase-card';
  } else {
    questState.phaseReward = null;
    if (state.series?.match === 3 && state.series.catchupQueue) {
      const catchup = state.series.catchupQueue.shift();
      if (catchup) {
        startPhaseReward(state, catchup.phase, [catchup.playerId]);
        state.log.unshift(`${state.players[catchup.playerId].name} catches up with the series Phase rewards.`);
      } else startDecidingMatch(state);
      return;
    }
    state.activePlayerId = (state as GameStateWithRound).roundFirstPlayerId ?? Object.keys(state.players)[0] as PlayerId;
    state.phase = 'active';
    state.log.unshift('All Phase reward choices are complete. Play resumes.');
  }
}

function resolvePhaseCardChoice(state: GameState, playerId: PlayerId, cardId: CardTypeId): CommandResult {
  const questState = questPhases(state); const reward = questState.phaseReward;
  if (state.phase !== 'choosing-phase-card' || !reward || !reward.pendingPlayerIds.includes(playerId)) return fail(state, 'This Player is not choosing a Phase Card.');
  const progress = phaseRewardPlayerProgress(reward, playerId);
  if (progress.selectedCardId) return fail(state, 'This Player already chose a Phase Card and must choose its destination.');
  if (!phaseCardCandidates(state, playerId).includes(cardId)) return fail(state, 'That Card is not an available Phase reward.');
  if (questState.lastQuestWinners.includes(playerId) && cardId !== 'perk-draw') progress.selectedCardId = cardId;
  else { addPhaseCard(state.players[playerId], cardId, 'shuffle'); finishPhasePlayer(state, playerId); }
  return ok(state);
}

function resolvePhaseThreeOperation(state: GameState, playerId: PlayerId, cardInstanceId: string, operation: 'duplicate' | 'remove'): CommandResult {
  const questState = questPhases(state); const reward = questState.phaseReward;
  if (state.phase !== 'choosing-phase-three-card' || reward?.phase !== 3 || !reward.pendingPlayerIds.includes(playerId)) return fail(state, 'This Player is not choosing a Phase Three Card.');
  const progress = phaseRewardPlayerProgress(reward, playerId);
  if (progress.selectedCardId) return fail(state, 'Choose the duplicated Card’s destination first.');
  const player = state.players[playerId];
  const card = [...player.deck, ...player.discard, ...player.hand].find((entry) => entry.instanceId === cardInstanceId);
  if (!card) return fail(state, 'Phase Three requires a Card currently in the Deck, Discard, or Hand.');
  if (operation === 'remove') {
    if (progress.phaseThreeRemoved) return fail(state, 'This Player has already used the Phase Three Remove action.');
    removeCard(player, cardInstanceId);
    progress.phaseThreeRemoved = true;
    state.log.unshift(`${player.name} used the Phase Three Remove action.`);
    if (progress.phaseThreeDuplicated) finishPhasePlayer(state, playerId);
  }
  else {
    if (progress.phaseThreeDuplicated) return fail(state, 'This Player has already used the Phase Three Duplicate action.');
    progress.phaseThreeDuplicated = true;
    progress.selectedCardId = card.cardId; progress.selectedCardInstanceId = cardInstanceId;
    if (questState.lastQuestWinners.includes(playerId)) return ok(state);
    else {
      addPhaseCard(player, card.cardId, 'shuffle');
      progress.selectedCardId = undefined; progress.selectedCardInstanceId = undefined;
      state.log.unshift(`${player.name} used the Phase Three Duplicate action.`);
      if (progress.phaseThreeRemoved) finishPhasePlayer(state, playerId);
    }
  }
  return ok(state);
}

function finishPhaseThreeChoices(state: GameState, playerId: PlayerId): CommandResult {
  const reward = questPhases(state).phaseReward;
  if (state.phase !== 'choosing-phase-three-card' || reward?.phase !== 3 || !reward.pendingPlayerIds.includes(playerId)) return fail(state, 'This Player cannot finish Phase Three choices now.');
  const progress = phaseRewardPlayerProgress(reward, playerId);
  if (progress.selectedCardId) return fail(state, 'Choose the duplicated Card’s destination first.');
  state.log.unshift(`${state.players[playerId].name} finished Phase Three refinement${progress.phaseThreeDuplicated || progress.phaseThreeRemoved ? ' and declined the remaining action' : ' without using either action'}.`);
  finishPhasePlayer(state, playerId);
  return ok(state);
}

function resolvePhaseDestination(state: GameState, playerId: PlayerId, destination: 'hand' | 'shuffle'): CommandResult {
  const reward = questPhases(state).phaseReward;
  if (!reward || !reward.pendingPlayerIds.includes(playerId) || !['choosing-phase-card', 'choosing-phase-three-card'].includes(state.phase)) return fail(state, 'No Phase reward destination is pending.');
  const progress = phaseRewardPlayerProgress(reward, playerId);
  if (!progress.selectedCardId) return fail(state, 'No Phase reward destination is pending.');
  if (progress.selectedCardId === 'perk-draw' && destination !== 'shuffle') return fail(state, 'PERK rewards must be shuffled into the Deck.');
  addPhaseCard(state.players[playerId], progress.selectedCardId, destination);
  if (reward.phase === 3) {
    progress.selectedCardId = undefined; progress.selectedCardInstanceId = undefined;
    state.log.unshift(`${state.players[playerId].name} used the Phase Three Duplicate action.`);
    if (progress.phaseThreeRemoved) finishPhasePlayer(state, playerId);
  } else finishPhasePlayer(state, playerId);
  return ok(state);
}

export function createLordaeronMultiplayerState(characters: Record<PlayerId, CharacterId>): GameState {
  const state = createInitialState() as LordaeronGameState;
  (state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack = true;
  const characterName = (character: CharacterId) => characterDisplayName(character);
  state.boardSize = LORDAERON_ARENA.height;
  state.objects = lordaeronStartingObjects();
  state.elevations = Object.fromEntries(LORDAERON_ARENA.highground.map((label) => [label, 1]));
  for (const id of ['P1', 'P2', 'P3'] as PlayerId[]) {
    const baseId = id as 'P1' | 'P2' | 'P3';
    state.players[id] = createPlayer(id, characterName(characters[id]), characters[id], cellFromLabel(LORDAERON_ARENA.bases[baseId][0]));
  }
  const order = shuffle(['P1', 'P2', 'P3'] as PlayerId[]);
  state.activePlayerId = order[0];
  (state as GameStateWithRound).roundFirstPlayerId = order[0];
  state.lordaeronPlacement = { order, currentIndex: 0, availableBaseIds: ['P1', 'P2', 'P3'], claims: {} };
  state.log = ['Lordaeron Arena loaded for three-player Free For All.', `${state.players[order[0]].name} won the opening roll and chooses a base first.`];
  beginOpeningSetup(state, ['P1', 'P2', 'P3'], 'placement');
  return state;
}

function recordTurnStart(player: PlayerState, round: number): void {
  player.turnStartRecord = { position: { ...player.position }, hp: player.hp, round };
  player.weaverHologramExpired = false;
}

function createPlayer(id: PlayerId, name: string, character: PlayerState['character'], position: Cell): PlayerState {
  const uniqueIds = character === 'tsuru' ? TSURU_CARD_IDS : character === 'vesper' ? VESPER_CARD_IDS : character === 'shinobi' ? OBI_WAN_CARD_IDS : character === 'orkk' ? DA_ORKK_CARD_IDS : character === 'magician' ? LOGAN_CARD_IDS : character === 'john-christ' ? JOHN_CHRIST_CARD_IDS : character === 'spectre' ? SPECTRE_CARD_IDS : character === 'wreckna' ? WRECKNA_CARD_IDS : character === 'merylin' ? MERYLIN_CARD_IDS : character === 'kazka' ? KAZKA_CARD_IDS : character === 'fyrebanks' ? FYREBANKS_CARD_IDS : [];
  const uniqueCards = uniqueIds.map((cardId) => ({ instanceId: `${id}-${++instanceSequence}`, cardId }));
  const hand: CardInstance[] = [];
  const dummyPool = CARDS.filter((card) => card.kind === 'attack' && card.id !== 'chip-cast' && card.id !== 'drain-strength' && !JOHN_CHRIST_CARD_IDS.includes(card.id) && !DA_ORKK_CARD_IDS.includes(card.id) && !SPECTRE_CARD_IDS.includes(card.id) && !WRECKNA_CARD_IDS.includes(card.id) && !MERYLIN_CARD_IDS.includes(card.id) && !KAZKA_CARD_IDS.includes(card.id) && !TSURU_CARD_IDS.includes(card.id) && !FYREBANKS_CARD_IDS.includes(card.id));
  const dummyDeck = shuffle(Array.from({ length: 10 }, () => ({ instanceId: `${id}-${++instanceSequence}`, cardId: dummyPool[Math.floor(rulesRandom() * dummyPool.length)].id })));
  const prototypeDeck: CardInstance[] = character === 'kazka' || character === 'vesper' || character === 'tsuru' ? (['attack-2', 'attack-3', 'defend-1', 'defend-1'] as CardTypeId[]).map((cardId) => ({ instanceId: `${id}-${++instanceSequence}`, cardId })) : [];
  let deck = character === 'shinobi' ? shuffle(uniqueCards) : character === 'john-christ' ? uniqueCards.slice(0, -5) : character === 'dummy' ? dummyDeck : character === 'kazka' || character === 'vesper' || character === 'tsuru' ? shuffle(prototypeDeck) : [];
  if (character === 'orkk') hand.push(...uniqueCards);
  if (character === 'magician') hand.push(...uniqueCards);
  if (character === 'john-christ') hand.push(...uniqueCards.slice(-5));
  if (character === 'spectre') hand.push(...uniqueCards);
  if (character === 'kazka' || character === 'vesper' || character === 'tsuru') hand.push(...uniqueCards);
  if (character === 'fyrebanks') {
    const startingCards = shuffle(uniqueCards.filter((card) => FYREBANKS_BASE_DECK.includes(card.cardId) && card.cardId !== FYREBANKS_BASE_PERK));
    hand.push(uniqueCards.find((card) => card.cardId === FYREBANKS_BASE_PERK)!, ...startingCards.splice(0, 2));
    deck = startingCards;
  }
  if (character === 'merylin') {
    const randomAttack = shuffle(uniqueCards.filter((instance) => cardDefinition(instance).kind === 'attack'))[0];
    const starterIds = new Set(['carian-stance', 'windwalker-stance', 'kamelot-stance', randomAttack?.cardId]);
    hand.push(...uniqueCards.filter((instance) => starterIds.has(instance.cardId)));
    deck = shuffle(uniqueCards.filter((instance) => !starterIds.has(instance.cardId)));
  }
  const isOrkk = character === 'orkk';
  const isMagician = character === 'magician';
  const isJohn = character === 'john-christ';
  const isWreckna = character === 'wreckna';
  const isSpectre = character === 'spectre';
  const isMerylin = character === 'merylin';
  const maximumHp = character === 'tsuru' ? 18 : character === 'fyrebanks' ? 16 : character === 'kazka' ? 18 : isMerylin ? 20 : isOrkk ? 24 : isMagician ? 17 : isSpectre ? 16 : isJohn ? 14 : isWreckna ? 15 : 20;
  return { ...(character === 'fyrebanks' ? { pyroCharges: 0 } : {}), id, name, character, hp: maximumHp, maxHp: maximumHp, moveRange: character === 'dummy' ? 8 : isOrkk || isMagician || isJohn || isSpectre || character === 'tsuru' ? 3 : 2, attackRange: isJohn || character === 'kazka' ? 3 : isMagician || isWreckna || character === 'vesper' || character === 'tsuru' || character === 'fyrebanks' ? 2 : 1, position, turnStartRecord: { position: { ...position }, hp: maximumHp, round: 1 }, weaverHologramExpired: false, removedDeck: [], weaverRemovedAtLastChoice: 0, deck, hand, discard: [], knownTopCardId: null, spellEcho: [null, null, null], actionsRemaining: 2, perkUsed: false, freeMoveUsed: false, movementRemaining: 0, movedThisTurn: false, lightsaberBuff: false, lightsaberStacks: 0, highgroundAdvantageBuff: false, pinnedStacks: 0, pinnedGainedThisTurn: 0, turnEndPinnedRemoved: false, swiftformMoveBonus: 0, grimoireMoveBonus: 0, swiftformCanPassEnemies: false, swiftformPinsPassedEnemies: false, swiftformLightsaberAtTurnEnd: false, swiftformEnemyUnderfoot: null, swiftformPinnedEnemyIds: [], movementAnnulledByBlessedSwiftness: false, rageStacks: 0, shieldEquipped: isOrkk, rageGainLocked: false, doubleRageUntilEnemyTurnEnd: false, manaPoints: 0, manaMode: 'generate', manaConsumeEventId: null, arcaneBoltAttackBonus: 0, damagedDuringEnemyTurn: false, spiritForm: false, spiritEnemyUnderfoot: null, spiritObjectUnderfoot: null, spiritSiphonedEnemyIds: [], spiritSiphonedMovement: 0, johnCumulativeMovementRemaining: 0, spiritMovementDepleted: false, spiritMovementSpentThisTurn: false, stoicShell: false, stoicShellStacks: 0, queuedBlessingCardIds: [], stoicShellHealedTurn: null, stoicShellHealEventId: null, stoicShellHealAmount: 0, spectreAttackBonus: 0, spectreAphoticShieldRemaining: 0, spectreAphoticAttackBonus: 0, spectreAccumulateStored: 0, spectreAccumulateActive: 0, spectreShadowMoveBonus: 0, spectreShadowDefensePenalty: 0, spectreOnBoxId: null, merylinSummonActive: false, matchStats: { squaresMoved: 0, attackDamage: 0, perkDamage: 0, defensiveRetaliationDamage: 0, totalDamage: 0, hitPointsHealed: 0, combatDamageBlocked: 0, objectsDestroyed: 0 } };
}

const TSURU_FORMS: readonly CardTypeId[] = ['falling-heron', 'wheeling-wing', 'piercing-bill'];
type TsuruState = PlayerState & { tsuruFormTurn?: number };

const modifierTotal = (modifiers: CombatModifier[]) => modifiers.reduce((sum, modifier) => sum + modifier.value, 0);

/** Wing's Edge and Piercing Bill's follow-up. Also remembers that a named form was used this turn. */
function tsuruAttackModifiers(state: GameState, attacker: PlayerState, cardId: CardTypeId, from: Cell, to: Cell): CombatModifier[] {
  if (attacker.character !== 'tsuru') return [];
  const modifiers: CombatModifier[] = [];
  if (!attacker.traitBlocked && isTsuruEdge(from, to)) modifiers.push({ value: 2, source: "Wing's Edge · exactly 2 Squares in a line" });
  if (cardId === 'piercing-bill' && (attacker as TsuruState).tsuruFormTurn === state.turn) modifiers.push({ value: 1, source: 'Piercing Bill · follow-up' });
  if (TSURU_FORMS.includes(cardId)) (attacker as TsuruState).tsuruFormTurn = state.turn;
  return modifiers;
}

export function isTsuruEdge(from: Cell, to: Cell): boolean {
  const dx = Math.abs(from.x - to.x), dy = Math.abs(from.y - to.y);
  return Math.max(dx, dy) === 2 && (dx === 0 || dy === 0 || dx === dy);
}

/** One Square directly away from `threat`, only onto a free Square of the same height. */
function tsuruStepBack(state: GameState, player: PlayerState, threat: Cell, cardName: string) {
  const dx = Math.sign(player.position.x - threat.x), dy = Math.sign(player.position.y - threat.y);
  const to = { x: player.position.x + dx, y: player.position.y + dy };
  const blocked = player.hp <= 0 || (!dx && !dy) || to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)
    || Object.values(state.players).some(other => other.hp > 0 && other.position.x === to.x && other.position.y === to.y)
    || state.objects.some(object => object.position.x === to.x && object.position.y === to.y)
    || (state.elevations[cellLabel(to)] ?? 0) !== (state.elevations[cellLabel(player.position)] ?? 0);
  if (blocked) { state.log.unshift(`${cardName}: ${player.name} had no free Square to step back to.`); return; }
  pushEntity(state, { kind: 'player', id: player.id, position: player.position }, dx, dy, 1, 1, player.id, false, 'other', false);
  state.log.unshift(`${cardName}: ${player.name} stepped back to ${cellLabel(player.position)}.`);
}

function resolveTsuruAfterCombat(state: GameState, pending: PendingAttack, defenseCardId: CardTypeId | null, active: { attack: boolean; defense: boolean }) {
  const attacker = state.players[pending.attackerId], defender = state.players[pending.defenderId];
  const push = (from: PlayerState, target: PlayerState, cardName: string) => {
    const dx = Math.sign(target.position.x - from.position.x), dy = Math.sign(target.position.y - from.position.y);
    if (target.hp <= 0 || from.hp <= 0 || (!dx && !dy)) return;
    pushEntity(state, { kind: 'player', id: target.id, position: target.position }, dx, dy, 1, 1, from.id, false, 'other');
    state.log.unshift(`${cardName} pushed ${target.name} away.`);
  };
  if (active.attack && pending.cardId === 'falling-heron') push(attacker, defender, 'Falling Heron');
  if (active.attack && pending.cardId === 'wheeling-wing') tsuruStepBack(state, attacker, defender.position, 'Wheeling Wing');
  if (active.defense && defenseCardId === 'feather-veil' && defender.hp > 0) tsuruStepBack(state, defender, attacker.position, 'Feather Veil');
  if (active.defense && defenseCardId === 'reed-parry') push(defender, attacker, 'Reed Parry');
}

/** The pushes wait for the butt of the glaive to strike the ground. */
export const CRANE_WHEEL_SLAM_MS = 1300;

function resolveCraneWheel(state: GameState, player: PlayerState, level: number) {
  const origin = { ...player.position };
  const targets = Object.values(state.players).filter(other => other.id !== player.id && other.hp > 0 && distance(other.position, origin) === 1);
  for (const target of targets) {
    const dx = Math.sign(target.position.x - origin.x), dy = Math.sign(target.position.y - origin.y);
    const previous = target.visualMovement;
    pushEntity(state, { kind: 'player', id: target.id, position: target.position }, dx, dy, level >= 2 ? 2 : 1, level, player.id, false, 'perk');
    if (target.visualMovement && target.visualMovement !== previous) {
      target.visualMovement.sourceCardId = 'crane-wheel';
      target.visualMovement.delayMs = CRANE_WHEEL_SLAM_MS;
    }
    if (level >= 3) dealDamage(state, target, 1, false, player.id, 'perk');
  }
  state.log.unshift(`Crane Wheel level ${level}: ${targets.length ? `${player.name} swept ${targets.map(target => target.name).join(' and ')} away` : 'no enemy stood adjacent'}.`);
}
export function distance(a: Cell, b: Cell): number { return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); }
export function diagonalMovementBlockedByObject(state: GameState, from: Cell, to: Cell, passThroughOccupants = false): boolean {
  if (Math.abs(to.x - from.x) !== 1 || Math.abs(to.y - from.y) !== 1) return false;
  const sideA = { x: to.x, y: from.y };
  const sideB = { x: from.x, y: to.y };
  const objectAt = (cell: Cell) => state.objects.some((object) => object.position.x === cell.x && object.position.y === cell.y
    && (!passThroughOccupants || isWallObject(object) || object.kind === 'pipe-button'));
  const entityAtSide = (cell: Cell) => objectAt(cell) || (!passThroughOccupants && Object.values(state.players).some((player) => player.hp > 0 && player.position.x === cell.x && player.position.y === cell.y));
  return entityAtSide(sideA) && entityAtSide(sideB) && (objectAt(sideA) || objectAt(sideB));
}
export function isSpectreShadowTrailCell(state: GameState, player: PlayerState, cell: Cell): boolean {
  const shadow = (state as SpectreTargetingState).spectreShadow;
  return player.character === 'spectre' && shadow?.casterId === player.id && (cellLabel(player.position) === cellLabel(cell) || shadow.trail.some((trailCell) => trailCell.x === cell.x && trailCell.y === cell.y));
}
function isSpectreShadowEdge(state: GameState, player: PlayerState, from: Cell, to: Cell): boolean {
  return isSpectreShadowTrailCell(state, player, from) && isSpectreShadowTrailCell(state, player, to);
}
function movementEdgeCost(state: GameState, player: PlayerState, from: Cell, cell: Cell): number {
    if (player.fyrestarter?.ignorePenalties && player.fyrestarter.stage === 'active') return 1;
    if (player.character === 'merylin' && player.windwalkerUnrestrictedMovement) return 1;
    const destinationIsBox = state.objects.some((object) => object.kind === 'wooden-box' && object.position.x === cell.x && object.position.y === cell.y);
    const leavingCharacter = Object.values(state.players).some((candidate) => candidate.id !== player.id && candidate.hp > 0 && candidate.position.x === from.x && candidate.position.y === from.y);
    const leavingFreeTransitObject = state.objects.some((object) => object.kind !== 'wooden-box' && object.position.x === from.x && object.position.y === from.y);
    const freeShadowExit = !destinationIsBox && isSpectreShadowEdge(state, player, from, cell) && (leavingCharacter || leavingFreeTransitObject);
    const leavingWater = isShallowWater(state, from);
    const enteringWater = isShallowWater(state, cell);
    return Number(!freeShadowExit) + Number(leavingWater || enteringWater);
}
export function movementCost(state: GameState, player: PlayerState, path: Cell[]): number {
  let from = player.position;
  return path.reduce((cost, cell) => {
    const edgeCost = movementEdgeCost(state, player, from, cell);
    from = cell;
    return cost + edgeCost;
  }, 0);
}
export type SquareModification = 'patch-of-flames' | 'water' | 'shallow-water';
type SquareModificationState = { squareModifications?: Record<string, SquareModification[]>; flameSquareCreators?: Record<string, PlayerId>; pendingDashBurning?: Partial<Record<PlayerId, number>>; pendingDashBurningSources?: Partial<Record<PlayerId, PlayerId[]>>; flameVisits?: Partial<Record<PlayerId, { square: string; paid: boolean }>> };

export function isWaterSquare(state: GameState, cell: Cell): boolean {
  const modifiers = state.squareModifications?.[cellLabel(cell)];
  return Boolean(modifiers?.includes('water') || isShallowWater(state, cell));
}

export function isBurningSquare(state: GameState, cell: Cell): boolean {
  const arena = arenaForState(state);
  const label = cellLabel(cell);
  return Boolean(state.squareModifications?.[label]?.includes('patch-of-flames'))
    && !isWaterSquare(state, cell) && !arena.pillars.includes(label) && !arena.buttonSquares?.includes(label)
    && !state.objects.some((object) => isFixedWallObject(object) && cellLabel(object.position) === label);
}

// Mutates authoritative state; future Cards/abilities can use this without replacing terrain.
export function modifySquare(state: GameState, cell: Cell, modification: SquareModification, creatorId: PlayerId = state.activePlayerId): boolean {
  if (cell.x < 1 || cell.x > boardWidth(state) || cell.y < 0 || cell.y >= boardHeight(state)) return false;
  const arena = arenaForState(state);
  const label = cellLabel(cell);
  if (modification === 'patch-of-flames' && (isWaterSquare(state, cell) || arena.pillars.includes(label)
    || arena.buttonSquares?.includes(label) || state.objects.some((object) => isFixedWallObject(object) && cellLabel(object.position) === label))) return false;
  const modifiers = (state.squareModifications ??= {})[label] ?? [];
  const retained = modification === 'patch-of-flames' ? modifiers : modifiers.filter((entry) => entry !== 'patch-of-flames');
  state.squareModifications[label] = [...new Set([...retained, modification])];
  if (modification === 'patch-of-flames') (state.flameSquareCreators ??= {})[label] = creatorId;
  else {
    if (state.flameSquareCreators) delete state.flameSquareCreators[label];
    clearFlameVisits(state, label);
  }
  return true;
}

function clearFlameVisits(state: GameState, label: string): void {
  for (const player of Object.values(state.players)) {
    if (state.flameVisits?.[player.id]?.square === label) delete state.flameVisits[player.id];
  }
}

function removeFlameSquare(state: GameState, label: string): void {
  clearFlameVisits(state, label);
  const modifiers = state.squareModifications?.[label];
  if (modifiers) {
    state.squareModifications![label] = modifiers.filter((entry) => entry !== 'patch-of-flames');
    if (state.squareModifications![label].length === 0) delete state.squareModifications![label];
  }
  if (state.flameSquareCreators) delete state.flameSquareCreators[label];
}

function expireFlameSquares(state: GameState, player: PlayerState): void {
  let expired = 0;
  for (const [label, modifiers] of Object.entries(state.squareModifications ?? {})) {
    const creator = state.flameSquareCreators?.[label];
    // Older snapshots have no ownership; expire those at the next Fyrebanks turn.
    if (modifiers.includes('patch-of-flames') && (creator === player.id || !creator && player.character === 'fyrebanks')) {
      removeFlameSquare(state, label); expired++;
    }
  }
  if (expired) state.log.unshift(`${expired} Patch${expired === 1 ? '' : 'es'} of Flames expired at the start of ${player.name}'s turn.`);
}

function extinguishFlameSquares(state: GameState): void {
  for (const [label, modifiers] of Object.entries(state.squareModifications ?? {})) {
    if (modifiers.includes('patch-of-flames') && !isBurningSquare(state, cellFromLabel(label))) {
      removeFlameSquare(state, label);
    }
  }
}

function receiveFlamesBurning(state: GameState, player: PlayerState, count = 1, sources: PlayerId[] = []): void {
  if (player.hp <= 0) return;
  if (count > 0 && preventShinobiStatus(state, player, 'Burning from Patch of Flames')) return;
  // Terrain remains environmental, but retains its creator for later Damage statistics.
  for (let index = 0; index < count; index++) player.hand.push({ instanceId: `${player.id}-flames-burning-${++instanceSequence}`, cardId: 'burning', revealedToOpponent: true, sourcePlayerId: sources[index] && state.players[sources[index]] ? sources[index] : player.id, environmentalBurning: true });
  if (count > 0) state.log.unshift(`${player.name} received ${count} Burning Card${count === 1 ? '' : 's'} from Patch of Flames.`);
}

function collectApples(state: GameState, player: PlayerState, cell: Cell): void {
  if (player.hp <= 0 || arenaForState(state).id !== 'lordaeron') return;
  const collected = (state.appleObjects ?? []).filter((apple) => cellLabel(apple.position) === cellLabel(cell));
  if (!collected.length) return;
  state.appleObjects = state.appleObjects!.filter((apple) => !collected.includes(apple));
  player.appleMovementRemaining = (player.appleMovementRemaining ?? 0) + collected.length;
  player.movementRemaining += collected.length;
  if (player.character === 'john-christ') player.johnCumulativeMovementRemaining += collected.length;
  showStatEffect(state, player, collected.length, 'MOV');
  state.log.unshift(`${player.name} picked up ${collected.length} Apple${collected.length === 1 ? '' : 's'} and gained ${collected.length} MOV until the current turn ends.`);
}

function spendAppleMovement(player: PlayerState, amount: number): void {
  if (player.appleMovementRemaining) player.appleMovementRemaining = Math.max(0, player.appleMovementRemaining - Math.max(0, amount));
}

function moveCharacterTo(state: GameState, player: PlayerState, to: Cell, path: Cell[] = [to], voluntary = false, ignoreFlames = false): void {
  let from = player.position;
  const encounterSources: PlayerId[] = [];
  for (const cell of path) {
    if (cellLabel(from) === cellLabel(cell)) continue;
    const visit = state.flameVisits?.[player.id];
    if (!ignoreFlames && isBurningSquare(state, from) && !(visit?.square === cellLabel(from) && visit.paid)) encounterSources.push(state.flameSquareCreators?.[cellLabel(from)] ?? player.id);
    if (state.flameVisits) delete state.flameVisits[player.id];
    if (isBurningSquare(state, cell)) {
      (state.flameVisits ??= {})[player.id] = { square: cellLabel(cell), paid: voluntary && !ignoreFlames };
      if (voluntary && !ignoreFlames) encounterSources.push(state.flameSquareCreators?.[cellLabel(cell)] ?? player.id);
    }
    const dash = player.fyrestarter;
    if (dash?.stage === 'active' && dash.level >= 3 && dash.patchesCreated < 3 && !isBurningSquare(state, from) && modifySquare(state, from, 'patch-of-flames', player.id)) dash.patchesCreated++;
    from = cell;
    player.position = { ...cell };
    collectApples(state, player, cell);
    resolveFlameWardMovement(state, { kind: 'player', id: player.id, ownerId: player.id, position: player.position, name: player.name });
    if (player.hp <= 0 || state.phase === 'finished') {
      // In FFA, let normal command cleanup advance a defeated mover's turn.
      if (player.hp <= 0 && state.phase !== 'finished' && state.activePlayerId === player.id) state.phase = 'active';
      if (player.visualMovement) {
        const reached = path.findIndex((step) => cellLabel(step) === cellLabel(cell));
        player.visualMovement.path = path.slice(0, reached + 1).map((step) => ({ ...step }));
      }
      return;
    }
  }
  if (encounterSources.length > 0) {
    if (state.phase === 'dashing' && player.id === state.activePlayerId) {
      const pending = state.pendingDashBurning ??= {};
      pending[player.id] = (pending[player.id] ?? 0) + encounterSources.length;
      const sources = state.pendingDashBurningSources ??= {};
      sources[player.id] = [...(sources[player.id] ?? Array<PlayerId>(pending[player.id]! - encounterSources.length).fill(player.id)), ...encounterSources];
    } else receiveFlamesBurning(state, player, encounterSources.length, encounterSources);
  }
  player.position = { ...to };
}

function isPipeZoneFlooded(state: GameState, zone: 1 | 2): boolean {
  return (state.pipeFloodUntil?.[zone] ?? 0) > (state.pipeTurnIndex ?? 0);
}

export function isShallowWater(state: GameState, cell: Cell): boolean {
  const label = cellLabel(cell);
  if (state.squareModifications?.[label]?.includes('shallow-water')) return true;
  if (arenaForState(state).id !== 'pipe') return false;
  return (THE_PIPE_ARENA.waterZones?.[1].includes(label) && isPipeZoneFlooded(state, 1))
    || (THE_PIPE_ARENA.waterZones?.[2].includes(label) && isPipeZoneFlooded(state, 2))
    || false;
}
function hasOtherLivingPlayer(state: GameState, player: PlayerState, cell: Cell): boolean {
  return Object.values(state.players).some(candidate => candidate.id !== player.id && candidate.hp > 0 && distance(candidate.position, cell) === 0);
}

export function isWindwalkerEnemyTransit(state: GameState, player: PlayerState, cell: Cell = player.position): boolean {
  return player.character === 'merylin' && Boolean(player.windwalkerUnrestrictedMovement) && hasOtherLivingPlayer(state, player, cell);
}

export function movementPath(state: GameState, player: PlayerState, destination: Cell, options?: { allowWindwalkerTransit?: boolean; maximumCost?: number }): Cell[] {
  const windwalkerTraversal = player.character === 'merylin' && Boolean(player.windwalkerUnrestrictedMovement);
  const endsOnEnemy = windwalkerTraversal && hasOtherLivingPlayer(state, player, destination);
  if (windwalkerTraversal && ((endsOnEnemy && !options?.allowWindwalkerTransit)
    || state.objects.some(object => distance(object.position, destination) === 0))) return [];
  const route = findMovementPath(state, player, destination, options?.maximumCost);
  if (endsOnEnemy && route.length > 0) {
    // Windwalker steps each cost 1 MOV. Reserve enough to reach an empty Square.
    const remaining = player.movementRemaining - route.length;
    if (remaining < 1 || !findMovementPath(state, { ...player, position: destination }, undefined, remaining).length) return [];
  }
  return route;
}

function findMovementPath(state: GameState, player: PlayerState, destination?: Cell, maximumCost = Infinity): Cell[] {
  const windwalkerTraversal = player.character === 'merylin' && Boolean(player.windwalkerUnrestrictedMovement);
  const key = (cell: Cell) => `${cell.x},${cell.y}`;
  type MovementRoute = { cell: Cell; path: Cell[]; cost: number; diagonalSteps: number };
  const queue: MovementRoute[] = [{ cell: player.position, path: [], cost: 0, diagonalSteps: 0 }];
  const bestRouteTo = new Map<string, { cost: number; diagonalSteps: number }>([
    [key(player.position), { cost: 0, diagonalSteps: 0 }],
  ]);
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost || a.diagonalSteps - b.diagonalSteps);
    const current = queue.shift()!;
    const currentBest = bestRouteTo.get(key(current.cell));
    if (!currentBest || currentBest.cost !== current.cost || currentBest.diagonalSteps !== current.diagonalSteps) continue;
    if (destination ? distance(current.cell, destination) === 0 : current.path.length > 0
      && !hasOtherLivingPlayer(state, player, current.cell)
      && !state.objects.some(object => distance(object.position, current.cell) === 0)) return current.path;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const next = { x: current.cell.x + dx, y: current.cell.y + dy };
      if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state)) continue;
      const shadowEdge = isSpectreShadowEdge(state, player, current.cell, next);
      if (isForbiddenHighGroundAscentForPlayer(state, player, current.cell, next)) continue;
      if (!player.spiritForm && diagonalMovementBlockedByObject(state, current.cell, next, windwalkerTraversal) && !shadowEdge) continue;
      if (windwalkerTraversal && state.objects.some((object) => object.position.x === next.x && object.position.y === next.y
        && (isWallObject(object) || object.kind === 'pipe-button'))) continue;
      const nextObject = state.objects.find((object) => object.position.x === next.x && object.position.y === next.y);
      const reachesDestination = destination !== undefined && distance(next, destination) === 0;
      const wrecknaEnteringDestinationTomb = player.character === 'wreckna' && nextObject?.kind === 'tomb' && reachesDestination;
      const shadowTransit = shadowEdge && !reachesDestination;
      const shadowBoxDestination = shadowEdge && nextObject?.kind === 'wooden-box' && reachesDestination;
      const enemyOccupiesNext = hasOtherLivingPlayer(state, player, next);
      const shadowOccupiedDestination = shadowEdge && reachesDestination && (enemyOccupiesNext || Boolean(nextObject && nextObject.kind !== 'wooden-box'));
      if (!player.spiritForm && nextObject && !windwalkerTraversal && !wrecknaEnteringDestinationTomb && !shadowTransit && !shadowBoxDestination && !shadowOccupiedDestination) continue;
      if (enemyOccupiesNext && !windwalkerTraversal && !shadowTransit && !shadowOccupiedDestination && !player.swiftformCanPassEnemies && !player.spiritForm) continue;
      if (isHighGroundSlideEntry(state, current.cell, next) && !ignoresSlideEffects(state, player, next) && !reachesDestination) continue;
      const cost = current.cost + movementEdgeCost(state, player, current.cell, next);
      if (cost > maximumCost) continue;
      const diagonalSteps = current.diagonalSteps + Number(dx !== 0 && dy !== 0);
      const knownRoute = bestRouteTo.get(key(next));
      if (knownRoute && (knownRoute.cost < cost || (knownRoute.cost === cost && knownRoute.diagonalSteps <= diagonalSteps))) continue;
      bestRouteTo.set(key(next), { cost, diagonalSteps });
      queue.push({ cell: next, path: [...current.path, next], cost, diagonalSteps });
    }
  }
  return [];
}
function applySwiftformPinnedOnce(state: GameState, player: PlayerState, enemyId: PlayerId): boolean {
  if (!player.swiftformPinsPassedEnemies || player.swiftformPinnedEnemyIds.includes(enemyId)) return false;
  if (state.players[enemyId].spectreShadowCloakActive) return false;
  applyPinned(state.players[enemyId], 1, state, player.id);
  player.swiftformPinnedEnemyIds.push(enemyId);
  return true;
}

function resolveMoonlightWave(state: GameState, attacker: PlayerState, attackerPosition: Cell, targetPosition: Cell) {
  const dx = Math.sign(targetPosition.x - attackerPosition.x);
  const dy = Math.sign(targetPosition.y - attackerPosition.y);
  if (dx === 0 && dy === 0) return;
  const waveCells = [1, 2]
    .map((step) => ({ x: targetPosition.x + dx * step, y: targetPosition.y + dy * step }))
    .filter((cell) => cell.x >= 1 && cell.x <= boardWidth(state) && cell.y >= 0 && cell.y < boardHeight(state));
  if (waveCells.length === 0) {
    state.log.unshift('Moonlight formed at the Board edge and found no Square behind its target.');
    return;
  }
  const animationId = `${state.turn}-moonwave-${++instanceSequence}`;
  state.spellProjectiles.push({ id: animationId, casterId: attacker.id, targetId: 'moonlight-wave', from: { ...targetPosition }, to: { ...waveCells[waveCells.length - 1] }, path: waveCells.map((cell) => ({ ...cell })), count: 1, damage: 0, style: 'moonwave' });
  for (const [index, cell] of waveCells.entries()) {
    const firstEvent = state.objectPushAnimations.length;
    const objects = state.objects.filter((object) => object.position.x === cell.x && object.position.y === cell.y);
    for (const object of objects) {
      if (object.kind === 'spectre-replica' && object.ownerId) {
        const owner = state.players[object.ownerId];
        const damage = index === 0 ? 1 : 2;
        dealDamage(state, owner, damage, false, attacker.id, 'attack');
      } else destroyObject(state, object.id, attacker.id, 'with Moonlight\'s moonwave');
    }
    const squareDamage = index === 0 ? 1 : 2;
    for (const target of Object.values(state.players).filter((player) => player.hp > 0 && player.position.x === cell.x && player.position.y === cell.y)) {
      dealDamage(state, target, squareDamage, false, attacker.id, 'attack');
    }
    // Presentation follows the wave's position, not combat-summary closure.
    for (const event of state.objectPushAnimations.slice(firstEvent)) {
      if (event.damage) {
        event.damage.triggerAnimationId = animationId;
        event.damage.triggerRouteProgress = (index + 1) / waveCells.length;
      }
      if (event.destroy) {
        Object.assign(event, { triggerAnimationId: animationId, triggerRouteProgress: (index + 1) / waveCells.length });
      }
    }
  }
  state.log.unshift(`Moonlight sent a moonwave ${waveCells.length} Square${waveCells.length === 1 ? '' : 's'} behind the target, dealing 1 Damage on the first Square and 2 on the second.`);
}

function resolveStingAfterCombat(state: GameState, attacker: PlayerState, cardInstanceId: string) {
  const nearbyEnemy = enemyBodies(state, attacker.id).some((body) => distance(attacker.position, body.position) <= 2);
  if (nearbyEnemy) {
    grantMerylinSummon(state, attacker.id, 'Sting');
    const drawn = drawCards(attacker, 1);
    state.log.unshift(`Sting found an enemy Character within 2 Squares; ${attacker.name} gained Summon and drew ${drawn} Card${drawn === 1 ? '' : 's'}.`);
    return;
  }
  if (returnDiscardedCardToHand(attacker, cardInstanceId)) state.log.unshift(`Sting found no enemy Character within 2 Squares and returned to ${attacker.name}'s Hand.`);
}

function resolveDejaVuAtDeclaration(state: GameState, attacker: PlayerState, cardInstanceId: string, controlsReplica: boolean, targetDescription = '') {
  if (!controlsReplica) {
    returnDiscardedCardToHand(attacker, cardInstanceId);
    state.log.unshift(`Deja Vu found no replica and returned to ${attacker.name}'s Hand${targetDescription}.`);
    return;
  }

  // The played card is still resolving and must not be eligible for the draw it creates.
  // Keep it outside the Discard while drawCards performs any empty-Deck reshuffle.
  const discardIndex = attacker.discard.findIndex((card) => card.instanceId === cardInstanceId);
  const resolvingCard = discardIndex >= 0 ? attacker.discard.splice(discardIndex, 1)[0] : null;
  attacker.actionsRemaining += 1;
  const drawn = drawCards(attacker, 1);
  if (resolvingCard) attacker.discard.push(resolvingCard);
  state.log.unshift(`Deja Vu found Spectre's replica, restored 1 Action, and drew ${drawn} Card${targetDescription}.`);
}

type FrostmourneChoiceState = GameState & { frostmourne?: { playerId: PlayerId; cardInstanceId: string; resumePhase: GamePhase } | null };
function beginFrostmourneChoice(state: GameState, attacker: PlayerState, cardInstanceId: string, resumePhase: GamePhase): boolean {
  if (attacker.frostmourneSacrificedThisTurn) return false;
  if (attacker.hp <= 1 || !attacker.discard.some((card) => card.instanceId === cardInstanceId && card.cardId === 'frostmourne')) {
    if (attacker.hp <= 1) state.log.unshift(`${attacker.name} cannot sacrifice 1 Hit Point for Frostmourne while at ${attacker.hp} HP.`);
    return false;
  }
  (state as FrostmourneChoiceState).frostmourne = { playerId: attacker.id, cardInstanceId, resumePhase };
  state.phase = 'choosing-frostmourne';
  state.log.unshift(`${attacker.name} may sacrifice 1 Hit Point to put Frostmourne on top of the Deck, gain 1 Action, and Summon.`);
  return true;
}

function resolveFrostmourneDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const extended = state as FrostmourneChoiceState;
  const choice = extended.frostmourne;
  if (state.phase !== 'choosing-frostmourne' || !choice || choice.playerId !== playerId) return fail(state, 'Frostmourne is not waiting for this Player.');
  const player = state.players[playerId];
  if (use && player.frostmourneSacrificedThisTurn) return fail(state, 'Frostmourne has already been used this turn.');
  if (use && player.hp <= 1) return fail(state, 'Frostmourne requires more than 1 Hit Point to pay its sacrifice.');
  const resumePhase = choice.resumePhase;
  extended.frostmourne = null;
  if (use) {
    const discardIndex = player.discard.findIndex((card) => card.instanceId === choice.cardInstanceId && card.cardId === 'frostmourne');
    if (discardIndex < 0) return fail(state, 'Frostmourne is no longer in this Player\'s Discard.');
    dealDamage(state, player, 1, false, player.id, 'other');
    const [frostmourne] = player.discard.splice(discardIndex, 1);
    frostmourne.revealedToOpponent = false;
    player.deck.push(frostmourne);
    const knownTop = player.knownTopCardIds?.length ? player.knownTopCardIds : player.knownTopCardId ? [player.knownTopCardId] : [];
    player.knownTopCardIds = ['frostmourne', ...knownTop];
    player.knownTopCardId = 'frostmourne';
    player.frostmourneSacrificedThisTurn = true;
    player.actionsRemaining += 1;
    grantMerylinSummon(state, player.id, 'Frostmourne');
    state.log.unshift(`${player.name} sacrificed 1 Hit Point, put Frostmourne on top of the Deck, gained 1 Action, and Summoned.`);
  } else state.log.unshift(`${player.name} left Frostmourne in Discard.`);
  state.phase = resumePhase;
  if (resumePhase === 'active') state.pendingAttack = null;
  return ok(state);
}

export type ObjectLightbringerState = GameState & { objectLightbringer?: { playerId: PlayerId; cardInstanceId: string; objectId: string; origin: Cell; range: number; lensAttack?: LensAttackRoute } | null };

export type LensWaypoint = { lensId: string; position: Cell };
export type LensAttackRoute = { entry?: LensWaypoint; lensId: string; position: Cell; target: Cell; fyrePoints: number; origin: Cell; exitDirection?: Cell };

/** The same rounded direct line used by line-of-sight checks, including both ends. */
export function rayOfFirePath(state: GameState, playerId: PlayerId, to: Cell): Cell[] | null {
  const player = state.players[playerId];
  if (!player || player.hp <= 0 || !Number.isInteger(to.x) || !Number.isInteger(to.y)
    || to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)
    || distance(player.position, to) > effectiveAttackRange(state, player) || !hasLineOfSight(state, player.position, to)) return null;
  const from = player.position;
  const steps = distance(from, to);
  return steps === 0 ? [{ ...from }] : Array.from({ length: steps + 1 }, (_, step) => ({
    x: Math.round(from.x + (to.x - from.x) * step / steps),
    y: Math.round(from.y + (to.y - from.y) * step / steps),
  }));
}

function resolveRayOfFireSquare(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const player = state.players[playerId];
  if (state.phase !== 'choosing-ray-of-fire-square' || state.activePlayerId !== playerId || !player?.rayOfFire) return fail(state, 'Ray of Fire is not waiting for this Player to choose a Square.');
  const path = rayOfFirePath(state, playerId, to);
  if (!path) return fail(state, 'Choose a visible Square within Attack Range for Ray of Fire.');
  const level = player.rayOfFire.level;
  delete player.rayOfFire;
  state.phase = 'active';
  const created = path.filter(square => modifySquare(state, square, 'patch-of-flames', playerId));
  const animationId = `${state.turn}-ray-of-fire-${++instanceSequence}`;
  state.spellProjectiles.push({ id: animationId, casterId: playerId, targetId: 'ray-of-fire',
    from: { ...player.position }, to: { ...to }, path: created, count: 1, damage: 0, style: 'ray-of-fire' });
  state.log.unshift(`Ray of Fire placed ${created.length} Patches of Flames along ${path.map(cellLabel).join(' → ')}.`);
  if (level >= 2) {
    const firstAbsorptionEvent = state.spellProjectiles.length;
    if (absorbFlames(state, playerId)) state.spellProjectiles[firstAbsorptionEvent].afterProjectileId = animationId;
  }
  if (level >= 3 && (state.phase as GamePhase) !== 'finished' && player.hp > 0) {
    const affected = new Set<PlayerId>();
    for (const target of enemyBodies(state, playerId).filter((body) => cellLabel(body.position) === cellLabel(to))) {
      if (affected.has(target.ownerId)) continue;
      affected.add(target.ownerId);
      const enemy = state.players[target.ownerId];
      const firstImpactEvent = state.objectPushAnimations.length;
      const dealt = damageCharacterBody(state, target, 1, false, playerId, 'perk');
      for (const event of state.objectPushAnimations.slice(firstImpactEvent)) {
        if (event.damage && !event.damage.triggerAnimationId) event.damage.triggerAnimationId = animationId;
      }
      const applied = enemy.hp > 0 && addForcedStatusCard(state, enemy, 'burning', 'hand', playerId, 'perk', true);
      if (applied) state.spellProjectiles[state.spellProjectiles.length - 1].afterProjectileId = animationId;
      state.log.unshift(`Ray of Fire dealt ${dealt} Damage to ${target.name}${applied ? ' and applied Burning' : ''}.`);
      if ((state.phase as GamePhase) === 'finished') break;
    }
  }
  return ok(state);
}

function lensToReplace(state: GameState, playerId: PlayerId): BoardObject | undefined {
  const owned = state.objects.filter((object) => object.kind === 'lens' && object.ownerId === playerId);
  return owned.length >= 2 ? owned[0] : undefined;
}

function lensPlacementSquareAvailable(state: GameState, to: Cell, replaced?: BoardObject): boolean {
  const label = cellLabel(to);
  return !state.objects.some((object) => object.id !== replaced?.id && cellLabel(object.position) === label)
    && !Object.values(state.players).some((other) => other.hp > 0 && cellLabel(other.position) === label);
}

export function lensSummonSquareEligible(state: GameState, playerId: PlayerId, to: Cell): boolean {
  const player = state.players[playerId];
  return Boolean(player && player.character === 'fyrebanks' && distance(player.position, to) === 1
    && Number.isInteger(to.x) && Number.isInteger(to.y) && to.x >= 1 && to.x <= boardWidth(state) && to.y >= 0 && to.y < boardHeight(state)
    && hasLineOfSight(state, player.position, to)
    && lensPlacementSquareAvailable(state, to, lensToReplace(state, playerId)));
}

export function lensPushSquareEligible(state: GameState, playerId: PlayerId, to: Cell): boolean {
  const pending = state.lensPerk;
  const lens = state.objects.find((object) => object.id === pending?.lensId && object.kind === 'lens');
  if (!lens || pending?.casterId !== playerId || state.phase !== 'choosing-lens-push') return false;
  const dx = to.x - lens.position.x, dy = to.y - lens.position.y;
  const caster = state.players[playerId];
  return Number.isInteger(to.x) && Number.isInteger(to.y) && distance(lens.position, to) === 1
    && dx * (lens.position.x - caster.position.x) + dy * (lens.position.y - caster.position.y) >= 0;
}

function finishLensPerk(state: GameState): void {
  const pending = state.lensPerk!;
  if (pending.level >= 3) {
    state.players[pending.casterId].lensBurningReady = true;
    state.log.unshift('Lens: the next Attack through Lens applies Burning after both Cards’ post-combat effects.');
  }
  delete state.lensPerk;
  if (state.phase !== 'finished') state.phase = 'active';
}

function resolveLensSquare(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const pending = state.lensPerk;
  if (state.phase !== 'choosing-lens-square' || pending?.casterId !== playerId) return fail(state, 'Lens is not waiting for this Player to choose a Square.');
  if (!lensSummonSquareEligible(state, playerId, to)) return fail(state, 'Choose an empty adjacent Square for Lens.');
  if (!summonLens(state, playerId, to)) return fail(state, 'Lens could not be summoned on that Square.');
  pending.lensId = state.objects.at(-1)!.id;
  if (pending.level >= 2) state.phase = 'choosing-lens-push';
  else finishLensPerk(state);
  return ok(state);
}

function resolveLensPush(state: GameState, playerId: PlayerId, to: Cell | null): CommandResult {
  const pending = state.lensPerk;
  if (state.phase !== 'choosing-lens-push' || pending?.casterId !== playerId) return fail(state, 'Lens is not waiting for this Player to choose a push.');
  if (to) {
    if (!lensPushSquareEligible(state, playerId, to)) return fail(state, 'Choose a push direction away from Fyrebanks, or keep Lens here.');
    const entity = getPushEntity(state, 'object', pending.lensId!)!;
    pushEntity(state, entity, to.x - entity.position.x, to.y - entity.position.y, 1, 2, playerId, true, 'perk', true, 0, false, false, true);
  } else state.log.unshift(`${state.players[playerId].name} kept Lens in place without pushing.`);
  finishLensPerk(state);
  return ok(state);
}

// Persistent negative effects are tagged here at their state fields, just as
// negative Status Cards are tagged on their card definitions.
const NEGATIVE_PLAYER_EFFECT_DEFAULTS = {
  pinnedStacks: 0,
  traitBlocked: false,
  brainFreezeCombatBlocked: false,
  chargeDebuff: null,
  movementAnnulledByBlessedSwiftness: false,
  hexMovementPenalty: 0,
  spectreShadowDefensePenalty: 0,
  spiritSiphonedMovement: 0,
} as const satisfies Partial<PlayerState>;
const negativePlayerEffectFields = Object.keys(NEGATIVE_PLAYER_EFFECT_DEFAULTS) as (keyof typeof NEGATIVE_PLAYER_EFFECT_DEFAULTS)[];

function resolvePendingCounterflame(state: GameState): void {
  const reaction = state.pendingCounterflame;
  const spectre = state as SpectreTargetingState;
  if (!reaction || state.combatReveal || state.pendingAttack || state.pyrodash || spectre.pendingSplit || spectre.pendingAnguish
    || (state.phase !== 'active' && state.phase !== 'finished')) return;
  delete state.pendingCounterflame;
  const combat = reaction.combat;
  const defender = state.players[combat.defenderId], attacker = state.players[combat.attackerId];
  if (defender.hp <= 0 || attacker.hp <= 0) return;
  const attackerSquare = attackingSpectreReplica(state, combat)?.position ?? attacker.position;
  if (modifySquare(state, attackerSquare, 'patch-of-flames', defender.id)) state.log.unshift(`Counterflame created Patch of Flames at ${cellLabel(attackerSquare)}.`);
}

function resolvePocketLensMovement(state: GameState, player: PlayerState, origin: Cell, target: Cell, fp: number, fallbackTarget: Cell = target): string | undefined {
  if (player.hp <= 0 || state.phase === 'finished') return;
  const firstEffectEvent = state.objectPushAnimations.length;
  const previousVisual = player.visualMovement;
  const dx = Math.sign(origin.x - target.x), dy = Math.sign(origin.y - target.y);
  const distanceBudget = Math.max(0, Math.min(3, fp));
  if (distanceBudget > 0 && (dx || dy)) {
    pushEntity(state, { kind: 'player', id: player.id, position: player.position }, dx, dy, distanceBudget, 1, player.id, false, 'attack', true, 0, false, true, false, true);
    if (player.visualMovement && player.visualMovement !== previousVisual) player.visualMovement.sourceCardId = 'pocket-lens';
    state.log.unshift(`Pocket Lens pushed ${player.name} away from the Attack direction for up to ${distanceBudget} FP Squares, transferring remaining momentum into movable Objects.`);
  }
  if (player.hp <= 0 || (state.phase as GamePhase) === 'finished' || player.character !== 'fyrebanks') return;
  let placement: Cell | undefined = origin;
  if (!lensPlacementSquareAvailable(state, origin, lensToReplace(state, player.id))) {
    const candidates: Cell[] = [];
    for (let x = player.position.x - 1; x <= player.position.x + 1; x++) for (let y = player.position.y - 1; y <= player.position.y + 1; y++) {
      const cell = { x, y };
      if (x < 1 || x > boardWidth(state) || y < 0 || y >= boardHeight(state)
        || distance(player.position, cell) !== 1 || distance(fallbackTarget, cell) !== 1
        || !lensPlacementSquareAvailable(state, cell)) continue;
      candidates.push(cell);
    }
    const squaredDistance = (a: Cell, b: Cell) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
    candidates.sort((a, b) => squaredDistance(player.position, a) - squaredDistance(player.position, b)
      || squaredDistance(fallbackTarget, a) - squaredDistance(fallbackTarget, b) || a.x - b.x || a.y - b.y);
    placement = candidates[0];
  }
  if (!placement) {
    state.log.unshift('Pocket Lens could not create Lens: no vacant Square is adjacent to both Fyrebanks and the target.');
    return;
  }
  if (!summonLens(state, player.id, placement)) return;
  const lens = state.objects.at(-1)!;
  lens.lensFacing = { x: Math.sign(target.x - origin.x), y: Math.sign(target.y - origin.y) };
  state.spellProjectiles.push({ id: lens.id, casterId: player.id, targetId: lens.id, from: { ...origin },
    to: { ...target }, path: [], count: 1, damage: 0, style: 'pocket-lens' });
  if (player.visualMovement && player.visualMovement !== previousVisual) player.visualMovement.triggerAnimationId ??= lens.id;
  for (const event of state.objectPushAnimations.slice(firstEffectEvent)) {
    if (event.damage) event.damage.triggerAnimationId ??= lens.id;
    else event.triggerAnimationId ??= lens.id;
  }
  return lens.id;
}

function resolvePendingLensBurning(state: GameState): void {
  const pending = state.pendingLensBurning;
  const spectre = state as SpectreTargetingState;
  if (!pending || state.combatReveal || state.pendingAttack || state.pyrodash || spectre.pendingSplit || spectre.pendingAnguish
    || (state.phase !== 'active' && state.phase !== 'finished')) return;
  delete state.pendingLensBurning;
  const target = state.players[pending.targetId];
  if (target?.hp > 0 && addForcedStatusCard(state, target, 'burning', 'hand', pending.casterId, 'perk', true)) {
    state.log.unshift(`Lens applied Burning to ${target.name} after both Cards’ post-combat effects.`);
  }
}

/** Create a Lens, replacing the player's oldest Lens if they already have two. */
export function summonLens(state: GameState, playerId: PlayerId, position: Cell): boolean {
  const player = state.players[playerId];
  if (!player || player.character !== 'fyrebanks' || player.hp <= 0 || state.phase === 'finished') return false;
  const replaced = lensToReplace(state, playerId);
  if (position.x < 1 || position.x > boardWidth(state) || position.y < 0 || position.y >= boardHeight(state)
    || !Number.isInteger(position.x) || !Number.isInteger(position.y)
    || !lensPlacementSquareAvailable(state, position, replaced)) return false;
  if (replaced) destroyObject(state, replaced.id, playerId, 'Lens replacement');
  state.objects.push({ id: `lens-${++instanceSequence}`, name: 'Lens', kind: 'lens', hp: 1, maxHp: 1, position: { ...position }, ownerId: playerId });
  state.log.unshift(`${player.name} summoned the Lens at ${cellLabel(position)}.`);
  return true;
}

export function isStraightAttackLine(from: Cell, to: Cell): boolean {
  const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y);
  return (dx > 0 || dy > 0) && (!dx || !dy || dx === dy);
}

export function directAttackReaches(state: GameState, player: PlayerState, cardId: CardTypeId, target: Cell): boolean {
  return attackCardTargetInRange(state, player, cardId, target) && hasLineOfSight(state, player.position, target)
    && canAttackTargetSquare(state, player.position, target);
}

/** A Lens magnifies forward along the incoming line: straight ahead at Range 1, or that line plus one Square to either side at Range 2. */
function lensReaches(state: GameState, from: Cell, lens: BoardObject, target: Cell): boolean {
  const range = distance(lens.position, target);
  const ahead = { x: lens.position.x + Math.sign(lens.position.x - from.x) * range, y: lens.position.y + Math.sign(lens.position.y - from.y) * range };
  return range >= 1 && range <= 2 && distance(ahead, target) < range && hasLineOfSight(state, lens.position, target) && canAttackTargetSquare(state, lens.position, target);
}

function attackCanUseLens(player: PlayerState, lens: BoardObject): boolean {
  return player.character === 'fyrebanks' && lens.kind === 'lens' && lens.ownerId === player.id;
}

function canEnterAttackLens(state: GameState, player: PlayerState, cardId: CardTypeId, lens: BoardObject): boolean {
  if (!attackCanUseLens(player, lens) || !isStraightAttackLine(player.position, lens.position)) return false;
  // Dragon Claws stays a melee Card: it only enters a Lens right next to Fyrebanks.
  return directAttackReaches(state, player, cardId, lens.position) && (cardId !== 'dragon-claws' || distance(player.position, lens.position) === 1);
}

function lensCanRelay(state: GameState, origin: Cell, from: BoardObject, to: BoardObject): boolean {
  return to.kind === 'lens' && to.ownerId === from.ownerId
    && isStraightAttackLine(from.position, to.position) && lensReaches(state, origin, from, to.position);
}

export function canTargetObjectWithAttack(object: BoardObject, cardId: CardTypeId): boolean {
  return cardId === 'moonlight' || (!isFixedWallObject(object)
    && (!isWallObject(object) || object.kind === 'spirit-guardian' || object.kind === 'tomb' || object.kind === 'orkk-shield'));
}

export function attackLensesForTarget(state: GameState, player: PlayerState, cardId: CardTypeId, target: Cell, object?: BoardObject): BoardObject[] {
  if (player.character !== 'fyrebanks') return [];
  if (object) {
    if (!canTargetObjectWithAttack(object, cardId) || directAttackReaches(state, player, cardId, target)) return [];
  } else if (!enemyBodyAt(state, player.id, target)) return [];
  const entries = state.objects.filter(lens => lens.id !== object?.id && canEnterAttackLens(state, player, cardId, lens));
  const singleRoutes = entries.filter(lens => lensReaches(state, player.position, lens, target));
  const single = singleRoutes.find(lens => isStraightAttackLine(lens.position, target)) ?? singleRoutes[0];
  if (single) return [single];
  for (const entry of entries) {
    const exit = state.objects.find(next => next.id !== object?.id && lensCanRelay(state, player.position, entry, next) && lensReaches(state, entry.position, next, target));
    if (exit) return [entry, exit];
  }
  return [];
}

export function lensAttackFyrePoints(state: GameState, player: PlayerState, lens: Cell, target: Cell, exit: Cell = lens): number {
  if (player.character !== 'fyrebanks' || player.traitBlocked) return 0;
  if (distance(player.position, lens) < 1 || distance(player.position, lens) > effectiveAttackRange(state, player) || distance(exit, target) < 1 || distance(exit, target) > 2) return 0;
  const incoming = focusLensFyrePoints(state, player, lens);
  return distance(exit, target) === 1 ? Math.min(3, incoming + 1) : incoming;
}

function faceAttackLenses(state: GameState, route: LensAttackRoute): void {
  const lens = state.objects.find(object => object.id === route.lensId);
  const entry = route.entry && state.objects.find(object => object.id === route.entry?.lensId);
  if (entry) entry.lensFacing = { x: route.position.x - entry.position.x, y: route.position.y - entry.position.y };
  if (lens) lens.lensFacing = { x: route.target.x - lens.position.x, y: route.target.y - lens.position.y };
}

function resolveObjectAttack(state: GameState, player: PlayerState, instance: CardInstance, objectId: string, attackOrigin: Cell = player.position, attackRange = effectiveAttackRange(state, player), lightbringerSwap?: boolean, lensAttack?: LensAttackRoute): CommandResult {
  if (player.wrecknaInsideTombId && state.objects.some((entry) => entry.id === player.wrecknaInsideTombId && entry.kind === 'tomb')) return fail(state, 'Wreckna cannot use Attack Cards while inside a Tomb.');
  const object = state.objects.find((entry) => entry.id === objectId);
  const card = cardDefinition(instance);
  const attackerWasInSpiritForm = player.character === 'john-christ' && player.spiritForm;
  if (!object || !canTargetObjectWithAttack(object, card.id)) return fail(state, 'Only destructible Objects can be attacked unless Moonlight targets the fixed Object.');
  const objectAnimationStart = state.objectPushAnimations.length;
  let shieldBashRecallAnimationId: string | undefined;
  const shieldEquippedAtStart = player.shieldEquipped;
  if (!lensAttack && (card.id === 'excalibur' || card.id === 'dragon-claws') ? !attackCardTargetInRange(state, player, card.id, object.position, attackOrigin) : distance(attackOrigin, object.position) > attackRange) {
    return fail(state, card.id === 'excalibur'
      ? "Object is outside Excalibur's Range 2 or not in a direct line."
      : `Object is outside ${card.name}'s attack range.`);
  }
  if (!hasLineOfSight(state, attackOrigin, object.position)) return fail(state, 'A Wall Object blocks line of sight to that Object.');
  if (!canAttackTargetSquare(state, attackOrigin, object.position)) return fail(state, 'Terrain protection prevents an Attack from this Square.');
  if (player.character === 'merylin' && (!player.merylinSummonActive || player.traitBlocked)) return fail(state, player.traitBlocked ? 'Curse blocks Swordcraft, so Summon cannot enable Merylin\'s Attack Cards.' : 'Merylin requires Summon to use an Attack Card.');
  if (card.id === 'lightbringer' && lightbringerSwap === undefined && !isImmovableObject(object)) {
    (state as ObjectLightbringerState).objectLightbringer = { playerId: player.id, cardInstanceId: instance.instanceId, objectId, origin: { ...attackOrigin }, range: attackRange, lensAttack };
    state.phase = 'choosing-lightbringer-swap' as GamePhase;
    return ok(state);
  }
  let lightbringerSwapAnimationId: string | undefined;
  if (card.id === 'lightbringer' && lightbringerSwap) {
    if (isImmovableObject(object)) return fail(state, `${object.name} cannot swap places.`);
    const origin = { ...(lensAttack?.origin ?? attackOrigin) };
    const destination = { ...object.position };
    const replica = state.objects.find((entry) => entry.kind === 'spectre-replica' && entry.ownerId === player.id && entry.position.x === origin.x && entry.position.y === origin.y);
    if (replica && (player.position.x !== origin.x || player.position.y !== origin.y)) moveBoardObject(state, replica, destination);
    else {
      moveCharacterTo(state, player, destination, [destination], true);
      player.visualMovement = { from: origin, path: [{ ...destination }], kind: 'lightbringer-swap' };
    }
    moveBoardObject(state, object, origin);
    lightbringerSwapAnimationId = `${state.turn}-lightbringer-swap-object-${object.id}-${++instanceSequence}`;
    state.objectPushAnimations.push({
      id: lightbringerSwapAnimationId,
      objectId: object.id,
      from: destination,
      to: origin,
      dx: 0,
      dy: 0,
      collided: false,
      fastSwap: true,
    });
    attackOrigin = destination;
    state.log.unshift(`Lightbringer swapped places with ${object.name} before combat.`);
  }
  consumeMerylinSummonForAttack(state, player);
  if (card.id === 'hex' || card.id === 'sting') restoreAttackMovement(state, player, card.name);
  if (card.id === 'fistbolt' && player.character === 'orkk' && player.rageStacks === 0) player.rageStacks = 1;
  const { championBonus, lightsaberBonus, rageBonus: rageSpent, magicianAttackBonus, spiritAttackBonus,
    manaBlastConsumeBonus, fingerOfDeathBonus, barbarianBonus, spectreAttackBonus, spectreAccumulateBonus } = attackStatusValueBonuses(state, player, card.id);
  const banner = player.hand.find((entry) => entry.cardId === 'banner');
  const attackingReplica = state.objects.find((entry) => entry.kind === 'spectre-replica' && entry.ownerId === player.id && entry.position.x === attackOrigin.x && entry.position.y === attackOrigin.y);
  const attackOnBoxId = attackOrigin.x === player.position.x && attackOrigin.y === player.position.y ? player.spectreOnBoxId : attackingReplica?.spectreOnBoxId;
  const attackBody = lensAttack ? player : { ...player, position: attackOrigin, spectreOnBoxId: attackOnBoxId };
  const baseHighGroundBonus = highGroundAttackValueBonus(state, attackBody, object.position);
  const highGroundBonus = baseHighGroundBonus * (card.id === 'lightbringer' ? 2 : 1);
  const spectreBonus = player.character === 'spectre' ? spectreAttackBonus + spectreAccumulateBonus : 0;
  const excaliburRangeBonus = card.id === 'excalibur' && distance(attackOrigin, object.position) === 2 ? 1 : 0;
  const boneChillMeleeBonus = card.id === 'bone-chill' && distance(attackOrigin, object.position) === 1 ? 1 : 0;
  const shadowTransitObjectIds = new Set(isSpectreShadowTrailCell(state, player, player.position)
    ? state.objects.filter((entry) => entry.kind !== 'wooden-box' && entry.position.x === player.position.x && entry.position.y === player.position.y).map((entry) => entry.id)
    : []);
  const solitudeBonus = card.id === 'solitude'
    && !Object.values(state.players).some((entry) => entry.id !== player.id && entry.hp > 0 && distance(entry.position, object.position) === 1)
    && !state.objects.some((entry) => entry.id !== object.id && !(entry.kind === 'spectre-replica' && entry.ownerId === player.id) && !shadowTransitObjectIds.has(entry.id) && distance(entry.position, object.position) === 1) ? 2 : 0;
  const fyrePoints = lensAttack?.fyrePoints ?? focusLensFyrePoints(state, player, object.position, attackOrigin);
  const lensWaypoints = lensAttack && [...(lensAttack.entry ? [lensAttack.entry.position] : []), lensAttack.position];
  if (lensAttack) {
    state.movementUndo = null;
    faceAttackLenses(state, lensAttack);
  }
  let attackValue = (card.id === 'drain-strength' ? 1 : card.value) + championBonus
    + (card.id === 'arch-beam' ? fyrePoints : 0)
    + (card.id === 'qombucha' ? 1 : 0)
    + solitudeBonus
    + excaliburRangeBonus
    + boneChillMeleeBonus
    + fingerOfDeathBonus
    + barbarianBonus
    + lightsaberBonus
    + rageSpent
    + spiritAttackBonus
    + magicianAttackBonus
    + manaBlastConsumeBonus
    + (banner ? 1 : 0)
    + highGroundBonus
    + spectreBonus
    - Number(player.hand.some((entry) => entry.cardId === 'exhaust'))
    - spiritGuardianEnemyPenalty(state, lensAttack ? player : { ...player, position: attackOrigin });
  discardFromHand(player, instance.instanceId, 'used');
  deferSpiritAttackExit(state, player);
  if (banner) removeCard(player, banner.instanceId);
  spendAttackAction(player);
  if (card.id === 'immolate-improved') {
    resolveImmolateFlames(state, player);
    attackValue += fyrePoints + (player.pyroChargesGainedThisTurn ?? 0);
    if ((state.phase as GamePhase) === 'finished') { resolveEvocationAttackDraw(state, player); return ok(state); }
  }
  if (barbarianBonus > 0) {
    player.barbarianNextAttackBonus = 0;
    state.log.unshift(`Barbarian Stance added +${barbarianBonus} Attack Value to ${card.name} and was consumed.`);
  }
  if (player.barbarianNextAttackHeadache) {
    player.barbarianNextAttackHeadache = false;
    state.log.unshift(`Barbarian Stance's next-Attack Headache was consumed by ${card.name} against an Object.`);
  }
  if (card.id === 'deja-vu') {
    resolveDejaVuAtDeclaration(state, player, instance.instanceId, Boolean(spectreReplica(state, player.id)), ' after targeting an Object');
  }
  if (card.id === 'moonlight' && (object.kind === 'wall-pillar' || object.kind === 'spectre-replica')) {
    state.log.unshift(`${card.name} struck ${object.name}, which remained standing.`);
  } else destroyObject(state, object.id, player.id, `${card.name} Attack Card`);
  // Objects have no Hand or MOV pool. Their destruction must not skip effects
  // on the attacker, other characters, or the board.
  if (card.id === 'dragon-claws') absorbFlames(state, player.id, fyrePoints);
  if (card.id === 'pocket-lens') {
    const castId = resolvePocketLensMovement(state, player, lensAttack?.origin ?? attackOrigin, lensWaypoints?.[0] ?? object.position, fyrePoints, object.position);
    if (castId) {
      const destruction = state.objectPushAnimations.slice(objectAnimationStart).find((event) => event.objectId === object.id && event.destroy);
      if (destruction) destruction.triggerAnimationId ??= castId;
    }
    if (state.objects.some((entry) => entry.id === object.id) && returnDiscardedCardToHand(player, instance.instanceId)) state.log.unshift('Pocket Lens did not defeat the Object and returned to Hand.');
  }
  if (card.id === 'pyrodash') state.pyrodash = { playerId: player.id, fp: fyrePoints, target: { ...(lensWaypoints?.[0] ?? object.position) }, returnTo: { ...(lensAttack?.origin ?? attackOrigin) }, lens: lensAttack };
  if (card.id === 'light-the-saber') gainLightsaberStack(state, player, 'Light the Saber');
  if (card.id === 'blessed-might') {
    addBlessingCardToJohn(state, player, 'blessing-might', 'attack', !player.spiritForm);
    state.log.unshift(`Blessed Might created Blessing: Might for ${player.name} after combat.`);
  }
  if (card.id === 'judgement' && attackValue > 0 && !state.objects.some((entry) => entry.id === object.id)) {
    player.stoicShell = true;
    state.log.unshift(`Judgement won combat and granted Stoic Shell to ${player.name}.`);
  }
  if (card.id === 'cleanse') {
    state.spellProjectiles.push({ id: `${state.turn}-cleanse-target-${++instanceSequence}`, casterId: player.id, targetId: object.id, from: { ...object.position }, to: { ...object.position }, path: [], count: 1, damage: 0, style: 'cleanse-immolate' });
  }
  if (card.id === 'repent') {
    const selfDamage = player.hp > 0 ? dealDamage(state, player, 1, false, player.id, 'attack') : 0;
    state.log.unshift(`Repent! dealt ${selfDamage} Damage to ${player.name} after attacking an Object.`);
    if (player.hp > 0) {
      state.spellProjectiles.push({ id: `${state.turn}-repent-fire-${++instanceSequence}`, casterId: player.id, targetId: player.id, from: { ...player.position }, to: { ...player.position }, path: [], count: 1, damage: 0, style: 'repent-fire' });
      state.spellProjectiles.push({ id: `${state.turn}-repent-target-${++instanceSequence}`, casterId: player.id, targetId: object.id, from: { ...object.position }, to: { ...object.position }, path: [], count: 1, damage: 0, style: 'cleanse-immolate' });
      const enemies = enemyBodies(state, player.id).filter((body) => distance(player.position, body.position) === 1);
      for (const enemy of enemies) {
        state.spellProjectiles.push({ id: `${state.turn}-repent-immolate-${enemy.id}-${++instanceSequence}`, casterId: player.id, targetId: enemy.id, from: { ...enemy.position }, to: { ...enemy.position }, path: [{ ...enemy.position }, { ...enemy.position }], count: 1, damage: 2, style: 'cleanse-immolate' });
        damageCharacterBody(state, enemy, 2, false, player.id, 'attack', true);
      }
      state.log.unshift('Repent! dealt 2 Damage to each adjacent enemy after John survived.');
    } else state.log.unshift('Repent! area Damage and flames were cancelled because John did not survive.');
  }
  if (card.id === 'shadow-barter' && state.phase !== 'finished') {
    const drawn = drawCards(player, 1);
    state.log.unshift(`Shadow Barter drew ${drawn} Card; the Object has no Hand to discard from.`);
    beginShadowBarterTombChoice(state, player.id);
  }
  if (player.highgroundAdvantageBuff || card.id === 'snowball-effect' || (card.id === 'cut-them-legs' && attackValue > 0)) {
    const returned = player.discard.find((entry) => entry.instanceId === instance.instanceId);
    if (returned) { player.discard.splice(player.discard.indexOf(returned), 1); player.hand.push(returned); }
    player.highgroundAdvantageBuff = false;
  }
  if (card.id === 'blessed-light' && player.character === 'john-christ') {
    addBlessingCardToJohn(state, player, 'blessing-light', 'attack', !player.spiritForm);
    state.log.unshift(`Blessed Light created Blessing: Light for ${player.name}; a Box has no Deck that can receive Exhaust.`);
  }
  if (card.id === 'arcane-bolt') {
    const previousBonus = player.arcaneBoltAttackBonus;
    player.arcaneBoltAttackBonus = player.manaMode === 'consume' ? 2 : 1;
    showStatEffect(state, player, Math.max(0, player.arcaneBoltAttackBonus - previousBonus), 'ATT');
    state.log.unshift(`Arcane Bolt${player.manaMode === 'consume' ? ' (Consume)' : ''} granted ${player.name} +${player.arcaneBoltAttackBonus} ATT until end of turn after attacking an Object.`);
  }
  if (card.id === 'echo-strike') {
    const replicas = spectreReplicas(state, player.id);
    const victims = echoStrikeVictims(state, player.id);
    for (const victim of victims) damageCharacterBody(state, victim, 1, false, player.id, 'attack');
    state.log.unshift(replicas.length > 0 ? `Echo Strike blasted ${victims.map((victim) => victim.name).join(', ') || 'no adjacent enemies'} around ${replicas.length === 1 ? 'the replica' : `${replicas.length} replicas`}.` : 'Echo Strike found no replica.');
  }
  if (card.id === 'mana-barrage') {
    const afterCombatDamage = player.manaMode === 'consume' ? 2 : 0;
    if (afterCombatDamage > 0 && state.objects.some((entry) => entry.id === object.id)) destroyObject(state, object.id, player.id, `Mana Barrage's ${afterCombatDamage} after-combat Damage`);
    state.log.unshift(`Mana Barrage resolved ${afterCombatDamage} after-combat Damage against ${object.name}${afterCombatDamage > 0 && attackValue <= 0 ? ', destroying it after the Attack Value was fully penalized' : ''}.`);
  }
  if ((card.id === 'knee-blast' && rageSpent > 0) || card.id === 'displace') {
    const survivingObject = state.objects.find((entry) => entry.id === object.id);
    if (survivingObject) {
      const dx = Math.sign(survivingObject.position.x - attackOrigin.x);
      const dy = Math.sign(survivingObject.position.y - attackOrigin.y);
      const squares = card.id === 'displace' ? 1 : rageSpent;
      pushEntity(state, { kind: 'object', id: survivingObject.id, position: survivingObject.position }, dx, dy, squares, 1, player.id, false, 'attack');
      state.log.unshift(`${card.name} applied its after-combat push to ${survivingObject.name} for up to ${squares} Squares.`);
    }
  }
  if (card.id === 'chain-punchin' && player.character === 'orkk') {
    if (shieldEquippedAtStart) {
      const dropSquares: Cell[] = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const cell = { x: player.position.x + dx, y: player.position.y + dy };
        if (cell.x < 1 || cell.x > boardWidth(state) || cell.y < 0 || cell.y >= boardHeight(state)) continue;
        if (Object.values(state.players).some((entry) => entry.position.x === cell.x && entry.position.y === cell.y)) continue;
        if (state.objects.some((entry) => entry.position.x === cell.x && entry.position.y === cell.y)) continue;
        dropSquares.push(cell);
      }
      const dropSquare = dropSquares[0];
      if (dropSquare) unequipOrkkShield(state, player.id, dropSquare);
      else state.log.unshift(`Chain Punchin could not drop ${player.name}'s Shield because no adjacent Square was empty.`);
      const drawn = drawCards(player, 1);
      state.log.unshift(`Chain Punchin drew ${drawn} Card after attacking an Object with the Shield equipped.`);
    } else {
      player.actionsRemaining += 1;
      state.log.unshift(`Chain Punchin generated 1 extra Action after attacking an Object without an equipped Shield.`);
    }
  }
  if (card.id === 'shield-bash' && player.character === 'orkk') {
    if (shieldEquippedAtStart) {
      player.rageStacks += 1;
      state.log.unshift(`Shield Bash generated 1 Rage after attacking an Object with the Shield equipped (${player.rageStacks} total).`);
    } else {
      const recall = nearestRecallableOrkkShield(state, player.id, player.position, 16);
      if (recall) {
        const { shield, path } = recall;
        if (path.length > 0) {
          const recallAnimationId = `${state.turn}-shield-bash-object-${state.objectPushAnimations.length}`;
          shieldBashRecallAnimationId = recallAnimationId;
          const crossedEnemyIds = new Set<string>();
          for (const [pathIndex, cell] of path.entries()) {
            const enemy = enemyBodyAt(state, player.id, cell);
            const enemyKey = enemy ? `${enemy.kind}:${enemy.id}` : '';
            if (!enemy || crossedEnemyIds.has(enemyKey)) continue;
            crossedEnemyIds.add(enemyKey);
            const damageAnimationStart = state.objectPushAnimations.length;
            damageCharacterBody(state, enemy, 2, true, player.id, 'attack');
            for (const event of state.objectPushAnimations.slice(damageAnimationStart)) {
              if (!event.damage?.collision) continue;
              event.damage.triggerAnimationId = recallAnimationId;
              event.damage.triggerRouteProgress = (pathIndex + 1) / path.length;
            }
          }
          pullEnemiesAlongShieldRecall(state, shield, player.id, path, 'Shield Bash', recallAnimationId);
          state.objectPushAnimations.push({ id: recallAnimationId, objectId: shield.id, from: { ...shield.position }, to: { ...player.position }, dx: Math.sign(player.position.x - shield.position.x), dy: Math.sign(player.position.y - shield.position.y), collided: false, path: path.map((cell) => ({ ...cell })), removeOnComplete: true, equipPlayerId: player.id });
          state.objects = state.objects.filter((entry) => entry.id !== shield.id);
          player.shieldEquipped = true;
          state.log.unshift(`Shield Bash recalled and equipped ${player.name}'s Shield after attacking an Object.`);
        }
      }
    }
  }
  if (player.character === 'magician' && player.manaMode === 'generate') gainManaFromResolvedSpell(state, player);
  if (rageSpent > 0) state.log.unshift(`${player.name} applied ${rageSpent} Rage Stack${rageSpent === 1 ? '' : 's'} to the Attack against an Object without consuming them.`);
  if (card.id === 'fistbolt' && player.character === 'orkk') {
    player.rageStacks += 1;
    state.log.unshift(`Fistbolt generated 1 Rage after combat (${player.rageStacks} total).`);
  }
  if (card.id === 'snowball-effect' && player.character === 'magician' && player.manaMode === 'consume') {
    const drawn = drawCards(player, 1);
    state.phase = 'choosing-snowball-discard';
    state.log.unshift(`Snowball Effect (Consume) drew ${drawn} Card after attacking an Object; ${player.name} must discard 1 Card.`);
  } else if (card.id === 'dance-through' && player.character === 'shinobi') {
    state.phase = 'dance-through';
    state.danceThrough = { playerId: player.id, stepsRemaining: 3, enemyUnderfoot: null, objectUnderfoot: null, damagePrevented: false, pinnedEnemyIds: [] } as typeof state.danceThrough & { objectUnderfoot: string | null; pinnedEnemyIds: PlayerId[] };
    state.log.unshift('Dance Through: Obi Wan Shinobi may move 1 Square up to 3 times after attacking the Object.');
  }
  const fyrebanksCast = player.character === 'fyrebanks'
    && (card.id === 'arch-beam' || card.id === 'dragon-claws' || card.id === 'immolate-improved');
  if ((player.character === 'orkk' && object.kind === 'wooden-box') || player.character === 'merylin' || player.character === 'shinobi' || player.character === 'magician' || (player.character === 'john-christ' && !attackerWasInSpiritForm) || fyrebanksCast) {
    const destruction = state.objectPushAnimations.slice(objectAnimationStart).find((event) => event.objectId === object.id && event.destroy);
    if (destruction) {
      destruction.attackAnimationPlayerId = player.id;
      destruction.attackCardId = card.id;
      destruction.attackLensWaypoints = lensWaypoints;
      destruction.attackerWasInSpiritForm = attackerWasInSpiritForm;
      destruction.waitForAnimationId ??= lightbringerSwapAnimationId ?? shieldBashRecallAnimationId;
    }
    else state.objectPushAnimations.push({
      id: `${state.turn}-${player.character}-box-attack-${object.id}-${state.objectPushAnimations.length}`,
      objectId: object.id,
      from: { ...object.position },
      to: { ...object.position },
      dx: 0,
      dy: 0,
      collided: false,
      attackAnimationPlayerId: player.id,
      attackCardId: card.id,
      attackLensWaypoints: lensWaypoints,
      attackerWasInSpiritForm,
      waitForAnimationId: lightbringerSwapAnimationId ?? shieldBashRecallAnimationId,
    });
  }
  if (card.id === 'moonlight') resolveMoonlightWave(state, player, attackOrigin, object.position);
  resolveEvocationAttackDraw(state, player);
  if (card.id === 'sting') resolveStingAfterCombat(state, player, instance.instanceId);
  if (card.id === 'frostmourne') beginFrostmourneChoice(state, player, instance.instanceId, 'active');
  if (object.kind === 'pipe-button') activatePipeButton(state, player.id, object);
  state.log.unshift(`${player.name} attacked ${object.name} with ${card.name}${lensAttack ? ` through the Lens (+${fyrePoints} FP)` : ''} at resolved Value ${attackValue}${highGroundBonus ? `, including +${highGroundBonus} High Ground` : ''}.`);
  if (card.id === 'escalation') beginNarrativeEffect(state, player.id);
  if (card.id === 'mockingjay') beginMockingjayNarrativeSpend(state, player.id);
  return ok(state);
}

function beginBoomerang(state: GameState, player: PlayerState, cardInstanceId: string): CommandResult {
  const card = player.hand.find((entry) => entry.instanceId === cardInstanceId);
  if (!card || cardDefinition(card).kind !== 'free-action') return fail(state, 'That Free Action Card is not in this Player\'s Hand.');
  if (card.cardId === 'monarch-flush') {
    trackChallengeCard(player, card, 'used');
    player.hand.splice(player.hand.indexOf(card), 1);
    for (const opponent of Object.values(state.players)) {
      if (opponent.id === player.id) continue;
      opponent.hand.forEach((instance) => { instance.revealedToOpponent = true; });
    }
    state.log.unshift(`${player.name} played Monarch Flush as a Free Action and Removed it from the game.`);
    return ok(state);
  }
  if (card.cardId === 'portal') {
    const targetingUndo = snapshotPerkTargeting(player);
    discardFromHand(player, card.instanceId, 'used');
    (state as GameState & { portal?: { casterId: PlayerId; undo: PerkTargetingUndo; source: 'portal' | 'portal-perk' } | null }).portal = { casterId: player.id, undo: targetingUndo, source: 'portal' };
    state.phase = 'choosing-portal-target';
    state.log.unshift(`${player.name} played Portal as a Free Action. Choose any visible empty Square to teleport to.`);
    return ok(state);
  }
  if (card.cardId !== 'boomerang' && card.cardId !== 'boomerang-draw') return fail(state, 'That Free Action is not supported.');
  state.boomerang = { casterId: player.id, cardInstanceId };
  state.phase = 'choosing-boomerang-target';
  state.log.unshift('Boomerang: choose an enemy within Range 3. Range 1 automatically spends an Action for 2 Damage and Removes the Card; Range 2-3 deals 1 Damage as a Free Action. Obstacles do not block its arcing flight.');
  return ok(state);
}

function shuffleBoomerangIntoDeck(player: PlayerState, card: CardInstance) {
  card.revealedToOpponent = false;
  player.deck.push(card);
  player.knownTopCardId = card.cardId;
}

function shuffleDrawRewardBoomerangIntoDeck(player: PlayerState, card: CardInstance) {
  card.revealedToOpponent = false;
  player.deck = shuffle([...player.deck, card]);
  player.knownTopCardId = null;
  player.knownTopCardIds = [];
}

function resolveBoomerangTarget(state: GameState, playerId: PlayerId, targetId: string, targetKind: 'player' | 'replica' = 'player'): CommandResult {
  const pending = state.boomerang;
  if (state.phase !== 'choosing-boomerang-target' || pending?.casterId !== playerId) return fail(state, 'Boomerang is not waiting for a target.');
  const player = state.players[playerId];
  const body = characterBody(state, targetKind, targetId);
  const target = body ? state.players[body.ownerId] : undefined;
  if (!body || !target || body.ownerId === playerId || target.hp <= 0) return fail(state, 'Choose a living enemy.');
  const targetDistance = distance(player.position, body.position);
  if (targetDistance > 3) return fail(state, 'Target is outside Boomerang Range 3.');
  const meleeUse = targetDistance <= 1;
  if (meleeUse && player.actionsRemaining <= 0) return fail(state, 'Boomerang requires 1 Action when used at melee Range 1.');
  const index = player.hand.findIndex((entry) => entry.instanceId === pending.cardInstanceId && (entry.cardId === 'boomerang' || entry.cardId === 'boomerang-draw'));
  if (index < 0) return fail(state, 'Boomerang is no longer in Hand.');
  const previousMoveRange = movementRangeForAdjustment(player);
  const [boomerang] = player.hand.splice(index, 1);
  trackChallengeCard(player, boomerang, 'used');
  const damage = meleeUse ? 2 : 1;
  if (meleeUse) player.actionsRemaining -= 1;
  const dealt = damageCharacterBody(state, body, damage, false, playerId, 'other');
  state.spellProjectiles.push({ id: `${state.turn}-boomerang-${++instanceSequence}`, casterId: playerId, targetId: body.id, from: { ...player.position }, to: { ...body.position }, path: [{ ...player.position }, { ...body.position }], count: 1, damage: dealt, style: 'boomerang' });
  if (!meleeUse && boomerang.cardId === 'boomerang-draw') shuffleDrawRewardBoomerangIntoDeck(player, boomerang);
  else if (!meleeUse) shuffleBoomerangIntoDeck(player, boomerang);
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  state.boomerang = null;
  if (target.hp > 0) state.phase = 'active';
  state.log.unshift(meleeUse
    ? `${player.name} dealt ${dealt} Damage with Boomerang at melee Range, spent 1 Action, and Removed it from the game.`
    : `${player.name} dealt ${dealt} Damage with Boomerang as a Free Action and placed it on top of the Deck.`);
  return ok(state);
}
export function cellLabel(cell: Cell): string { return `${String.fromCharCode(64 + cell.x)}${cell.y + 1}`; }
function cellFromLabel(label: string): Cell { return { x: label.charCodeAt(0) - 64, y: Number(label.slice(1)) - 1 }; }
export function cardDefinition(instance: CardInstance): Card { return CARDS.find((card) => card.id === (instance.cardId === 'byrning' ? 'burning' : instance.cardId))!; }
export function cardBaseValue(instance: CardInstance): number { return instance.cardId === 'oracle' && instance.oracleValue !== undefined ? instance.oracleValue : cardDefinition(instance).value; }
export const FINAL_CHAMPION_STATUS = 'Final Champion';
export const FINAL_CHAMPION_DESCRIPTION = 'Gain +1 ATT and +1 DEF on every Attack and Defend Card you play this match.';
export function finalChampionCombatBonus(player: PlayerState): number { return Number(player.mortalKombatChampion === true); }

function lightsaberCombatBonus(player: PlayerState): number {
  return player.character === 'shinobi' && player.lightsaberBuff && !player.traitBlocked ? 1 : 0;
}

function attackStatusValueBonuses(state: GameState, player: PlayerState, cardId: CardTypeId) {
  return {
    championBonus: finalChampionCombatBonus(player),
    lightsaberBonus: lightsaberCombatBonus(player),
    rageBonus: player.character === 'orkk' && !player.traitBlocked ? player.rageStacks : 0,
    magicianAttackBonus: player.character === 'magician' ? player.arcaneBoltAttackBonus ?? 0 : 0,
    spiritAttackBonus: player.character === 'john-christ' && player.spiritForm && !player.traitBlocked ? 2 : 0,
    manaBlastConsumeBonus: cardId === 'mana-blast' && player.manaMode === 'consume' ? 2 : 0,
    fingerOfDeathBonus: cardId === 'finger-of-death' && activeWrecknaPhylactery(state, player.id, 'might') ? 2 : 0,
    barbarianBonus: player.character === 'merylin' ? player.barbarianNextAttackBonus ?? 0 : 0,
    spectreAttackBonus: player.spectreAttackBonus ?? 0,
    spectreAccumulateBonus: player.spectreAccumulateActive ?? 0,
  };
}

function defenseStatusValueBonuses(state: GameState, player: PlayerState, instance: CardInstance, position: Cell, shieldEquipped: boolean, effectsCancelled = false) {
  const { cardId } = instance;
  return {
    championBonus: finalChampionCombatBonus(player),
    conditionalDefenseBonus: conditionalDefenseCardBonus(player, cardId, effectsCancelled, state),
    wisdomDefenseBonus: wisdomDefenseBonus(player, state),
    lightsaberDefenseBonus: lightsaberCombatBonus(player),
    equippedShieldBonus: player.character === 'orkk' && shieldEquipped && cardId !== 'mana-baryer' ? 1 : 0,
    manaBaryerTransformation: cardId === 'mana-baryer' && shieldEquipped && !effectsCancelled ? 5 - cardBaseValue(instance) : 0,
    baseDefenseBonus: ownedDefenseBonus(player, state, position),
    guardianDefenseBonus: spiritGuardianDefenseBonus(state, player),
    carianStanceDefenseBonus: player.merylinSummonActive ? player.merylinSummonedDefenseBonus ?? 0 : 0,
    tacticianBonus: tacticianDefenseBonus(state, player, cardId, position, effectsCancelled),
  };
}

/** Current board and owner bonuses, before choosing a target or optional Combat Cards. */
export function handCardValueBonus(state: GameState, player: PlayerState, instance: CardInstance): number {
  const card = cardDefinition(instance);
  if (card.kind === 'attack') {
    const { rageBonus, spectreAttackBonus, spectreAccumulateBonus, ...bonuses } = attackStatusValueBonuses(state, player, card.id);
    const spectreBonus = player.character === 'spectre' ? spectreAttackBonus + spectreAccumulateBonus : 0;
    // Against an occupied Tomb, Rage only applies if Wreckna plays a Defend Card.
    const conditionalRage = rageBonus > 0 && Object.values(state.players).some((enemy) =>
      enemy.id !== player.id && occupiedWrecknaTomb(state, enemy)
      && attackCardTargetInRange(state, player, card.id, enemy.position)
      && hasLineOfSight(state, player.position, enemy.position)
      && canAttackTargetSquare(state, player.position, enemy.position));
    return Object.values(bonuses).reduce((total, bonus) => total + bonus, 0) + spectreBonus + (conditionalRage ? 0 : rageBonus);
  }
  if (card.kind === 'defend') {
    const pending = state.pendingAttack;
    const position = pending?.defenderId === player.id ? pending.defenderPosition ?? player.position : player.position;
    const bonuses = defenseStatusValueBonuses(state, player, instance, position, player.shieldEquipped);
    const graveyardBonus = Number(card.id === 'graveyard' && graveyardEmpoweredByTomb(state, player, position));
    return Object.values(bonuses).reduce((total, bonus) => total + bonus, graveyardBonus);
  }
  return 0;
}

export function feedSpiritDefenseBonus(player: PlayerState, cardId: CardTypeId | null, effectsCancelled = false): number {
  return cardId === 'feed-the-spirit' && player.character === 'john-christ' && player.spiritForm && !effectsCancelled ? 1 : 0;
}
/** Card-state bonuses are recalculated after pre-combat effects and shared with UI previews. */
export function defenseCardValueBonus(player: PlayerState, cardId: CardTypeId | null, effectsCancelled = false, state?: GameState): number {
  return cardId ? finalChampionCombatBonus(player) + conditionalDefenseCardBonus(player, cardId, effectsCancelled, state) + wisdomDefenseBonus(player, state) : 0;
}
/** Earned by drawing and discarding with Phylactery of Wisdom, for this combat only. */
function wisdomDefenseBonus(player: PlayerState, state?: GameState): number {
  return state?.pendingAttack?.defenderId === player.id ? state.pendingAttack.wisdomDefenseBonus ?? 0 : 0;
}
function conditionalDefenseCardBonus(player: PlayerState, cardId: CardTypeId, effectsCancelled: boolean, state?: GameState): number {
  if (cardId === 'oracle') {
    const combat = state?.pendingAttack;
    const position = combat?.defenderId === player.id ? combat.defenderPosition ?? player.position : player.position;
    return !effectsCancelled && state && kamelotChangeAt(state, cellLabel(position)) ? 1 : 0;
  }
  if (cardId === 'fire-shield') return !effectsCancelled && player.hand.some((card) => isBurningCard(card)) ? 2 : 0;
  if (cardId === 'block-with-flames') return !effectsCancelled && !player.pyroCharges ? 1 : 0;
  if (cardId === 'wall-of-fire') {
    const combat = state?.pendingAttack;
    return !effectsCancelled && state && combat?.defenderId === player.id
      && isHighGround(state, combat.defenderPosition ?? player.position)
      && !isHighGround(state, combat.attackerPosition ?? state.players[combat.attackerId].position) ? 1 : 0;
  }
  return feedSpiritDefenseBonus(player, cardId, effectsCancelled);
}

const HIGHGROUND_PROTECTION = new Set(['C4', 'C5', 'D3', 'E3', 'D6', 'E6', 'F4', 'F5']);
const BONUS_DRAW_SQUARES = new Set(['D1', 'E1', 'D8', 'E8']);
export const arenaForState = (state: GameState): ArenaDefinition => {
  const arenaId = (state as GameState & { arenaId?: ArenaId }).arenaId;
  if (arenaId === 'swamp') return DUEL_ARENAS.swamp;
  if (arenaId === 'pipe') return THE_PIPE_ARENA;
  if (arenaId === 'trench') return THE_TRENCH_ARENA;
  if (arenaId === 'lordaeron' || state.boardSize === LORDAERON_ARENA.height) return LORDAERON_ARENA;
  return NAGRAND_ARENA;
};
const isLordaeron = (state: GameState) => arenaForState(state).id === 'lordaeron';
const boardWidth = (state: GameState) => arenaForState(state).width;
const boardHeight = (state: GameState) => state.boardSize;
const protectedSquares = (state: GameState): ReadonlySet<string> => new Set(arenaForState(state).highgroundProtected);
export function isBonusDrawSquare(state: GameState, cell: Cell): boolean {
  return arenaForState(state).drawSquares.includes(cellLabel(cell));
}
export function canDrawSquareBonus(state: GameState, player: PlayerState): boolean {
  if (!isBonusDrawSquare(state, player.position)) return false;
  const paint = kamelotChangeAt(state, cellLabel(player.position));
  return !paint || (paint.ownerId === player.id && player.character === 'merylin');
}
export function isForbiddenHighGroundStep(state: GameState, from: Cell, to: Cell): boolean {
  if (distance(from, to) !== 1 || isHighGround(state, from) || !isHighGround(state, to)) return false;
  const arena = arenaForState(state);
  const start = cellLabel(from);
  const diagonal = from.x !== to.x && from.y !== to.y;
  return Boolean(arena.trenchSquares?.includes(start) || (diagonal && !arena.slideSquares?.includes(start)));
}

export function isForbiddenHighGroundAscent(state: GameState, from: Cell, to: Cell): boolean {
  return isForbiddenHighGroundStep(state, from, to) || isForbiddenSlideAscent(state, from, to);
}

function isForbiddenSlideAscent(state: GameState, from: Cell, to: Cell): boolean {
  const arena = arenaForState(state);
  if (arena.id === 'pipe') return false;
  return Boolean(arena.slideSquares?.includes(cellLabel(from)) && arena.highground.includes(cellLabel(to)) && distance(from, to) === 1);
}
export function ignoresSlideEffects(state: GameState, player: PlayerState, cell: Cell): boolean {
  if (player.swiftformCanPassEnemies || (player.spiritForm && !player.traitBlocked)
    || (player.character === 'merylin' && player.windwalkerUnrestrictedMovement)) return true;
  if (state.phase === 'dance-through' && state.danceThrough && (state.danceThrough.playerId ?? state.activePlayerId) === player.id) return true;
  if (state.phase === 'double-jump' && state.doubleJump?.playerId === player.id) return true;
  if (state.shizzle?.casterId === player.id) return true;
  const shadow = (state as SpectreTargetingState).spectreShadow;
  return player.character === 'spectre' && shadow?.casterId === player.id
    && [...shadow.trail, ...(shadow.originPosition ? [shadow.originPosition] : [])].some((position) => position.x === cell.x && position.y === cell.y);
}
export function isForbiddenHighGroundAscentForPlayer(state: GameState, player: PlayerState, from: Cell, to: Cell): boolean {
  if (player.character === 'merylin' && player.windwalkerUnrestrictedMovement) return false;
  return isForbiddenHighGroundStep(state, from, to)
    || (isForbiddenSlideAscent(state, from, to)
      && !ignoresSlideEffects(state, player, from) && !isSpectreShadowEdge(state, player, from, to));
}
function isHighGroundSlideEntry(state: GameState, from: Cell, to: Cell): boolean {
  return isHighGround(state, from) && Boolean(arenaForState(state).slideSquares?.includes(cellLabel(to))) && distance(from, to) === 1;
}
function isHighGround(state: GameState, cell: Cell): boolean { return (state.elevations[cellLabel(cell)] ?? 0) > 0; }
export function kamelotChanges(state: GameState): readonly KamelotChange[] {
  return (state as GameStateWithKamelot).kamelotChanges ?? [];
}
function kamelotChangeAt(state: GameState, label: string): KamelotChange | undefined {
  return [...kamelotChanges(state)].reverse().find((change) => change.label === label);
}
function originalOwnedBaseSquares(state: GameState, playerId: PlayerId): ReadonlySet<string> {
  if (!isLordaeron(state)) return new Set(arenaForState(state).bases[playerId as 'P1' | 'P2' | 'P3'] ?? []);
  const claimedBase = (state as LordaeronGameState).lordaeronPlacement?.claims[playerId];
  return new Set(claimedBase ? LORDAERON_ARENA.bases[claimedBase] : LORDAERON_ARENA.bases[playerId as 'P1' | 'P2' | 'P3'] ?? []);
}
export function baseSquareAt(state: GameState, label: string): { ownerId: PlayerId; value: 1 | 2 | 3; ready: boolean } | null {
  const change = kamelotChangeAt(state, label);
  if (change) return change;
  const ownerId = (Object.keys(state.players) as PlayerId[]).find((id) => originalOwnedBaseSquares(state, id).has(label));
  return ownerId ? { ownerId, value: 1, ready: true } : null;
}
function eligibleBaseDefenseValue(state: GameState, label: string, playerId: PlayerId): number {
  const current = baseSquareAt(state, label);
  return current?.ownerId === playerId ? current.value : 0;
}
function recordKamelotChange(state: GameState, player: PlayerState): 1 | 2 | 3 {
  const label = cellLabel(player.position);
  const current = baseSquareAt(state, label);
  const value: 1 | 2 | 3 = current?.ownerId === player.id ? Math.min(3, current.value + 1) as 2 | 3 : 1;
  const changes = (state as GameStateWithKamelot).kamelotChanges ??= [];
  changes.push({ label, ownerId: player.id, value, ready: true });
  const ownChanges = changes.filter((change) => change.ownerId === player.id);
  if (ownChanges.length > 3) {
    const oldest = ownChanges[0];
    changes.splice(changes.indexOf(oldest), 1);
    state.log.unshift(`${player.name}'s oldest Kamelot change at ${oldest.label} reverted.`);
  }
  return value;
}
export function canAttackTargetSquare(state: GameState, from: Cell, to: Cell): boolean {
  const arena = arenaForState(state);
  if (arena.id === 'pipe') return true;
  if (arena.adjacentHighgroundOnlyTargets?.includes(cellLabel(to)) && isHighGround(state, from)) return distance(from, to) === 1;
  return !(isHighGround(state, from) && !isHighGround(state, to) && protectedSquares(state).has(cellLabel(to)) && distance(from, to) > 1);
}

function pipeZoneDistance(enemies: PlayerState[], zone: 1 | 2): number {
  const squares = THE_PIPE_ARENA.waterZones![zone].map(cellFromLabel);
  return Math.min(...enemies.flatMap(enemy => squares.map(square => distance(enemy.position, square))));
}

function activatePipeButton(state: GameState, playerId: PlayerId, button: BoardObject): void {
  button.pipePressCount = (button.pipePressCount ?? 0) + 1;
  const zoneOneFlooded = isPipeZoneFlooded(state, 1);
  const zoneTwoFlooded = isPipeZoneFlooded(state, 2);
  if (zoneOneFlooded && zoneTwoFlooded) {
    state.pipeFloodUntil = {};
    state.log.unshift('The Pipe drained both Trenches.');
    return;
  }

  let chosen: 1 | 2;
  if (zoneOneFlooded || zoneTwoFlooded) {
    chosen = zoneOneFlooded ? 2 : 1;
  } else {
    const enemies = Object.values(state.players).filter(player => player.id !== playerId && player.hp > 0);
    if (!enemies.length) return;
    chosen = pipeZoneDistance(enemies, 1) <= pipeZoneDistance(enemies, 2) ? 1 : 2;
  }

  (state.pipeFloodUntil ??= {})[chosen] = (state.pipeTurnIndex ?? 0) + 4;
  extinguishFlameSquares(state);
  state.log.unshift(`The Pipe flooded Zone ${chosen} for four turns.`);
}

function pressPipeButton(state: GameState, playerId: PlayerId, buttonId: string): CommandResult {
  if (arenaForState(state).id !== 'pipe' || state.phase !== 'active' || state.activePlayerId !== playerId) return fail(state, 'The Flood Button is unavailable.');
  const button = state.objects.find((object) => object.id === buttonId && object.kind === 'pipe-button');
  if (!button || distance(state.players[playerId].position, button.position) !== 1) return fail(state, 'Stand adjacent to the Flood Button.');
  if (state.players[playerId].actionsRemaining <= 0) return fail(state, 'Use Action - Flood requires 1 Action.');
  state.players[playerId].actionsRemaining -= 1;
  activatePipeButton(state, playerId, button);
  state.log.unshift(`${state.players[playerId].name} used 1 Action to press the Flood Button at ${cellLabel(button.position)}.`);
  return ok(state);
}
export function effectiveAttackRange(state: GameState, player: PlayerState): number {
  const wardRange = player.flameWard?.level === 3 && state.activePlayerId !== player.id ? 1 : 0;
  return player.attackRange + (player.dakkothRangeBonus ?? 0) + (player.onceUponRangeBonus ?? 0) + (player.evocationRangeBonus ?? 0) + wardRange + (player.character === 'magician' && player.manaMode === 'consume' ? 1 : 0);
}
export function focusLensFyrePoints(state: GameState, player: PlayerState, target: Cell, origin: Cell = player.position): number {
  if (player.character !== 'fyrebanks' || player.traitBlocked) return 0;
  const range = effectiveAttackRange(state, player);
  const attackDistance = distance(origin, target);
  return attackDistance >= 1 && attackDistance <= range ? Math.max(0, Math.min(3, range - attackDistance + 1)) : 0;
}

export const PYRO_CHARGES_DESCRIPTION = 'Use Absorb Flames effects on your cards to absorb Burning cards from enemy Players or Flame Squares. When 3 Charges are accumulated - discharge with Fireball at the nearest enemy in Range. Restore 1 MOV and Hit Point when Absorbing Flames.';
export const FIRE_SOUL_DESCRIPTION = 'If you have a Pyro Charge stored - block damage from Discarding or withholding Burning cards equal to your stored Pyro Charges (up to 2). Gain +1 MOV per discarded Burning card while Dashing.';

/** One exact compass direction, or the two directions bracketing the target. */
export function pyrodashDirections(from: Cell, target: Cell): Cell[] {
  const dx = target.x - from.x, dy = target.y - from.y;
  if (!dx && !dy) return [];
  const diagonal = { x: Math.sign(dx), y: Math.sign(dy) };
  if (!dx || !dy || Math.abs(dx) === Math.abs(dy)) return [diagonal];
  return [Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) }, diagonal];
}

function pyrodashObstacle(state: GameState, from: Cell, to: Cell): boolean {
  return to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)
    || (state.elevations[cellLabel(to)] ?? 0) > (state.elevations[cellLabel(from)] ?? 0)
    || state.objects.some((object) => object.kind !== 'spectre-replica' && object.kind !== 'lens' && cellLabel(object.position) === cellLabel(to));
}

function pyrodashChoice(state: GameState, dash: NonNullable<GameState['pyrodash']>): { from: Cell; target: Cell; lensExit: boolean } {
  const lensExit = Boolean(dash.lens && !dash.lens.exitDirection && pyrodashDirections(dash.lens.position, dash.lens.target).length > 1);
  return lensExit ? { from: dash.lens!.position, target: dash.lens!.target, lensExit } : { from: state.players[dash.playerId].position, target: dash.target, lensExit };
}

/** Choose a heading by clicking any Square in its initial lane, up to its first obstacle. */
export function pyrodashDirectionAt(state: GameState, cell: Cell): Cell | undefined {
  const dash = state.pyrodash;
  if (!dash || state.phase !== 'choosing-pyrodash-direction' || state.combatReveal) return undefined;
  const { from, target } = pyrodashChoice(state, dash);
  if (cell.x < 1 || cell.x > boardWidth(state) || cell.y < 0 || cell.y >= boardHeight(state)) return undefined;
  const steps = distance(from, cell);
  if (steps < 1) return undefined;
  const direction = pyrodashDirections(from, target).find((heading) => cell.x - from.x === heading.x * steps && cell.y - from.y === heading.y * steps);
  if (!direction) return undefined;
  for (let step = 1; step < steps; step++) {
    const previous = { x: from.x + direction.x * (step - 1), y: from.y + direction.y * (step - 1) };
    const next = { x: from.x + direction.x * step, y: from.y + direction.y * step };
    const closedCorner = direction.x !== 0 && direction.y !== 0
      && pyrodashObstacle(state, previous, { x: next.x, y: previous.y })
      && pyrodashObstacle(state, previous, { x: previous.x, y: next.y });
    if (pyrodashObstacle(state, previous, next) || closedCorner) return undefined;
  }
  return direction;
}

function pyrodashWaypoints(lens?: LensAttackRoute): LensWaypoint[] {
  return lens ? [...(lens.entry ? [lens.entry] : []), lens] : [];
}

function nextDashLens(state: GameState, waypoint: LensWaypoint | undefined, cell: Cell): boolean {
  return Boolean(waypoint && cellLabel(waypoint.position) === cellLabel(cell)
    && state.objects.some(object => object.id === waypoint.lensId && object.kind === 'lens'));
}

/** Preflight geometry without dealing Damage: health changes must not conceal a free-movement loop. */
export function pyrodashDistance(fp: number, burningDiscarded = 0): number {
  return Math.max(0, Math.min(3, fp)) + Math.max(0, burningDiscarded);
}

export function pyrodashRoute(state: GameState, playerId: PlayerId, dx: number, dy: number, fp: number, returnTo = state.players[playerId].position, lens?: LensAttackRoute, burningDiscarded = 0): { path: Cell[]; loop: boolean } {
  const origin = { ...state.players[playerId].position };
  const enemies = new Set(enemyBodies(state, playerId).map((body) => cellLabel(body.position)));
  const lenses = new Set(state.objects.filter((object) => object.kind === 'lens').map((object) => cellLabel(object.position)));
  const path: Cell[] = [];
  const seen = new Set<string>();
  let remaining = pyrodashDistance(fp, burningDiscarded);
  let from = origin;
  const waypoints = pyrodashWaypoints(lens);
  let waypointIndex = 0;
  const budget = remaining;
  // A selected Lens costs no movement, including immediately after the final paid Square.
  while (remaining > 0 || (budget > 0 && nextDashLens(state, waypoints[waypointIndex], { x: from.x + dx, y: from.y + dy }))) {
    const key = `${cellLabel(from)}:${dx},${dy}:${remaining}:${waypointIndex}`;
    if (seen.has(key)) {
      const firstEnemy = path.findIndex((cell) => enemies.has(cellLabel(cell)));
      if (firstEnemy < 0) return { path, loop: true };
      const outward = path.slice(0, firstEnemy + 1);
      const homeward = [...outward.slice(0, -1).reverse(), origin];
      // Loop safety explicitly allows returning up to the departure elevation.
      // Never return onto a new Object or another living Character.
      const returnPath = [...outward, ...homeward, ...outward, ...homeward];
      if (cellLabel(returnTo) !== cellLabel(origin) && !state.objects.some((object) => cellLabel(object.position) === cellLabel(returnTo)) && !enemies.has(cellLabel(returnTo))) returnPath.push({ ...returnTo });
      return { path: returnPath.map((cell) => ({ ...cell })), loop: true };
    }
    seen.add(key);
    const waypoint = waypoints[waypointIndex];
    const to = { x: from.x + dx, y: from.y + dy };
    const blockX = dx !== 0 && pyrodashObstacle(state, from, { x: from.x + dx, y: from.y });
    const blockY = dy !== 0 && pyrodashObstacle(state, from, { x: from.x, y: from.y + dy });
    if (pyrodashObstacle(state, from, to) || (dx !== 0 && dy !== 0 && blockX && blockY)) {
      if (dx !== 0 && dy !== 0 && blockX !== blockY) { if (blockX) dx = -dx; else dy = -dy; }
      else { dx = -dx; dy = -dy; }
      continue;
    }
    path.push(to); from = to;
    if (!enemies.has(cellLabel(to)) && !lenses.has(cellLabel(to))) remaining--;
    if (lens && nextDashLens(state, waypoint, to)) {
      waypointIndex++;
      remaining = budget;
      const heading = waypoints[waypointIndex] ? pyrodashDirections(to, waypoints[waypointIndex].position)[0] : lens.exitDirection ?? pyrodashDirections(to, lens.target).at(-1);
      if (heading) { dx = heading.x; dy = heading.y; }
    }
  }
  return { path, loop: false };
}

function payPyrodashBurning(state: GameState, dash: NonNullable<GameState['pyrodash']>): void {
  if (dash.burningDiscarded !== undefined) return;
  const player = state.players[dash.playerId];
  const cards = player.hand.filter((card) => isBurningCard(card));
  dash.burningDiscarded = cards.length;
  for (const card of cards) discardFromHand(player, card.instanceId);
  if (cards.length) state.log.unshift(`Pyrodash spent ${cards.length} Burning Card${cards.length === 1 ? '' : 's'} without Damage; Burning is Removed when Discarded.`);
}

/** Resolve a preflighted route; loop escape is capped at two enemy passes and a return. */
function runPyrodash(state: GameState, dx: number, dy: number): void {
  const dash = state.pyrodash;
  if (!dash) return;
  delete state.pyrodash;
  const player = state.players[dash.playerId];
  if (player.hp <= 0 || state.phase === 'finished') return;
  payPyrodashBurning(state, dash);
  state.phase = 'active';
  const beforeDash = structuredClone(state);
  const previousAttack = state.pendingAttack;
  if (dash.combat) state.pendingAttack = dash.combat;
  const origin = { ...player.position };
  const path: Cell[] = [];
  const animationId = `${state.turn}-pyrodash-${++instanceSequence}`;
  const damageProgress: { event: ObjectPushAnimation; step: number }[] = [];
  const route = pyrodashRoute(state, player.id, dx, dy, dash.fp, dash.returnTo, dash.lens, dash.burningDiscarded);
  const waypoints = pyrodashWaypoints(dash.lens);
  let waypointIndex = 0;
  let remaining = pyrodashDistance(dash.fp, dash.burningDiscarded);
  const facedLenses = new Set<string>();
  for (const to of route.path) {
    const crossesSelectedLens = nextDashLens(state, waypoints[waypointIndex], to);
    if ((!route.loop && ((remaining <= 0 && !crossesSelectedLens) || (state.phase as GamePhase) === 'finished')) || player.hp <= 0) break;
    if ((state.phase as GamePhase) === 'finished') { player.position = { ...to }; path.push({ ...to }); continue; }
    const enemies = enemyBodies(state, player.id).filter((body) => cellLabel(body.position) === cellLabel(to));
    const crossesLens = state.objects.some((object) => object.kind === 'lens' && cellLabel(object.position) === cellLabel(to));
    const damageStart = state.objectPushAnimations.length;
    // A Lens turns its glass toward the first pass, so smoke never crosses it edge-on.
    for (const lens of state.objects) {
      if (lens.kind !== 'lens' || facedLenses.has(lens.id) || cellLabel(lens.position) !== cellLabel(to)) continue;
      facedLenses.add(lens.id);
      lens.lensFacing = { x: Math.sign(to.x - player.position.x), y: Math.sign(to.y - player.position.y) };
    }
    moveCharacterTo(state, player, to, [to], true, true);
    path.push({ ...player.position });
    collectHotPotato(state, player.id, player.position);
    if (player.hp > 0) {
      const affected = new Set<PlayerId>();
      for (const body of enemies) {
        if (affected.has(body.ownerId)) continue;
        affected.add(body.ownerId);
        const enemy = state.players[body.ownerId];
        if (enemy.hand.some((card) => isBurningCard(card))) {
          const dealt = dealCombatCardEffectDamage(state, enemy, 1, player.id, 'attack');
          state.log.unshift(`Pyrodash passed through Burning ${body.name} for free and dealt ${dealt} Damage.`);
        } else {
          const applied = !blessingShieldBlocksCombatStatus(state, enemy, 'burning') && addForcedStatusCard(state, enemy, 'burning', 'hand', player.id, 'attack', true);
          state.log.unshift(`Pyrodash passed through ${body.name} for free${applied ? ' and applied Burning' : '; Burning was prevented'}.`);
        }
      }
    }
    for (const event of state.objectPushAnimations.slice(damageStart)) if (event.damage && !event.damage.triggerAnimationId) damageProgress.push({ event, step: path.length });
    if (enemies.length === 0 && !crossesLens) remaining = Math.max(0, remaining - 1);
    if (crossesSelectedLens) {
      waypointIndex++;
      remaining = pyrodashDistance(dash.fp, dash.burningDiscarded);
      state.log.unshift(`Pyrodash crossed the Lens, reset to ${remaining} Squares (FP+X) and redirected toward its magnified target.`);
    }
  }
  state.pendingAttack = previousAttack;
  if (player.hp > 0 && (enemyBodies(state, player.id).some((body) => cellLabel(body.position) === cellLabel(player.position))
    || state.objects.some((object) => object.kind === 'lens' && cellLabel(object.position) === cellLabel(player.position)))) {
    // An enclosed lower-ground pocket can admit smoke but offer no legal exit.
    // Roll back this movement effect rather than finish on an enemy or Lens.
    Object.assign(state, beforeDash);
    state.log.unshift('Pyrodash could not reach an empty landing Square and remained in place.');
    return;
  }
  if (path.length > 0) {
    recordQuestMovement(state, player.id, path.length, false, player.position);
    markCharacterMoved(player, 'own-card');
    player.visualMovement = { from: origin, path, sourceCardId: 'pyrodash', animationId, slideEffectsIgnored: true, durationMs: (220 + path.length * 180) * 2 };
    if (state.pendingArcaneBarrier) state.pendingArcaneBarrier.afterPyrodash = player.visualMovement;
    for (const { event, step } of damageProgress) {
      event.damage!.triggerAnimationId = animationId;
      event.damage!.triggerRouteProgress = step / path.length;
    }
  }
  state.log.unshift(route.loop ? `Pyrodash detected a reflection loop before moving: at most 2 enemy passes, then return to the Attack's starting Square.` : `Pyrodash travelled ${path.length} Square${path.length === 1 ? '' : 's'} with a distance budget of ${pyrodashDistance(dash.fp, dash.burningDiscarded)} Squares (FP+X); enemy and Lens Squares were free.`);
}

function resolveArcaneBarrier(state: GameState, pending: PendingAttack, afterPyrodash?: PlayerState['visualMovement']): void {
  const attacker = state.players[pending.attackerId];
  const defender = state.players[pending.defenderId];
  const attackerReplica = attackingSpectreReplica(state, pending);
  const attackerPosition = attackerReplica?.position ?? attacker.position;
  const defenderPosition = pending.defenderPosition ?? defender.position;
  if (distance(defenderPosition, attackerPosition) !== 1) {
    state.log.unshift(`Arcane Barrier could not affect ${attacker.name} because the attacker was not adjacent to ${defender.name}.`);
  } else {
    const dx = Math.sign(attackerPosition.x - defenderPosition.x);
    const dy = Math.sign(attackerPosition.y - defenderPosition.y);
    const destination = { x: attackerPosition.x + dx, y: attackerPosition.y + dy };
    const blocked = destination.x < 1 || destination.x > boardWidth(state) || destination.y < 0 || destination.y >= boardHeight(state)
      || (!attackerReplica && isForbiddenHighGroundStep(state, attackerPosition, destination))
      || Object.values(state.players).some((entry) => (Boolean(attackerReplica) || entry.id !== attacker.id) && entry.position.x === destination.x && entry.position.y === destination.y)
      || state.objects.some((entry) => entry.id !== attackerReplica?.id && entry.position.x === destination.x && entry.position.y === destination.y);
    const barrierAnimationId = `${state.turn}-arcane-barrier-pulse-${++instanceSequence}`;
    state.objectPushAnimations.push({
      id: barrierAnimationId, objectId: '',
      from: { ...attackerPosition }, to: blocked ? { ...attackerPosition } : { ...destination },
      dx, dy, collided: blocked, arcaneBarrier: { defenderPosition: { ...defenderPosition }, targetPlayerId: attackerReplica ? undefined : attacker.id, targetObjectId: attackerReplica?.id, afterPyrodash },
    });
    if (blocked) {
      const damageEventStart = state.objectPushAnimations.length;
      const obstruction = state.objects.find((entry) => entry.id !== attackerReplica?.id && cellLabel(entry.position) === cellLabel(destination));
      if (obstruction) collideWithBreakableObject(state, obstruction, defender.id);
      dealCombatCardEffectDamage(state, attacker, 1, defender.id, 'defense');
      for (const event of state.objectPushAnimations.slice(damageEventStart)) if (event.damage) event.afterBarrierAnimationId = barrierAnimationId;
      state.log.unshift(`Arcane Barrier could not push ${attacker.name} and dealt 1 Damage instead.`);
    } else if (attackerReplica) {
      const origin = { ...attackerReplica.position };
      moveBoardObject(state, attackerReplica, destination);
      pending.attackerPosition = { ...destination };
      state.objectPushAnimations.push({ id: `${state.turn}-arcane-barrier-${attackerReplica.id}-${++instanceSequence}`, objectId: attackerReplica.id, from: origin, to: destination, dx, dy, collided: false, path: [destination] });
      applyElevationDropDamage(state, { kind: 'object', id: attackerReplica.id, position: origin }, origin, destination, defender.id, 'other');
      state.log.unshift(`Arcane Barrier pushed ${attacker.name}'s attacking replica 1 Square away from ${defender.name}.`);
    } else {
      const origin = { ...attacker.position };
      const movementEventStart = state.objectPushAnimations.length;
      recordQuestMovement(state, attacker.id, 1, false, destination);
      moveCharacterTo(state, attacker, destination);
      attacker.visualMovement = { from: origin, path: [{ ...destination }] };
      applySlideSquare(state, attacker, origin, { sourceId: defender.id, sourceKind: 'defense' });
      pending.attackerPosition = { ...attacker.position };
      markCharacterMoved(attacker, 'enemy-ability');
      applyElevationDropDamage(state, { kind: 'player', id: attacker.id, position: origin }, origin, destination, defender.id, 'other');
      for (const event of state.objectPushAnimations.slice(movementEventStart)) if (event.damage) event.afterBarrierAnimationId = barrierAnimationId;
      state.log.unshift(`Arcane Barrier pushed ${attacker.name} 1 Square away from ${defender.name}.`);
    }
  }
}

function resolvePendingArcaneBarrier(state: GameState): void {
  const reaction = state.pendingArcaneBarrier;
  if (!reaction || state.combatReveal || state.pyrodash) return;
  if (state.phase !== 'active' && state.phase !== 'finished') return;
  delete state.pendingArcaneBarrier;
  const { combat, afterPyrodash } = reaction;
  const attacker = state.players[combat.attackerId];
  if (state.phase === 'finished' || attacker.hp <= 0 || state.players[combat.defenderId].hp <= 0) return;
  const previous = state.pendingAttack;
  state.pendingAttack = combat;
  resolveArcaneBarrier(state, combat, afterPyrodash);
  state.pendingAttack = previous;
}

function beginQueuedPyrodash(state: GameState): void {
  const dash = state.pyrodash;
  if (!dash || state.combatReveal || state.phase !== 'active') return;
  const player = state.players[dash.playerId];
  if (player.hp <= 0) { delete state.pyrodash; return; }
  payPyrodashBurning(state, dash);
  if (pyrodashDistance(dash.fp, dash.burningDiscarded) === 0) { delete state.pyrodash; return; }
  if (pyrodashChoice(state, dash).lensExit) { state.phase = 'choosing-pyrodash-direction'; return; }
  const directions = pyrodashDirections(player.position, dash.target);
  if (directions.length === 1) runPyrodash(state, directions[0].x, directions[0].y);
  else if (directions.length > 1) state.phase = 'choosing-pyrodash-direction';
  else delete state.pyrodash;
}

function resolvePyrodashDirection(state: GameState, playerId: PlayerId, dx: number, dy: number): CommandResult {
  const dash = state.pyrodash;
  if (state.phase !== 'choosing-pyrodash-direction' || state.combatReveal || !dash || dash.playerId !== playerId) return fail(state, 'No Pyrodash direction choice is available to this Player.');
  const choice = pyrodashChoice(state, dash);
  if (!pyrodashDirections(choice.from, choice.target).some((direction) => direction.x === dx && direction.y === dy)) return fail(state, 'Choose a Pyrodash direction toward the target.');
  if (choice.lensExit) {
    dash.lens!.exitDirection = { x: dx, y: dy };
    state.phase = 'active';
    beginQueuedPyrodash(state);
    return ok(state);
  }
  runPyrodash(state, dx, dy);
  return ok(state);
}

/** Shortest eight-direction route around sight blockers, measured in Squares. */
export function flameAbsorptionPath(state: GameState, from: Cell, to: Cell, range: number): Cell[] | null {
  if (!Number.isFinite(range) || range < 0) return null;
  const targetLabel = cellLabel(to);
  const visibleElevation = Math.max(state.elevations[cellLabel(from)] ?? 0, state.elevations[targetLabel] ?? 0);
  const walls = new Set(state.objects.filter(isWallObject).map((object) => cellLabel(object.position)));
  const queue: Cell[][] = [[{ ...from }]];
  const visited = new Set([cellLabel(from)]);
  for (let index = 0; index < queue.length; index++) {
    const path = queue[index];
    const last = path[path.length - 1];
    if (cellLabel(last) === targetLabel) return path;
    if (path.length - 1 >= range) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const next = { x: last.x + dx, y: last.y + dy };
      const label = cellLabel(next);
      if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state) || visited.has(label)) continue;
      if (label !== targetLabel && (walls.has(label) || (state.elevations[label] ?? 0) > visibleElevation)) continue;
      if (!hasLineOfSight(state, last, next)) continue;
      visited.add(label); queue.push([...path, next]);
    }
  }
  return null;
}

type FlameAbsorptionSource = { kind: 'enemy' | 'square'; position: Cell; path: Cell[]; body?: CharacterBody };
export function flameAbsorptionSources(state: GameState, playerId: PlayerId, rangeOverride?: number): FlameAbsorptionSource[] {
  const player = state.players[playerId];
  if (!player || player.character !== 'fyrebanks' || player.hp <= 0 || player.traitBlocked || state.phase === 'finished') return [];
  const range = rangeOverride ?? effectiveAttackRange(state, player);
  const sources: FlameAbsorptionSource[] = [];
  for (const body of enemyBodies(state, playerId)) {
    if (!state.players[body.ownerId].hand.some(isBurningCard)) continue;
    const path = flameAbsorptionPath(state, player.position, body.position, range);
    if (path) sources.push({ kind: 'enemy', position: { ...body.position }, path, body });
  }
  for (const label of Object.keys(state.squareModifications ?? {})) {
    const position = cellFromLabel(label);
    if (!isBurningSquare(state, position)) continue;
    const path = flameAbsorptionPath(state, player.position, position, range);
    if (path) sources.push({ kind: 'square', position, path });
  }
  return sources.sort((a, b) => a.path.length - b.path.length || Number(a.kind === 'square') - Number(b.kind === 'square')
    || a.position.x - b.position.x || a.position.y - b.position.y || (a.body?.id ?? '').localeCompare(b.body?.id ?? ''));
}

/** Sources and gross absorption if the card effect resolves on the current board. */
export function fyrebanksAbsorptionPreview(state: GameState, playerId: PlayerId, cardId: CardTypeId | undefined,
  level: number, target?: { cell: Cell; ownerId?: PlayerId; fp: number }) {
  const player = state.players[playerId];
  const ray = cardId === 'ray-of-fire' && level >= 2;
  if (!(ray || cardId === 'evocation' && level >= 2 || cardId === 'fyrestarter' || cardId === 'dragon-claws'
    || cardId === 'immolate-improved' || cardId === 'fire-shield' || cardId === 'wall-of-fire')) return;
  let board = state;
  if (ray) {
    board = { ...state, squareModifications: { ...state.squareModifications }, flameSquareCreators: { ...state.flameSquareCreators } };
    for (const cell of rayOfFirePath(state, playerId, target?.cell ?? player.position) ?? []) modifySquare(board, cell, 'patch-of-flames', playerId);
  }
  let range = effectiveAttackRange(state, player);
  if (cardId === 'evocation' && level >= 3) range++;
  if (cardId === 'dragon-claws') range = target?.fp ?? Math.max(0, Math.min(3, range));
  const sources = flameAbsorptionSources(board, playerId, range);
  const first = sources.length ? 1 : 0;
  let count = String(first);
  let immolateCharges = player.pyroChargesGainedThisTurn ?? 0;
  if (cardId === 'immolate-improved' && !player.traitBlocked) {
    if (target) {
      const forecast = withForecastRules(() => {
        const copy = structuredClone(state);
        resolveImmolateFlames(copy, copy.players[playerId], target.ownerId ? copy.players[target.ownerId] : undefined);
        return {
          count: copy.spellProjectiles.slice(state.spellProjectiles.length).filter(event => event.style === 'absorb-flames').length,
          charges: copy.players[playerId].pyroChargesGainedThisTurn ?? 0,
        };
      });
      count = String(forecast.count);
      immolateCharges = forecast.charges;
    } else count = first ? '1–2' : '0–1';
  }
  if (ray && !first && !target && !player.traitBlocked) count = '0–1';
  return { sources, count, immolateCharges: cardId === 'immolate-improved' ? immolateCharges : undefined };
}

function dischargePyroCharges(state: GameState, player: PlayerState, afterProjectileId?: string): void {
  if ((player.pyroCharges ?? 0) < 3) return;
  player.pyroCharges = 0;
  const range = 3;
  const target = enemyBodies(state, player.id)
    .filter((body) => distance(player.position, body.position) <= range && hasLineOfSight(state, player.position, body.position))
    .sort((a, b) => distance(player.position, a.position) - distance(player.position, b.position)
      || a.position.x - b.position.x || a.position.y - b.position.y || a.id.localeCompare(b.id))[0];
  if (!target) {
    state.log.unshift('Fyrebanks spent 3 Pyro Charges; no visible enemy was within Range 3.');
    return;
  }
  const projectileId = `${state.turn}-pyro-discharge-${++instanceSequence}`;
  const damageStart = state.objectPushAnimations.length;
  const dealt = damageCharacterBody(state, target, 2, false, player.id, 'other');
  const enemy = state.players[target.ownerId];
  const appliedBurning = enemy.hp > 0 && addForcedStatusCard(state, enemy, 'burning', 'hand', player.id, 'other', true);
  for (const event of state.objectPushAnimations.slice(damageStart)) if (event.damage) event.damage.triggerAnimationId = projectileId;
  state.spellProjectiles.push({ id: projectileId, casterId: player.id, targetId: target.id, from: { ...player.position }, to: { ...target.position }, path: [{ ...player.position }, { ...target.position }], count: 1, damage: dealt, style: 'pyro-discharge', afterProjectileId });
  state.log.unshift(`Fyrebanks discharged 3 Pyro Charges at ${target.name} for ${dealt} Damage${appliedBurning ? ' and Burning' : ''}.`);
}

/** Shared Charge reward; Absorb Flames skips the Deck draw. Incidental Burning grants no reward. */
function gainPyroCharge(state: GameState, player: PlayerState, reason: string, afterProjectileId?: string, drawReward = true): void {
  if (player.character !== 'fyrebanks' || player.traitBlocked || player.hp <= 0) return;
  player.pyroChargesGainedThisTurn = (player.pyroChargesGainedThisTurn ?? 0) + 1;
  player.pyroCharges = Math.min(3, (player.pyroCharges ?? 0) + 1);
  const healed = healPlayer(state, player, 1);
  const drawn = drawReward ? drawCards(player, 1) : 0;
  state.log.unshift(`${reason}: ${player.name} gained 1 Pyro Charge and restored ${healed} HP${drawReward ? ` and drew ${drawn} Card` : ''}.`);
  dischargePyroCharges(state, player, afterProjectileId);
}

/** React to actual movement, including forced movement and each traversed Square. */
function resolveFlameWardMovement(state: GameState, target: CharacterBody): void {
  if (state.phase === 'finished' || state.players[target.ownerId].hp <= 0) return;
  for (const caster of Object.values(state.players)) {
    const ward = caster.flameWard;
    if (!ward || ward.triggered || caster.hp <= 0 || caster.id === target.ownerId) continue;
    if (distance(caster.position, target.position) > effectiveAttackRange(state, caster) || !hasLineOfSight(state, caster.position, target.position)) continue;
    ward.triggered = true;
    const projectileId = `${state.turn}-flame-ward-${++instanceSequence}`;
    const enemy = state.players[target.ownerId];
    const appliedBurning = addForcedStatusCard(state, enemy, 'burning', 'hand', caster.id, 'perk', true);
    const damageStart = state.objectPushAnimations.length;
    const dealt = ward.level >= 2 ? damageCharacterBody(state, target, 1, false, caster.id, 'perk') : 0;
    for (const event of state.objectPushAnimations.slice(damageStart)) if (event.damage) event.damage.triggerAnimationId = projectileId;
    state.spellProjectiles.push({ id: projectileId, casterId: caster.id, targetId: target.id, from: { ...caster.position }, to: { ...target.position }, path: [{ ...caster.position }, { ...target.position }], count: 1, damage: dealt, style: 'flame-ward', flameWardLevel: ward.level, afterProjectileId: ward.castId });
    state.log.unshift(`${caster.name}'s Flame Ward fired at ${target.name}${appliedBurning ? ', applying Burning' : ''}${ward.level >= 2 ? ` and dealing ${dealt} Damage` : ''}.`);
    if (enemy.hp <= 0 || (state.phase as GamePhase) === 'finished') break;
  }
}

function showBurningTransition(state: GameState, targetId: string, position: Cell, casterId: PlayerId, style: 'burning-ignite' | 'burning-extinguish', afterProjectileId?: string): void {
  state.spellProjectiles.push({ id: `${state.turn}-${style}-${++instanceSequence}`, casterId, targetId,
    from: { ...position }, to: { ...position }, path: [], count: 1, damage: 0, style, afterProjectileId });
}

/** Authoritative named Card effect. */
export function absorbFlames(state: GameState, playerId: PlayerId, rangeOverride?: number): boolean {
  const source = flameAbsorptionSources(state, playerId, rangeOverride)[0];
  if (!source) return false;
  const player = state.players[playerId];
  let absorbed: CardInstance;
  if (source.body) {
    const enemy = state.players[source.body.ownerId];
    const index = enemy.hand.findIndex(isBurningCard);
    const [card] = enemy.hand.splice(index, 1);
    card.revealedToOpponent = true; delete card.revealedToPlayerIds;
    absorbed = card;
  } else {
    const label = cellLabel(source.position);
    const creatorId = state.flameSquareCreators?.[label] ?? player.id;
    removeFlameSquare(state, label);
    absorbed = { instanceId: `${player.id}-absorbed-burning-${++instanceSequence}`, cardId: 'burning', sourcePlayerId: creatorId, revealedToOpponent: true, environmentalBurning: true };
  }
  if (absorbed.cardId === 'byrning') { absorbed.cardId = 'burning'; delete absorbed.byrningOwnerId; }
  player.hand.push(absorbed);
  const animationId = `${state.turn}-absorb-flames-${++instanceSequence}`;
  state.spellProjectiles.push({ id: animationId, casterId: player.id, targetId: player.id, from: { ...source.position }, to: { ...player.position }, path: source.path.slice().reverse().map((cell) => ({ ...cell })), count: 1, damage: 0, style: 'absorb-flames' });
  if (source.body) showBurningTransition(state, source.body.id, source.position, player.id, 'burning-extinguish', animationId);
  const restoredMovement = Math.min(1, player.movementSpentThisTurn ?? 0, Math.max(0, effectiveMoveRange(player) - player.movementRemaining));
  if (restoredMovement > 0) {
    player.movementRemaining += restoredMovement;
    player.movementSpentThisTurn = (player.movementSpentThisTurn ?? 0) - restoredMovement;
    showStatEffect(state, player, restoredMovement, 'MOV');
    state.log.unshift(`Absorb Flames restored ${restoredMovement} spent MOV to ${player.name}.`);
  }
  gainPyroCharge(state, player, `Absorbed flames from ${source.body?.name ?? cellLabel(source.position)}`, animationId, false);
  return true;
}
/** Each absorption uses the usual nearest-source routing and Charge reward. */
function resolveImmolateFlames(state: GameState, player: PlayerState, target?: PlayerState): void {
  absorbFlames(state, player.id);
  if (state.phase === 'finished' || player.hp <= 0 || (target && target.hp <= 0)) return;
  if (target && !blessingShieldBlocksCombatStatus(state, target, 'burning')) {
    if (addForcedStatusCard(state, target, 'burning', 'hand', player.id, 'attack', true)) state.log.unshift(`Immolate Improved applied Burning to ${target.name} before combat.`);
  }
  if ((state.phase as GamePhase) !== 'finished' && player.hp > 0 && (!target || target.hp > 0)) absorbFlames(state, player.id);
}

/** Intrinsic value: update by delta so other combat modifiers remain intact. */
function updateImmolateAttackValue(state: GameState): void {
  const pending = state.pendingAttack;
  if (pending?.cardId !== 'immolate-improved') return;
  const modifiers = pending.attackModifiers ??= [];
  const source = 'Immolate Improved · FP + Pyro Charges gained this turn';
  const previous = modifiers.find((modifier) => modifier.source === source);
  const gained = state.players[pending.attackerId].pyroChargesGainedThisTurn ?? 0;
  const value = (pending.fyrePoints ?? 0) + gained;
  pending.attackValue += value - (previous?.value ?? 0);
  if (previous) previous.value = value;
  else modifiers.push({ value, source });
}

export function attackCardTargetInRange(state: GameState, player: PlayerState, cardId: CardTypeId, target: Cell, origin: Cell = player.position): boolean {
  const targetDistance = distance(origin, target);
  if (cardId === 'dragon-claws') return targetDistance === 1 && targetDistance <= effectiveAttackRange(state, player);
  if (cardId !== 'excalibur') return targetDistance <= effectiveAttackRange(state, player);
  if (targetDistance <= 1) return true;
  if (targetDistance !== 2) return false;
  const dx = Math.abs(target.x - origin.x);
  const dy = Math.abs(target.y - origin.y);
  return (dx === 0 || dx === 2) && (dy === 0 || dy === 2);
}
function isLowGroundOrProtected(state: GameState, cell: Cell): boolean {
  return !isHighGround(state, cell) || protectedSquares(state).has(cellLabel(cell));
}
function highGroundAttackValueBonus(state: GameState, caster: PlayerState, target: Cell): number {
  const qualifies = (isHighGround(state, caster.position) || Boolean(caster.spectreOnBoxId)) && isLowGroundOrProtected(state, target);
  return qualifies ? 1 : 0;
}
function tacticianTerrainEligible(state: GameState, position: Cell): boolean {
  const orthogonalCells = [{ x: position.x + 1, y: position.y }, { x: position.x - 1, y: position.y }, { x: position.x, y: position.y + 1 }, { x: position.x, y: position.y - 1 }];
  const adjacentColumn = orthogonalCells.some((cell) => state.objects.some((object) => object.kind === 'wall-pillar' && object.position.x === cell.x && object.position.y === cell.y));
  return adjacentColumn || (!isHighGround(state, position) && orthogonalCells.some((cell) => isHighGround(state, cell)));
}
function tacticianDefenseBonus(state: GameState, defender: PlayerState, cardId: CardTypeId, position: Cell, effectsCancelled = false): number {
  return cardId === 'tactician' && defender.character === 'merylin' && !effectsCancelled && tacticianTerrainEligible(state, position) ? 2 : 0;
}
function tacticianDefenseModifier(state: GameState, position: Cell): CombatModifier {
  const adjacentColumn = state.objects.some((object) => object.kind === 'wall-pillar' && Math.abs(object.position.x - position.x) + Math.abs(object.position.y - position.y) === 1);
  const adjacentHighGround = !isHighGround(state, position) && [{ x: position.x + 1, y: position.y }, { x: position.x - 1, y: position.y }, { x: position.x, y: position.y + 1 }, { x: position.x, y: position.y - 1 }].some((cell) => isHighGround(state, cell));
  return { value: 2, source: `Tactician · adjacent ${adjacentColumn && adjacentHighGround ? 'Column and High Ground' : adjacentColumn ? 'Column' : 'High Ground'}` };
}
function meleeHighGroundDamageBonus(_state: GameState, _caster: PlayerState, _target: Cell, _objectOrigin?: Cell): number {
  return 0;
}
function ownedDefenseBonus(player: PlayerState, state?: GameState, bodyPosition: Cell = player.position): number {
  if (state) return eligibleBaseDefenseValue(state, cellLabel(bodyPosition), player.id);
  const owned = player.id === 'P1' ? NAGRAND_ARENA.bases.P1 : NAGRAND_ARENA.bases.P2;
  return owned.includes(cellLabel(bodyPosition)) ? 1 : 0;
}
function ownedBaseSquares(state: GameState, playerId: PlayerId): ReadonlySet<string> {
  const labels = new Set([...originalOwnedBaseSquares(state, playerId), ...kamelotChanges(state).map((change) => change.label)]);
  return new Set([...labels].filter((label) => baseSquareAt(state, label)?.ownerId === playerId));
}
function availableOwnedBaseSquare(state: GameState, player: PlayerState): Cell | null {
  for (const label of ownedBaseSquares(state, player.id)) {
    const cell = cellFromLabel(label);
    if (cell.x === player.position.x && cell.y === player.position.y) continue;
    const occupiedByOtherPlayer = Object.values(state.players).some((entry) => entry.id !== player.id && entry.hp > 0 && entry.position.x === cell.x && entry.position.y === cell.y);
    const occupiedByObject = state.objects.some((entry) => entry.position.x === cell.x && entry.position.y === cell.y);
    if (!occupiedByOtherPlayer && !occupiedByObject) return cell;
  }
  return null;
}
function hasLineOfSightUsing(state: GameState, from: Cell, to: Cell, blocksObject: (object: BoardObject) => boolean, fromElevated = false): boolean {
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  const visibleElevation = Math.max((state.elevations[cellLabel(from)] ?? 0) + Number(fromElevated), state.elevations[cellLabel(to)] ?? 0);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx && dy) {
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    const lengthX = Math.abs(dx);
    const lengthY = Math.abs(dy);
    let x = from.x;
    let y = from.y;
    let crossingsX = 0;
    let crossingsY = 0;
    const wallAt = (cellX: number, cellY: number) => state.objects.some((object) => blocksObject(object) && object.position.x === cellX && object.position.y === cellY);
    while (crossingsX < lengthX && crossingsY < lengthY) {
      const nextX = (2 * crossingsX + 1) * lengthY;
      const nextY = (2 * crossingsY + 1) * lengthX;
      if (nextX === nextY) {
        if (wallAt(x + stepX, y) && wallAt(x, y + stepY)) return false;
        x += stepX; y += stepY; crossingsX += 1; crossingsY += 1;
      } else if (nextX < nextY) { x += stepX; crossingsX += 1; }
      else { y += stepY; crossingsY += 1; }
    }
  }
  for (let step = 1; step < steps; step++) {
    const cell = { x: Math.round(from.x + (to.x - from.x) * step / steps), y: Math.round(from.y + (to.y - from.y) * step / steps) };
    if (state.objects.some((object) => blocksObject(object) && object.position.x === cell.x && object.position.y === cell.y)) return false;
    if ((state.elevations[cellLabel(cell)] ?? 0) > visibleElevation) return false;
  }
  return true;
}

export function hasLineOfSight(state: GameState, from: Cell, to: Cell): boolean {
  return hasLineOfSightUsing(state, from, to, isWallObject);
}

export function wrecknaPerkTargetInRange(state: GameState, caster: PlayerState, target: Cell, rangeOverride?: number): boolean {
  const range = rangeOverride ?? effectiveAttackRange(state, caster);
  return distance(caster.position, target) <= range && hasLineOfSight(state, caster.position, target);
}

export function grantMerylinSummon(state: GameState, playerId: PlayerId, source = 'a Card effect'): boolean {
  const player = state.players[playerId];
  if (!player || player.character !== 'merylin') return false;
  player.merylinSummonActive = true;
  state.log.unshift(`${player.name} gained Summon from ${source}; her next Attack Card is enabled.`);
  return true;
}

function consumeMerylinSummonForAttack(state: GameState, player: PlayerState) {
  if (player.character !== 'merylin') return;
  player.merylinSummonActive = false;
  const expiredDefense = player.merylinSummonedDefenseBonus ?? 0;
  player.merylinSummonedDefenseBonus = 0;
  state.log.unshift(`${player.name} consumed Summon to use an Attack Card${expiredDefense > 0 ? '; Carian Stance\'s +1 DEF expired with it' : ''}.`);
}
function hasAttackAction(player: PlayerState): boolean { return player.actionsRemaining > 0 || (player.spellsingerExtraAttacks ?? 0) > 0; }
function spendAttackAction(player: PlayerState) {
  if (player.actionsRemaining > 0) player.actionsRemaining -= 1;
  else player.spellsingerExtraAttacks = Math.max(0, (player.spellsingerExtraAttacks ?? 0) - 1);
}

export function hasReplicaPlacementLineOfSight(state: GameState, from: Cell, to: Cell, fromElevated = false): boolean {
  return hasLineOfSightUsing(state, from, to, (object) => isWallObject(object) || object.kind === 'wooden-box', fromElevated);
}

function registerCharacterDefeat(state: GameState, target: PlayerState, preferredWinnerId?: PlayerId): void {
  if (target.hp > 0 || target.defeatedAnnounced) return;
  target.defeatedAnnounced = true;
  const phases = questPhases(state);
  for (const flag of phases.captureTheFlag?.flags ?? []) {
    if (flag.status !== 'carried' || flag.carrierId !== target.id) continue;
    flag.status = 'dropped'; flag.carrierId = null; flag.droppedAt = { ...target.position };
    state.log.unshift(`${target.name} dropped ${state.players[flag.ownerId].name}'s Flag on ${cellLabel(target.position)}.`);
  }
  if (phases.hotPotato?.carrierId === target.id) {
    removeHotPotatoCard(target);
    phases.hotPotato.carrierId = null;
    state.log.unshift(`${target.name} dropped the Hot Potato at the center after being defeated.`);
  }
  const living = (Object.keys(state.players) as PlayerId[]).filter((id) => state.players[id].hp > 0);
  if (living.length <= 1) {
    state.phase = 'finished';
    state.winner = living[0] ?? (preferredWinnerId && state.players[preferredWinnerId]?.hp > 0 ? preferredWinnerId : null);
    state.log.unshift(`${target.name} was defeated${state.winner ? `; ${state.players[state.winner].name} wins the match!` : '.'}`);
    return;
  }
  if (state.phase === 'finished') state.phase = 'active';
  state.winner = null;
  state.log.unshift(`${target.name} was defeated and remains on the Board. ${living.length} Characters remain.`);
}

function breezyPreventsDamage(state: GameState, target: PlayerState): boolean {
  const combat = state.pendingAttack ?? (state.phase === 'dance-through' ? state.danceThrough?.combat ?? state.danceThrough?.breezyCombat : undefined);
  return Boolean(combat?.breezyNegatesDamage && combat.defenderId === target.id);
}

function absorbManaShieldDamage(state: GameState, target: PlayerState, amount: number): number {
  const capacity = target.manaShieldAbsorption ?? 0;
  if (amount <= 0 || capacity <= 0 || target.hp <= 0) return amount;
  const absorbed = Math.min(amount, capacity);
  target.manaShieldAbsorption = 0;
  state.log.unshift(`Mana Shield absorbed ${absorbed} Damage for ${target.name} and broke.`);
  return amount - absorbed;
}

export function dealDamage(state: GameState, target: PlayerState, amount: number, collision = false, sourceId: PlayerId = state.activePlayerId, sourceKind: 'attack' | 'perk' | 'defense' | 'other' = 'other', effect = false, bypassTombProtection = false, rageGainCap = Infinity, attribution?: { playerId: PlayerId; kind: 'attack' | 'perk' | 'defense' | 'other'; isPerkDamage?: boolean }): number {
  let resolvedAmount = Math.max(0, amount);
  const damageStatKind = attribution?.kind ?? sourceKind;
  const damageStatSourceId = attribution?.playerId ?? sourceId;
  const pending = state.pendingAttack;
  const tombCombatHit = !bypassTombProtection && pending?.defenderTombId && pending.defenderId === target.id
    && pending.attackerId === sourceId && sourceKind === 'attack';
  if (resolvedAmount > 0 && breezyPreventsDamage(state, target)) {
    recordCombatDamageBlocked(state, target, resolvedAmount);
    state.log.unshift(`Breezy negated ${resolvedAmount} Damage to ${target.name} during this combat.`);
    return 0;
  }
  if (resolvedAmount > 0 && pending && (pending as PendingAttackWithCalmness).calmnessNegatesDamage
    && target.id === pending.defenderId && sourceId === pending.attackerId && sourceKind === 'attack') {
    recordCombatDamageBlocked(state, target, resolvedAmount);
    state.log.unshift(`Calmness negated ${resolvedAmount} Damage to ${target.name} during this combat.`);
    return 0;
  }
  if (resolvedAmount > 0 && pending?.immortalityNegatesDamage && target.id === pending.defenderId) {
    recordCombatDamageBlocked(state, target, resolvedAmount);
    state.log.unshift(`Immortality prevented ${resolvedAmount} Damage to ${target.name} during this combat.`);
    return 0;
  }
  const graveyardCombat = pending?.defenderId === target.id && sourceKind === 'attack' && !effect;
  if (resolvedAmount > 0 && sourceId !== target.id && !bypassTombProtection && !graveyardCombat && !tombCombatHit && target.wrecknaInsideTombId && state.objects.some((object) => object.id === target.wrecknaInsideTombId && object.kind === 'tomb')) {
    state.log.unshift(`${target.name}'s Tomb prevented ${resolvedAmount} Damage.`);
    return 0;
  }
  const helmetProtectsCombatDamage = resolvedAmount > 0 && sourceKind === 'attack' && pending?.mythrilHelmetApplied
    && (target.id === pending.attackerId || target.id === pending.defenderId);
  if (helmetProtectsCombatDamage) {
    recordCombatDamageBlocked(state, target, resolvedAmount);
    state.log.unshift(`Mythril Helmet negated ${resolvedAmount} Damage to ${target.name}.`);
    return 0;
  }
  const guardianActionId = (state as GuardianPerkDamageState).currentGuardianPerkActionId;
  const protectedTarget = target as GuardianProtectedPlayer;
  const adjacentGuardian = spiritGuardianDefenseBonus(state, target) > 0;
  if (resolvedAmount > 0 && sourceKind === 'perk' && guardianActionId && adjacentGuardian && protectedTarget.guardianBlockedPerkActionId !== guardianActionId) {
    resolvedAmount = Math.max(0, resolvedAmount - 1);
    protectedTarget.guardianBlockedPerkActionId = guardianActionId;
    state.log.unshift(`${target.name}'s adjacent Spirit Guardian blocked 1 Perk Damage for this Action.`);
  }
  if (resolvedAmount > 0 && sourceKind === 'perk' && target.spectreShadowCloakActive) {
    state.log.unshift(`${target.name}'s Shadow Cloak negated ${resolvedAmount} Perk Damage.`);
    return 0;
  }
  if (attribution?.isPerkDamage ?? sourceKind === 'perk') resolvedAmount = absorbManaShieldDamage(state, target, resolvedAmount);
  if (resolvedAmount > 0 && tombCombatHit && state.objects.some((object) => object.id === pending!.defenderTombId && object.kind === 'tomb')) {
    destroyObject(state, pending!.defenderTombId!, sourceId, effect ? 'Attack Card effect Damage' : 'combat Damage');
    resolvedAmount -= 1;
    recordCombatDamageBlocked(state, target, 1);
    state.log.unshift(`${target.name}'s Tomb absorbed 1 Damage and broke; ${resolvedAmount} Damage rolled over to Hit Points.`);
  }
  const lichProtected = target.character === 'wreckna' && !target.traitBlocked && state.objects.some((object) => object.phylacteryOwnerId === target.id && object.phylacteryType);
  const dealt = Math.min(Math.max(0, target.hp - (lichProtected ? 1 : 0)), resolvedAmount);
  const creditedDamage = lichProtected ? resolvedAmount : dealt;
  const forecast = combatCardForecasts.get(state);
  if (dealt > 0 && forecast) forecast.damage[target.id] = (forecast.damage[target.id] ?? 0) + dealt;
  target.hp -= dealt;
  if (lichProtected && resolvedAmount > dealt) state.log.unshift(`${target.name}'s surviving Phylactery prevented The Lich from being defeated.`);
  if (dealt > 0) {
    const damageState = state as GameState & { damageLog?: DamageLogEntry[] };
    (damageState.damageLog ??= []).push({ eventType: 'damage', turn: state.turn, targetId: target.id, sourceId: damageStatSourceId, sourceKind: damageStatKind, amount: dealt, hpAfter: target.hp, collision });
  }
  if (creditedDamage > 0 && damageStatSourceId !== target.id && state.players[damageStatSourceId]) {
    const stats = ensureMatchStats(state.players[damageStatSourceId]);
    if (damageStatKind === 'attack') {
      stats.attackDamage += creditedDamage;
      stats.totalDamage += creditedDamage;
    }
    if (damageStatKind === 'perk') {
      stats.perkDamage += creditedDamage;
      stats.totalDamage += creditedDamage;
    }
    if (damageStatKind === 'defense') {
      stats.defensiveRetaliationDamage += creditedDamage;
      stats.totalDamage += creditedDamage;
    }
    if (damageStatKind === 'other') stats.totalDamage += creditedDamage;
  }
  if (dealt > 0 && sourceId !== target.id && state.players[sourceId]) {
    const questState = questPhases(state);
    questState.actionDamageByPlayer[sourceId] = (questState.actionDamageByPlayer[sourceId] ?? 0) + dealt;
    if (questState.currentQuest?.id === 'damage-contest') questState.currentQuest.progress[sourceId] = (questState.currentQuest.progress[sourceId] ?? 0) + dealt;
  }
  if (dealt > 0 && state.activePlayerId !== target.id) target.damagedDuringEnemyTurn = true;
  if (dealt > 0) state.objectPushAnimations.push({ id: `${state.turn}-damage-${target.id}-${state.log.length}-${state.objectPushAnimations.length}`, objectId: '', from: { ...target.position }, to: { ...target.position }, dx: 0, dy: 0, collided: false, damage: { playerId: target.id, amount: dealt, collision, fatal: target.hp === 0, effect: effect || undefined } });
  if (dealt > 0 && target.character === 'orkk' && !target.traitBlocked && !target.rageGainLocked) {
    const gainedRage = Math.min(rageGainCap, target.doubleRageUntilEnemyTurnEnd ? 2 : 1);
    target.rageStacks += gainedRage;
    target.rageGainLocked = true;
    state.log.unshift(`${target.name} gained ${gainedRage} Rage from taking damage${gainedRage > 1 ? ' while Double! was active' : ''} (${target.rageStacks} total).`);
  }
  if (dealt > 0 && target.character === 'john-christ') {
    if (target.stoicShell) {
      target.stoicShell = false;
      target.stoicShellStacks = 0;
      state.log.unshift(`${target.name}'s Stoic Shell was removed by Damage.`);
    }
    if (target.hp > 0 && !target.traitBlocked) {
      enterSpiritForm(state, target, 'after receiving Damage');
    }
  }
  if (target.hp === 0) registerCharacterDefeat(state, target, sourceId);
  return dealt;
}

type StatusDestination = 'hand' | 'deck' | 'discard';
export function forcedStatusCount(player: PlayerState, cardId: CardTypeId): number {
  return player.hand.concat(player.deck, player.discard).filter((card) => card.cardId === cardId).length;
}
function isRedirectObject(object: BoardObject): boolean {
  return object.kind !== 'spectre-replica' && object.kind !== 'pipe-button';
}
function nextRedirectObject(state: GameState, defender: PlayerState): BoardObject | undefined {
  const redirect = state.pendingAttack?.redirect;
  if (!redirect || redirect.usedObjectIds.length >= 3) return undefined;
  const preparedObjectIds = (redirect as typeof redirect & { preparedObjectIds?: string[] }).preparedObjectIds;
  if (preparedObjectIds) {
    for (const objectId of preparedObjectIds) {
      if (redirect.usedObjectIds.includes(objectId)) continue;
      const object = state.objects.find((candidate) => candidate.id === objectId);
      if (object && isRedirectObject(object)) return object;
    }
    return undefined;
  }
  return state.objects.find((object) => isRedirectObject(object) && !redirect.usedObjectIds.includes(object.id) && distance(object.position, defender.position) === 1);
}
function damageRedirectObject(state: GameState, object: BoardObject, attackerId: PlayerId, stage: 'combat Damage' | 'effect Damage') {
  state.pendingAttack?.redirect?.usedObjectIds.push(object.id);
  destroyObject(state, object.id, attackerId, `Redirected ${stage}`);
  state.log.unshift(`Redirect sent 1 ${stage} into ${object.name} at ${cellLabel(object.position)}${object.kind === 'wall-pillar' ? '; the indestructible Object remained' : ' and destroyed it'}.`);
}
function combatDefenderProtectedFromNegativeEffects(state: GameState, target: PlayerState): boolean {
  const pending = state.pendingAttack as BlinkPendingAttack | null;
  return pending?.devourProtectionPlayerId === target.id || (pending?.blinkMissed === true && pending.defenderId === target.id);
}
function combatProtectionName(state: GameState): 'Blink' | 'Devour' {
  return (state.pendingAttack as BlinkPendingAttack | null)?.blinkMissed ? 'Blink' : 'Devour';
}
/** Only a Status Card due from the defended Attack can heal, including one from its delayed movement. */
function preventShinobiStatus(state: GameState, target: PlayerState, effect: string, attackStatusCard = false): boolean {
  const combat = state.pendingAttack;
  const protection = combat?.defenderId === target.id ? combat?.shinobiProtection : undefined;
  const ongoing = target.shinobiTurnProtection;
  if ((!ongoing && !protection) || target.hp <= 0) return false;
  state.log.unshift(`Not a Shinobi You Looking For prevented ${effect} from affecting ${target.name}.`);
  if (attackStatusCard && protection) protection.prevented = true;
  else if (attackStatusCard && ongoing) rewardShinobiCleanse(state, target, ongoing);
  return true;
}
function rewardShinobiCleanse(state: GameState, player: PlayerState, protection: { rewarded?: boolean }): void {
  if (protection.rewarded || player.hp <= 0) return;
  protection.rewarded = true;
  const healed = healPlayer(state, player, 1);
  if (healed > 0) state.log.unshift(`Not a Shinobi You Looking For restored 1 Hit Point to ${player.name}.`);
}
function redirectCombatStatusEffect(state: GameState, target: PlayerState, statusName: string, sourceId: PlayerId): boolean {
  const pending = state.pendingAttack;
  const redirect = pending?.redirect;
  if (!redirect || redirect.statusRedirected || target.id !== pending!.defenderId || sourceId !== pending!.attackerId) return false;
  const object = nextRedirectObject(state, target);
  if (!object) return false;
  redirect.statusRedirected = true;
  redirect.usedObjectIds.push(object.id);
  destroyObject(state, object.id, sourceId, `Redirected ${statusName}`);
  state.log.unshift(`Redirect prevented ${statusName} from affecting ${target.name}${object.kind === 'wall-pillar' ? `; ${object.name} absorbed it and remained` : ` and destroyed ${object.name}`}.`);
  return true;
}
export function addForcedStatusCard(state: GameState, target: PlayerState, cardId: CardTypeId, destination: StatusDestination, sourceId: PlayerId = state.activePlayerId, sourceKind: 'attack' | 'perk' | 'defense' | 'other' = 'other', revealedToOpponent = destination !== 'deck', bypassDevourProtection = false): boolean {
  const definition = cardDefinition({ instanceId: '', cardId });
  if (definition.kind !== 'status') return false;
  const negative = definition.negative === true;
  if (cardId === 'byrning') return false; // Legacy ID only; no new Byrning Cards.
  if (state.pendingAttack?.defenderTombId && state.pendingAttack.defenderId === target.id
    && state.pendingAttack.attackerId === sourceId && sourceKind === 'attack'
    && state.objects.some((object) => object.id === state.pendingAttack!.defenderTombId)) return false;
  if (negative && target.wrecknaInsideTombId && state.objects.some((object) => object.id === target.wrecknaInsideTombId && object.kind === 'tomb')) {
    state.log.unshift(`${target.name}'s Tomb prevented ${cardDefinition({ instanceId: '', cardId }).name} from being applied.`);
    return false;
  }
  if (sourceKind === 'perk' && sourceId !== target.id && target.spectreShadowCloakActive) {
    state.log.unshift(`${target.name}'s Shadow Cloak prevented ${cardDefinition({ instanceId: '', cardId }).name} from affecting them.`);
    return false;
  }
  if (!bypassDevourProtection && combatDefenderProtectedFromNegativeEffects(state, target)) {
    state.log.unshift(`${combatProtectionName(state)} prevented ${cardDefinition({ instanceId: '', cardId }).name} from affecting ${target.name}.`);
    return false;
  }
  const attackStatusCard = state.pendingAttack?.defenderId === target.id || sourceKind === 'attack' || state.phase === 'dance-through';
  if (negative && sourceId !== target.id && preventShinobiStatus(state, target, definition.name, attackStatusCard)) return false;
  if (redirectCombatStatusEffect(state, target, cardDefinition({ instanceId: '', cardId }).name, sourceId)) return false;
  if (forcedStatusCount(target, cardId) >= 5) {
    const dealt = dealDamage(state, target, 1, false, sourceId, sourceKind);
    state.log.unshift(`${target.name} already had 5 ${cardDefinition({ instanceId: '', cardId }).name} Cards; the excess forced copy became ${dealt} Damage instead.`);
    return false;
  }
  const alreadyHadExhaustInHand = target.hand.some((card) => card.cardId === 'exhaust');
  const forecast = combatCardForecasts.get(state);
  if (forecast && negative && sourceId !== target.id) forecast.statuses[target.id] = (forecast.statuses[target.id] ?? 0) + 1;
  const instance = { instanceId: `${target.id}-${cardId}-${++instanceSequence}`, cardId, revealedToOpponent, sourcePlayerId: sourceId };
  if (destination === 'hand') takeCardIntoHand(target, instance);
  else target[destination].push(instance);
  if (destination === 'hand' && cardId === 'burning' && sourceId !== target.id && state.players[sourceId]?.character === 'fyrebanks') {
    showBurningTransition(state, target.id, target.position, sourceId, 'burning-ignite');
  }
  if (destination === 'hand' && cardId === 'pinned') showStatEffect(state, target, -1, 'MOV');
  if (destination === 'hand' && cardId === 'exhaust' && !alreadyHadExhaustInHand) {
    showStatEffect(state, target, -1, 'ATT');
    showStatEffect(state, target, -1, 'DEF');
  }
  if (destination === 'hand' && cardId === 'blessing-swiftness') showStatEffect(state, target, 1, 'MOV');
  if (destination === 'hand' && (cardId === 'banner' || cardId === 'banner-draw')) showStatEffect(state, target, 1, 'MOV');
  if (cardId === 'panic') target.panicAnimationSourceIds = [...new Set([...(target.panicAnimationSourceIds ?? []), sourceId])];
  return true;
}

function absorbBlessingShieldDamage(state: GameState, target: PlayerState, amount: number, sourceId: PlayerId, combatDamage = false): number {
  const pending = state.pendingAttack;
  const shieldPlayers = pending?.blessingShieldPlayerIds ?? (pending?.blessingShieldPlayerId ? [pending.blessingShieldPlayerId] : []);
  if (amount <= 0 || !pending?.blessingShieldApplied || !shieldPlayers.includes(target.id)) return amount;
  pending.blessingShieldPlayerIds = shieldPlayers.filter((id) => id !== target.id);
  pending.blessingShieldApplied = pending.blessingShieldPlayerIds.length > 0;
  // Ordinary combat prevention is recorded with the final combat total below.
  if (!combatDamage) recordCombatDamageBlocked(state, target, 1);
  state.log.unshift(`Blessing: Shield absorbed 1 ${combatDamage ? 'combat' : 'Attack / Defend Card effect'} Damage for ${target.name}.`);
  return amount - 1;
}

function dealCombatCardEffectDamage(state: GameState, target: PlayerState, amount: number, sourceId: PlayerId, sourceKind: 'attack' | 'defense', collision = false, bypassTombProtection = false, combatDamage = false): number {
  const pending = state.pendingAttack;
  let adjusted = amount;
  if (adjusted > 0 && breezyPreventsDamage(state, target)) {
    recordCombatDamageBlocked(state, target, adjusted);
    state.log.unshift(`Breezy negated ${adjusted} Card effect Damage to ${target.name} during this combat.`);
    return 0;
  }
  if (adjusted > 0 && pending && (pending as PendingAttackWithCalmness).calmnessNegatesDamage
    && target.id === pending.defenderId && sourceId === pending.attackerId && sourceKind === 'attack') {
    recordCombatDamageBlocked(state, target, adjusted);
    state.log.unshift(`Calmness negated ${adjusted} Attack Card effect Damage to ${target.name}.`);
    return 0;
  }
  if (adjusted > 0 && combatDefenderProtectedFromNegativeEffects(state, target)) {
    recordCombatDamageBlocked(state, target, adjusted);
    state.log.unshift(`${combatProtectionName(state)} prevented ${adjusted} Damage from the enemy ${sourceKind === 'attack' ? 'Attack' : 'Defend'} Card effect.`);
    adjusted = 0;
  }
  if (adjusted > 0 && pending?.mythrilHelmetApplied && (target.id === pending.attackerId || target.id === pending.defenderId)) {
    recordCombatDamageBlocked(state, target, adjusted);
    state.log.unshift(`Mythril Helmet negated ${adjusted} ${sourceKind === 'attack' ? 'Attack' : 'Defend'} Card effect Damage to ${target.name}.`);
    adjusted = 0;
  }
  if (adjusted > 0 && pending?.blessingFaithApplied && (target.id === pending.attackerId || target.id === pending.defenderId)) {
    recordCombatDamageBlocked(state, target, adjusted);
    state.log.unshift(`Blessing: Faith negated ${adjusted} Damage to ${target.name}.`);
    adjusted = 0;
  }
  if (adjusted > 0 && pending?.resurrectionNegatesDamage && target.id === pending.defenderId) {
    recordCombatDamageBlocked(state, target, adjusted);
    state.log.unshift(`Resurrection negated ${adjusted} Damage from the enemy ${sourceKind === 'attack' ? 'Attack' : 'Defend'} Card effect.`);
    adjusted = 0;
  }
  if (adjusted > 0 && pending?.immortalityNegatesDamage && target.id === pending.defenderId) {
    recordCombatDamageBlocked(state, target, adjusted);
    state.log.unshift(`Immortality prevented ${adjusted} Damage from the enemy ${sourceKind === 'attack' ? 'Attack' : 'Defend'} Card effect.`);
    adjusted = 0;
  }
  adjusted = absorbBlessingShieldDamage(state, target, adjusted, sourceId);
  if (adjusted > 0 && pending?.redirect && !pending.redirect.effectDamageRedirected && target.id === pending.defenderId && sourceId === pending.attackerId && sourceKind === 'attack') {
    const object = nextRedirectObject(state, target);
    if (object) {
      adjusted -= 1;
      pending.redirect.effectDamageRedirected = true;
      damageRedirectObject(state, object, sourceId, 'effect Damage');
      recordCombatDamageBlocked(state, target, 1);
    }
  }
  if (combatDamage && !pending?.defenderTombId) {
    const remaining = absorbManaShieldDamage(state, target, adjusted);
    recordCombatDamageBlocked(state, target, adjusted - remaining);
    adjusted = remaining;
  }
  return dealDamage(state, target, adjusted, collision, sourceId, sourceKind, true, bypassTombProtection);
}

function blessingShieldBlocksCombatStatus(state: GameState, target: PlayerState, statusId: CardTypeId): boolean {
  const pending = state.pendingAttack;
  if (!pending?.blessingShieldStatusPlayerIds?.includes(target.id)) return false;
  pending.blessingShieldStatusPlayerIds = pending.blessingShieldStatusPlayerIds.filter((id) => id !== target.id);
  state.log.unshift(`Blessing: Shield blocked ${cardDefinition({ instanceId: '', cardId: statusId }).name} from being applied to ${target.name} during combat.`);
  return true;
}

function spiritFormBlocksCard(player: PlayerState, card: Card): boolean {
  return player.character === 'john-christ' && player.spiritForm && /bless/i.test(card.name);
}

type SpiritAttackState = GameState & { spiritAttackExitPlayerId?: PlayerId };

function deferSpiritAttackExit(state: GameState, player: PlayerState) {
  if (player.character !== 'john-christ' || !player.spiritForm) return;
  (state as SpiritAttackState).spiritAttackExitPlayerId = player.id;
  if (state.pendingAttack?.attackerId === player.id) state.pendingAttack.attackerWasInSpiritForm = true;
}

function finishSpiritAttack(state: GameState) {
  const extended = state as SpiritAttackState;
  const playerId = extended.spiritAttackExitPlayerId;
  // The marker survives result acknowledgement and all intrinsic post-combat
  // choices, including choices owned by the defender. A normal-form attack
  // that enters Spirit Form from incoming damage never receives this marker.
  if (!playerId || state.combatReveal || (state.phase !== 'active' && state.phase !== 'finished')) return;
  delete extended.spiritAttackExitPlayerId;
  exitSpiritForm(state, state.players[playerId], 'after all Attack combat effects resolved');
}

function exitSpiritForm(state: GameState, player: PlayerState, reason: string) {
  if (player.character !== 'john-christ' || !player.spiritForm) return;
  if (player.spiritMovementDepleted && player.johnCumulativeMovementRemaining > 0) player.johnCumulativeMovementRemaining -= 1;
  player.spiritForm = false;
  player.attackRange = 3;
  player.spiritEnemyUnderfoot = null;
  player.spiritObjectUnderfoot = null;
  player.spiritMovementDepleted = false;
  player.movementRemaining = player.freeMoveUsed ? player.johnCumulativeMovementRemaining : 0;
  state.log.unshift(`${player.name} left Spirit Form ${reason}.`);
}

function enterSpiritForm(state: GameState, player: PlayerState, reason: string) {
  if (player.character !== 'john-christ') return;
  const wasActive = player.spiritForm;
  if (!wasActive && player.freeMoveUsed) player.johnCumulativeMovementRemaining = Math.max(0, player.movementRemaining);
  player.spiritForm = true;
  player.attackRange = 1;
  if (!wasActive) {
    player.movementRemaining = player.spiritMovementSpentThisTurn && player.johnCumulativeMovementRemaining <= 0 ? 0 : 1;
    player.spiritMovementDepleted = false;
    player.deck = player.deck.filter((card) => card.cardId !== 'judgement');
    player.discard = player.discard.filter((card) => card.cardId !== 'judgement');
    if (!player.hand.some((card) => card.cardId === 'judgement')) {
      player.hand.push({ instanceId: `${player.id}-judgement-${++instanceSequence}`, cardId: 'judgement' });
      state.log.unshift(`${player.name} entered Spirit Form and added Judgement to their Hand.`);
    }
  }
  state.log.unshift(`${player.name} ${wasActive ? 'remained in' : 'entered'} Spirit Form ${reason}.`);
}

export function queueBlessingCard(player: PlayerState, cardId: CardTypeId) {
  const card = cardDefinition({ instanceId: '', cardId });
  if (player.character !== 'john-christ' || !/\bBlessing\b/i.test(card.name)) return false;
  player.queuedBlessingCardIds.push(cardId);
  return true;
}

function addBlessingCardToJohn(state: GameState, player: PlayerState, cardId: CardTypeId, source: BlessingAnimationSource, playAttackFirst = source === 'attack') {
  const card = cardDefinition({ instanceId: '', cardId });
  if (player.character !== 'john-christ' || !/\bBlessing\b/i.test(card.name)) return false;
  const cardInstanceId = `${player.id}-blessing-${++instanceSequence}`;
  const revealStoicShell = !player.traitBlocked && !player.stoicShell;
  const replaced = player.hand.filter((held) => held.cardId === cardId).length;
  takeCardIntoHand(player, { instanceId: cardInstanceId, cardId, revealedToOpponent: true });
  if (replaced) state.log.unshift(`${player.name} Removed ${replaced} held ${card.name} Card${replaced === 1 ? '' : 's'} before receiving a fresh copy.`);
  if (!player.traitBlocked) player.stoicShell = true;
  state.blessingAnimations ??= [];
  state.blessingAnimations.push({ id: `${state.turn}-blessing-animation-${player.id}-${++instanceSequence}`, playerId: player.id, cardId, cardInstanceId, source, playAttackFirst, revealStoicShell });
  state.log.unshift(player.traitBlocked ? `${player.name} received ${card.name}, but Curse blocked Possessed from granting Stoic Shell.` : `${player.name} received ${card.name} and gained Stoic Shell.`);
  return true;
}

export function hasCancelablePerkUse(state: GameState, playerId: PlayerId): boolean {
  const extended = state as GameState & WrecknaChoiceState & SpectreTargetingState & {
    fireball?: { casterId: PlayerId; undo: PerkTargetingUndo | null } | null;
    portal?: { casterId: PlayerId; undo: PerkTargetingUndo | null } | null;
    spiritGuardian?: { casterId: PlayerId; undo: PerkTargetingUndo | null } | null;
  };
  const pending = state.charge ?? state.forceThrow ?? state.forcePull ?? state.arkaneArow ?? state.armDaWiz ?? state.preparation
    ?? state.arcaneMissle ?? state.chainLightning ?? state.magicHand ?? state.shizzle ?? state.mindTricks
    ?? extended.fireball ?? extended.portal ?? extended.spiritGuardian ?? extended.testPhylactery
    ?? extended.spectreReplicaPlacement ?? extended.spectrePerkOrigin ?? extended.spectreShadow
    ?? extended.lichdom ?? extended.dakkoth ?? extended.sap ?? extended.necronomicon ?? extended.decay;
  if (!pending || pending.casterId !== playerId || !pending.undo) return false;
  if (state.phase === 'choosing-mind-tricks-discard') return state.mindTricks?.discarded === 0;
  if (state.lensPerk?.casterId === playerId) return true;
  if (state.phase === 'shizzle-move') return state.shizzle?.started === false;
  return state.phase === 'choosing-charge-target'
    || state.phase === 'choosing-force-throw-target'
    || state.phase === 'choosing-force-throw-direction'
    || state.phase === 'choosing-force-pull-target'
    || state.phase === 'choosing-arkane-arow-target'
    || state.phase === 'choosing-arm-da-wiz-choice'
    || state.phase === 'choosing-arm-da-wiz-create-payment'
    || state.phase === 'choosing-arm-da-wiz-target'
    || state.phase === 'choosing-kyk-target'
    || state.phase === 'choosing-kyk-direction'
    || state.phase === 'choosing-preparation-teleport'
    || state.phase === 'choosing-arcane-missle-target'
    || state.phase === 'choosing-chain-lightning-target'
    || state.phase === 'choosing-magic-hand-target'
    || state.phase === 'choosing-magic-hand-direction'
    || state.phase === 'choosing-shizzle-destination'
    || state.phase === 'choosing-fireball-target'
    || state.phase === 'choosing-portal-target'
    || state.phase === 'choosing-spirit-guardian-square'
    || state.phase === 'choosing-spectre-perk-origin'
    || state.phase === 'choosing-test-phylactery-target'
    || state.phase === 'choosing-lichdom-target'
    || (state.phase as string) === 'choosing-dakkoth-tomb-square'
    || (state.phase as string) === 'choosing-sap-target'
    || (state.phase as string) === 'choosing-necronomicon-tomb'
    || (state.phase as string) === 'choosing-decay-target';
}

export function perkUseEventForTransition(before: GameState, command: GameCommand, after: GameState): PerkUseEvent | null {
  if (command.type === 'undo-last-action') return null;
  const started = perkUseEventForCommand(before, command);
  if (started) {
    if (hasCancelablePerkUse(after, started.playerId)) {
      after.pendingPerkUseEvent = started;
      return null;
    }
    after.pendingPerkUseEvent = null;
    return started;
  }
  const pending = before.pendingPerkUseEvent;
  if (!pending) return null;
  if (command.type === 'cancel-targeting') {
    after.pendingPerkUseEvent = null;
    return null;
  }
  if (hasCancelablePerkUse(after, pending.playerId)) {
    after.pendingPerkUseEvent = pending;
    return null;
  }
  after.pendingPerkUseEvent = null;
  // Sap and Curse point at their victim, so the caster can turn and aim.
  const chosen = command.type === 'sap-target' || command.type === 'decay-target'
    ? command.targetKind === 'replica' ? undefined : command.targetId
    : (before as WrecknaChoiceState).sap?.targetId ?? (before as WrecknaChoiceState).decay?.targetId;
  if (chosen && after.players[chosen as PlayerId]) return { ...pending, targetId: chosen as PlayerId };
  return pending;
}

export function isCardRevealedToOpponents(player: PlayerState, instance: CardInstance, viewerId?: PlayerId): boolean {
  return Boolean(instance.revealedToOpponent)
    || Boolean(viewerId && instance.revealedToPlayerIds?.includes(viewerId))
    || (player.character === 'john-christ' && /\bBlessing\b/i.test(cardDefinition(instance).name));
}

function soulStrikeForcedCards(player: PlayerState, kind: 'attack' | 'defend'): CardInstance[] {
  return player.hand.filter((card) => card.soulStrikeForcedUse === kind);
}

function resolveSoulStrikeAfterDefenseChosen(state: GameState, pending: PendingAttack, command: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>) {
  if (pending.defenderTombId) return;
  if (pending.cardId !== 'soul-strike' || pending.soulStrikeResolved) return;
  pending.soulStrikeResolved = true;
  const attacker = state.players[pending.attackerId];
  const defender = state.players[pending.defenderId];
  if (combatDefenderProtectedFromNegativeEffects(state, defender)) {
    pending.soulStrikeResult = { outcome: 'prevented' };
    state.log.unshift(`${combatProtectionName(state)} prevented Soul Strike's additional effect.`);
    return;
  }
  const selectedDefenseId = command.type === 'defend' ? command.cardInstanceId : null;
  const remainingHand = defender.hand.filter((card) => card.instanceId !== selectedDefenseId);
  if (remainingHand.length === 0) {
    const dealt = dealDamage(state, defender, 2, false, attacker.id, 'attack');
    pending.soulStrikeResult = { outcome: 'damage', damage: dealt };
    state.log.unshift(`Soul Strike dealt ${dealt} additional Damage because ${defender.name} had no Cards left in Hand after choosing whether to Block.`);
    return;
  }
  const candidates = remainingHand.filter((card) => {
    const kind = cardDefinition(card).kind;
    return kind === 'perk' || kind === 'attack' || kind === 'defend';
  });
  if (candidates.length === 0) {
    pending.soulStrikeResult = { outcome: 'no-eligible' };
    state.log.unshift(`Soul Strike found no Perk, Attack, or Block Card in ${defender.name}'s remaining Hand.`);
    return;
  }
  const revealed = candidates[Math.floor(rulesRandom() * candidates.length)];
  // A new Soul Strike result replaces the previous forced use, even when it reveals a Perk.
  for (const card of defender.hand) delete card.soulStrikeForcedUse;
  revealed.revealedToPlayerIds = [...new Set([...(revealed.revealedToPlayerIds ?? []), attacker.id])];
  const kind = cardDefinition(revealed).kind;
  if (kind === 'perk') {
    const name = cardDefinition(revealed).name;
    pending.soulStrikeResult = { cardId: revealed.cardId, outcome: 'discarded-perk' };
    discardFromHand(defender, revealed.instanceId);
    state.log.unshift(`Soul Strike privately revealed ${name} to Spectre and forced ${defender.name} to discard it.`);
    return;
  }
  if (kind !== 'attack' && kind !== 'defend') return;
  revealed.soulStrikeForcedUse = kind;
  pending.soulStrikeResult = { cardId: revealed.cardId, outcome: kind === 'attack' ? 'forced-attack' : 'forced-defend' };
  state.log.unshift(`Soul Strike privately revealed and marked 1 ${kind === 'attack' ? 'Attack' : 'Block'} Card in ${defender.name}'s Hand; that Card must be used first.`);
}

function resolveSpectreAttack(state: GameState, command: Extract<GameCommand, { type: 'spectre-attack' }>, selectedLenses?: BoardObject[]): CommandResult {
  const attacker = state.players[command.playerId];
  if (state.phase !== 'active' || state.activePlayerId !== command.playerId) return fail(state, 'Spectre can only Attack during her active turn.');
  if (!attacker) return fail(state, 'That attacker does not exist.');
  if (attacker.wrecknaInsideTombId && state.objects.some((object) => object.id === attacker.wrecknaInsideTombId && object.kind === 'tomb')) return fail(state, 'Wreckna cannot use Attack Cards while inside a Tomb.');
  if (attacker.hand.some((card) => card.cardId === 'panic')) return fail(state, 'Panic prevents the use of Attack Cards until Free Move Removes it.');
  if (!hasAttackAction(attacker)) return fail(state, 'No Attack actions remain.');
  const instance = attacker.hand.find((card) => card.instanceId === command.cardInstanceId);
  if (!instance || cardDefinition(instance).kind !== 'attack') return fail(state, 'That Attack card is not in the shared Hand.');
  const forcedAttacks = soulStrikeForcedCards(attacker, 'attack');
  if (forcedAttacks.length > 0 && !forcedAttacks.some((card) => card.instanceId === instance.instanceId)) return fail(state, 'Soul Strike requires a marked Attack Card to be used first.');
  const replicas = spectreReplicas(state, attacker.id);
  if (command.origin === 'replica' && attacker.traitBlocked) return fail(state, 'Curse prevents Spectre from attacking through a replica.');
  if (command.origin === 'replica' && (attacker.character !== 'spectre' || replicas.length === 0)) return fail(state, 'Only Spectre can Attack from her replica.');
  const objectTarget = command.targetKind === 'object' ? state.objects.find((object) => object.id === command.targetId) : undefined;
  const targetReplica = command.targetKind === 'replica' ? state.objects.find((object) => object.id === command.targetId && object.kind === 'spectre-replica') : undefined;
  const defender = command.targetKind === 'replica' ? (targetReplica?.ownerId ? state.players[targetReplica.ownerId] : undefined) : command.targetKind === 'player' ? state.players[command.targetId as PlayerId] : undefined;
  const target = objectTarget?.position ?? targetReplica?.position ?? defender?.position;
  const spectreCanReachTarget = attacker.character === 'spectre' && Boolean(target)
    && (instance.cardId !== 'dragon-claws' || attackCardTargetInRange(state, attacker, instance.cardId, target!))
    && distance(attacker.position, target!) <= effectiveAttackRange(state, attacker)
    && hasLineOfSight(state, attacker.position, target!)
    && canAttackTargetSquare(state, attacker.position, target!);
  const reachableReplica = target ? replicas.find((candidate) => distance(candidate.position, target) <= 1 && hasLineOfSight(state, candidate.position, target) && canAttackTargetSquare(state, candidate.position, target)) : undefined;
  const effectiveOrigin: 'spectre' | 'replica' = command.origin === 'replica' && !spectreCanReachTarget ? 'replica' : 'spectre';
  if (effectiveOrigin === 'replica' && !reachableReplica) return fail(state, 'The target is outside every replica’s Attack Range.');
  const lenses = selectedLenses ?? (targetReplica && defender && defender.id !== attacker.id ? attackLensesForTarget(state, attacker, instance.cardId, targetReplica.position) : []);
  const lens = lenses.at(-1), firstLens = lenses[0];
  const lensAttack: LensAttackRoute | undefined = lens && target ? {
    lensId: lens.id, position: { ...lens.position }, target: { ...target }, origin: { ...attacker.position },
    entry: lenses.length > 1 ? { lensId: firstLens.id, position: { ...firstLens.position } } : undefined,
    fyrePoints: lensAttackFyrePoints(state, attacker, firstLens.position, target, lens.position),
  } : undefined;
  const origin = lensAttack?.position ?? (effectiveOrigin === 'replica' ? reachableReplica!.position : attacker.position);
  const originRange = lensAttack ? 2 : effectiveOrigin === 'replica' ? 1 : effectiveAttackRange(state, attacker);
  if (command.targetKind === 'object') return resolveObjectAttack(state, attacker, instance, command.targetId, origin, originRange, undefined, lensAttack);
  if (!defender || defender.id === attacker.id || defender.hp <= 0) return fail(state, 'That enemy body is not a valid target.');
  const combatTarget = targetReplica?.position ?? defender.position;
  if (distance(origin, combatTarget) > originRange) return fail(state, 'The target is outside this body’s Attack Range.');
  if (!lensAttack && instance.cardId === 'dragon-claws' && !attackCardTargetInRange(state, attacker, instance.cardId, combatTarget, origin)) return fail(state, 'Dragon Claws can only Attack in melee Range.');
  if (!hasLineOfSight(state, origin, combatTarget)) return fail(state, 'A Wall Object blocks line of sight to that target.');
  if (!canAttackTargetSquare(state, origin, combatTarget)) return fail(state, 'Terrain protection prevents an Attack from this Square.');

  const card = cardDefinition(instance);
  const attackingFromBox = effectiveOrigin === 'spectre' ? Boolean(attacker.spectreOnBoxId) : Boolean(reachableReplica?.spectreOnBoxId);
  const boxElevationAdvantage = attackingFromBox
    && (state.elevations[cellLabel(origin)] ?? 0) + 1 > (state.elevations[cellLabel(combatTarget)] ?? 0);
  const baseHighGroundBonus = lensAttack ? highGroundAttackValueBonus(state, attacker, combatTarget) : Number(boxElevationAdvantage || (isHighGround(state, origin) || attackingFromBox) && isLowGroundOrProtected(state, combatTarget));
  const highGroundBonus = baseHighGroundBonus * (card.id === 'lightbringer' ? 2 : 1);
  const exhaustPenalty = Number(attacker.hand.some((entry) => entry.cardId === 'exhaust'));
  const guardianPenalty = spiritGuardianEnemyPenalty(state, lensAttack ? attacker : { ...attacker, position: origin });
  const { championBonus, lightsaberBonus, rageBonus, magicianAttackBonus: magicianBonus, spiritAttackBonus: spiritBonus,
    manaBlastConsumeBonus: manaBlastBonus, spectreAttackBonus: temporaryBonus, spectreAccumulateBonus: accumulateBonus } = attackStatusValueBonuses(state, attacker, card.id);
  const shadowTransitObjectIds = new Set(isSpectreShadowTrailCell(state, attacker, attacker.position)
    ? state.objects.filter((object) => object.kind !== 'wooden-box' && object.position.x === attacker.position.x && object.position.y === attacker.position.y).map((object) => object.id)
    : []);
  const solitudeEligible = card.id === 'solitude' && !Object.values(state.players).some((player) => player.id !== attacker.id && player.hp > 0 && player.id !== defender.id && distance(player.position, combatTarget) === 1)
    && !state.objects.some((object) => object.id !== targetReplica?.id && !(object.kind === 'spectre-replica' && object.ownerId === attacker.id) && !shadowTransitObjectIds.has(object.id) && distance(object.position, combatTarget) === 1);
  const boneChillMeleeBonus = card.id === 'bone-chill' && distance(origin, combatTarget) === 1 ? 1 : 0;
  const qombuchaHasNegativeStatuses = card.id === 'qombucha' && [...defender.hand, ...defender.deck, ...defender.discard].some(isNegativeStatusCard);
  const qombuchaBonus = card.id === 'qombucha' && !qombuchaHasNegativeStatuses ? 1 : 0;
  const tsuruModifiers = tsuruAttackModifiers(state, attacker, card.id, origin, combatTarget);
  const lensBanner = lensAttack && card.id !== 'mockingjay' && !(state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack ? attacker.hand.find((entry) => entry.cardId === 'banner') : undefined;
  const attackModifiers: CombatModifier[] = [
    championBonus && { value: championBonus, source: FINAL_CHAMPION_STATUS },
    solitudeEligible && { value: 2, source: 'Solitude · isolated target' },
    qombuchaBonus && { value: 1, source: 'Qombucha · target has no negative Status Cards' },
    ...tsuruModifiers,
    highGroundBonus && { value: highGroundBonus, source: card.id === 'lightbringer' ? 'Lightbringer · High Ground ×2' : 'High Ground advantage' },
    temporaryBonus && { value: temporaryBonus, source: 'Spectre temporary ATT' },
    accumulateBonus && { value: accumulateBonus, source: 'Accumulate' },
    lightsaberBonus && { value: lightsaberBonus, source: 'Lightsaber status' },
    rageBonus && { value: rageBonus, source: `${rageBonus} Rage`, kind: 'rage' },
    magicianBonus && { value: magicianBonus, source: 'Arcane Bolt bonus' },
    spiritBonus && { value: spiritBonus, source: 'Spirit Form' },
    manaBlastBonus && { value: manaBlastBonus, source: 'Mana Blast Consume' },
    boneChillMeleeBonus && { value: boneChillMeleeBonus, source: 'Bone Chill · melee' },
    exhaustPenalty && { value: -1, source: 'one or more Exhaust Cards in Hand' },
    guardianPenalty && { value: -guardianPenalty, source: 'adjacent enemy Spirit Guardian' },
    lensBanner && { value: 1, source: 'The Banner' },
  ].filter((modifier): modifier is CombatModifier => Boolean(modifier));
  if (card.id === 'mana-barrage' && attacker.manaMode === 'consume') {
    attackModifiers.push({ value: 2, source: 'Mana Barrage Consume', kind: 'extra-damage', timing: 'after combat' });
  }
  discardFromHand(attacker, instance.instanceId, 'used');
  if (lensBanner) { removeCard(attacker, lensBanner.instanceId); state.log.unshift(`${attacker.name} applied The Banner for +1 ATT and Removed it.`); }
  spendAttackAction(attacker);
  if (card.id === 'deja-vu') {
    resolveDejaVuAtDeclaration(state, attacker, instance.instanceId, replicas.length > 0);
  }
  state.movementUndo = null;
  const declaredAttackValue = (solitudeEligible ? 5 : card.value) + championBonus + qombuchaBonus + highGroundBonus + temporaryBonus + accumulateBonus + lightsaberBonus + rageBonus + magicianBonus + spiritBonus + manaBlastBonus + boneChillMeleeBonus + Number(Boolean(lensBanner)) + modifierTotal(tsuruModifiers) - exhaustPenalty - guardianPenalty;
  state.pendingAttack = {
    attackerId: attacker.id,
    defenderId: defender.id,
    cardId: card.id,
    cardInstanceId: instance.instanceId,
    attackValue: card.id === 'arch-beam' || card.id === 'immolate-improved' ? declaredAttackValue : Math.max(0, declaredAttackValue),
    attackModifiers,
    returnToHandAfterCombat: false,
    attackerPosition: { ...(lensAttack ? attacker.position : origin) },
    defenderPosition: { ...combatTarget },
    attackerBody: effectiveOrigin === 'replica' ? 'replica' : 'character',
    defenderBody: targetReplica ? 'replica' : 'character',
    attackerReplicaId: effectiveOrigin === 'replica' ? reachableReplica?.id : undefined,
    defenderReplicaId: targetReplica?.id,
    defenderTombId: !targetReplica ? occupiedWrecknaTomb(state, defender)?.id : undefined,
    shieldEquippedAtStart: attacker.shieldEquipped,
    rageSpent: rageBonus,
    generatesMana: attacker.character === 'magician' && attacker.manaMode === 'generate',
    attackerWasInSpiritForm: Boolean(spiritBonus),
    fyrePoints: lensAttack?.fyrePoints ?? (attacker.character === 'fyrebanks' ? focusLensFyrePoints(state, attacker, combatTarget, origin) : undefined),
    lensAttack,
    lensBurning: lensAttack && attacker.lensBurningReady ? true : undefined,
    pyrodashOrigin: instance.cardId === 'pyrodash' ? { ...(lensAttack?.origin ?? origin) } : undefined,
  };
  updateImmolateAttackValue(state);
  if (lensAttack) faceAttackLenses(state, lensAttack);
  if (lensAttack && attacker.lensBurningReady) delete attacker.lensBurningReady;
  deferSpiritAttackExit(state, attacker);
  prepareOracleDefense(state, state.pendingAttack);
  beginDefenseChoice(state, defender);
  state.log.unshift(`${attacker.name} used ${card.name} from ${lensAttack ? 'the Lens' : effectiveOrigin === 'replica' ? 'the replica' : 'their character'} against ${targetReplica ? `${defender.name}'s replica` : defender.name}${lensAttack ? `, gaining ${lensAttack.fyrePoints} FP` : ''}.`);
  return ok(state);
}

type SlideForce = { sourceId: PlayerId; sourceKind: 'attack' | 'defense' | 'perk' | 'other' };
type ResolvedSlide = { path: Cell[]; collided: boolean };

function appendSlidePath(path: Cell[], sections: SlideSection[], slide: ResolvedSlide): void {
  const entryIndex = path.length; // Index into [origin, ...path].
  path.push(...slide.path);
  sections.push({ entryIndex, exitIndex: path.length, collided: slide.collided });
}

function recordSlideSections(state: GameState, movement: NonNullable<PlayerState['visualMovement']>, sections: SlideSection[]) {
  movement.slideSections = sections;
  if (sections.length) movement.animationId ??= `${state.turn}-slide-${++instanceSequence}`;
  return movement;
}

function applySlideSquare(state: GameState, player: PlayerState, enteredFrom: Cell, traversal?: 'voluntary' | SlideForce, movement: PlayerState['visualMovement'] | null = player.visualMovement): ResolvedSlide | null {
  if (player.hp <= 0 || state.phase === 'finished') return null;
  if (movement) movement.slideSections ??= [];
  if (traversal === 'voluntary' && ignoresSlideEffects(state, player, player.position)) {
    if (player.visualMovement) player.visualMovement.slideEffectsIgnored = true;
    return null;
  }
  const arena = arenaForState(state);
  if (!isHighGroundSlideEntry(state, enteredFrom, player.position)) return null;
  const dx = player.position.x - enteredFrom.x;
  const dy = player.position.y - enteredFrom.y;
  const force = typeof traversal === 'object' ? traversal : undefined;
  const path: Cell[] = [];
  const entryPath = movement?.path.slice();
  let collided = false;
  let lastPush: ObjectPushAnimation | undefined;
  const handleImpact = (): void => {
    collided = true;
    if (!force) return;
    const { sourceId, sourceKind } = force;
    const dealt = sourceKind === 'attack' || sourceKind === 'defense'
      ? dealCombatCardEffectDamage(state, player, 1, sourceId, sourceKind, true)
      : dealDamage(state, player, 1, true, sourceId, sourceKind);
    if (dealt > 0) state.log.unshift(`${player.name} received ${dealt} collision Damage from the forced Slide.`);
  };
  while (true) {
    const fromLabel = cellLabel(player.position);
    const forced = { x: player.position.x + dx, y: player.position.y + dy };
    if (forced.x < 1 || forced.x > boardWidth(state) || forced.y < 0 || forced.y >= boardHeight(state)) {
      handleImpact();
      state.log.unshift(`${player.name}'s Slide stopped at the board edge after ${fromLabel}.`);
      break;
    }

    if (isForbiddenHighGroundStep(state, player.position, forced)) {
      handleImpact();
      state.log.unshift(`${player.name}'s Slide stopped at the High Ground edge after ${fromLabel}.`);
      break;
    }
    const blockingObject = state.objects.find((object) => object.position.x === forced.x && object.position.y === forced.y);
    if (blockingObject) {
      handleImpact();
      if (player.hp <= 0 || (state.phase as GamePhase) === 'finished') break;
      const objectBroke = collideWithBreakableObject(state, blockingObject, force?.sourceId ?? player.id,
        lastPush?.objectId === blockingObject.id ? lastPush.id : undefined);
      if (isWallObject(blockingObject) || blockingObject.kind === 'pipe-button') {
        state.log.unshift(`${player.name}'s Slide stopped at ${blockingObject.name}.`);
        break;
      }
      const pushedTo = { x: forced.x + dx, y: forced.y + dy };
      const pushBlocked = pushedTo.x < 1 || pushedTo.x > boardWidth(state) || pushedTo.y < 0 || pushedTo.y >= boardHeight(state)
        || state.objects.some((object) => object.id !== blockingObject.id && object.position.x === pushedTo.x && object.position.y === pushedTo.y)
        || Object.values(state.players).some((candidate) => candidate.hp > 0 && candidate.position.x === pushedTo.x && candidate.position.y === pushedTo.y);
      if (pushBlocked && !objectBroke) {
        if (hasCollisionDurability(blockingObject)) {
          state.log.unshift(`${player.name}'s Slide stopped at ${blockingObject.name}.`);
          break;
        }
        destroyObject(state, blockingObject.id, player.id, 'a Slide collision');
      } else if (!objectBroke) {
        const from = { ...blockingObject.position };
        moveBoardObject(state, blockingObject, pushedTo);
        lastPush = { id: `${state.turn}-slide-object-${++instanceSequence}`, objectId: blockingObject.id, from, to: { ...pushedTo }, dx, dy, collided: false, path: [{ ...pushedTo }] };
        state.objectPushAnimations.push(lastPush);
        state.log.unshift(`${player.name}'s Slide pushed ${blockingObject.name} from ${cellLabel(from)} to ${cellLabel(pushedTo)}.`);
      }
    }

    const blockingPlayer = Object.values(state.players).find((candidate) => candidate.id !== player.id && candidate.hp > 0 && candidate.position.x === forced.x && candidate.position.y === forced.y);
    if (blockingPlayer) {
      if (!blockingObject) handleImpact();
      if (player.hp <= 0 || (state.phase as GamePhase) === 'finished') break;
      const dealt = force ? 0 : dealDamage(state, blockingPlayer, 1, true, player.id, 'other');
      if (blockingPlayer.hp > 0) {
        const pushedTo = { x: forced.x + dx, y: forced.y + dy };
        const pushBlocked = pushedTo.x < 1 || pushedTo.x > boardWidth(state) || pushedTo.y < 0 || pushedTo.y >= boardHeight(state)
          || isForbiddenHighGroundAscent(state, forced, pushedTo)
          || state.objects.some((object) => object.position.x === pushedTo.x && object.position.y === pushedTo.y)
          || Object.values(state.players).some((candidate) => candidate.id !== blockingPlayer.id && candidate.hp > 0 && candidate.position.x === pushedTo.x && candidate.position.y === pushedTo.y);
        if (pushBlocked) {
          state.log.unshift(`${player.name}'s Slide stopped at ${blockingPlayer.name}, who could not be pushed.`);
          break;
        }
        const from = { ...blockingPlayer.position };
        moveCharacterTo(state, blockingPlayer, pushedTo);
        blockingPlayer.visualMovement = { from, path: [{ ...pushedTo }] };
        recordQuestMovement(state, blockingPlayer.id, 1, true, pushedTo);
        markCharacterMoved(blockingPlayer, 'enemy-ability');
        state.log.unshift(`${blockingPlayer.name} was pushed to ${cellLabel(pushedTo)} by ${player.name}'s Slide${dealt > 0 ? ` and received ${dealt} Damage` : ''}.`);
      }
    }

    moveCharacterTo(state, player, forced);
    path.push({ ...forced });
    state.log.unshift(`${player.name} slid automatically from ${fromLabel} to ${cellLabel(forced)} without spending MOV.`);
    if (player.hp <= 0 || (state.phase as GamePhase) === 'finished' || arena.id !== 'pipe' || !isShallowWater(state, forced) || blockingPlayer) break;
  }
  if (movement && entryPath?.length) {
    const sections = movement.slideSections ?? [];
    appendSlidePath(entryPath, sections, { path, collided });
    recordSlideSections(state, movement, sections);
    movement.path = entryPath;
    movement.slideEffectsIgnored = false;
  }
  if (path.length) enqueueCharacterCallout(state, player.id, 'Slide');
  return { path, collided };
}

function enqueueCharacterCallout(state: GameState, playerId: PlayerId, text: 'Slide' | 'Fall') {
  const position = state.players[playerId]?.position;
  if (!position) return;
  state.objectPushAnimations.push({
    id: `${state.turn}-callout-${text.toLowerCase()}-${playerId}-${++instanceSequence}`,
    objectId: '',
    from: { ...position },
    to: { ...position },
    dx: 0,
    dy: 0,
    collided: false,
    callout: { playerId, text },
  });
}

function captureMovementUndo(state: GameState, player: PlayerState) {
  if (state.movementUndo?.playerId === player.id) return;
  const snapshot = structuredClone(state);
  snapshot.movementUndo = null;
  state.movementUndo = { playerId: player.id, stateJson: JSON.stringify(snapshot), actionsRemaining: player.actionsRemaining, perkUsed: player.perkUsed, route: [{ ...player.position }] };
}

export function movementCancellationPath(state: GameState, playerId: PlayerId, target: Cell): Cell[] {
  const route = state.movementUndo?.route;
  const from = state.players[playerId].position;
  if (!route?.length || cellLabel(route[0]) !== cellLabel(target)
    || cellLabel(route[route.length - 1]) !== cellLabel(from)) return [{ ...target }];
  return route.slice(0, -1).reverse();
}

function cancelMovement(state: GameState, playerId: PlayerId): CommandResult {
  const undo = state.movementUndo;
  const player = state.players[playerId];
  if (!undo || undo.playerId !== playerId || playerId !== state.activePlayerId) return fail(state, 'There is no movement to cancel.');
  if (!['active', 'dashing'].includes(state.phase)) return fail(state, 'Movement cannot be cancelled during the current choice.');
  if (player.actionsRemaining !== undo.actionsRemaining || player.perkUsed !== undo.perkUsed) return fail(state, 'Movement cannot be cancelled after using an Action.');
  const restored = JSON.parse(undo.stateJson) as GameState;
  restored.movementUndo = null;
  restored.perkUndoRevision = state.perkUndoRevision;
  const restoredPlayer = restored.players[playerId];
  restoredPlayer.visualMovementCause = 'movement-cancelled';
  restoredPlayer.visualMovement = { from: { ...player.position }, path: movementCancellationPath(state, playerId, restoredPlayer.position), slideEffectsIgnored: true };
  restored.log.unshift(`${restored.players[playerId].name} cancelled their movement and returned to the position before movement began.`);
  return ok(restored);
}

// A checkpoint contains at most one Perk, plus the movement segments around it.
// Keeping the earlier movement in the Perk snapshot supports C -> Ctrl+Z -> C.
const perkUndoPhases = new Set<string>([
  'choosing-necronomicon-extra-tomb',
  'choosing-ray-of-fire-square',
  'choosing-fyrestarter-dash', 'choosing-dash-discard',
  'choosing-lens-square', 'choosing-lens-push',
  'active', 'dance-through', 'double-jump', 'shizzle-move', 'choosing-mana-mode',
  'choosing-force-throw-target', 'choosing-force-throw-direction', 'choosing-force-pull-target',
  'choosing-charge-target', 'choosing-arkane-arow-target', 'choosing-arm-da-wiz-choice', 'choosing-arm-da-wiz-create-payment', 'choosing-arm-da-wiz-target',
  'choosing-kyk-target', 'choosing-kyk-direction', 'choosing-preparation-teleport', 'choosing-preparation-discard',
  'choosing-arcane-missle-target', 'choosing-chain-lightning-target', 'choosing-magic-hand-target', 'choosing-magic-hand-direction',
  'choosing-shizzle-destination', 'choosing-fireball-target', 'choosing-portal-target', 'choosing-spirit-guardian-square',
  'choosing-spectre-perk-origin',
  'choosing-test-phylactery-target', 'choosing-lichdom-target', 'choosing-lichdom-copy', 'choosing-dakkoth-tomb-square',
  'choosing-dakkoth-tomb-sacrifice', 'choosing-dakkoth-phylactery-target', 'choosing-sap-target', 'choosing-necronomicon-tomb',
  'choosing-decay-target', 'choosing-shadow-barter-discard', 'shadow-barter-tomb-offer', 'choosing-shadow-barter-tomb-square',
  'choosing-sacrifice-tomb-square', 'choosing-immortality-phylactery', 'choosing-graveyard-tomb',
  'choosing-mind-tricks-discard', 'choosing-sweet-potato',
]);
const perkUndoContinuations = new Set<GameCommand['type']>([
  'necronomicon-extra-tomb-square',
  'ray-of-fire-square',
  'fyrestarter-dash', 'cancel-dash',
  'lens-square', 'lens-push',
  'move', 'end-dance', 'cancel-targeting', 'sweet-potato-choice', 'spirit-guardian-square', 'mana-choice', 'minimize-mana-choice',
  'spectre-replica-square', 'spectre-perk-origin-select', 'spectre-perk-origin-confirm', 'spectre-shadow-direction', 'spectre-status-choice',
  'charge-target', 'force-throw-target', 'force-throw-direction', 'force-pull-target', 'arkane-arow-target',
  'arm-da-wiz-choice', 'arm-da-wiz-create-payment', 'arm-da-wiz-target', 'kyk-target', 'kyk-direction',
  'preparation-teleport', 'discard-card', 'arcane-missle-target', 'chain-lightning-target', 'magic-hand-target', 'magic-hand-direction',
  'shizzle-destination', 'fireball-target', 'portal-teleport', 'immortality-phylactery-choice',
  'test-phylactery-target', 'lichdom-target', 'lichdom-decline-phylactery', 'lichdom-copy-choice',
  'dakkoth-tomb-square', 'sacrifice-tomb-square', 'dakkoth-tomb-sacrifice', 'dakkoth-phylactery-target',
  'sap-target', 'necronomicon-tomb-target', 'decay-target', 'shadow-barter-discard', 'shadow-barter-tomb-square',
  'mind-tricks-discard', 'mind-tricks-finish',
]);

export function canUndoMovement(state: GameState, playerId: PlayerId): boolean {
  const undo = state.movementUndo;
  const player = state.players[playerId];
  return Boolean(undo && player && undo.playerId === playerId && playerId === state.activePlayerId
    && ['active', 'dashing'].includes(state.phase)
    && player.actionsRemaining === undo.actionsRemaining && player.perkUsed === undo.perkUsed);
}

export function canUndoLastAction(state: GameState, playerId: PlayerId): boolean {
  return canUndoMovement(state, playerId) || Boolean(state.perkUndo?.playerId === playerId
    && state.activePlayerId === playerId && perkUndoPhases.has(state.phase) && !state.pendingAttack);
}

function undoLastAction(state: GameState, playerId: PlayerId): CommandResult {
  if (canUndoMovement(state, playerId)) return cancelMovement(state, playerId);
  if (!canUndoLastAction(state, playerId) || !state.perkUndo) return fail(state, 'There is no movement or Perk available to undo.');
  const restored = JSON.parse(state.perkUndo.stateJson) as GameState;
  restored.perkUndo = null;
  restored.perkUndoRevision = (state.perkUndoRevision ?? 0) + 1;
  // Historical movement instructions must not replay when the board is restored.
  for (const player of Object.values(restored.players)) delete player.visualMovement;
  restored.log.unshift(`${restored.players[playerId].name} cancelled their last Perk.`);
  return ok(restored);
}

function newlyRevealedInformation(before: GameState, after: GameState, actorId: PlayerId): boolean {
  return Object.values(after.players).some((player) => {
    const previous = before.players[player.id];
    if (!previous) return true;
    const cards = new Map([...previous.hand, ...previous.deck, ...previous.discard].map((card) => [card.instanceId, card]));
    return player.hand.some((card) => cards.has(card.instanceId) && (
      card.revealedToOpponent && !cards.get(card.instanceId)!.revealedToOpponent
      || (card.revealedToPlayerIds ?? []).some((id) => !cards.get(card.instanceId)!.revealedToPlayerIds?.includes(id))))
      || player.id !== actorId && player.discard.some((card) => previous.hand.some((old) => old.instanceId === card.instanceId && !isCardRevealedToOpponents(previous, old, actorId)))
      || (player.removedDeck ?? []).some((card) => previous.deck.some((old) => old.instanceId === card.instanceId))
      || JSON.stringify(player.knownTopCardIds) !== JSON.stringify(previous.knownTopCardIds)
      || player.knownTopCardId !== previous.knownTopCardId;
  });
}

function updateActionUndo(before: GameState, command: GameCommand, after: GameState, learnedRandomResult: boolean) {
  if (command.type === 'undo-last-action' || command.type === 'cancel-movement') return;
  const startsPerk = command.type === 'play-perk' || command.type === 'use-echo-perk';
  const continuesPerk = before.perkUndo?.playerId === command.playerId && perkUndoContinuations.has(command.type)
    && (command.type !== 'discard-card' || before.phase === 'choosing-preparation-discard' || before.players[command.playerId].fyrestarter?.stage === 'paying');
  const walking = command.type === 'move' && ['active', 'dashing'].includes(before.phase);
  const safe = before.activePlayerId === command.playerId && after.activePlayerId === command.playerId
    && !after.pendingAttack && (walking && after.phase === 'dashing' || perkUndoPhases.has(after.phase))
    && !learnedRandomResult && !newlyRevealedInformation(before, after, command.playerId);
  if (!safe || (!startsPerk && !continuesPerk && !walking)) {
    after.perkUndo = null;
    after.movementUndo = null;
    return;
  }
  if (startsPerk) {
    const snapshot = structuredClone(before);
    snapshot.perkUndo = null;
    // Using another Perk commits all earlier history, including movement around it.
    if (before.perkUndo) snapshot.movementUndo = null;
    after.perkUndo = { playerId: command.playerId, stateJson: JSON.stringify(snapshot) };
    after.movementUndo = null;
  } else if (continuesPerk && !walking) {
    // Card-granted movement is part of the Perk transaction, not ordinary walking.
    after.movementUndo = null;
    if (command.type === 'cancel-targeting' || command.type === 'sweet-potato-choice' && command.choice === 'cancel') {
      const snapshot = JSON.parse(before.perkUndo!.stateJson) as GameState;
      after.perkUndo = null;
      after.movementUndo = snapshot.movementUndo;
    }
  }
}

export type MovementPreviewCommand = Extract<GameCommand, { type: 'move' | 'yamato-move' | 'shizzle-destination' }>;
/** Isolated, deterministic planning on an observation/hypothesis, never on secret live state. */
export function simulateGameCommand(observation: GameState, command: GameCommand, seed?: number): CommandResult {
  return withForecastRules(() => {
    const result = applyCommand(observation, command);
    if (result.ok && result.state.phase === 'finishing-fyrebanks-dash') {
      return applyCommand(result.state, { type: 'finish-fyrebanks-dash', playerId: result.state.activePlayerId });
    }
    return result;
  }, seed);
}

export function isFyrebanksPiloting(state: GameState, playerId: PlayerId): boolean {
  return state.activePlayerId === playerId
    && (state.phase === 'dashing' && state.fyrebanksControlledBurningDash === true
      || state.phase === 'active' && state.players[playerId].fyrestarter?.stage === 'active');
}

export function hasUsedFyrestarterDash(player: PlayerState): boolean {
  return player.fyrestarterDashUsedThisTurn === true || player.fyrestarter?.stage === 'active';
}

function withForecastRules<T>(forecast: () => T, seed = 0x4d455259): T {
  const saved = [instanceSequence, rulesRandomSequence, cardDrawSequence, combatForecastDepth, planningRandomState] as const;
  planningRandomState = seed; combatForecastDepth++;
  try { return forecast(); }
  finally { [instanceSequence, rulesRandomSequence, cardDrawSequence, combatForecastDepth, planningRandomState] = saved; }
}

function forecastObjectEffects(objects: BoardObject[], remaining: BoardObject[], movement: 'Push' | 'Move') {
  const effects: { cell: Cell; destination?: Cell; label: string }[] = [];
  for (const before of objects) {
    const after = remaining.find(object => object.id === before.id);
    if (!after) {
      effects.push({ cell: before.position, label: 'Destroyed' });
      continue;
    }
    const moved = cellLabel(before.position) !== cellLabel(after.position);
    const damaged = hasCollisionDurability(after) && after.hp < after.maxHp && before.hp === before.maxHp;
    if (moved || damaged) effects.push({ cell: before.position, destination: moved ? after.position : undefined,
      label: damaged ? (moved ? `Damaged · ${movement}` : 'Damaged') : movement });
  }
  return effects;
}

export function forecastMovement(source: GameState, command: MovementPreviewCommand) {
  return withForecastRules(() => {
    const result = applyCommand(source, command);
    if (!result.ok) return null;
    const player = result.state.players[command.playerId];
    const effects: { cell: Cell; destination?: Cell; label: string }[] = [];
    for (const before of Object.values(source.players)) {
      if (before.id === command.playerId) continue;
      const after = result.state.players[before.id];
      const moved = cellLabel(before.position) !== cellLabel(after.position);
      const damage = before.hp - after.hp;
      if (moved || damage > 0) effects.push({ cell: before.position, destination: moved ? after.position : undefined,
        label: `${damage > 0 ? `−${damage} HP` : ''}${moved ? `${damage > 0 ? ' · ' : ''}Push` : ''}` });
    }
    effects.push(...forecastObjectEffects(source.objects, result.state.objects, 'Push'));
    const collision = result.state.log.slice(0, Math.max(0, result.state.log.length - source.log.length))
      .some((entry) => entry.includes('Slide stopped') || entry.includes('could not be pushed'));
    return { path: player.visualMovement?.path ?? [player.position], effects, collision };
  });
}

export function forecastAbility(source: GameState, command: GameCommand) {
  return withForecastRules(() => {
    const result = applyCommand(source, command);
    if (!result.ok) return null;
    const effects: { cell: Cell; destination?: Cell; label: string }[] = [];
    for (const before of Object.values(source.players)) {
      const after = result.state.players[before.id];
      const damage = Math.max(0, before.hp - after.hp);
      const moved = cellLabel(before.position) !== cellLabel(after.position);
      if (damage || moved) effects.push({ cell: before.position, destination: moved ? after.position : undefined,
        label: `${damage ? `−${damage} HP` : ''}${moved ? `${damage ? ' · ' : ''}Move` : ''}` });
    }
    effects.push(...forecastObjectEffects(source.objects.filter(hasCollisionDurability), result.state.objects, 'Move'));
    const paths = result.state.spellProjectiles.slice(source.spellProjectiles.length)
      .filter((event) => event.style !== 'moonwave').map((event) => event.path);
    if (command.type === 'arkane-arow-target' || command.type === 'kyk-direction' || command.type === 'force-throw-direction'
      || command.type === 'magic-hand-direction' || command.type === 'lens-push') {
      // Force Throw starts a fresh animation list.
      const start = command.type === 'force-throw-direction' ? 0 : source.objectPushAnimations.length;
      for (const event of result.state.objectPushAnimations.slice(start)) {
        if (event.objectId && event.path?.length) paths.push([event.from, ...event.path]);
      }
    }
    if (command.type === 'charge-target') {
      const path = result.state.players[command.playerId].visualMovement?.path;
      if (path?.length && cellLabel(source.players[command.playerId].position) !== cellLabel(path.at(-1)!)) paths.push([source.players[command.playerId].position, ...path]);
    }
    if (command.type === 'force-pull-target') {
      const before = command.targetKind === 'player' ? source.players[command.targetId as PlayerId] : source.objects.find((object) => object.id === command.targetId);
      const after = command.targetKind === 'player' ? result.state.players[command.targetId as PlayerId] : result.state.objects.find((object) => object.id === command.targetId);
      if (before && after && cellLabel(before.position) !== cellLabel(after.position)) {
        const movement = command.targetKind === 'player' ? result.state.players[command.targetId as PlayerId].visualMovement?.path : undefined;
        paths.push([before.position, ...(movement ?? [after.position])]);
      }
    }
    return { effects, paths };
  });
}

export function applyCommand(source: GameState, rawCommand: unknown): CommandResult {
  const randomBefore = rulesRandomSequence;
  const drawsBefore = cardDrawSequence;
  let result = applyCommandInternal(source, rawCommand);
  if (!result.ok && source.players[source.activePlayerId].fyrestarter?.stage === 'active') return fail(source, result.error);
  for (let automaticDiscard = automaticDiscardCommand(result); automaticDiscard; automaticDiscard = automaticDiscardCommand(result)) {
    const next = applyCommandInternal(result.state, automaticDiscard);
    if (!next.ok) break;
    result = next;
  }
  if (result.ok) {
    // Combat acknowledgments and Undo can restore a serialized older state.
    migrateLegacyLightsaber(result.state);
    beginPendingSplit(result.state);
    beginPendingAnguish(result.state);
    finishSpiritAttack(result.state);
    resolvePendingCounterflame(result.state);
    resolvePendingLensBurning(result.state);
    const queue = result.state as GameStateWithManaChoiceQueue;
    if (source.phase === 'choosing-mana-mode' && result.state.pendingManaChoice && result.state.phase !== 'active' && result.state.phase !== 'choosing-mana-mode') queue.queuedManaChoice = true;
    if (queue.queuedManaChoice && result.state.phase === 'active' && result.state.pendingManaChoice === result.state.activePlayerId) {
      result.state.phase = 'choosing-mana-mode';
      queue.queuedManaChoice = false;
    }
  }
  if (result.ok) {
    const parsed = GameCommandSchema.safeParse(rawCommand);
    if (parsed.success) updateActionUndo(source, parsed.data, result.state, randomBefore !== rulesRandomSequence || drawsBefore !== cardDrawSequence);
    migrateLegacyBurning(result.state);
  }
  return result;
}

function firstAutomaticDiscardCard(hand: readonly CardInstance[]): CardInstance | undefined {
  return hand.find((card) => card.cardId === 'overpower') ?? hand.find((card) => card.cardId === 'banner' || card.cardId === 'banner-draw');
}

function automaticDiscardCommand(result: CommandResult): GameCommand | null {
  if (!result.ok) return null;
  const state = result.state;
  if (hasPendingPerkChoice(state)) return null;
  let playerId: PlayerId | undefined;
  let type: GameCommand['type'] | undefined;
  if (state.phase === 'wreckna-wisdom-discard') { playerId = (state as WrecknaChoiceState).wrecknaWisdom?.playerId; type = 'wreckna-wisdom-discard'; }
  else if ((state.phase as string) === 'choosing-decay-discard') { playerId = (state as WrecknaChoiceState).decay?.targetId; type = 'decay-discard'; }
  else if (state.phase === 'choosing-force-disarm-discard') { playerId = state.forceDisarm?.targetId; type = 'force-disarm-discard'; }
  else if (state.phase === 'choosing-flurry-enemy-discard') { playerId = state.flurry?.attackerId; type = 'flurry-enemy-discard'; }
  else if (state.phase === 'choosing-blink-discard') { playerId = state.pendingAttack?.defenderId; type = 'blink-discard'; }
  else if (state.phase === 'choosing-preparation-discard') { playerId = state.preparation?.casterId; type = 'preparation-discard'; }
  else if (state.phase === 'choosing-snowball-discard') { playerId = state.activePlayerId; type = 'snowball-discard'; }
  else if (state.phase === 'choosing-shadow-barter-discard') { playerId = (state as ShadowBarterState).shadowBarter?.defenderId; type = 'shadow-barter-discard'; }
  else if (state.phase === 'choosing-mind-tricks-enemy-discard') { playerId = state.mindTricks?.enemyId; type = 'mind-tricks-enemy-discard'; }
  else if (['choosing-guard-discard', 'choosing-dash-discard', 'choosing-hot-potato-discard'].includes(state.phase as string) || (state.phase === 'choosing-end-discard' && state.players[state.activePlayerId].hand.length > 5)) { playerId = state.activePlayerId; type = 'discard-card'; }
  if (!playerId || !type) return null;
  const hand = state.players[playerId]?.hand;
  if (!hand) return null;
  const automatic = firstAutomaticDiscardCard(hand);
  // A different Status lets Wisdom pay by dispelling instead of taking the automatic discard.
  if (type === 'wreckna-wisdom-discard' && hand.some((card) => card !== automatic && cardDefinition(card).kind === 'status')) return null;
  return automatic ? ({ type, playerId, cardInstanceId: automatic.instanceId } as GameCommand) : null;
}

function migrateLegacyBurning(state: GameState): void {
  // Saved end-turn choice states have already passed the Burning stage.
  if (['choosing-end-discard', 'choosing-hot-potato-discard'].includes(state.phase as string)) state.players[state.activePlayerId].turnEndBurningResolved = true;
  // Deprecated Byrning is ordinary Burning in saved games; reserve copies
  // never entered play and are discarded without adding extra Burning.
  for (const player of Object.values(state.players)) {
    delete player.byrningReserve;
    for (const pile of [player.hand, player.deck, player.discard, player.removedDeck ?? []]) {
      for (const card of pile) if (card.cardId === 'byrning') {
        card.cardId = 'burning'; delete card.byrningOwnerId;
      }
    }
  }
}

function applyCommandInternal(source: GameState, rawCommand: unknown): CommandResult {
  const parsed = GameCommandSchema.safeParse(rawCommand);
  if (!parsed.success) return fail(source, 'Invalid command.');
  let command = parsed.data;
  const state = structuredClone(source);
  migrateLegacyBurning(state);
  migrateLegacyLightsaber(state);
  if (state.phase === 'finishing-fyrebanks-dash') {
    if (command.type !== 'finish-fyrebanks-dash' || command.playerId !== state.activePlayerId) return fail(source, 'Fyrebanks is finishing Dash.');
    delete state.fyrebanksShovedDelayMs;
    state.phase = 'active';
    return ok(endTurn(state));
  }
  if (command.type === 'ray-of-fire-square') return resolveRayOfFireSquare(state, command.playerId, command.to);
  if (command.type === 'cancel-targeting' && state.phase === 'choosing-ray-of-fire-square') return undoLastAction(state, command.playerId);
  if (command.type === 'fyrestarter-dash') return resolveFyrestarterDash(state, command.playerId, command.use);
  if (state.players[command.playerId]?.fyrestarter?.stage === 'active'
    && ['attack', 'spectre-attack', 'play-perk', 'use-echo-perk', 'remove-status', 'play-free-action', 'free-move', 'guard', 'press-pipe-button'].includes(command.type)) finishFyrestarterDash(state, state.players[command.playerId]);
  if (command.type === 'choose-drawn-perk') return resolveDrawnPerk(state, command.playerId, command.cardId);
  if (hasPendingPerkChoice(state)) return fail(source, 'Resolve the drawn PERK Card choice before continuing.');
  if (command.type === 'discard-card' && state.phase === 'choosing-end-discard' && command.playerId === state.activePlayerId) {
    const automatic = state.players[command.playerId].hand.find((card) => card.cardId === 'overpower');
    if (automatic) command = { ...command, cardInstanceId: automatic.instanceId };
  }
  if (command.type === 'attack' || command.type === 'spectre-attack') {
    // A later Attack is a different combat, so its blocked Status Cards cannot heal.
    for (const player of Object.values(state.players)) if (player.shinobiTurnProtection) player.shinobiTurnProtection.rewarded = true;
    const attackCommand = command;
    const tomb = attackCommand.targetKind === 'object'
      ? state.objects.find((object) => object.kind === 'tomb' && object.id === attackCommand.targetId)
      : attackCommand.targetKind !== 'replica' && state.players[attackCommand.targetId as PlayerId]
        ? occupiedWrecknaTomb(state, state.players[attackCommand.targetId as PlayerId]) : undefined;
    const occupant = tomb ? Object.values(state.players).find((player) => occupiedWrecknaTomb(state, player)?.id === tomb.id) : undefined;
    if (tomb && occupant) command = { ...attackCommand, targetKind: 'player', targetId: occupant.id };
  }
  if (command.type === 'ready-series-match') return readySeriesMatch(state, command.playerId);
  discardBaselineByCommand.set(state, Object.fromEntries((Object.keys(state.players) as PlayerId[]).map((id) => [id, new Set(state.players[id].discard.map((card) => card.instanceId))])));
  if (command.type === 'cancel-movement') return cancelMovement(state, command.playerId);
  if (command.type === 'cancel-targeting' && state.lensPerk) return undoLastAction(state, command.playerId);
  if (command.type === 'lens-square') return resolveLensSquare(state, command.playerId, command.to);
  if (command.type === 'lens-push') return resolveLensPush(state, command.playerId, command.to);
  if (command.type === 'undo-last-action') return undoLastAction(state, command.playerId);
  if ((state.phase === 'active' || state.phase === 'dashing') && command.playerId === state.activePlayerId
    && command.type !== 'move' && isWindwalkerEnemyTransit(state, state.players[command.playerId])) {
    return fail(source, 'Finish Windwalker movement on an unoccupied Square before taking another action or ending the turn.');
  }
  if (command.type === 'press-pipe-button') return pressPipeButton(state, command.playerId, command.buttonId);
  if (command.type === 'combat-stack-choice') return submitLocalCombatStackChoice(state, command.playerId, command.cardInstanceId ? [command.cardInstanceId] : []);
  if (command.type === 'wreckna-might-choice') return resolveWrecknaMightChoice(state, command.playerId, command.use);
  if (command.type === 'wreckna-wisdom-choice') return resolveWrecknaWisdomChoice(state, command.playerId, command.use);
  if (command.type === 'wreckna-wisdom-discard') return resolveWrecknaWisdomDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'wreckna-phylactery-choice') return resolveWrecknaPhylacteryChoice(state, command.playerId, command.phylacteryType);
  if (command.type === 'wreckna-phylactery-replace') return replaceWrecknaPhylactery(state, command.playerId, command.objectId);
  if (command.type === 'wreckna-phylactery-decline') return declineWrecknaPhylacteryChoice(state, command.playerId);
  if (command.type === 'immortality-phylactery-choice') return resolveImmortalityPhylacteryChoice(state, command.playerId, command.objectId);
  if (command.type === 'test-phylactery-target') return resolveTestPhylacteryTarget(state, command.playerId, command.objectId);
  if (command.type === 'lichdom-target') return resolveLichdomTarget(state, command.playerId, command.objectId);
  if (command.type === 'lichdom-decline-phylactery') return declineLichdomPhylactery(state, command.playerId);
  if (command.type === 'lichdom-copy-choice') return resolveLichdomCopyChoice(state, command.playerId, command.cardInstanceId);
  if (command.type === 'dakkoth-tomb-square') return resolveDakkothTombSquare(state, command.playerId, command.to);
  if (command.type === 'sacrifice-tomb-square') return resolveSacrificeTombSquare(state, command.playerId, command.to);
  if (command.type === 'necronomicon-extra-tomb-square') return resolveNecronomiconExtraTomb(state, command.playerId, command.to);
  if (command.type === 'dakkoth-tomb-sacrifice') return resolveDakkothTombSacrifice(state, command.playerId, command.objectId);
  if (command.type === 'dakkoth-phylactery-target') return resolveDakkothPhylacteryTarget(state, command.playerId, command.objectId);
  if (command.type === 'sap-target') return resolveSapTarget(state, command.playerId, command.targetId, command.targetKind);
  if (command.type === 'sap-defend-reveal') return resolveSapDefendReveal(state, command.playerId, command.cardInstanceId);
  if (command.type === 'necronomicon-tomb-target') return resolveNecronomiconTombTarget(state, command.playerId, command.objectId);
  if (command.type === 'decay-target') return resolveDecayTarget(state, command.playerId, command.targetId, command.targetKind);
  if (command.type === 'decay-discard') return resolveDecayDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'place-character') return resolveLordaeronPlacement(state, command.playerId, command.to);
  if (command.type === 'choose-focus') return resolveFocusChoice(state, command.playerId, command.focus);
  if (command.type === 'back-focus-choice') return returnToFocusChoice(state, command.playerId);
  if (command.type === 'choose-focus-card') return resolveFocusCardChoice(state, command.playerId, command.cardId);
  if (command.type === 'phase-card-choice') return resolvePhaseCardChoice(state, command.playerId, command.cardId);
  if (command.type === 'phase-three-operation') return resolvePhaseThreeOperation(state, command.playerId, command.cardInstanceId, command.operation);
  if (command.type === 'phase-three-finish') return finishPhaseThreeChoices(state, command.playerId);
  if (command.type === 'phase-card-destination') return resolvePhaseDestination(state, command.playerId, command.destination);
  if (command.type === 'fireball-target') return resolveFireballTarget(state, command.playerId, command.targetId, command.targetKind);
  if (command.type === 'portal-teleport') return resolvePortalTeleport(state, command.playerId, command.to);
  if (command.type === 'sweet-potato-choice') return resolveSweetPotatoChoice(state, command.playerId, command.choice);
  if (command.type === 'ack-combat') return acknowledgeCombat(state, command.playerId, command.combatExpiresAt);
  if (command.type === 'pyrodash-direction') return resolvePyrodashDirection(state, command.playerId, command.dx, command.dy);
  if (command.type === 'oracle-reveal') return resolveOracleReveal(state, command.playerId);
  if (command.type === 'yamato-move') return resolveYamatoMove(state, command.playerId, command.to);
  if (command.type === 'mana-choice') return resolveManaChoice(state, command.playerId, command.consume);
  if (command.type === 'minimize-mana-choice') return minimizeManaChoice(state, command.playerId);
  if (command.type === 'frostmourne-decision') return resolveFrostmourneDecision(state, command.playerId, command.use);
  if (command.type === 'lightbringer-swap-decision') return resolveLightbringerSwapDecision(state, command.playerId, command.swap);
  if (command.type === 'exhaust-decision') return resolveExhaustDecision(state, command.playerId, command.use);
  if (command.type === 'blessing-light-decision') return resolveBlessingLightDecision(state, command.playerId, command.use);
  if (command.type === 'blessing-might-decision') return resolveBlessingMightDecision(state, command.playerId, command.use);
  if (command.type === 'blessing-shield-decision') return resolveBlessingShieldDecision(state, command.playerId, command.use);
  if (command.type === 'blessing-faith-decision') return resolveBlessingFaithDecision(state, command.playerId, command.use);
  if (command.type === 'feed-spirit-decision') return resolveFeedSpiritDecision(state, command.playerId, command.cardInstanceId);
  if (command.type === 'blessed-prayer-discard') return resolveBlessedPrayerDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'spellsinger-discard') return resolveSpellsingerDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'inner-peace-status-choice') return resolveInnerPeaceStatusChoice(state, command.playerId, command.cardInstanceId);
  if (command.type === 'spectre-replica-square') return resolveSpectreReplicaSquare(state, command.playerId, command.to);
  if (command.type === 'spectre-perk-origin-select') return selectSpectrePerkOrigin(state, command.playerId, command.origin, command.replicaId);
  if (command.type === 'spectre-perk-origin-confirm') return confirmSpectrePerkOrigin(state, command.playerId);
  if (command.type === 'spectre-shadow-direction') return resolveSpectreShadowDirection(state, command.playerId, command.to);
  if (command.type === 'spectre-status-choice') return resolveSpectreStatusChoice(state, command.playerId, command.cardInstanceId);
  if (command.type === 'spectre-attack') return resolveSpectreAttack(state, command);
  if (command.type === 'spirit-guardian-square') return resolveSpiritGuardianSquare(state, command.playerId, command.to);
  if (command.type === 'mythril-helmet-decision') return resolveMythrilHelmetDecision(state, command.playerId, command.use);
  if (command.type === 'mana-barrage-decision') return resolveManaBarrageDecision(state, command.playerId, command.use);
  if (command.type === 'vicious-mockery-decision') return resolveViciousMockeryDecision(state, command.playerId, command.use);
  if (state.phase === 'finished') return fail(source, 'This match is already over.');
  if (command.type === 'weaver-choice') return resolveWeaverChoice(state, command.playerId, command.choice, command.cardInstanceId);
  if (command.type === 'kamelot-remove') return resolveKamelotRemoval(state, command.playerId, command.cardInstanceId);
  if (command.type === 'narrative-choice') return resolveNarrativeChoice(state, command.playerId, command.effect, command.targetId);
  if (command.type === 'mockingjay-defense-choice') return resolveMockingjayDefenseChoice(state, command.playerId, command.choice);
  if (command.type === 'mockingjay-narrative-choice') return resolveMockingjayNarrativeChoice(state, command.playerId, command.cardInstanceId);
  if (command.type === 'once-upon-return') return resolveOnceUponReturn(state, command.playerId, command.cardInstanceId);
  if (command.type === 'defend' || command.type === 'pass-defense') return resolveDefense(state, command);
  if (command.type === 'force-disarm-discard') return resolveForceDisarmDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'flurry-pay') return resolveFlurryPay(state, command.playerId, command.cardInstanceId);
  if (command.type === 'flurry-decline') return resolveFlurryDecline(state, command.playerId);
  if (command.type === 'flurry-enemy-discard') return resolveFlurryEnemyDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'discard-card') return resolveFinishingDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'force-throw-target') return selectForceThrowTarget(state, command.playerId, command.targetKind, command.targetId);
  if (command.type === 'force-throw-direction') return resolveForceThrowDirection(state, command.playerId, command.to);
  if (command.type === 'force-pull-target') return selectForcePullTarget(state, command.playerId, command.targetKind, command.targetId);
  if (command.type === 'charge-target') return resolveChargeTarget(state, command.playerId, command.targetId, command.targetKind);
  if (command.type === 'arkane-arow-target') return resolveArkaneArowTarget(state, command.playerId, command.to);
  if (command.type === 'arm-da-wiz-choice') return resolveArmDaWizChoice(state, command.playerId, command.choice);
  if (command.type === 'arm-da-wiz-create-payment') return resolveArmDaWizCreatePayment(state, command.playerId, command.payment);
  if (command.type === 'arm-da-wiz-target') return resolveArmDaWizTarget(state, command.playerId, command.objectId);
  if (command.type === 'debug-teleport-object') return teleportTestObject(state, command.playerId, command.objectId, command.to);
  if (command.type === 'kyk-target') return selectKykTarget(state, command.playerId, command.objectId);
  if (command.type === 'kyk-direction') return resolveKykDirection(state, command.playerId, command.to);
  if (command.type === 'preparation-teleport') return resolvePreparationTeleport(state, command.playerId, command.objectId);
  if (command.type === 'bak-door-choice') return resolveBakDoorChoice(state, command.playerId, command.to);
  if (command.type === 'blink-teleport') return resolveBlinkTeleport(state, command.playerId, command.to);
  if (command.type === 'blink-discard') return resolveBlinkDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'preparation-discard') return resolvePreparationDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'snowball-discard') return resolveSnowballDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'mana-blast-discard') return resolveManaBlastDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'mana-blast-refuse') return resolveManaBlastRefuse(state, command.playerId);
  // Keep the original Grimoire command and phase identifiers for saved states.
  if (command.type === 'grimoire-discard') return resolveGrimoireRemoval(state, command.playerId, command.cardInstanceId);
  if (command.type === 'shadow-barter-discard') return resolveShadowBarterDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'shadow-barter-tomb-square') return resolveShadowBarterTombSquare(state, command.playerId, command.to);
  if (command.type === 'arcane-missle-target') return resolveArcaneMissleTarget(state, command.playerId, command.targetId, command.targetKind);
  if (command.type === 'chain-lightning-target') return resolveChainLightningTarget(state, command.playerId, command.targetId, command.targetKind);
  if (command.type === 'magic-hand-target') return selectMagicHandTarget(state, command.playerId, command.targetKind, command.targetId);
  if (command.type === 'magic-hand-direction') return resolveMagicHandDirection(state, command.playerId, command.to);
  if (command.type === 'shizzle-destination') return resolveShizzleDestination(state, command.playerId, command.to);
  if (command.type === 'cancel-targeting') return cancelCardTargeting(state, command.playerId);
  if (command.type === 'boomerang-target') return resolveBoomerangTarget(state, command.playerId, command.targetId, command.targetKind);
  if (command.type === 'mind-tricks-discard') return resolveMindTricksDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'mind-tricks-finish') return finishMindTricksSelection(state, command.playerId);
  if (command.type === 'mind-tricks-enemy-discard') return resolveMindTricksEnemyDiscard(state, command.playerId, command.cardInstanceId);
  if (command.type === 'move' && state.phase === 'double-jump') {
    if (state.doubleJump?.playerId !== command.playerId) return fail(source, 'Only Shinobi may resolve Double Jump movement.');
    return moveDoubleJump(state, state.players[command.playerId], command.to);
  }
  if (command.playerId !== state.activePlayerId) return fail(source, 'It is not this player’s turn.');
  if (command.type === 'cancel-dash') return cancelDash(state, command.playerId);
  if (command.type === 'end-dance') return endDance(state, command.playerId);
  if (command.type === 'end-turn' && state.phase === 'choosing-end-discard') {
    if (state.players[command.playerId].hand.length > 5) return fail(source, 'Discard until no more than 5 cards remain before ending the turn.');
    return ok(endTurn(state));
  }
  if (!['active', 'dashing', 'dance-through', 'double-jump', 'shizzle-move'].includes(state.phase)) return fail(source, 'Complete the current card choice first.');

  const player = state.players[command.playerId];
  if (player.swiftformEnemyUnderfoot && command.type !== 'move') return fail(source, 'Shinobi must continue moving and leave the enemy-occupied square before taking another action or ending the turn.');
  if (player.spiritEnemyUnderfoot && command.type !== 'move') return fail(source, 'Spirit Form must continue moving and leave the enemy-occupied Square before taking another action or ending the turn.');
  if (player.spiritObjectUnderfoot && command.type !== 'move') return fail(source, 'Spirit Form must continue moving and leave the Object-occupied Square before taking another action or ending the turn.');
  if (command.type === 'remove-status') {
    if (state.phase !== 'active') return fail(source, 'Status Cards can only be Removed during the active phase.');
    const instance = player.hand.find((card) => card.instanceId === command.cardInstanceId);
    if (!instance) return fail(source, 'That Status Card is not in the Hand.');
    const status = cardDefinition(instance);
    if (instance.cardId === 'grave-chill') {
      if (player.movementRemaining < 1) return fail(source, 'Grave Chill requires 1 unspent MOV.');
      state.movementUndo = null;
      removeCard(player, instance.instanceId);
      player.movementRemaining -= 1;
      state.log.unshift(`${player.name} lost 1 unspent MOV to Remove Grave Chill from the game.`);
      return ok(state);
    }
    if (player.actionsRemaining <= 0) return fail(source, 'No actions remain.');
    if (status.kind !== 'status' || !status.canRemoveAsAction) return fail(source, 'This card cannot be Removed as an Action.');
    state.movementUndo = null;
    removeCard(player, instance.instanceId);
    player.actionsRemaining -= 1;
    state.log.unshift(`${player.name} spent 1 Action to Remove ${status.name} from the game.`);
    return ok(state);
  }
  if (command.type === 'end-turn') {
    if (state.phase === 'dance-through' || state.phase === 'double-jump' || state.phase === 'shizzle-move') return fail(source, 'Complete the card movement first.');
    const shadow = (state as SpectreTargetingState).spectreShadow;
    const currentPlayer = state.players[command.playerId];
    const insideShadowTransit = currentPlayer.character === 'spectre' && shadow?.casterId === currentPlayer.id && isSpectreShadowTrailCell(state, currentPlayer, currentPlayer.position) && (
      Object.values(state.players).some((candidate) => candidate.id !== currentPlayer.id && candidate.hp > 0 && candidate.position.x === currentPlayer.position.x && candidate.position.y === currentPlayer.position.y)
      || state.objects.some((object) => object.kind !== 'wooden-box' && object.position.x === currentPlayer.position.x && object.position.y === currentPlayer.position.y)
    );
    if (insideShadowTransit) return fail(source, 'Spectre must leave the character or Object Square before ending the turn.');
    return ok(isFyrebanksPiloting(state, currentPlayer.id) ? beginFyrebanksLanding(state, currentPlayer) : endTurn(state));
  }

  if (command.type === 'move') {
    if (player.hand.some((card) => card.cardId === 'panic') && !player.windwalkerUnrestrictedMovement && !player.fyrestarter?.ignorePenalties) return fail(source, 'Panic prevents movement until Free Move Removes it.');
    if (state.phase === 'dance-through') return moveDanceThrough(state, player, command.to);
    if (state.phase === 'shizzle-move') return moveShizzle(state, player, command.to);
    const destinationTomb = state.objects.find((object) => object.kind === 'tomb' && object.position.x === command.to.x && object.position.y === command.to.y);
    const currentTomb = player.wrecknaInsideTombId ? state.objects.find((object) => object.id === player.wrecknaInsideTombId && object.kind === 'tomb') : null;
    const freeTombTransfer = player.character === 'wreckna' && !player.traitBlocked && Boolean(currentTomb) && Boolean(destinationTomb) && currentTomb!.id !== destinationTomb!.id
      && distance(currentTomb!.position, destinationTomb!.position) === 1
      && !isForbiddenHighGroundStep(state, currentTomb!.position, destinationTomb!.position);
    const path = freeTombTransfer ? [{ ...command.to }] : movementPath(state, player, command.to, { allowWindwalkerTransit: true });
    const enteringTomb = player.character === 'wreckna' && !player.traitBlocked && Boolean(destinationTomb) && player.wrecknaInsideTombId !== destinationTomb!.id;
    const cost = freeTombTransfer ? 0 : enteringTomb ? wrecknaTombMoveCost(state, player, command.to) ?? TOMB_ENTRY_COST : movementCost(state, player, path);
    if (player.movementRemaining <= 0 && cost > 0) return fail(source, 'No movement remains. Use Free Move + Draw Card first.');
    const spiritTraversalActive = player.spiritForm && !player.traitBlocked;
    const spiritEnemySquares = spiritTraversalActive
      ? path.filter((cell) => Object.values(state.players).some((candidate) => candidate.id !== player.id && candidate.position.x === cell.x && candidate.position.y === cell.y)).length
      : 0;
    const spiritObjectSquares = spiritTraversalActive
      ? path.filter((cell) => state.objects.some((object) => object.position.x === cell.x && object.position.y === cell.y)).length
      : 0;
    const spiritRefunds = spiritEnemySquares + spiritObjectSquares;
    // Occupied-Square refunds are earned only after Spirit Form reaches those
    // Squares. They cannot be borrowed in advance to authorize a longer path.
    if ((!freeTombTransfer && path.length < 1) || cost > player.movementRemaining) return fail(source, 'That square costs more movement than remains.');
    const targetEnemy = Object.values(state.players).find((candidate) => candidate.hp > 0 && candidate.id !== player.id && candidate.position.x === command.to.x && candidate.position.y === command.to.y);
    const targetObject = state.objects.find((object) => object.position.x === command.to.x && object.position.y === command.to.y);
    if (enteringTomb && distance(player.position, command.to) !== 1) return fail(source, 'Wreckna must be adjacent to enter a Tomb.');
    const shadowBoxDestination = player.character === 'spectre' && targetObject?.kind === 'wooden-box' && isSpectreShadowTrailCell(state, player, command.to);
    const shadowTransitDestination = player.character === 'spectre' && isSpectreShadowTrailCell(state, player, command.to) && (Boolean(targetEnemy) || Boolean(targetObject && targetObject.kind !== 'wooden-box'));
    if (targetEnemy && isHighGroundSlideEntry(state, player.position, command.to) && !ignoresSlideEffects(state, player, command.to)) return fail(source, 'An occupied Slide Square cannot be entered from adjacent High Ground.');
    if (targetObject?.kind === 'pipe-button' && !spiritTraversalActive) return fail(source, 'A Flood Button Square cannot be occupied.');
    if (targetObject && !spiritTraversalActive && !enteringTomb && !shadowBoxDestination && !shadowTransitDestination) return fail(source, 'That square is occupied by an Object.');
    if (targetEnemy && !spiritTraversalActive && !shadowTransitDestination && !isWindwalkerEnemyTransit(state, player, command.to)
      && (!player.swiftformCanPassEnemies || player.movementRemaining - cost <= 0)) return fail(source, 'Shinobi may pass through an enemy with Swiftform, but must retain enough movement to leave their square.');
    const previousUnderfoot = player.swiftformEnemyUnderfoot;
    const movementOrigin = { ...player.position };
    captureMovementUndo(state, player);
    if (state.phase === 'dashing' || player.fyrestarter?.stage === 'active') removeManaShield(state, player, 'Dash');
    // Walking and Dash can cross the pickup squares without stopping on them.
    for (const cell of path) collectHotPotato(state, player.id, cell);
    recordQuestMovement(state, player.id, cost, false, command.to);
    player.visualMovement = { from: movementOrigin, path: path.map((cell) => ({ ...cell })), slideEffectsIgnored: path.some((cell) => ignoresSlideEffects(state, player, cell)), dash: state.phase === 'dashing' || player.fyrestarter?.stage === 'active', fastRun: state.phase === 'dashing' || player.fyrestarter?.stage === 'active' || (player.character === 'merylin' && Boolean(player.windwalkerActive)) };
    if (isFyrebanksPiloting(state, player.id)) {
      player.visualMovement.fyrebanksDash = true;
      player.visualMovement.animationId = `${state.turn}-fyrebanks-dash-${++instanceSequence}`;
    }
    spendAppleMovement(player, Math.max(0, cost - spiritRefunds));
    // Drop Tomb protection before movement reactions on the first exposed Square.
    if (!enteringTomb) player.wrecknaInsideTombId = null;
    moveCharacterTo(state, player, command.to, path, true);
    if (player.hp <= 0 || (state.phase as GamePhase) === 'finished') return ok(state);
    if (player.character === 'spectre') player.spectreOnBoxId = shadowBoxDestination ? targetObject!.id : null;
    if (enteringTomb) player.wrecknaInsideTombId = destinationTomb!.id;
    player.movementRemaining = Math.max(0, player.movementRemaining - cost + spiritRefunds);
    if (player.character === 'merylin') player.movementSpentThisTurn = (player.movementSpentThisTurn ?? 0) + cost;
    if (player.character === 'fyrebanks') player.movementSpentThisTurn = (player.movementSpentThisTurn ?? 0) + Math.max(0, cost - spiritRefunds);
    if (player.character === 'john-christ') {
      if (spiritTraversalActive) {
        player.spiritMovementSpentThisTurn = true;
        player.spiritMovementDepleted ||= player.movementRemaining <= 0;
      }
      else player.johnCumulativeMovementRemaining = player.movementRemaining;
    }
    const slideEnteredFrom = path.length > 1 ? path[path.length - 2] : movementOrigin;
    applySlideSquare(state, player, slideEnteredFrom, 'voluntary');
    state.movementUndo?.route?.push(...player.visualMovement.path);
    const tetherMovementCells = path.map((cell) => ({ ...cell }));
    if (tetherMovementCells.length === 0 || cellLabel(tetherMovementCells[tetherMovementCells.length - 1]) !== cellLabel(player.position)) tetherMovementCells.push({ ...player.position });
    resolveRelocateTetherMovementDamage(state, player, movementOrigin, tetherMovementCells);
    if (player.swiftformCanPassEnemies) {
      const passedIds = new Set(path.slice(0, -1).flatMap((cell) => Object.values(state.players).filter((candidate) => candidate.id !== player.id && candidate.position.x === cell.x && candidate.position.y === cell.y).map((candidate) => candidate.id)));
      for (const enemyId of passedIds) {
        const appliedPinned = applySwiftformPinnedOnce(state, player, enemyId);
        state.log.unshift(`${player.name} moved through ${state.players[enemyId].name}${appliedPinned ? ' and applied Pinned' : player.swiftformPinsPassedEnemies ? '; Swiftform had already affected this enemy this turn' : ''}.`);
      }
      if (previousUnderfoot) {
        const appliedPinned = applySwiftformPinnedOnce(state, player, previousUnderfoot);
        state.log.unshift(`${player.name} completed movement through ${state.players[previousUnderfoot].name}${appliedPinned ? ' and applied Pinned' : player.swiftformPinsPassedEnemies ? '; Swiftform had already affected this enemy this turn' : ''}.`);
      }
      player.swiftformEnemyUnderfoot = targetEnemy?.id ?? null;
    }
    if (spiritTraversalActive) {
      player.spiritEnemyUnderfoot = targetEnemy?.id ?? null;
      player.spiritObjectUnderfoot = targetObject?.id ?? null;
      const crossedEnemies = new Map<PlayerId, PlayerState>();
      for (const cell of path) for (const candidate of Object.values(state.players)) {
        if (candidate.id !== player.id && candidate.hp > 0 && candidate.position.x === cell.x && candidate.position.y === cell.y) crossedEnemies.set(candidate.id, candidate);
      }
      for (const enemy of crossedEnemies.values()) {
        if (player.spiritSiphonedEnemyIds.includes(enemy.id)) continue;
        if (enemy.wrecknaInsideTombId && state.objects.some((object) => object.id === enemy.wrecknaInsideTombId && object.kind === 'tomb')) continue;
        player.spiritSiphonedEnemyIds.push(enemy.id);
        if (preventShinobiStatus(state, enemy, "Spirit Form's MOV siphon")) continue;
        const previousMoveRange = movementRangeForAdjustment(enemy);
        enemy.spiritSiphonedMovement += 1;
        adjustUnspentMovementForRangeChange(enemy, previousMoveRange);
        state.log.unshift(`${player.name} siphoned 1 MOV from ${enemy.name} in Spirit Form. The penalty lasts until the end of ${enemy.name}'s turn.`);
      }
      if (spiritEnemySquares > 0) state.log.unshift(`${player.name} passed through ${spiritEnemySquares} enemy-occupied Square${spiritEnemySquares === 1 ? '' : 's'} in Spirit Form and regained ${spiritEnemySquares} MOV.`);
      if (spiritObjectSquares > 0) state.log.unshift(`${player.name} passed through ${spiritObjectSquares} Object-occupied Square${spiritObjectSquares === 1 ? '' : 's'} in Spirit Form and regained ${spiritObjectSquares} MOV.`);
    }
    markCharacterMoved(player, 'voluntary');
    if (state.phase === 'dashing') state.dashCancellation = null;
    if (player.fyrestarter?.stage === 'active') {
      state.dashCancellation = null;
    }
    state.log.unshift(freeTombTransfer
      ? `${player.name} moved freely between adjacent Tombs to ${cellLabel(player.position)}.`
      : enteringTomb ? `${player.name} ${cost > 0 ? `spent ${cost} MOV to enter` : 'freely entered'} ${destinationTomb!.name} at ${cellLabel(player.position)}.` : `${player.name} moved ${cost} to ${cellLabel(player.position)} (${player.movementRemaining} movement left).`);
    if (player.movementRemaining === 0) {
      if (isFyrebanksPiloting(state, player.id)) return ok(beginFyrebanksLanding(state, player, player.visualMovement.path.length));
      if (state.phase === 'dashing') return ok(endTurn(state));
    }
    return ok(state);
  }

  if (state.phase !== 'active') return fail(source, 'Only movement is available during Dash.');
  if (command.type === 'free-move') {
    return resolveFreeMove(state, player);
  }
  if (command.type === 'attack') {
    if (player.hand.some((card) => card.cardId === 'panic')) return fail(source, 'Panic prevents the use of Attack Cards until Free Move Removes it.');
    if (player.wrecknaInsideTombId && state.objects.some((object) => object.id === player.wrecknaInsideTombId && object.kind === 'tomb')) return fail(source, 'Wreckna cannot use Attack Cards while inside a Tomb.');
    if (!hasAttackAction(player)) return fail(source, 'No Attack actions remain.');
    const instance = player.hand.find((card) => card.instanceId === command.cardInstanceId);
    if (!instance || cardDefinition(instance).kind !== 'attack') return fail(source, 'That Attack card is not in the hand.');
    const forcedAttacks = soulStrikeForcedCards(player, 'attack');
    if (forcedAttacks.length > 0 && !forcedAttacks.some((card) => card.instanceId === instance.instanceId)) return fail(source, 'Soul Strike requires a marked Attack Card to be used first.');
    const card = cardDefinition(instance);
    if (spiritFormBlocksCard(player, card)) return fail(source, 'John Christ cannot use Cards containing “Bless” while in Spirit Form.');
    state.movementUndo = null;
    if (command.targetKind === 'object') {
      const object = state.objects.find(entry => entry.id === command.targetId);
      const relay = object ? attackLensesForTarget(state, player, card.id, object.position, object) : [];
      if (relay.length) return resolveSpectreAttack(state, { type: 'spectre-attack', playerId: player.id, cardInstanceId: instance.instanceId, origin: 'spectre', targetId: command.targetId, targetKind: 'object' }, relay);
      return resolveObjectAttack(state, player, instance, command.targetId);
    }
    const defender = state.players[command.targetId as PlayerId];
    if (!defender) return fail(source, 'That enemy does not exist.');
    if (command.targetId === command.playerId) return fail(source, 'A character cannot attack itself.');
    const relay = attackLensesForTarget(state, player, card.id, defender.position);
    if (relay.length) return resolveSpectreAttack(state, { type: 'spectre-attack', playerId: player.id, cardInstanceId: instance.instanceId, origin: 'spectre', targetId: defender.id, targetKind: 'player' }, relay);
    if (!attackCardTargetInRange(state, player, card.id, defender.position)) {
      return fail(source, card.id === 'excalibur'
        ? "Target is outside Excalibur's Range 2 or not in a direct line."
        : `Target is outside ${card.name}'s attack range.`);
    }
    if (!hasLineOfSight(state, player.position, defender.position)) return fail(source, 'A Wall Object blocks line of sight to that target.');
    if (!canAttackTargetSquare(state, player.position, defender.position)) return fail(source, 'Terrain protection prevents an Attack from this Square.');
    if (player.character === 'merylin' && (!player.merylinSummonActive || player.traitBlocked)) return fail(source, player.traitBlocked ? 'Curse blocks Swordcraft, so Summon cannot enable Merylin\'s Attack Cards.' : 'Merylin requires Summon to use an Attack Card.');
    consumeMerylinSummonForAttack(state, player);
    Object.values(state.players).forEach((entry) => { entry.rageGainLocked = false; });
    const simultaneousCombatStack = Boolean((state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack);
    discardFromHand(player, instance.instanceId, 'used');
    spendAttackAction(player);
    const banner = simultaneousCombatStack || card.id === 'mockingjay' ? undefined : player.hand.find((entry) => entry.cardId === 'banner');
    const bannerBonus = banner ? 1 : 0;
    if (banner) { removeCard(player, banner.instanceId); state.log.unshift(`${player.name} applied The Banner for +1 ATT and Removed it.`); }
    const { championBonus, lightsaberBonus, rageBonus, magicianAttackBonus, spiritAttackBonus, manaBlastConsumeBonus,
      fingerOfDeathBonus, barbarianBonus } = attackStatusValueBonuses(state, player, card.id);
    const baseHighGroundBonus = highGroundAttackValueBonus(state, player, defender.position);
    const highGroundBonus = baseHighGroundBonus * (card.id === 'lightbringer' ? 2 : 1);
    const exhaustPenalty = Number(player.hand.some((entry) => entry.cardId === 'exhaust'));
    const guardianPenalty = spiritGuardianEnemyPenalty(state, player);
    const returnToHandAfterCombat = player.highgroundAdvantageBuff || card.id === 'snowball-effect';
    if (player.highgroundAdvantageBuff) player.highgroundAdvantageBuff = false;
    const excaliburRangeBonus = card.id === 'excalibur' && distance(player.position, defender.position) === 2 ? 1 : 0;
    const shadowTransitObjectIds = new Set(isSpectreShadowTrailCell(state, player, player.position)
      ? state.objects.filter((object) => object.kind !== 'wooden-box' && object.position.x === player.position.x && object.position.y === player.position.y).map((object) => object.id)
      : []);
    const solitudeBonus = card.id === 'solitude'
      && !Object.values(state.players).some((entry) => entry.id !== player.id && entry.id !== defender.id && entry.hp > 0 && distance(entry.position, defender.position) === 1)
      && !state.objects.some((object) => !(object.kind === 'spectre-replica' && object.ownerId === player.id) && !shadowTransitObjectIds.has(object.id) && distance(object.position, defender.position) === 1) ? 2 : 0;
    const boneChillMeleeBonus = card.id === 'bone-chill' && distance(player.position, defender.position) === 1 ? 1 : 0;
    const diagonalBonus = player.character === 'vesper' && !player.traitBlocked
      && Math.abs(player.position.x - defender.position.x) === Math.abs(player.position.y - defender.position.y) ? 1 : 0;
    const qombuchaHasNegativeStatuses = card.id === 'qombucha' && [...defender.hand, ...defender.deck, ...defender.discard].some(isNegativeStatusCard);
    const qombuchaBonus = card.id === 'qombucha' && !qombuchaHasNegativeStatuses ? 1 : 0;
    const tsuruModifiers = tsuruAttackModifiers(state, player, card.id, player.position, defender.position);
    const attackModifiers: CombatModifier[] = [
      championBonus && { value: championBonus, source: FINAL_CHAMPION_STATUS },
      diagonalBonus && { value: 1, source: 'Crosswind · diagonal attack' },
      qombuchaBonus && { value: 1, source: 'Qombucha · target has no negative Status Cards' },
      ...tsuruModifiers,
      lightsaberBonus && { value: lightsaberBonus, source: 'Lightsaber status' },
      rageBonus && { value: rageBonus, source: `${rageBonus} Rage Stack${rageBonus === 1 ? '' : 's'}`, kind: 'rage' },
      highGroundBonus && { value: highGroundBonus, source: card.id === 'lightbringer' ? 'Lightbringer · High Ground ×2' : 'High Ground advantage' },
      magicianAttackBonus && { value: magicianAttackBonus, source: 'Arcane Bolt bonus' },
      spiritAttackBonus && { value: spiritAttackBonus, source: 'Spirit Form' },
      manaBlastConsumeBonus && { value: manaBlastConsumeBonus, source: 'Mana Blast Consume' },
      fingerOfDeathBonus && { value: fingerOfDeathBonus, source: 'Finger of Death · Phylactery of Might' },
      barbarianBonus && { value: barbarianBonus, source: 'Barbarian Stance · next Attack' },
      excaliburRangeBonus && { value: excaliburRangeBonus, source: 'Excalibur · Range 2' },
      solitudeBonus && { value: solitudeBonus, source: 'Solitude · isolated target' },
      boneChillMeleeBonus && { value: boneChillMeleeBonus, source: 'Bone Chill · melee' },
      bannerBonus && { value: bannerBonus, source: 'The Banner' },
      exhaustPenalty && { value: -1, source: 'one or more Exhaust Cards in Hand' },
      guardianPenalty && { value: -guardianPenalty, source: 'adjacent enemy Spirit Guardian' },
    ].filter((modifier): modifier is CombatModifier => Boolean(modifier));
    if (card.id === 'mana-barrage' && player.manaMode === 'consume') {
      attackModifiers.push({ value: 2, source: 'Mana Barrage Consume', kind: 'extra-damage', timing: 'after combat' });
    }
    state.pendingAttack = { attackerId: player.id, defenderId: defender.id, cardId: card.id, cardInstanceId: instance.instanceId, attackValue: card.value + championBonus + solitudeBonus + fingerOfDeathBonus + barbarianBonus + excaliburRangeBonus + boneChillMeleeBonus + lightsaberBonus + rageBonus + highGroundBonus + magicianAttackBonus + spiritAttackBonus + manaBlastConsumeBonus + bannerBonus + modifierTotal(tsuruModifiers) - exhaustPenalty - guardianPenalty, attackModifiers, returnToHandAfterCombat, barbarianHeadache: Boolean(player.barbarianNextAttackHeadache), attackerPosition: { ...player.position }, defenderPosition: { ...defender.position }, shieldEquippedAtStart: player.shieldEquipped, rageSpent: rageBonus, generatesMana: player.character === 'magician' && player.manaMode === 'generate', attackerUsedManaConsume: player.character === 'magician' && player.manaMode === 'consume', attackerWasInSpiritForm: Boolean(spiritAttackBonus) };
    player.barbarianNextAttackHeadache = false;
    state.pendingAttack.attackValue += qombuchaBonus + diagonalBonus;
    state.pendingAttack.defenderTombId = occupiedWrecknaTomb(state, defender)?.id;
    if (player.character === 'fyrebanks') state.pendingAttack.fyrePoints = focusLensFyrePoints(state, player, defender.position);
    updateImmolateAttackValue(state);
    if (card.id === 'pyrodash') state.pendingAttack.pyrodashOrigin = { ...player.position };
    prepareOracleDefense(state, state.pendingAttack);
    if (barbarianBonus > 0) {
      player.barbarianNextAttackBonus = 0;
      state.log.unshift(`Barbarian Stance added +${barbarianBonus} Attack Value to ${card.name} and was consumed.`);
    }
    beginDefenseChoice(state, defender);
    state.log.unshift(`${player.name} played and discarded ${card.name} (${state.pendingAttack.attackValue}${fingerOfDeathBonus ? ', including +2 Phylactery of Might' : ''}${barbarianBonus ? `, including +${barbarianBonus} Barbarian Stance` : ''}${lightsaberBonus ? ', including +1 Lightsaber' : ''}${rageBonus ? `, including +${rageBonus} Rage${state.pendingAttack.defenderTombId ? ' if Wreckna defends' : ''}` : ''}${spiritAttackBonus ? ', including +2 Spirit Form' : ''}${highGroundBonus ? `, including +${highGroundBonus} High Ground` : ''}${bannerBonus ? ', including +1 The Banner' : ''}${magicianAttackBonus ? `, including +${magicianAttackBonus} Arcane Bolt` : ''}${manaBlastConsumeBonus ? ', including +2 Mana Blast Consume' : ''}${exhaustPenalty ? `, including -${exhaustPenalty} Exhaust` : ''}${guardianPenalty ? ', including -1 adjacent enemy Spirit Guardian' : ''}). ${defender.name} may defend.`);
    deferSpiritAttackExit(state, player);
    return ok(state);
  }
  if (command.type === 'play-free-action') {
    Object.values(state.players).forEach((entry) => { entry.rageGainLocked = false; });
    const blessingPrayer = player.hand.find((entry) => entry.instanceId === command.cardInstanceId && entry.cardId === 'blessing-prayer');
    if (blessingPrayer) {
      if (player.spiritForm) return fail(source, 'John Christ cannot use Cards containing “Bless” while in Spirit Form.');
      if (player.movementRemaining < 1) return fail(source, 'Blessing: Prayer requires 1 available MOV.');
      spendAppleMovement(player, 1);
      player.movementRemaining -= 1;
      if (player.character === 'fyrebanks') player.movementSpentThisTurn = (player.movementSpentThisTurn ?? 0) + 1;
      if (player.character === 'john-christ') player.johnCumulativeMovementRemaining = Math.max(0, player.johnCumulativeMovementRemaining - 1);
      trackChallengeCard(player, blessingPrayer, 'used');
      removeCard(player, blessingPrayer.instanceId);
      const drawn = drawCards(player, 1);
      state.log.unshift(`${player.name} used Blessing: Prayer as a Free Action, lost 1 MOV, drew ${drawn} Card, and Removed the Blessing.`);
      return ok(state);
    }
    return beginBoomerang(state, player, command.cardInstanceId);
  }
  if (command.type === 'play-perk') {
    const result = playPerkFromHand(state, player, command);
    if (result.ok) result.state.movementUndo = null;
    return result;
  }
  if (command.type === 'use-echo-perk') {
    const result = useEchoPerk(state, player, command.position);
    if (result.ok) result.state.movementUndo = null;
    return result;
  }
  if (command.type === 'guard') {
    if (!player.freeMoveUsed) return fail(source, 'Use Free Move + Draw Card before selecting Guard.');
    const drawn = drawCards(player, 1);
    if (player.hand.length === 0) return fail(source, 'There is no card available to discard.');
    if (!player.hand.some((entry) => !cardDefinition(entry).cannotBeDiscarded && entry.cardId !== 'judgement')) {
      player.hp = 0;
      state.log.unshift(`${player.name} chose Guard but had no legal Card to discard after drawing.`);
      registerCharacterDefeat(state, player);
      return ok(state);
    }
    state.phase = 'choosing-guard-discard';
    state.log.unshift(`${player.name} chose Guard and drew ${drawn} card. Select 1 card to discard.`);
    return ok(state);
  }
  if (command.type === 'dash') {
    if (hasUsedFyrestarterDash(player)) return fail(source, 'Dash is unavailable after using Fyrestarter Dash this turn.');
    if (!player.freeMoveUsed) return fail(source, 'Use Free Move + Draw Card before selecting Dash.');
    if (player.hand.some((entry) => isBurningCard(entry))) {
      state.phase = 'dashing';
      const dashMovement = effectiveMoveRange(player);
      const savedMovement = player.movementRemaining;
      grantMovement(player, dashMovement);
      state.log.unshift(`${player.name} used Burning as the Dash cost: ${savedMovement} remaining MOV + ${dashMovement} normal Dash MOV = ${player.movementRemaining} MOV before any Burning payment bonus.`);
      return ok(resolveBurningDash(state, player));
    }
    if (!player.hand.some((entry) => !cardDefinition(entry).cannotBeDiscarded && !isBlessingCard(entry) && entry.cardId !== 'judgement')) return fail(source, 'There is no eligible non-Blessing Card available to discard for Dash.');
    state.dashCancellation = {
      previousMovementRemaining: player.movementRemaining,
      previousJohnCumulativeMovementRemaining: player.johnCumulativeMovementRemaining,
      discardedCard: null,
    };
    state.phase = 'choosing-dash-discard';
    state.log.unshift(`${player.name} chose Dash. Select 1 card to discard.`);
    return ok(state);
  }
  return fail(source, 'That action is not available.');
}

/** Replacing any occupied Spell Echo level is available in every game mode. */
export function allowsAnySpellEchoReplacement(_state: GameState): boolean {
  return true;
}

export function canTargetSpellEchoSlotForInsertion(state: GameState, playerId: PlayerId, position: number): boolean {
  const player = state.players[playerId];
  if (!player || !Number.isInteger(position) || position < 1 || position > 3) return false;
  return position === 1 || allowsAnySpellEchoReplacement(state) && Boolean(player.spellEcho[position - 1]);
}

/** Caller validates ownership, target and action costs. Lower levels shift toward the removed slot; higher levels stay. */
export function insertPerkIntoSpellEcho(player: PlayerState, card: CardInstance, position: number): CardInstance | null {
  const index = position - 1;
  const handIndex = player.hand.findIndex((entry) => entry.instanceId === card.instanceId);
  if (!Number.isInteger(position) || position < 1 || position > 3 || handIndex < 0) throw new Error('Spell Echo insertion requires a Hand Card and a position from 1 to 3.');
  const replaced = player.spellEcho[index];
  if (replaced) {
    replaced.revealedToOpponent = false;
    if (!replaced.oneTimeCopy) player.discard.push(prepareCardForDiscard(replaced));
  }
  for (let slot = index; slot > 0; slot--) player.spellEcho[slot] = player.spellEcho[slot - 1];
  player.hand.splice(handIndex, 1);
  card.revealedToOpponent = true;
  player.spellEcho[0] = card;
  return replaced;
}

function playPerkFromHand(state: GameState, player: PlayerState, command: Extract<GameCommand, { type: 'play-perk' }>): CommandResult {
  const instance = player.hand.find((card) => card.instanceId === command.cardInstanceId);
  if (instance?.cardId === 'perk-draw') return fail(state, 'PERK Cards cannot be played.');
  if (!instance || cardDefinition(instance).kind !== 'perk') return fail(state, 'That Perk card is not in the hand.');
  const perk = cardDefinition(instance);
  if (command.destination === 'echo' && !perk.levelEffects?.length) return fail(state, `${perk.name} has no levels and cannot be placed in Spell Echo.`);
  const echoPosition = command.echoPosition ?? 1;
  if (command.destination === 'direct' && command.echoPosition !== undefined) return fail(state, 'A Spell Echo target requires placing the Perk in Spell Echo.');
  if (command.destination === 'echo') {
    if (!canTargetSpellEchoSlotForInsertion(state, player.id, echoPosition)) return fail(state, 'Choose Spell Echo position 1 or an occupied position allowed by the current rules.');
    if (player.spellEcho[echoPosition - 1] && !command.replaceExisting) return fail(state, `Confirm discarding the Perk currently in Spell Echo position ${echoPosition}.`);
  }
  if (perk.id === 'monarch-flush-perk') instance.oneTimeCopy = true;
  if (perk.id === 'fireball' || perk.id === 'sweet-potato') {
    if (state.phase !== 'active' || state.activePlayerId !== player.id) return fail(state, `${perk.name} can only be used during the active phase.`);
    if (player.actionsRemaining <= 0) return fail(state, `${perk.name} requires 1 Action.`);
    if (command.destination !== 'direct') return fail(state, `${perk.name} is an Action Reward Card and cannot be placed in Spell Echo.`);
    const targetingUndo = snapshotPerkTargeting(player);
    trackChallengeCard(player, instance, 'used');
    player.actionsRemaining -= 1;
    removeCard(player, instance.instanceId);
    if (perk.id === 'fireball') {
      (state as GameState & { fireball?: { casterId: PlayerId; undo: PerkTargetingUndo; source: 'fireball' | 'firebolt' } | null }).fireball = { casterId: player.id, undo: targetingUndo, source: 'fireball' };
      state.phase = 'choosing-fireball-target';
      state.log.unshift(`${player.name} used the one-use Fireball Action Card. Choose an enemy within Range 3.`);
    } else {
      (state as GameState & { sweetPotato?: { casterId: PlayerId; undo: PerkTargetingUndo } | null }).sweetPotato = { casterId: player.id, undo: targetingUndo };
      state.phase = 'choosing-sweet-potato' as GamePhase;
      state.log.unshift(`${player.name} used Sweet Potato as an Action and must choose healing or Status removal.`);
    }
    return ok(state);
  }
  const preliminaryValidation = validatePerkAction(state, player, true);
  if (preliminaryValidation) return preliminaryValidation;
  if (!player.freeMoveUsed && perkGrantsMovement(perk.id, 1)) resolveFreeMove(state, player);
  const validation = validatePerkAction(state, player);
  if (validation) return validation;
  if (spiritFormBlocksCard(player, perk)) return fail(state, 'John Christ cannot use Cards containing “Bless” while in Spirit Form.');
  if (perk.id === 'vicious-mockery' || perk.id === 'vicious-mockery-1') return fail(state, 'Vicious Mockery can only be applied optionally during combat.');
  if (perk.id === 'test-phylactery' && player.character !== 'wreckna') return fail(state, 'Only Wreckna can use Test Phylactery.');
  if (perk.id === 'arkane-arow' && (player.character !== 'orkk' || !player.shieldEquipped)) return fail(state, 'ARKANE AROW requires Da Orkk to have his Shield equipped.');
  if (perk.id === 'charge' && chargeTargets(state, player.id).length === 0) return fail(state, 'Krash Landin needs a visible enemy on a straight line, with a clear way and an empty Square in front of them.');
  if (perk.id === 'arm-da-wiz' && (player.character !== 'orkk' || player.shieldEquipped)) return fail(state, 'Arm da Wiz requires Da Orkk to have his Shield unequipped.');
  if (player.traitBlocked && (perk.id === 'relocate' || perk.id === 'consume-replica')) return fail(state, `Curse prevents Spectre from targeting a replica with ${perk.name}.`);
  if ((perk.id === 'relocate' || perk.id === 'consume-replica') && !spectreReplica(state, player.id)) return fail(state, `${perk.name} requires Spectre to control a replica.`);
  if (perk.id === 'kamelot-stance' && baseSquareAt(state, cellLabel(player.position))?.ownerId === player.id && baseSquareAt(state, cellLabel(player.position))?.value === 3) return fail(state, 'Kamelot Stance cannot upgrade an owned Base Square above +3 DEF.');
  beginGuardianPerkDamageAction(state);
  Object.values(state.players).forEach((entry) => { entry.rageGainLocked = false; });
  const targetingUndo = snapshotPerkTargeting(player);
  player.actionsRemaining -= 1;
  if (player.perkUsed) player.spellsingerExtraPerkUses = Math.max(0, (player.spellsingerExtraPerkUses ?? 0) - 1);
  player.perkUsed = true;
  trackChallengeCard(player, instance, 'used');
  if (command.destination === 'direct') {
    discardFromHand(player, instance.instanceId);
    applyPerkEffects(state, player, perk, 1);
    if (state.phase === 'active') gainManaFromResolvedSpell(state, player);
    attachTargetingUndo(state, player.id, targetingUndo);
    state.log.unshift(`${player.name} played ${perk.name} directly at level 1 and discarded it.`);
    return ok(state);
  }
  const replacedPerk = insertPerkIntoSpellEcho(player, instance, echoPosition);
  applyPerkEffects(state, player, perk, 1);
  if (instance.oneTimeCopy) player.spellEcho[0] = null;
  if (state.phase === 'active') gainManaFromResolvedSpell(state, player);
  attachTargetingUndo(state, player.id, targetingUndo);
  state.log.unshift(`${player.name} placed ${perk.name} in Spell Echo 1 and used its level 1 effects${replacedPerk ? `, discarding ${cardDefinition(replacedPerk).name} from position ${echoPosition}${echoPosition > 1 ? ' and shifting lower Perks up one level' : ''}` : ''}.`);
  return ok(state);
}

function useEchoPerk(state: GameState, player: PlayerState, position: number): CommandResult {
  const index = position - 1;
  const instance = player.spellEcho[index];
  if (!instance) return fail(state, `Spell Echo position ${position} is empty.`);
  const perk = cardDefinition(instance);
  if (perk.kind !== 'perk') return fail(state, 'Only Perk cards may occupy Spell Echo.');
  if (perk.id === 'monarch-flush-perk') instance.oneTimeCopy = true;
  const preliminaryValidation = validatePerkAction(state, player, true);
  if (preliminaryValidation) return preliminaryValidation;
  if (!player.freeMoveUsed && perkGrantsMovement(perk.id, position)) resolveFreeMove(state, player);
  const validation = validatePerkAction(state, player);
  if (validation) return validation;
  if (spiritFormBlocksCard(player, perk)) return fail(state, 'John Christ cannot use Cards containing “Bless” while in Spirit Form.');
  if (perk.id === 'arkane-arow' && (player.character !== 'orkk' || !player.shieldEquipped)) return fail(state, 'ARKANE AROW requires Da Orkk to have his Shield equipped.');
  if (perk.id === 'charge' && chargeTargets(state, player.id).length === 0) return fail(state, 'Krash Landin needs a visible enemy on a straight line, with a clear way and an empty Square in front of them.');
  if (perk.id === 'arm-da-wiz' && (player.character !== 'orkk' || player.shieldEquipped)) return fail(state, 'Arm da Wiz requires Da Orkk to have his Shield unequipped.');
  if (player.traitBlocked && (perk.id === 'relocate' || perk.id === 'consume-replica')) return fail(state, `Curse prevents Spectre from targeting a replica with ${perk.name}.`);
  if ((perk.id === 'relocate' || perk.id === 'consume-replica') && !spectreReplica(state, player.id)) return fail(state, `${perk.name} requires Spectre to control a replica.`);
  if (perk.id === 'kamelot-stance' && baseSquareAt(state, cellLabel(player.position))?.ownerId === player.id && baseSquareAt(state, cellLabel(player.position))?.value === 3) return fail(state, 'Kamelot Stance cannot upgrade an owned Base Square above +3 DEF.');
  beginGuardianPerkDamageAction(state);
  Object.values(state.players).forEach((entry) => { entry.rageGainLocked = false; });
  const targetingUndo = snapshotPerkTargeting(player);
  player.actionsRemaining -= 1;
  if (player.perkUsed) player.spellsingerExtraPerkUses = Math.max(0, (player.spellsingerExtraPerkUses ?? 0) - 1);
  player.perkUsed = true;
  trackChallengeCard(player, instance, 'used');
  applyPerkEffects(state, player, perk, position);
  if (state.phase === 'active') gainManaFromResolvedSpell(state, player);
  if (instance.oneTimeCopy) player.spellEcho[index] = null;
  else {
    if (index === 1) [player.spellEcho[0], player.spellEcho[1]] = [player.spellEcho[1], player.spellEcho[0]];
    if (index === 2) player.spellEcho = [player.spellEcho[2], player.spellEcho[0], player.spellEcho[1]];
  }
  attachTargetingUndo(state, player.id, targetingUndo);
  state.log.unshift(`${player.name} used ${perk.name} from Spell Echo ${position} at level ${position}; it cycled to position 1.`);
  return ok(state);
}

function validatePerkAction(state: GameState, player: PlayerState, ignorePanic = false): CommandResult | null {
  if (state.phase !== 'active') return fail(state, 'Perks can only be used during the active phase.');
  if (player.actionsRemaining <= 0) return fail(state, 'No actions remain.');
  if (player.perkUsed && (player.spellsingerExtraPerkUses ?? 0) <= 0) return fail(state, 'Only one Perk action may be used per turn.');
  if (!ignorePanic && player.hand.some((card) => card.cardId === 'panic')) return fail(state, 'Panic prevents the use of Perk Cards until Free Move Removes it.');
  return null;
}

function perkGrantsMovement(perkId: CardTypeId, level: number): boolean {
  return perkId === 'windwalker-stance'
    || perkId === 'zenith'
    || perkId === 'swiftform'
    || perkId === 'shadow-dagger'
    || perkId === 'relocate'
    || (perkId === 'blessed-prayer' && level >= 2)
    || perkId === 'decay'
    || (perkId === 'dakkoth' && level >= 3)
    || (perkId === 'barbarian-stance' && level >= 3);
}

function resolveFreeMove(state: GameState, player: PlayerState): CommandResult {
  if (player.freeMoveUsed) return fail(state, 'Free Move was already used this turn.');
  player.freeMoveUsed = true;
  const grantedMovement = effectiveMoveRange(player);
  if (player.character === 'john-christ') {
    player.johnCumulativeMovementRemaining += johnCumulativeMoveRange(player);
    if (player.spiritForm) {
      player.movementRemaining = Math.max(player.movementRemaining, 1);
      player.spiritMovementDepleted = false;
    } else player.movementRemaining = player.johnCumulativeMovementRemaining;
  } else player.movementRemaining += grantedMovement;
  const drawn = drawCards(player, 1);
  state.log.unshift(`${player.name} used Free Move, drew ${drawn} card, and gained ${grantedMovement} movement.`);
  const panicIds = player.hand.filter((card) => card.cardId === 'panic').map((card) => card.instanceId);
  if (panicIds.length > 0) {
    for (const instanceId of panicIds) removeCard(player, instanceId);
    const path = spendMovementRandomly(state, player, 'Panic', 'voluntary');
    state.log.unshift(`${player.name} Removed ${panicIds.length} Panic Status Card${panicIds.length === 1 ? '' : 's'} with Free Move and spent ${path.length} movement randomly.`);
  }
  return ok(state);
}

function applyPerkEffects(state: GameState, player: PlayerState, perk: Card, level: number) {
  if (perk.id === 'ray-of-fire') {
    player.rayOfFire = { level };
    state.phase = 'choosing-ray-of-fire-square';
    state.log.unshift(`${player.name} must choose a Square within Range for Ray of Fire.`);
    return;
  }
  if (perk.id === 'fyrestarter') {
    if (level >= 2) player.fyrestarterBurningProtection = true;
    absorbFlames(state, player.id);
    if (state.phase === 'finished' || player.hp <= 0) return;
    player.fyrestarter = { level, stage: 'offered', patchesCreated: 0, savedMovement: player.movementRemaining };
    state.phase = 'choosing-fyrestarter-dash';
    state.log.unshift(`${player.name} may Dash with Fyrestarter or keep the absorption without Dashing.`);
    return;
  }
  if (perk.id === 'lens') {
    state.lensPerk = { casterId: player.id, level };
    state.phase = 'choosing-lens-square';
    state.log.unshift(`${player.name} must choose an adjacent Square for Lens.`);
    return;
  }
  if (perk.id === 'flame-ward') {
    const castId = `${state.turn}-flame-ward-cast-${++instanceSequence}`;
    player.flameWard = { level: Math.min(3, level), triggered: false, castId };
    state.spellProjectiles.push({ id: castId, casterId: player.id, targetId: player.id,
      from: { ...player.position }, to: { ...player.position }, path: [], count: 1, damage: 0, style: 'flame-ward-cast' });
    state.log.unshift(`${player.name} activated Level ${level} Flame Ward until the start of their next turn.`);
    return;
  }
  if (perk.id === 'evocation') {
    state.spellProjectiles.push({ id: `${state.turn}-evocation-cast-${++instanceSequence}`, casterId: player.id, targetId: player.id,
      from: { ...player.position }, to: { ...player.position }, path: [], count: 1, damage: 0, style: 'evocation-cast' });
    // Level 3 must extend the Range used by Level 2 on the same activation.
    if (level >= 3) {
      player.evocationRangeBonus = (player.evocationRangeBonus ?? 0) + 1;
      player.evocationNextAttackDraws = (player.evocationNextAttackDraws ?? 0) + 1;
      state.log.unshift(`Evocation granted ${player.name} +1 Attack Range until turn end and a Card draw after their next Attack.`);
    }
    const drawn = drawCards(player, 1);
    state.log.unshift(`Evocation drew ${drawn} Card for ${player.name}.`);
    if (level >= 2) absorbFlames(state, player.id);
    return;
  }
  if (perk.id === 'zenith') {
    const movement = level >= 2 ? 2 : 1;
    player.movementRemaining += movement;
    const drawn = drawCards(player, level >= 3 ? 2 : 1);
    state.log.unshift(`${player.name} gained ${movement} Movement and drew ${drawn} with Zenith.`);
    return;
  }
  if (perk.id === 'once-upon-a-time') {
    const previousHandIds = new Set(player.hand.map((card) => card.instanceId));
    const drawn = drawCards(player, 2);
    const drawnInstanceIds = player.hand.filter((card) => !previousHandIds.has(card.instanceId)).map((card) => card.instanceId);
    if (level >= 3) {
      player.onceUponRangeBonus = (player.onceUponRangeBonus ?? 0) + 1;
      state.log.unshift(`${player.name} kept both drawn Cards and gained +1 Attack Range until turn end.`);
    } else if (drawnInstanceIds.length > 1) {
      (state as GameStateWithOnceUpon).onceUponReturn = { playerId: player.id, level, drawnInstanceIds };
      state.phase = 'choosing-once-upon-return';
      state.log.unshift(`${player.name} drew ${drawn} Cards with ${perk.name}. Choose one of those Cards to return to the top of the Deck.`);
      return;
    } else if (drawnInstanceIds.length === 1) {
      returnOnceUponCard(player, drawnInstanceIds[0]);
      state.log.unshift(`${player.name} drew one Card with ${perk.name} and returned it to the top of the Deck.`);
    }
    if (level >= 2) beginNarrativeEffect(state, player.id);
    return;
  }
  if (perk.id === 'monarch-flush-perk') {
    for (const opponent of Object.values(state.players)) {
      if (opponent.id === player.id) continue;
      opponent.hand.forEach((instance) => { instance.revealedToOpponent = true; });
    }
    state.log.unshift(`${player.name} used Monarch's Flush as a Perk and Removed it from the game.`);
    return;
  }
  if (perk.id === 'firebolt') {
    (state as GameState & { fireball?: { casterId: PlayerId; undo: PerkTargetingUndo; source: 'fireball' | 'firebolt' } | null }).fireball = { casterId: player.id, undo: snapshotPerkTargeting(player), source: 'firebolt' };
    state.phase = 'choosing-fireball-target';
    state.log.unshift(`${player.name} used Firebolt as a Perk. Choose an enemy within Range 3.`);
    return;
  }
  if (perk.id === 'portal-perk') {
    (state as GameState & { portal?: { casterId: PlayerId; undo: PerkTargetingUndo; source: 'portal' | 'portal-perk' } | null }).portal = { casterId: player.id, undo: snapshotPerkTargeting(player), source: 'portal-perk' };
    state.phase = 'choosing-portal-target';
    state.log.unshift(`${player.name} used Portal as a Perk. Choose any visible empty Square to teleport to.`);
    return;
  }
  if (perk.id === 'spellsinger-stance') {
    player.spellsingerSmartPush = true;
    player.spellsingerExtraPerkUses = Math.max(player.spellsingerExtraPerkUses ?? 0, 1);
    if (level >= 2) player.spellsingerExtraAttacks = (player.spellsingerExtraAttacks ?? 0) + 1;
    if (level >= 3) {
      if (player.discard.length > 0) state.phase = 'choosing-spellsinger-discard';
      else grantMerylinSummon(state, player.id, 'Spellsinger Stance');
    }
    state.log.unshift(`Spellsinger Stance level ${level}: ${player.name} gained Smart Push for the next successful hit and may use another Perk this turn${level >= 2 ? ', plus 1 extra Attack' : ''}${level >= 3 ? player.discard.length ? '; choose a Card from Discard, then gain Summon' : '; Discard is empty, so gained Summon without drawing' : ''}.`);
    return;
  }
  if (perk.id === 'kamelot-stance') {
    const value = recordKamelotChange(state, player);
    if (level >= 2) grantMerylinSummon(state, player.id, 'Kamelot Stance');
    if (level >= 3) beginKamelotRemoval(state, player);
    state.log.unshift(`Kamelot Stance level ${level}: ${player.name} ${value > 1 ? 'upgraded' : 'repainted'} ${cellLabel(player.position)} as her Base (+${value} DEF while defending there)${level >= 2 ? ' and gained Summon' : ''}${level >= 3 ? '; may Remove up to 2 negative Status Cards from Deck or Discard' : ''}.`);
    return;
  }
  if (perk.id === 'barbarian-stance') {
    const movementBefore = player.movementRemaining;
    spendAppleMovement(player, 1);
    player.movementRemaining = Math.max(0, player.movementRemaining - 1);
    if (player.character === 'fyrebanks') player.movementSpentThisTurn = (player.movementSpentThisTurn ?? 0) + movementBefore - player.movementRemaining;
    const attackBonus = level >= 2 ? 2 : 1;
    const previousAttackBonus = player.barbarianNextAttackBonus ?? 0;
    player.barbarianNextAttackBonus = Math.max(player.barbarianNextAttackBonus ?? 0, attackBonus);
    showStatEffect(state, player, player.movementRemaining - movementBefore, 'MOV');
    showStatEffect(state, player, player.barbarianNextAttackBonus - previousAttackBonus, 'ATT');
    if (level >= 2) grantMerylinSummon(state, player.id, 'Barbarian Stance');
    if (level >= 3) {
      player.barbarianNextAttackHeadache = true;
      player.movementAnnulledByBlessedSwiftness = false;
      player.movementRemaining = effectiveMoveRange(player);
      player.movementSpentThisTurn = 0;
    }
    state.log.unshift(`Barbarian Stance level ${level}: ${player.name} lost 1 MOV and stored +${player.barbarianNextAttackBonus} ATT for the next Attack${level >= 2 ? ', then gained Summon' : ''}${level >= 3 ? '; all MOV was restored and the next Attack will apply Headache' : ''}.`);
    return;
  }
  if (perk.id === 'windwalker-stance') {
    player.windwalkerActive = true;
    const previousBonus = player.windwalkerMoveBonus ?? 0;
    let gainedMovement = 0;
    if (level >= 2) {
      player.windwalkerMoveBonus = Math.max(previousBonus, 2);
      gainedMovement = player.windwalkerMoveBonus - previousBonus;
      grantMovement(player, gainedMovement);
    } else {
      gainedMovement = Math.min(1, Math.max(0, effectiveMoveRange(player) - player.movementRemaining));
      grantMovement(player, gainedMovement);
    }
    showStatEffect(state, player, gainedMovement, 'MOV');
    grantMerylinSummon(state, player.id, 'Windwalker Stance');
    if (level >= 3) {
      player.windwalkerUnrestrictedMovement = true;
      player.movementAnnulledByBlessedSwiftness = false;
      player.movementRemaining = Math.max(player.movementRemaining, effectiveMoveRange(player) - (player.movementSpentThisTurn ?? 0));
    }
    state.log.unshift(`Windwalker Stance level ${level}: ${player.name} ${level >= 2 ? `gained +${gainedMovement} MOV until turn end` : `restored ${gainedMovement} spent MOV`} and Summon${level >= 3 ? '; each adjacent step costs 1 MOV, may pass through enemies and Objects but not Wall Objects, must finish on an unoccupied Square, and ignores negative movement effects' : ''}.`);
    return;
  }
  if (perk.id === 'carian-stance') {
    const drawn = drawCards(player, 1);
    grantMerylinSummon(state, player.id, 'Carian Stance');
    if (level >= 2) {
      const gainedDefense = Math.max(0, 1 - (player.merylinSummonedDefenseBonus ?? 0));
      player.merylinSummonedDefenseBonus = 1;
      showStatEffect(state, player, gainedDefense, 'DEF');
    }
    if (level >= 3) player.carianReturnNextDefend = true;
    state.log.unshift(`Carian Stance level ${level}: ${player.name} drew ${drawn} Card${drawn === 1 ? '' : 's'} and gained Summon${level >= 2 ? ' with +1 DEF while Summoned' : ''}${level >= 3 ? '; the next Defend Card played will return to Hand' : ''}.`);
    return;
  }
  if (perk.id === 'replicate') {
    const extended = state as SpectreTargetingState;
    extended.spectreReplicaPlacement = { casterId: player.id, level, range: 2 + Math.max(0, level - 1), source: 'replicate', undo: null };
    state.phase = 'choosing-spirit-guardian-square';
    state.log.unshift(`Replicate level ${level}: choose an empty visible Square within Range ${extended.spectreReplicaPlacement.range}.`);
    return;
  }
  if (perk.id === 'relocate') {
    const replicas = spectreReplicas(state, player.id);
    if (replicas.length === 0) { state.log.unshift('Relocate found no replica and had no effect.'); return; }
    if (replicas.length === 1) {
      resolveSpectreRelocate(state, player, replicas[0], level);
      return;
    }
    (state as SpectreTargetingState).spectrePerkOrigin = { casterId: player.id, perkId: 'relocate', level, origin: 'replica', replicaId: replicas[0].id, undo: null };
    state.phase = 'choosing-spectre-perk-origin';
    state.log.unshift(`Relocate level ${level}: choose a replica to swap with, then confirm.`);
    return;
  }
  if (perk.id === 'shadow-dagger') {
    const replica = spectreReplica(state, player.id);
    if (!replica) {
      (state as SpectreTargetingState).spectreShadow = { casterId: player.id, level, origin: 'spectre', originPosition: { ...player.position }, trail: [], undo: null };
      state.phase = 'choosing-arkane-arow-target';
      state.log.unshift(`Shadow Dagger level ${level}: choose a horizontal, vertical, or diagonal direction from Spectre.`);
    } else {
      (state as SpectreTargetingState).spectrePerkOrigin = { casterId: player.id, perkId: 'shadow-dagger', level, origin: 'spectre', replicaId: null, undo: null };
      state.phase = 'choosing-spectre-perk-origin';
      state.log.unshift(`Shadow Dagger level ${level}: choose Spectre or her replica as the dagger origin, then confirm.`);
    }
    return;
  }
  if (perk.id === 'consume-replica') {
    const replicas = spectreReplicas(state, player.id);
    if (replicas.length === 0) { state.log.unshift('Shadow Cloak found no replica and had no effect.'); return; }
    for (const replica of replicas) state.objectPushAnimations.push({
      id: `${state.turn}-shadow-cloak-${replica.id}-${++instanceSequence}`,
      objectId: replica.id,
      from: { ...replica.position }, to: { ...replica.position }, dx: 0, dy: 0,
      collided: false, removeOnComplete: true, destroy: true, shadowDissolve: true,
    });
    state.objects = state.objects.filter((object) => !(object.kind === 'spectre-replica' && object.ownerId === player.id));
    if (player.spectreRelocateTetherReplicaId && replicas.some((replica) => replica.id === player.spectreRelocateTetherReplicaId)) player.spectreRelocateTetherReplicaId = null;
    addForcedStatusCard(state, player, 'headache', 'hand', player.id, 'perk', true);
    const removedEffects = level >= 2 ? removeNegativeHandEffects(player) : 0;
    if (level >= 3 && removedEffects > 0) {
      player.spectreAttackBonus = (player.spectreAttackBonus ?? 0) + removedEffects;
      showStatEffect(state, player, removedEffects, 'ATT');
    }
    player.spectreShadowCloakActive = true;
    state.log.unshift(`Shadow Cloak dissolved ${replicas.length} replica${replicas.length === 1 ? '' : 's'}, granted Spell Immunity until the beginning of ${player.name}'s next turn, and added Headache${level >= 2 ? `; removed ${removedEffects} negative Hand effect${removedEffects === 1 ? '' : 's'}` : ''}${level >= 3 ? ` and granted +${removedEffects} ATT until turn end` : ''}.`);
    return;
  }
  if (perk.id === 'haunt') {
    resolveSpectreHaunt(state, player, level);
    return;
  }
  if (perk.id === 'decay') {
    (state as WrecknaChoiceState).decay = { casterId: player.id, level, undo: null, remaining: 0 };
    state.phase = 'choosing-decay-target' as GamePhase;
    state.log.unshift(`Curse level ${level}: choose an enemy within Range ${effectiveAttackRange(state, player)} and line of sight.`);
    return;
  }
  if (perk.id === 'necronomicon') {
    (state as WrecknaChoiceState).necronomicon = { casterId: player.id, level, undo: null, stage: 'tomb' };
    state.phase = 'choosing-necronomicon-tomb' as GamePhase;
    state.log.unshift(`Necronomicon level ${level}: choose a Tomb to infuse as a Phylactery.`);
    return;
  }
  if (perk.id === 'sap') {
    const range = effectiveAttackRange(state, player) + (level >= 2 ? 2 : 0);
    (state as WrecknaChoiceState).sap = { casterId: player.id, level, range, undo: null };
    state.phase = 'choosing-sap-target' as GamePhase;
    state.log.unshift(`Sap level ${level}: choose an enemy within Range ${range} and line of sight.`);
    return;
  }
  if (perk.id === 'dakkoth') {
    player.dakkothRangeBonus = (player.dakkothRangeBonus ?? 0) + 1;
    (state as WrecknaChoiceState).dakkoth = { casterId: player.id, level, undo: null, stage: 'tomb' };
    state.phase = 'choosing-dakkoth-tomb-square' as GamePhase;
    state.log.unshift(`Dakkoth level 1: ${player.name} gained +1 Attack Range until the start of their next turn and must create a Tomb within Range ${effectiveAttackRange(state, player)}.`);
    return;
  }
  if (perk.id === 'lichdom') {
    if (level === 1) {
      const drawn = drawCards(player, 1);
      state.log.unshift(`Lichdom level 1: ${player.name} drew ${drawn} Card.`);
    } else {
      (state as WrecknaChoiceState).lichdom = { casterId: player.id, level, undo: null, stage: 'target' };
      state.phase = 'choosing-lichdom-target';
      state.log.unshift(`Lichdom level ${level}: choose any Object except a Column to create a Phylactery before drawing.`);
    }
    return;
  }
  if (perk.id === 'test-phylactery') {
    (state as WrecknaChoiceState).testPhylactery = { casterId: player.id, level, undo: null };
    state.phase = 'choosing-test-phylactery-target';
    state.log.unshift(`Test Phylactery level ${level}: choose any Object except a Column to infuse.`);
    return;
  }
  if (perk.id === 'spirit-guardian') {
    (state as GameState & { spiritGuardian?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null } | null }).spiritGuardian = { casterId: player.id, level, undo: null };
    state.phase = 'choosing-spirit-guardian-square';
    state.log.unshift(`Spirit Guardian level ${level}: choose an empty Square within Range ${SPIRIT_GUARDIAN_RANGE}.`);
    return;
  }
  if (perk.id === 'mind-blast') {
    state.arcaneMissle = { casterId: player.id, level, damage: 0, undo: null };
    (state as GameState & { mindBlast?: { casterId: PlayerId; level: number } | null }).mindBlast = { casterId: player.id, level };
    state.phase = 'choosing-arcane-missle-target';
    state.log.unshift(`Mind Blast level ${level}: select an enemy within Range ${effectiveAttackRange(state, player)} and line of sight.`);
    return;
  }
  if (perk.id === 'inner-peace') {
    exitSpiritForm(state, player, 'through Inner Peace');
    const handStatuses = player.hand.filter(isNegativeStatusCard);
    if (handStatuses.length > 0) {
      (state as GameState & { innerPeace?: { playerId: PlayerId; level: number } | null }).innerPeace = { playerId: player.id, level };
      state.phase = 'choosing-blessed-prayer-discard';
      state.log.unshift(`Inner Peace level 1: ${player.name} may choose 1 negative Status Card from Hand to Remove.`);
    } else completeInnerPeace(state, player, level);
    return;
  }
  if (perk.id === 'fear-the-justice') {
    enterSpiritForm(state, player, 'through Fear the Justice');
    const affectedEnemies = level >= 2
      ? enemyBodies(state, player.id).filter((body) => !state.players[body.ownerId].spectreShadowCloakActive && distance(player.position, body.position) === 1)
      : [];
    for (const enemy of affectedEnemies) {
      addForcedStatusCard(state, state.players[enemy.ownerId], 'panic', 'hand', player.id, 'perk', true);
      state.log.unshift(`Fear the Justice applied Panic to adjacent enemy ${enemy.name}.`);
    }
    if (level >= 3) {
      const discardTargets = affectedEnemies.filter((enemy) => state.players[enemy.ownerId].hand.some((card) => cardDefinition(card).kind === 'defend')).map((enemy) => enemy.ownerId);
      if (discardTargets.length > 0) {
        const [targetId, ...remainingTargetIds] = discardTargets;
        state.forceDisarm = { targetId, cardKind: 'defend', source: 'force-disarm', remainingTargetIds } as typeof state.forceDisarm & { remainingTargetIds: PlayerId[] };
        state.phase = 'choosing-force-disarm-discard';
        state.log.unshift(`Fear the Justice requires ${state.players[targetId].name} to discard 1 Defend Card.`);
      } else state.log.unshift('Fear the Justice found no Defend Cards among the affected enemies.');
    }
    return;
  }
  if (perk.id === 'blessed-prayer') {
    addBlessingCardToJohn(state, player, 'blessing-prayer', 'perk');
    if (level >= 2) {
      grantMovement(player, 1);
      showStatEffect(state, player, 1, 'MOV');
      state.log.unshift(`Blessed Prayer level 2 granted ${player.name} 1 MOV until end of turn.`);
    }
    if (level >= 3) {
      if (player.discard.length > 0) {
        state.phase = 'choosing-blessed-prayer-discard';
        state.log.unshift(`Blessed Prayer level 3: ${player.name} must choose a Card to draw from Discard.`);
      } else state.log.unshift(`Blessed Prayer level 3 found no Card in ${player.name}'s Discard.`);
    }
    return;
  }
  if (perk.id === 'preparation') {
    const consume = player.manaMode === 'consume';
    if (level >= 3) {
      const drawn = drawCards(player, 2);
      grantMana(player, 1);
      state.preparation = { casterId: player.id, consume, undo: null };
      state.phase = 'choosing-preparation-discard';
      state.log.unshift(`Preparation level 3${consume ? ' with Consume' : ''}: ${player.name} drew ${drawn} Cards and must discard any 1 Card from Hand${consume ? ' before teleporting' : ''}.`);
    } else {
      const drawn = drawCards(player, 1);
      if (level >= 2) grantMana(player, 1);
      if (consume) {
        state.preparation = { casterId: player.id, consume: true, undo: null };
        state.phase = 'choosing-preparation-teleport';
      }
      state.log.unshift(`Preparation level ${level}${consume ? ' with Consume' : ''}: ${player.name} drew ${drawn} Card${drawn === 1 ? '' : 's'}${level >= 2 ? ' and gained 1 extra Mana' : ''}${consume ? '; now choose a visible Object to swap with' : ''}.`);
    }
    return;
  }
  if (perk.id === 'arcane-missle') {
    state.arcaneMissle = { casterId: player.id, level, damage: 1 + Number(player.manaMode === 'consume'), undo: null };
    state.phase = 'choosing-arcane-missle-target';
    state.log.unshift(`Arcane Missile level ${level}: select an enemy target.`);
    return;
  }
  if (perk.id === 'chain-lightning') {
    const consume = player.manaMode === 'consume';
    state.chainLightning = { casterId: player.id, level, bounces: level + (consume ? 1 : 0), bounceRange: consume ? 2 : 1, undo: null };
    state.phase = 'choosing-chain-lightning-target';
    state.log.unshift(`Chain Lightning level ${level}: select an enemy within Range ${effectiveAttackRange(state, player)} and line of sight.`);
    return;
  }
  if (perk.id === 'magic-hand') {
    const consume = player.manaMode === 'consume';
    state.magicHand = { casterId: player.id, level, distance: level >= 3 ? boardWidth(state) + boardHeight(state) : 3, consume, targetKind: null, targetId: null, undo: null };
    state.phase = 'choosing-magic-hand-target';
    state.log.unshift(`Magic Hand level ${level}: select ${level >= 3 ? 'an Object or enemy' : 'an Object'} ${level >= 2 ? 'anywhere on the Board' : 'within Range 5'}.`);
    return;
  }
  if (perk.id === 'shizzle') {
    const consume = player.manaMode === 'consume';
    state.shizzle = { casterId: player.id, level, stepsRemaining: level >= 3 ? 3 : 2, consume, enemyUnderfoot: null, started: false, undo: null };
    state.phase = consume ? 'shizzle-move' : 'choosing-shizzle-destination';
    state.log.unshift(consume ? `Shizzle (Consume): move ${state.shizzle.stepsRemaining} times, one Square in any direction.` : `Shizzle level ${level}: select an empty destination in a direct line up to ${state.shizzle.stepsRemaining} Squares away.`);
    return;
  }
  if (perk.id === 'crane-wheel') {
    resolveCraneWheel(state, player, level);
    return;
  }
  if (perk.id === 'echo-pulse') {
    if (level >= 1) { const drawn = drawCards(player, 1); state.log.unshift(`${perk.name} level 1: ${player.name} drew ${drawn} card.`); }
    if (level >= 2) { player.actionsRemaining += 1; state.log.unshift(`${perk.name} level 2: ${player.name} gained 1 Action.`); }
    if (level >= 3) { const restored = healPlayer(state, player, 2); state.log.unshift(`${perk.name} level 3: ${player.name} restored ${restored} HP.`); }
    return;
  }
  if (perk.id === 'higround-advantage') {
    if (level >= 1) { const drawn = drawCards(player, 1); state.log.unshift(`${perk.name} level 1: ${player.name} drew ${drawn} card.`); }
    if (level >= 2) gainLightsaberStack(state, player, 'Higround Advantage');
    if (level >= 3) { player.highgroundAdvantageBuff = true; state.log.unshift(`${perk.name} level 3: Shinobi's next Attack card will return to Hand.`); }
    return;
  }
  if (perk.id === 'force-throw') {
    const canTargetPlayer = level >= 3;
    const hasObject = state.objects.some(object => !isImmovableObject(object));
    const hasEnemyPlayer = canTargetPlayer && Object.values(state.players).some((candidate) => candidate.id !== player.id);
    if (!hasObject && !hasEnemyPlayer) {
      state.log.unshift(`${perk.name} found no valid target.`);
      return;
    }
    state.forceThrow = { casterId: player.id, level, distance: level >= 2 ? 4 : 3, targetRange: 4, targetKind: null, targetId: null, undo: null };
    state.phase = 'choosing-force-throw-target';
    state.log.unshift(`${perk.name}: select ${canTargetPlayer ? 'an Object or enemy Player' : 'an Object'} to push.`);
    return;
  }
  if (perk.id === 'force-pull') {
    state.forcePull = { casterId: player.id, level, distance: level >= 2 ? 2 : 1, targetRange: level >= 2 ? 4 : 3, undo: null };
    state.phase = 'choosing-force-pull-target';
    state.log.unshift(`${perk.name}: select an enemy Player or Object to pull.`);
    return;
  }
  if (perk.id === 'encourage') {
    const drawnFromDeck = drawCards(player, 1);
    state.log.unshift(`EncouRAGE level 1: ${player.name} drew ${drawnFromDeck} Card from Deck.`);
    if (level >= 3) {
      const previousRage = player.rageStacks;
      player.rageStacks = Math.max(3, previousRage);
      state.log.unshift(`EncouRAGE level 3: ${player.name} ${previousRage < 3 ? 'set Rage to 3' : `kept ${previousRage} Rage because it was already at least 3`}.`);
    } else if (level >= 2) {
      player.rageStacks += 1;
      state.log.unshift(`EncouRAGE level 2: ${player.name} gained 1 Rage (${player.rageStacks} total).`);
    }
    if (level >= 3) {
      let recovered = 0;
      if (player.discard.length > 0) {
        const index = Math.floor(rulesRandom() * player.discard.length);
        const [card] = player.discard.splice(index, 1);
        const definition = cardDefinition(card);
        card.revealedToOpponent = definition.kind === 'status';
        takeCardIntoHand(player, card);
        if (card.cardId === 'pinned') {
          player.pinnedStacks += 1;
          player.pinnedGainedThisTurn = (player.pinnedGainedThisTurn ?? 0) + 1;
        }
        recovered = 1;
        state.log.unshift(`EncouRAGE level 3: ${player.name} randomly recovered ${definition.name} from Discard.`);
      }
      if (!recovered) state.log.unshift(`EncouRAGE level 3: ${player.name}'s Discard was empty.`);
    }
    return;
  }
  if (perk.id === 'kyk') {
    const hasAdjacentTarget = state.objects.some((object) => !isImmovableObject(object) && distance(object.position, player.position) === 1)
      || Object.values(state.players).some((enemy) => enemy.id !== player.id && distance(enemy.position, player.position) === 1);
    if (!hasAdjacentTarget) { state.log.unshift('Kyk found no adjacent Object or enemy.'); return; }
    state.forceThrow = { casterId: player.id, level, distance: level >= 2 ? 4 : 3, targetRange: 1, targetKind: null, targetId: null, undo: null };
    state.phase = 'choosing-kyk-target';
    state.log.unshift('Kyk: select an adjacent Object or enemy to push.');
    return;
  }
  if (perk.id === 'consume-rage') {
    const maxRageCost = level >= 2 ? 2 : 1;
    const rageSpent = Math.min(player.rageStacks, maxRageCost);
    if (rageSpent > 0) {
      player.rageStacks -= rageSpent;
      const healed = healPlayer(state, player, rageSpent);
      state.log.unshift(`Consume Rage removed ${rageSpent} Rage and healed ${player.name} for ${healed} HP.`);
    } else state.log.unshift(`Consume Rage could not heal ${player.name}: 1 Rage stack was required.`);
    if (level >= 3) {
      const adjacentEnemies = enemyBodies(state, player.id).filter((body) => !state.players[body.ownerId].spectreShadowCloakActive && distance(body.position, player.position) === 1);
      adjacentEnemies.forEach((enemy) => addForcedStatusCard(state, state.players[enemy.ownerId], 'exhaust', 'hand', player.id, 'perk', true));
      removeAllDebuffs(player);
      state.log.unshift(`Consume Rage level 3 added Exhaust to ${adjacentEnemies.length} adjacent enem${adjacentEnemies.length === 1 ? 'y' : 'ies'} and removed all negative Status Cards from ${player.name}.`);
    }
    return;
  }
  if (perk.id === 'charge') {
    state.charge = { casterId: player.id, level, undo: null };
    state.phase = 'choosing-charge-target';
    state.log.unshift(`Krash Landin level ${level}: select a visible enemy on a straight line.`);
    return;
  }
  if (perk.id === 'arkane-arow') {
    state.arkaneArow = { casterId: player.id, level, range: 3, undo: null };
    state.phase = 'choosing-arkane-arow-target';
    state.log.unshift(`${perk.name} level ${level}: select a Square within Range 3.`);
    return;
  }
  if (perk.id === 'arm-da-wiz') {
    const range = boardWidth(state) * boardHeight(state);
    const shields = state.objects.filter((entry) => entry.kind === 'orkk-shield' && entry.ownerId === player.id);
    const canRecall = shields.some((shield) => armDaWizPath(state, shield, player.position, range).length > 0);
    const canCreate = true;
    state.armDaWiz = { casterId: player.id, level, range, canCreate, canRecall, undo: null };
    state.phase = 'choosing-arm-da-wiz-choice';
    state.log.unshift(`${perk.name} level ${level}: choose whether to recall a Shield from anywhere on the Board or create and equip a new one.`);
    return;
  }
  if (perk.id === 'swiftform') {
    const moveBonus = level >= 2 ? 2 : 1;
    const gainedMovement = Math.max(0, moveBonus - (player.swiftformMoveBonus ?? 0));
    player.swiftformMoveBonus = moveBonus;
    player.swiftformCanPassEnemies = true;
    player.swiftformPinnedEnemyIds = [];
    if (player.freeMoveUsed) player.movementRemaining += moveBonus;
    showStatEffect(state, player, gainedMovement, 'MOV');
    if (level >= 3 && player.character === 'shinobi') {
      player.swiftformLightsaberAtTurnEnd = true;
      player.swiftformPinsPassedEnemies = true;
    }
    state.log.unshift(`Swiftform level ${level}: ${player.name} gained +${moveBonus} MOV and may move through enemies${level >= 3 ? ', applying Pinned once per enemy and gaining Lightsaber at turn end' : ''}.`);
    return;
  }
  if (perk.id === 'mind-tricks') {
    const enemyIds = (Object.keys(state.players) as PlayerId[]).filter((id) => {
      const enemy = state.players[id];
      // Some duel states have a placeholder P3 entry with the P2 character ID.
      if (id === player.id || id !== enemy.id || enemy.hp <= 0) return false;
      if (!enemy.spectreShadowCloakActive) return true;
      state.log.unshift(`Shadow Cloak made ${enemy.name} ineligible for Mind Tricks.`);
      return false;
    });
    const [enemyId, ...remainingEnemyIds] = enemyIds;
    if (!enemyId) return;
    state.mindTricks = { casterId: player.id, level, maxDiscards: level >= 3 ? 2 : 1, discarded: 0, revealedInstanceIds: [], enemyId, remainingEnemyIds, enemyDiscardsRemaining: 0, undo: null };
    state.phase = 'choosing-mind-tricks-discard';
    state.log.unshift(`Mind Tricks level ${level}: ${player.name} may reveal up to ${level >= 3 ? 2 : 1} card${level >= 3 ? 's' : ''}, or resolve it without revealing.`);
  }
}

const NEGATIVE_STATUS_CARD_IDS = new Set(CARDS.filter((card) => card.kind === 'status' && card.negative).map((card) => card.id));
export function isNegativeStatusCard(card: CardInstance): boolean {
  return NEGATIVE_STATUS_CARD_IDS.has(card.cardId === 'byrning' ? 'burning' : card.cardId);
}

function allNegativeStatusCards(player: PlayerState): CardInstance[] {
  return [...player.hand, ...player.deck, ...player.discard].filter(isNegativeStatusCard);
}

function beginKamelotRemoval(state: GameState, player: PlayerState): void {
  const candidates = allNegativeStatusCards(player);
  if (candidates.length === 0) {
    grantKamelotOverpower(state, player, 2);
    return;
  }
  (state as GameStateWithKamelotRemoval).kamelotRemoval = { playerId: player.id, remaining: 2 };
  state.phase = 'choosing-kamelot-removal';
  state.log.unshift(`${player.name} may Remove up to 2 negative Status Cards from Hand, Deck or Discard, gaining Overpower for each unused removal.`);
}

function grantKamelotOverpower(state: GameState, player: PlayerState, count: number): void {
  for (let index = 0; index < count; index++) player.hand.push({ instanceId: `${player.id}-overpower-${++instanceSequence}`, cardId: 'overpower', revealedToOpponent: true });
  if (count) state.log.unshift(`${player.name} gained ${count} Overpower Card${count === 1 ? '' : 's'} from Kamelot Stance.`);
}

function resolveKamelotRemoval(state: GameState, playerId: PlayerId, cardInstanceId: string | null): CommandResult {
  const pending = (state as GameStateWithKamelotRemoval).kamelotRemoval;
  if (state.phase !== 'choosing-kamelot-removal' || !pending || pending.playerId !== playerId || state.activePlayerId !== playerId) return fail(state, 'No Kamelot Stance removal is pending for this Player.');
  const player = state.players[playerId];
  if (cardInstanceId !== null) {
    const selected = allNegativeStatusCards(player).find((card) => card.instanceId === cardInstanceId);
    if (!selected) return fail(state, 'Choose a negative Status Card from Hand, Deck or Discard.');
    removeCard(player, selected.instanceId);
    pending.remaining -= 1;
    state.log.unshift(`${player.name} Removed ${cardDefinition(selected).name} with Kamelot Stance.`);
  }
  if (cardInstanceId === null || pending.remaining <= 0 || allNegativeStatusCards(player).length === 0) {
    grantKamelotOverpower(state, player, pending.remaining);
    (state as GameStateWithKamelotRemoval).kamelotRemoval = null;
    state.phase = 'active';
  }
  return ok(state);
}

function completeInnerPeace(state: GameState, player: PlayerState, level: number) {
  if (level >= 2) {
    const piles: Array<{ name: 'Hand' | 'Deck' | 'Discard'; cards: CardInstance[] }> = [
      { name: 'Hand', cards: player.hand },
      { name: 'Deck', cards: player.deck },
      { name: 'Discard', cards: player.discard },
    ];
    const preferredPile = piles.find((pile) => pile.cards.some(isNegativeStatusCard));
    const candidates = preferredPile?.cards.filter(isNegativeStatusCard) ?? [];
    if (preferredPile && candidates.length > 0) {
      const removed = candidates[Math.floor(rulesRandom() * candidates.length)];
      removeCard(player, removed.instanceId);
      state.log.unshift(`Inner Peace level 2 randomly Removed ${cardDefinition(removed).name} from ${player.name}'s ${preferredPile.name}.`);
    } else state.log.unshift(`Inner Peace level 2 found no additional negative Status Card to Remove.`);
  }
  if (level >= 3) {
    addBlessingCardToJohn(state, player, 'blessing-faith', 'perk');
    state.log.unshift(`Inner Peace level 3 created Blessing: Faith for ${player.name}.`);
  }
  (state as GameState & { innerPeace?: { playerId: PlayerId; level: number } | null }).innerPeace = null;
  state.phase = 'active';
}

function resolveInnerPeaceStatusChoice(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const innerPeace = (state as GameState & { innerPeace?: { playerId: PlayerId; level: number } | null }).innerPeace;
  if (state.phase !== 'choosing-blessed-prayer-discard' || !innerPeace || innerPeace.playerId !== playerId) return fail(state, 'Inner Peace is not waiting for this Player.');
  const player = state.players[playerId];
  const selected = player.hand.find((card) => card.instanceId === cardInstanceId && isNegativeStatusCard(card));
  if (!selected) return fail(state, 'Inner Peace requires a negative Status Card from Hand.');
  const name = cardDefinition(selected).name;
  removeCard(player, selected.instanceId);
  state.log.unshift(`Inner Peace level 1 Removed ${name} from ${player.name}'s Hand.`);
  completeInnerPeace(state, player, innerPeace.level);
  return ok(state);
}

function resolveSpellsingerDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  if (state.phase !== 'choosing-spellsinger-discard' || state.activePlayerId !== playerId) return fail(state, 'Spellsinger Stance is not waiting for this Player.');
  const player = state.players[playerId];
  const card = player.discard.find((card) => card.instanceId === cardInstanceId);
  if (!card) return fail(state, 'Choose a Card from your Discard.');
  const previousMoveRange = movementRangeForAdjustment(player);
  returnDiscardedCardToHand(player, cardInstanceId);
  if (cardDefinition(card).kind === 'status') card.revealedToOpponent = true;
  if (card.cardId === 'pinned') { player.pinnedStacks += 1; player.pinnedGainedThisTurn += 1; }
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  cardDrawSequence++;
  state.phase = 'active';
  state.log.unshift(`${player.name} drew ${cardDefinition(card).name} from Discard with Spellsinger Stance.`);
  grantMerylinSummon(state, playerId, 'Spellsinger Stance');
  gainManaFromResolvedSpell(state, player);
  return ok(state);
}

function resolveBlessedPrayerDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  if (state.phase !== 'choosing-blessed-prayer-discard' || state.activePlayerId !== playerId) return fail(state, 'Blessed Prayer is not waiting for this Player.');
  const player = state.players[playerId];
  const index = player.discard.findIndex((card) => card.instanceId === cardInstanceId);
  if (index < 0) return fail(state, 'Choose a Card from your Discard.');
  const [drawn] = player.discard.splice(index, 1);
  drawn.revealedToOpponent = false;
  takeCardIntoHand(player, drawn);
  state.phase = 'active';
  state.log.unshift(`${player.name} drew ${cardDefinition(drawn).name} from Discard with Blessed Prayer.`);
  return ok(state);
}

function resolveLordaeronPlacement(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const lordState = state as LordaeronGameState;
  const placement = lordState.lordaeronPlacement;
  if (state.phase !== 'choosing-base-placement' || !placement) return fail(state, 'Character placement is not active.');
  if (placement.order[placement.currentIndex] !== playerId) return fail(state, 'Another Player must place their Character first.');
  const label = cellLabel(to);
  const selectedBase = placement.availableBaseIds.find((baseId) => LORDAERON_ARENA.bases[baseId].includes(label));
  if (!selectedBase) return fail(state, 'Choose a Square on one of the highlighted unclaimed bases.');
  state.players[playerId].position = { ...to };
  placement.claims[playerId] = selectedBase;
  placement.availableBaseIds = placement.availableBaseIds.filter((baseId) => baseId !== selectedBase);
  state.log.unshift(`${state.players[playerId].name} claimed the ${selectedBase} base and deployed at ${label}.`);
  placement.currentIndex += 1;
  if (placement.currentIndex < placement.order.length) {
    state.activePlayerId = placement.order[placement.currentIndex];
    state.log.unshift(`${state.players[state.activePlayerId].name} chooses from ${placement.availableBaseIds.length} remaining base${placement.availableBaseIds.length === 1 ? '' : 's'}.`);
  } else {
    state.activePlayerId = placement.order[0];
    state.phase = 'active';
    announceActionQuest(state, 1);
    state.log.unshift(`Deployment complete. ${state.players[state.activePlayerId].name} begins the battle.`);
  }
  return ok(state);
}

function resolveViciousMockeryDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const choice = state.combatReveal?.viciousMockery;
  if (state.phase !== 'choosing-vicious-mockery' || !choice || !choice.eligible.includes(playerId) || choice.decided.includes(playerId)) return fail(state, 'This Player has no pending Vicious Mockery decision.');
  if (use) {
    const player = state.players[playerId]; const index = player.hand.findIndex((card) => card.cardId === 'vicious-mockery') >= 0 ? player.hand.findIndex((card) => card.cardId === 'vicious-mockery') : player.hand.findIndex((card) => card.cardId === 'vicious-mockery-1');
    if (index < 0) return fail(state, 'Vicious Mockery is not in this Player’s Hand.');
    const [mockery] = player.hand.splice(index, 1);
    trackChallengeCard(player, mockery, 'used');
    const bonus = cardDefinition(mockery).value; choice.applied.push(playerId); choice.appliedValues[playerId] = bonus;
    if (state.pendingAttack?.attackerId === playerId) {
      state.pendingAttack.attackValue += bonus;
      state.combatReveal!.attackTotal += bonus;
    } else state.combatReveal!.defendTotal += bonus;
    state.log.unshift(`${player.name} applied ${cardDefinition(mockery).name} for +${bonus} ${state.pendingAttack?.attackerId === playerId ? 'ATT' : 'DEF'} and Removed it from the game.`);
  }
  choice.decided.push(playerId);
  if (choice.decided.length < choice.eligible.length) return ok(state);
  const defenseCommand = choice.defenseCommand; const defenderMockery = choice.appliedValues[defenseCommand.playerId] ?? 0;
  state.combatReveal = null; state.phase = 'defending';
  return resolveDefense(state, defenseCommand, false, false, true, defenderMockery);
}

function resolveExhaustDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const exhaust = state.combatReveal?.exhaust;
  if (state.phase !== 'choosing-exhaust' || !exhaust || !exhaust.eligible.includes(playerId) || exhaust.decided.includes(playerId)) return fail(state, 'This player has no pending Exhaust decision.');
  if (use) {
    const player = state.players[playerId];
    const index = player.hand.findIndex((card) => card.cardId === 'exhaust');
    if (index < 0) return fail(state, 'There is no Exhaust Card available to attach.');
    const [card] = player.hand.splice(index, 1);
    trackChallengeCard(player, card, 'used');
    exhaust.attached.push(playerId);
    if (state.pendingAttack?.attackerId === playerId) {
      const stillExhausted = player.hand.some((card) => card.cardId === 'exhaust');
      const additionalPenalty = stillExhausted ? 2 : 1;
      state.pendingAttack.attackValue -= additionalPenalty;
      state.pendingAttack.attackModifiers = [
        ...(state.pendingAttack.attackModifiers ?? []).filter((modifier) => stillExhausted || !modifier.source.includes('Exhaust Cards in Hand')),
        { value: -2, source: 'attached Exhaust' },
      ];
      if (state.combatReveal) state.combatReveal.attackTotal -= additionalPenalty;
    }
    state.log.unshift(`${player.name} attached and Removed Exhaust for a -2 card Value modifier.`);
  }
  exhaust.decided.push(playerId);
  if (exhaust.decided.length < exhaust.eligible.length) return ok(state);
  const defenseCommand = exhaust.defenseCommand;
  const defenderAttached = exhaust.attached.includes(defenseCommand.playerId);
  state.combatReveal = null; state.phase = 'defending';
  return resolveDefense(state, defenseCommand, true, defenderAttached, true, exhaust.defenderMockery);
}

function resolveBlessingLightDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const choice = state.combatReveal?.blessingLight;
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-blessing-light' || !choice || !pending || choice.playerId !== playerId) return fail(state, 'This Player has no pending Blessing: Light decision.');
  if (use) {
    const player = state.players[playerId];
    const blessing = player.hand.find((card) => card.cardId === 'blessing-light');
    if (!blessing) return fail(state, 'Blessing: Light is not in this Player’s Hand.');
    trackChallengeCard(player, blessing, 'used');
    removeCard(player, blessing.instanceId);
    pending.blessingLightApplied = true;
    state.log.unshift(`${player.name} applied Blessing: Light for -1 to the enemy Defend Card and Removed the Blessing.`);
  } else pending.blessingLightApplied = false;
  const defenseCommand = choice.defenseCommand;
  state.combatReveal = null;
  state.phase = 'defending';
  return resolveDefense(state, defenseCommand);
}

function resolveBlessingMightDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const choice = state.combatReveal?.blessingMight;
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-blessing-might' || !choice || !pending || choice.playerId !== playerId) return fail(state, 'This Player has no pending Blessing: Might decision.');
  const player = state.players[playerId];
  if (pending.attackerWasInSpiritForm) return fail(state, 'Blessing: Might cannot be used in a combat where John participated in Spirit Form.');
  if (use) {
    const blessing = player.hand.find((card) => card.cardId === 'blessing-might');
    if (!blessing) return fail(state, 'Blessing: Might is not in this Player’s Hand.');
    trackChallengeCard(player, blessing, 'used');
    removeCard(player, blessing.instanceId);
    pending.attackValue += 2;
    pending.attackModifiers = [...(pending.attackModifiers ?? []), { value: 2, source: 'Blessing: Might' }];
    pending.blessingMightApplied = true;
    state.log.unshift(`${player.name} applied Blessing: Might for +2 ATT and Removed the Blessing.`);
  } else pending.blessingMightApplied = false;
  const defenseCommand = choice.defenseCommand;
  state.combatReveal = null;
  state.phase = 'defending';
  return resolveDefense(state, defenseCommand);
}

function resolveBlessingShieldDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const choice = state.combatReveal?.mythrilHelmet;
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-mythril-helmet' || !choice || !pending || choice.playerId !== playerId || pending.blessingShieldApplied !== undefined) return fail(state, 'This Player has no pending Blessing: Shield decision.');
  const player = state.players[playerId];
  if (player.spiritForm) return fail(state, 'Blessing: Shield cannot be used while John is in Spirit Form.');
  if (use) {
    const blessing = player.hand.find((card) => card.cardId === 'blessing-shield');
    if (!blessing) return fail(state, 'Blessing: Shield is not in this Player’s Hand.');
    trackChallengeCard(player, blessing, 'used');
    removeCard(player, blessing.instanceId);
    pending.blessingShieldApplied = true;
    pending.blessingShieldPlayerId = playerId;
    pending.blessingShieldPlayerIds = [playerId];
    pending.blessingShieldStatusPlayerIds = [playerId];
    state.log.unshift(`${player.name} applied Blessing: Shield to absorb 1 Damage from Attack Card effects and Removed the Blessing.`);
  } else pending.blessingShieldApplied = false;
  const defenseCommand = choice.defenseCommand;
  state.combatReveal = null;
  state.phase = 'defending';
  return resolveDefense(state, defenseCommand);
}

function resolveBlessingFaithDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const choice = state.combatReveal?.blessingFaith;
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-blessing-faith' || !choice || !pending || choice.playerId !== playerId) return fail(state, 'This Player has no pending Blessing: Faith decision.');
  const player = state.players[playerId];
  if (playerId === pending.attackerId ? pending.attackerWasInSpiritForm : player.spiritForm) return fail(state, 'Blessing: Faith cannot be used while John is in Spirit Form.');
  pending.blessingFaithDecidedPlayerIds = [...(pending.blessingFaithDecidedPlayerIds ?? []), playerId];
  if (use) {
    const blessing = player.hand.find((card) => card.cardId === 'blessing-faith');
    if (!blessing) return fail(state, 'Blessing: Faith is not in this Player’s Hand.');
    trackChallengeCard(player, blessing, 'used');
    removeCard(player, blessing.instanceId);
    pending.blessingFaithApplied = true;
    state.log.unshift(`${player.name} applied Blessing: Faith to negate all Damage dealt to both combatants and Removed the Blessing.`);
  }
  const defenseCommand = choice.defenseCommand;
  state.combatReveal = null;
  state.phase = 'defending';
  return resolveDefense(state, defenseCommand);
}

function resolveFeedSpiritDecision(state: GameState, playerId: PlayerId, cardInstanceId: string | null): CommandResult {
  const pending = state.pendingAttack;
  if (state.phase !== 'mana-blast-offer' || !pending?.feedSpiritOffered || pending.defenderId !== playerId) return fail(state, 'Feed the Spirit has no pending Blessing decision for this Player.');
  const john = state.players[playerId];
  if (cardInstanceId) {
    const blessing = john.hand.find((card) => card.instanceId === cardInstanceId && cardDefinition(card).name.startsWith('Blessing:'));
    if (!blessing) return fail(state, 'Choose an available Blessing Card to Remove.');
    trackChallengeCard(john, blessing, 'used');
    removeCard(john, blessing.instanceId);
    const requestedHealing = pending.feedSpiritCombatDamage ?? 0;
    const healed = healPlayer(state, john, requestedHealing);
    state.log.unshift(`Feed the Spirit Removed ${cardDefinition(blessing).name} and restored ${healed} Hit Point${healed === 1 ? '' : 's'} to ${john.name}, matching the ${requestedHealing} HP lost from combat Damage.`);
  } else state.log.unshift(`${john.name} declined to Remove a Blessing Card for Feed the Spirit.`);
  const resumePhase = pending.feedSpiritResumePhase ?? (pending.grimoireDiscardsRemaining ? 'choosing-grimoire-discard' : 'active');
  delete pending.feedSpiritOffered;
  delete pending.feedSpiritResumePhase;
  state.phase = resumePhase;
  if (resumePhase === 'mana-blast-offer' || resumePhase === 'choosing-grimoire-discard') {
    const eligibleCount = john.hand.filter((card) => !cardDefinition(card).cannotBeDiscarded).length;
    if (eligibleCount) {
      if (pending.grimoireDiscardsRemaining) pending.grimoireDiscardsRemaining = Math.min(pending.grimoireDiscardsRemaining, eligibleCount);
      return ok(state);
    }
    state.phase = 'active';
    const effect = resumePhase === 'mana-blast-offer' ? 'Mana Blast' : 'Grimoire Cleanse';
    state.log.unshift(`${john.name} has no eligible Cards left for ${effect}.`);
  }
  if (!resumesAttackChoice(state.phase)) state.pendingAttack = null;
  return ok(state);
}

function resolveMythrilHelmetDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const choice = state.combatReveal?.mythrilHelmet;
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-mythril-helmet' || !choice || !pending || choice.playerId !== playerId) return fail(state, 'This Player has no pending Mythril Helmet decision.');
  if (use) {
    const player = state.players[playerId];
    const helmet = player.hand.find((card) => card.cardId === 'mythril-helmet');
    if (!helmet) return fail(state, 'Mythril Helmet is not in this Player’s Hand.');
    trackChallengeCard(player, helmet, 'used');
    removeCard(player, helmet.instanceId);
    pending.mythrilHelmetApplied = true;
    state.log.unshift(`${player.name} applied Mythril Helmet to negate all Damage in this combat, then Removed it from the Deck.`);
  } else pending.mythrilHelmetApplied = false;
  const defenseCommand = choice.defenseCommand;
  state.combatReveal = null;
  state.phase = 'defending';
  return resolveDefense(state, defenseCommand);
}

function resolveManaBarrageDecision(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const choice = state.combatReveal?.manaBarrage;
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-mana-barrage' || !choice || !pending || choice.playerId !== playerId || pending.cardId !== 'mana-barrage') return fail(state, 'This Player has no pending Mana Barrage decision.');
  const logan = state.players[playerId];
  if (use) {
    if (logan.manaPoints < 1) return fail(state, 'Logan has no Mana Point available to apply.');
    logan.manaPoints -= 1;
    pending.manaBarrageManaApplied = true;
    state.log.unshift(`${logan.name} applied 1 Mana Point to Mana Barrage for 1 Damage during combat (${logan.manaPoints} Mana remaining).`);
  } else {
    pending.manaBarrageManaApplied = false;
    state.log.unshift(`${logan.name} kept the stored Mana and did not empower Mana Barrage.`);
  }
  const defenseCommand = choice.defenseCommand;
  state.combatReveal = null;
  state.phase = 'defending';
  return resolveDefense(state, defenseCommand);
}

function blessedMightCancelsDefenseCard(pending: PendingAttack, defenseCardId: CardTypeId | null, stage: 'before-combat' | 'during-combat' | 'after-combat' = 'before-combat'): boolean {
  if (!defenseCardId) return false;
  if (defenseCardId === 'mana-shield' && (pending.cardId === 'blessed-might' || pending.cardId === 'feint')) return true;
  // Defend pre-combat effects resolve before Attack pre-combat effects.
  // Blessed Might cannot undo their damage, modifiers, or prepared protection.
  if (pending.cardId === 'blessed-might') return stage !== 'before-combat' && !attackEffectsBlockedBy(defenseCardId);
  if (pending.cardId === 'feint') return stage === 'after-combat' && !attackEffectsBlockedBy(defenseCardId);
  return false;
}

function graveyardDefenseBonus(pending: PendingAttack, defenseCardId: CardTypeId | null): number {
  return defenseCardId === 'graveyard' ? pending.graveyardDefenseBonus ?? 0 : 0;
}

function occupiedWrecknaTomb(state: GameState, player: PlayerState): BoardObject | undefined {
  return player.character === 'wreckna' && player.hp > 0 && player.wrecknaInsideTombId
    ? state.objects.find((object) => object.kind === 'tomb' && object.id === player.wrecknaInsideTombId
      && object.position.x === player.position.x && object.position.y === player.position.y)
    : undefined;
}

export function canDefendInsideTomb(player: PlayerState, instance: CardInstance): boolean {
  const card = cardDefinition(instance);
  return card.kind === 'defend' && Boolean(player.necronomiconTombDefenseActive || card.canDefendInsideTomb);
}

function graveyardEmpoweredByTomb(state: GameState, defender: PlayerState, position: Cell): boolean {
  return state.objects.some((object) => object.kind === 'tomb'
    && distance(object.position, position) <= 1
    && (object.position.x !== position.x || object.position.y !== position.y || defender.wrecknaInsideTombId === object.id));
}

const COMBAT_CARD_IDS = new Set<CardTypeId>(['exhaust', 'vicious-mockery', 'vicious-mockery-1', 'banner', 'helmet', 'mythril-helmet', 'blessing-light', 'blessing-might', 'blessing-shield', 'blessing-faith', 'heated-debate', 'overpower']);

function overpowerTargetIsDiagonal(state: GameState): boolean {
  const pending = state.pendingAttack;
  if (!pending) return false;
  const from = pending.attackerPosition ?? state.players[pending.attackerId].position;
  const to = pending.defenderPosition ?? state.players[pending.defenderId].position;
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  return dx === dy && (dx === 1 || (dx === 2 && pending.cardId === 'excalibur'));
}

function ownedSacrificablePhylacteries(state: GameState, playerId: PlayerId): (BoardObject & { phylacteryType: PhylacteryType })[] {
  if (state.players[playerId]?.character !== 'wreckna') return [];
  return state.objects.filter((object): object is BoardObject & { phylacteryType: PhylacteryType } =>
    object.phylacteryOwnerId === playerId && Boolean(object.phylacteryType) && object.hp > 0 && !isFixedWallObject(object));
}

export function immortalitySacrificeOptions(state: GameState, playerId: PlayerId) {
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-combat-stack' || state.combatReveal?.defendCardId !== 'immortality' || pending?.defenderId !== playerId
    || pending.heatedDebateStackOnly || blessedMightCancelsDefenseCard(pending, 'immortality')) return [];
  return ownedSacrificablePhylacteries(state, playerId);
}

function calmnessProtectsFromDamage(state: GameState, pending: PendingAttack, defenseCardId: CardTypeId | null): boolean {
  return defenseCardId === 'calmness' && !blessedMightCancelsDefenseCard(pending, defenseCardId, 'during-combat')
    && pinnedCount(state.players[pending.attackerId]) > 0;
}

function combatDamageNegated(state: GameState, command: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>, resolvedDefenseCardId?: CardTypeId | null): boolean {
  const pending = state.pendingAttack;
  if (!pending) return false;
  if (pending.mythrilHelmetApplied || pending.blessingFaithApplied || (pending as BlinkPendingAttack).blinkMissed) return true;
  const defender = state.players[pending.defenderId];
  const defenseCardId = resolvedDefenseCardId !== undefined ? resolvedDefenseCardId
    : command.type === 'defend' ? defender.hand.find((card) => card.instanceId === command.cardInstanceId)?.cardId ?? null : null;
  if (blessedMightCancelsDefenseCard(pending, defenseCardId)) return false;
  if (defenseCardId === 'breezy') return pending.breezyNegatesDamage ?? [state.players[pending.attackerId], defender].some((player) => player.hand.some((card) => isBurningCard(card)));
  if (defenseCardId === 'calmness') return calmnessProtectsFromDamage(state, pending, defenseCardId);
  if (defenseCardId === 'devour') return spectreReplicas(state, defender.id).length > 0;
  if (defenseCardId === 'resurrection') return !blessedMightCancelsDefenseCard(pending, defenseCardId, 'after-combat') && !defenderCannotMove(defender) && Boolean(availableOwnedBaseSquare(state, defender));
  if (defenseCardId === 'immortality') return Boolean(pending.immortalityNegatesDamage);
  return false;
}

export function combatAttackBoostApplicable(state: GameState, command = state.pendingAttack?.combatStackDefenseCommand): boolean {
  const pending = state.pendingAttack;
  return Boolean(pending && command && !pending.mockingjayDefenseDiscarded && !state.players[pending.attackerId].brainFreezeCombatBlocked && !combatDamageNegated(state, command));
}

// Resolve a disposable copy using the real damage/status rules, including
// cancelled effects and existing protection. No optional Card is spent just
// because the Player holds it. Unresolved intrinsic choices remain possible.
function combatOptionalCardWouldHelp(state: GameState, playerId: PlayerId, cardId: CardTypeId, command: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>, defenderMockery = state.pendingAttack?.combatStackDefenderMockery ?? 0): boolean {
  const preview = structuredClone(state);
  const pending = preview.pendingAttack;
  if (!pending) return false;
  if (playerId === pending.defenderId && state.players[playerId].chargeDebuff) return false;
  const valueModifier = ['blessing-light', 'banner', 'helmet', 'vicious-mockery', 'vicious-mockery-1'].includes(cardId);
  if (valueModifier && combatDamageNegated(state, command)) return false;
  const defender = state.players[pending.defenderId];
  if (cardId === 'blessing-light' && combatDefenderProtectedFromNegativeEffects(state, defender)) return false;
  preview.phase = 'defending';
  preview.combatReveal = null;
  pending.combatStackResolved = true;
  pending.blessingFaithDecidedPlayerIds = [pending.attackerId, pending.defenderId];
  pending.blessingFaithApplied ??= false;
  pending.blessingShieldApplied ??= false;
  pending.mythrilHelmetApplied ??= false;
  pending.blessingMightApplied ??= false;
  pending.blessingLightApplied ??= false;
  const attacker = preview.players[pending.attackerId];
  // Private simultaneous choices are still unknown. Keep protection available
  // when the enemy can turn a currently blocked hit into Damage with one Card.
  if (playerId === pending.defenderId && !state.pendingAttack?.combatStackResolved
    && ((state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack
      || (!state.pendingAttack?.combatStackDefenseCommand && state.phase === 'defending')) && !attacker.brainFreezeCombatBlocked) {
    const attackBonuses = attacker.hand.map((card) => {
      if (card.cardId === 'banner') return 1;
      if (card.cardId === 'overpower') return overpowerTargetIsDiagonal(state) ? 1 : 0;
      if (card.cardId === 'vicious-mockery' || card.cardId === 'vicious-mockery-1') return cardDefinition(card).value;
      if (card.cardId === 'blessing-might' && !attacker.spiritForm && !pending.attackerWasInSpiritForm) return 2;
      if (card.cardId === 'blessing-light' && command.type === 'defend' && !attacker.spiritForm && !pending.attackerWasInSpiritForm
        && !combatDefenderProtectedFromNegativeEffects(preview, preview.players[pending.defenderId])) return 1;
      return 0;
    });
    if (attacker.character === 'wreckna' && attacker.movementRemaining > 0 && activeWrecknaPhylactery(preview, attacker.id, 'might')) attackBonuses.push(1);
    pending.attackValue += Math.max(0, ...attackBonuses);
  }
  // Mana Barrage's intrinsic Mana choice can still cause Damage after the
  // Combat Cards are selected, so protection is useful if it can be paid for.
  pending.manaBarrageManaApplied ??= pending.cardId === 'mana-barrage'
    && attacker.manaPoints > 0 && !attacker.brainFreezeCombatBlocked;
  const sequence = instanceSequence;
  combatForecastDepth++;
  try {
    const run = (use: boolean): CombatCardForecast | null => {
      const copy = structuredClone(preview);
      const attack = copy.pendingAttack!;
      const forecast: CombatCardForecast = { damage: {}, statuses: {}, objectHp: {} };
      let defenseMockery = defenderMockery;
      combatCardForecasts.set(copy, forecast);
      if (use) {
        const held = copy.players[playerId].hand.find((card) => card.cardId === cardId);
        if (held) removeCard(copy.players[playerId], held.instanceId);
        if (cardId === 'blessing-shield') {
          attack.blessingShieldApplied = true;
          attack.blessingShieldPlayerIds = [...new Set([...(attack.blessingShieldPlayerIds ?? []), playerId])];
          attack.blessingShieldStatusPlayerIds = [...new Set([...(attack.blessingShieldStatusPlayerIds ?? []), playerId])];
        } else if (cardId === 'mythril-helmet') attack.mythrilHelmetApplied = true;
        else if (cardId === 'blessing-faith') attack.blessingFaithApplied = true;
        else if (cardId === 'blessing-light') attack.blessingLightApplied = true;
        else if (cardId === 'helmet') attack.combatStackDefenderHelmet = true;
        else if (cardId === 'banner') attack.combatStackDefenderBanner = true;
        else if (held && (cardId === 'vicious-mockery' || cardId === 'vicious-mockery-1')) defenseMockery += cardDefinition(held).value;
      }
      instanceSequence = sequence;
      const result = resolveDefense(copy, command, true, attack.combatStackDefenderAttachedExhaust ?? false, true, defenseMockery);
      if (!result.ok || (!result.state.combatReveal?.deferredAfterCombatState && result.state.pendingAttack && !result.state.pendingAttack.combatResolutionCommitted)) return null;
      forecast.objectHp = Object.fromEntries(copy.objects.map((object) => [object.id, object.hp]));
      forecast.winnerId = result.state.combatReveal?.combatWinnerId;
      return forecast;
    };
    const without = run(false);
    const withProtection = run(true);
    if (!without || !withProtection) return true;
    const preventsDamage = (id: PlayerId) => (without.damage[id] ?? 0) > (withProtection.damage[id] ?? 0);
    if (cardId === 'mythril-helmet') return preventsDamage(playerId);
    // Protection can also save an Object that Redirect would otherwise spend.
    const preservesObject = preview.objects.some((object) => (withProtection.objectHp[object.id] ?? 0) > (without.objectHp[object.id] ?? 0));
    if (valueModifier) return without.winnerId !== withProtection.winnerId
      || (without.damage[pending.defenderId] ?? 0) !== (withProtection.damage[pending.defenderId] ?? 0)
      || (without.statuses[pending.defenderId] ?? 0) !== (withProtection.statuses[pending.defenderId] ?? 0)
      || preservesObject;
    return preservesObject || (cardId === 'blessing-shield'
      ? preventsDamage(playerId) || (without.statuses[playerId] ?? 0) > (withProtection.statuses[playerId] ?? 0)
      : preventsDamage(pending.attackerId) || preventsDamage(pending.defenderId));
  } finally {
    instanceSequence = sequence;
    combatForecastDepth--;
  }
}

function combatCardApplicable(state: GameState, player: PlayerState, card: CardInstance, defenseCommand: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>): boolean {
  const pending = state.pendingAttack;
  if (!pending || !COMBAT_CARD_IDS.has(card.cardId)) return false;
  if (pending.heatedDebateStackOnly && !['heated-debate', 'overpower'].includes(card.cardId)) return false;
  const attacker = player.id === pending.attackerId;
  if (attacker && pending.mockingjayDefenseDiscarded) return false;
  if (attacker && player.brainFreezeCombatBlocked) return false;
  if (!attacker && player.chargeDebuff) return false;
  if (card.cardId === 'overpower') return attacker && overpowerTargetIsDiagonal(state) && combatAttackBoostApplicable(state, defenseCommand);
  if (card.cardId === 'heated-debate') return player.hp > 0 && (!attacker || defenseCommand.type === 'defend');
  if (attacker && ['banner', 'vicious-mockery', 'vicious-mockery-1', 'blessing-might', 'blessing-light'].includes(card.cardId)
    && !combatAttackBoostApplicable(state, defenseCommand)) return false;
  // Taking the Hit gives the Defender no played Card to modify or protect with
  // a Combat Card. The Attacker may still use any otherwise-applicable option.
  if (!attacker && defenseCommand.type === 'pass-defense') return false;
  if (card.cardId === 'helmet') return !attacker && defenseCommand.type === 'defend' && combatOptionalCardWouldHelp(state, player.id, card.cardId, defenseCommand);
  if (card.cardId === 'exhaust') {
    const currentValue = attacker ? state.combatReveal?.attackTotal ?? pending.attackValue : state.combatReveal?.defendTotal ?? 0;
    if (currentValue <= 0) return false;
  }
  if (card.cardId === 'blessing-light') return attacker && defenseCommand.type === 'defend' && !pending.attackerWasInSpiritForm && combatOptionalCardWouldHelp(state, player.id, card.cardId, defenseCommand);
  if (card.cardId === 'blessing-might') return attacker && !pending.attackerWasInSpiritForm;
  if (card.cardId.startsWith('blessing-') && (player.spiritForm || (attacker && pending.attackerWasInSpiritForm))) return false;
  if (card.cardId === 'blessing-shield' && player.id === pending.defenderId && pending.blessedBlockResolved && !pending.blessingShieldHeldBeforeBlessedBlock) return false;
  if (card.cardId === 'blessing-shield' || card.cardId === 'mythril-helmet' || card.cardId === 'blessing-faith') return combatOptionalCardWouldHelp(state, player.id, card.cardId, defenseCommand);
  if (!attacker && ['banner', 'vicious-mockery', 'vicious-mockery-1'].includes(card.cardId)) return combatOptionalCardWouldHelp(state, player.id, card.cardId, defenseCommand);
  return true;
}

export function applicableCombatCardInstanceIds(state: GameState, playerId: PlayerId): string[] {
  const pending = state.pendingAttack;
  const defenseCommand = pending?.combatStackDefenseCommand;
  if (!pending || pending.combatResolutionCommitted || !defenseCommand || ![pending.attackerId, pending.defenderId].includes(playerId)) return [];
  const player = state.players[playerId];
  return player.hand.filter((card) => combatCardApplicable(state, player, card, defenseCommand)).map((card) => card.instanceId);
}

export type CombatStackSelection = string[] | { immortalityPhylacteryId: string };
export type GameStateWithCombatStack = GameState & { combatStackSelections?: Partial<Record<PlayerId, CombatStackSelection>> };

function beginMultiplayerCombatStack(state: GameState, command: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>, narrationOnly = false): CommandResult {
  const pending = state.pendingAttack!;
  pending.heatedDebateStackOnly = narrationOnly;
  const defender = state.players[pending.defenderId];
  const defendCard = command.type === 'defend' ? defender.hand.find((card) => card.instanceId === command.cardInstanceId) : null;
  pending.combatStackDefenseCommand = command;
  pending.combatStackPreCombatResolved = true;
  const attacker = state.players[pending.attackerId];
  const defendDefinition = defendCard ? cardDefinition(defendCard) : null;
  const revealedDefendTotal = defendDefinition && defendCard
    ? (defendDefinition.id === 'mana-baryer' && defender.shieldEquipped ? 5 : cardBaseValue(defendCard)
      + (defender.character === 'shinobi' && defender.lightsaberBuff && !defender.traitBlocked ? 1 : 0)
      + (defender.character === 'orkk' && defender.shieldEquipped ? 1 : 0))
      + graveyardDefenseBonus(pending, defendDefinition.id)
      + defenseCardValueBonus(defender, defendDefinition.id, blessedMightCancelsDefenseCard(pending, defendDefinition.id), state)
      + ownedDefenseBonus(defender, state, pending.defenderPosition)
      + (defender.merylinSummonActive ? defender.merylinSummonedDefenseBonus ?? 0 : 0)
      + spiritGuardianDefenseBonus(state, defender)
      - spiritGuardianEnemyPenalty(state, defender)
      + tacticianDefenseBonus(state, defender, defendDefinition.id, defender.position, blessedMightCancelsDefenseCard(pending, defendDefinition.id))
      + (defendDefinition.id === 'double-jump' ? pinnedCount(attacker) : 0)
      + mythrilHelmetDefenseBonus(defender)
      - Number(defender.hand.some((card) => card.cardId === 'exhaust'))
    : 0;
  state.combatReveal = {
    attackCardId: pending.cardId,
    defendCardId: defendCard?.cardId ?? null,
    attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value,
    attackTotal: pending.attackValue,
    defendBase: defendCard ? cardBaseValue(defendCard) : 0,
    defendTotal: Math.max(0, revealedDefendTotal),
    attackModifiers: pending.attackModifiers,
    defendModifiers: [
      ...(defendCard && defender.mortalKombatChampion ? [{ value: 1, source: FINAL_CHAMPION_STATUS }] : []),
      ...(defendDefinition && tacticianDefenseBonus(state, defender, defendDefinition.id, defender.position, blessedMightCancelsDefenseCard(pending, defendDefinition.id)) ? [tacticianDefenseModifier(state, defender.position)] : []),
    ],
    expiresAt: Date.now() + 86_400_000,
    acknowledged: [],
  };
  state.phase = 'choosing-combat-stack';
  const combatants = [pending.attackerId, pending.defenderId];
  const stackState = state as GameStateWithCombatStack;
  stackState.combatStackSelections = Object.fromEntries(combatants.filter((id) => applicableCombatCardInstanceIds(state, id).length === 0
    && immortalitySacrificeOptions(state, id).length === 0
    && !(!narrationOnly && id === pending.attackerId && combatAttackBoostApplicable(state) && state.players[id].character === 'wreckna' && state.players[id].movementRemaining > 0 && activeWrecknaPhylactery(state, id, 'might'))).map((id) => [id, []]));
  state.log.unshift('Attack and Defend Cards were revealed. Both Players now choose Combat Cards privately.');
  if (combatants.every((id) => stackState.combatStackSelections?.[id])) return resolveMultiplayerCombatStack(state, stackState.combatStackSelections);
  return ok(state);
}

export function resolveMultiplayerCombatStack(state: GameState, selections: Partial<Record<PlayerId, CombatStackSelection>>): CommandResult {
  if (hasPendingPerkChoice(state)) return fail(state, 'Resolve the drawn PERK Card choice before continuing.');
  const pending = state.pendingAttack;
  const defenseCommand = pending?.combatStackDefenseCommand;
  if (state.phase !== 'choosing-combat-stack' || !pending || !defenseCommand) return fail(state, 'No multiplayer Combat Stack is awaiting selections.');
  delete (state as GameStateWithCombatStack).combatStackSelections;
  const applied: Partial<Record<PlayerId, CardTypeId[]>> = {};
  let defenderAttachedExhaust = false;
  let defenderMockery = 0;
  const selectedByPlayer = new Map<PlayerId, CardInstance[]>();
  let sacrifice: ReturnType<typeof immortalitySacrificeOptions>[number] | undefined;
  // Both private choices must be checked against the same revealed combat.
  // Applying the first choice can otherwise make the second look redundant.
  for (const playerId of [pending.attackerId, pending.defenderId]) {
    const player = state.players[playerId];
    const choice = selections[playerId] ?? [];
    if (!Array.isArray(choice)) {
      sacrifice = immortalitySacrificeOptions(state, playerId).find((object) => object.id === choice.immortalityPhylacteryId);
      if (!sacrifice) return fail(state, 'That Phylactery is not available to sacrifice.');
      selectedByPlayer.set(playerId, []);
      continue;
    }
    const selectedIds = [...new Set(choice)];
    if (selectedIds.length > 1) return fail(state, `${player.name} may apply only one Combat Card per combat.`);
    const selectedCards = selectedIds.map((instanceId) => player.hand.find((card) => card.instanceId === instanceId));
    if (selectedCards.some((card) => !card || !combatCardApplicable(state, player, card, defenseCommand))) return fail(state, `${player.name} selected an unavailable Combat Card.`);
    selectedByPlayer.set(playerId, selectedCards as CardInstance[]);
  }
  if (sacrifice) {
    pending.immortalityNegatesDamage = true;
    destroyObject(state, sacrifice.id, pending.defenderId, 'Immortality');
    const { phylacteryType: type } = sacrifice;
    state.log.unshift(`${state.players[pending.defenderId].name} sacrificed a Phylactery of ${type[0].toUpperCase()}${type.slice(1)} for Immortality.`);
  }
  for (const playerId of [pending.attackerId, pending.defenderId]) {
    const player = state.players[playerId];
    const selectedCards = selectedByPlayer.get(playerId)!;
    applied[playerId] = selectedCards.map((card) => card!.cardId);
    for (const card of selectedCards) {
      trackChallengeCard(player, card, 'used');
      removeCard(player, card.instanceId);
      if (card.cardId === 'vicious-mockery' || card.cardId === 'vicious-mockery-1') {
        const bonus = cardDefinition(card).value;
        if (playerId === pending.attackerId) { pending.attackValue += bonus; pending.attackModifiers = [...(pending.attackModifiers ?? []), { value: bonus, source: cardDefinition(card).name }]; }
        else defenderMockery = bonus;
      } else if (card.cardId === 'banner' || card.cardId === 'overpower') {
        if (playerId === pending.attackerId) { pending.attackValue += 1; pending.attackModifiers = [...(pending.attackModifiers ?? []), { value: 1, source: cardDefinition(card).name }]; }
        else pending.combatStackDefenderBanner = true;
      } else if (card.cardId === 'helmet') {
        pending.combatStackDefenderHelmet = true;
      } else if (card.cardId === 'exhaust') {
        if (playerId === pending.attackerId) {
          const stillExhausted = player.hand.some((heldCard) => heldCard.cardId === 'exhaust');
          pending.attackValue -= stillExhausted ? 2 : 1;
          pending.attackModifiers = [
            ...(pending.attackModifiers ?? []).filter((modifier) => stillExhausted || !modifier.source.includes('Exhaust Cards in Hand')),
            { value: -2, source: 'attached Exhaust' },
          ];
        }
        else defenderAttachedExhaust = true;
      } else if (card.cardId === 'blessing-might') {
        pending.attackValue += 2; pending.attackModifiers = [...(pending.attackModifiers ?? []), { value: 2, source: 'Blessing: Might' }]; pending.blessingMightApplied = true;
      } else if (card.cardId === 'blessing-light') pending.blessingLightApplied = true;
      else if (card.cardId === 'blessing-shield') {
        pending.blessingShieldApplied = true;
        pending.blessingShieldPlayerId ??= playerId;
        pending.blessingShieldPlayerIds = [...new Set([...(pending.blessingShieldPlayerIds ?? []), playerId])];
        pending.blessingShieldStatusPlayerIds = [...new Set([...(pending.blessingShieldStatusPlayerIds ?? []), playerId])];
      }
      else if (card.cardId === 'blessing-faith') pending.blessingFaithApplied = true;
      else if (card.cardId === 'mythril-helmet') pending.mythrilHelmetApplied = true;
    }
  }
  if (pending.blessingLightApplied && combatDefenderProtectedFromNegativeEffects(state, state.players[pending.defenderId])) {
    pending.blessingLightApplied = false;
    state.log.unshift(`${combatProtectionName(state)} prevented Blessing: Light from reducing the defender's Block Value.`);
  }
  if (!pending.heatedDebateStackOnly) {
    pending.blessingMightApplied ??= false;
    pending.blessingLightApplied ??= false;
    pending.blessingShieldApplied ??= false;
    pending.blessingFaithApplied ??= false;
    pending.mythrilHelmetApplied ??= false;
    pending.blessingFaithDecidedPlayerIds = [pending.attackerId, pending.defenderId];
  }
  pending.combatStackResolved = true;
  pending.combatStackDefenderAttachedExhaust = defenderAttachedExhaust;
  pending.combatStackDefenderMockery = defenderMockery;
  pending.combatStackApplied = applied;
  pending.heatedDebatePlayerIds = [pending.attackerId, pending.defenderId].filter((id) => applied[id]?.includes('heated-debate'));
  state.combatReveal = null;
  state.phase = 'defending';
  state.log.unshift(`Extra Combat Cards: ${[pending.attackerId, pending.defenderId].map((id) => `${state.players[id].name}: ${(applied[id] ?? []).map((cardId) => cardDefinition({ instanceId: '', cardId }).name).join(', ') || 'none'}`).join(' · ')}.`);
  return resolveDefense(state, defenseCommand, !pending.heatedDebateStackOnly, defenderAttachedExhaust, !pending.heatedDebateStackOnly, defenderMockery);
}

function submitLocalCombatStackChoice(state: GameState, playerId: PlayerId, choice: CombatStackSelection): CommandResult {
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-combat-stack' || !pending?.combatStackDefenseCommand) return fail(state, 'No Combat Stack selection is available.');
  const combatants = [pending.attackerId, pending.defenderId];
  if (!combatants.includes(playerId)) return fail(state, 'Only Players in this combat may choose a Combat Card.');
  const localState = state as GameStateWithCombatStack;
  localState.combatStackSelections ??= {};
  if (localState.combatStackSelections[playerId]) return fail(state, 'This Player already locked their Combat Card choice.');
  if (!Array.isArray(choice)) {
    if (!immortalitySacrificeOptions(state, playerId).some((object) => object.id === choice.immortalityPhylacteryId)) return fail(state, 'That Phylactery is not available to sacrifice.');
  } else if (choice.length) {
    const card = state.players[playerId].hand.find((entry) => entry.instanceId === choice[0]);
    if (!card || !combatCardApplicable(state, state.players[playerId], card, pending.combatStackDefenseCommand)) return fail(state, 'That Combat Card is not applicable.');
  }
  localState.combatStackSelections[playerId] = choice;
  if (combatants.every((id) => localState.combatStackSelections?.[id])) {
    const selections = localState.combatStackSelections;
    delete localState.combatStackSelections;
    return resolveMultiplayerCombatStack(state, selections);
  }
  state.log.unshift(`${state.players[playerId].name} locked a private Combat Card choice.`);
  return ok(state);
}

export type OrderedPreCombatAttack = PendingAttack & {
  tombBlockUsedInsideTomb?: boolean;
  preCombatLog?: string[];
  defensePreCombatResolved?: boolean;
  attackPreCombatResolved?: boolean;
  preCombatDefenseCommand?: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>;
};

function attackEffectsBlockedBy(defenseCardId: CardTypeId | null): boolean {
  return defenseCardId !== null && ['block', 'da-blokk', 'spellblock', 'blessed-block', 'tomb-block', 'decisive-block', 'block-with-flames'].includes(defenseCardId);
}

function cleanseCanDispel(state: GameState, pending: PendingAttack, defenseCardId: CardTypeId | null): boolean {
  return pending.cardId === 'cleanse' && !pending.defenderTombId && !attackEffectsBlockedBy(defenseCardId)
    && !combatDefenderProtectedFromNegativeEffects(state, state.players[pending.defenderId]);
}

function isUndefendedTombAttack(pending: PendingAttack, command: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>): boolean {
  return Boolean(pending.defenderTombId) && command.type === 'pass-defense';
}

function consumeAttackRage(attacker: PlayerState, pending: PendingAttack): number {
  if (attacker.character !== 'orkk') return 0;
  const rageSpent = pending.rageSpent ?? 0;
  attacker.rageStacks = Math.max(0, attacker.rageStacks - rageSpent);
  return rageSpent;
}

// Intrinsic choices resume here, before Reveal and optional Combat Cards.
function resolveOrderedPreCombat(state: GameState, command: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>): CommandResult | null {
  const pending = state.pendingAttack as OrderedPreCombatAttack;
  pending.preCombatDefenseCommand = command;
  const defender = state.players[pending.defenderId];
  const attacker = state.players[pending.attackerId];
  const defenseCardId = command.type === 'defend' ? defender.hand.find((card) => card.instanceId === command.cardInstanceId)!.cardId : null;
  const defenseEffectsCancelled = blessedMightCancelsDefenseCard(pending, defenseCardId);
  const defenderCombatPosition = pending.defenderPosition ?? defender.position;
  const attackerCombatPosition = pending.attackerPosition ?? attacker.position;
  if (!pending.defensePreCombatResolved) {
    pending.defensePreCombatResolved = true;
    if (defenseCardId === 'mana-shield' && !defenseEffectsCancelled && defender.manaPoints > 0) {
      const mana = defender.manaPoints;
      defender.manaPoints = 0;
      defender.manaShieldAbsorption = mana;
      pending.manaShieldCreated = true;
      state.log.unshift(`Mana Shield converted ${mana} Mana into Damage absorption for ${defender.name} (${defender.manaShieldAbsorption} total).`);
    }
    if (defenseCardId === 'tomb-block') pending.tombBlockUsedInsideTomb = Boolean(occupiedWrecknaTomb(state, defender));
    if (defenseCardId === 'breezy' && !defenseEffectsCancelled) {
      const burning = defender.hand.some((card) => isBurningCard(card)) ? defender
        : attacker.hand.some((card) => isBurningCard(card)) ? attacker : null;
      pending.breezyNegatesDamage = Boolean(burning);
      if (burning) {
        const cards = burning.hand.filter((card) => isBurningCard(card));
        for (const card of cards) removeCard(burning, card.instanceId);
        state.log.unshift(`Breezy Removed ${cards.length} Burning Card${cards.length === 1 ? '' : 's'} from ${burning.name} and negates all Damage to ${defender.name} during this combat.`);
      }
    }
    if (defenseCardId === 'fire-shield' && !defenseEffectsCancelled) {
      absorbFlames(state, defender.id);
      if (attacker.hp <= 0) {
        if (command.type === 'defend') {
          discardFromHand(defender, command.cardInstanceId, 'used');
          if (defender.carianReturnNextDefend) {
            defender.carianReturnNextDefend = false;
            returnDiscardedCardToHand(defender, command.cardInstanceId);
          }
        }
        resolveEvocationAttackDraw(state, attacker);
        if (pending.generatesMana) gainManaFromResolvedSpell(state, attacker);
        consumeAttackRage(attacker, pending);
        state.pendingAttack = null;
        state.phase = state.winner ? 'finished' : 'active';
        return ok(state);
      }
    }
    if (defenseCardId === 'redirect' && !defenseEffectsCancelled && defender.character === 'merylin') {
      const preparedObjectIds = state.objects
        .filter((object) => isRedirectObject(object) && distance(object.position, defenderCombatPosition) === 1)
        .slice(0, 3)
        .map((object) => object.id);
      pending.redirect = { usedObjectIds: [], effectDamageRedirected: false, statusRedirected: false };
      (pending.redirect as typeof pending.redirect & { preparedObjectIds: string[] }).preparedObjectIds = preparedObjectIds;
      state.log.unshift(`Redirect prepared ${preparedObjectIds.length} adjacent Object${preparedObjectIds.length === 1 ? '' : 's'} to absorb combat Damage, Attack Card effect Damage, and an applied Status in order.`);
    }
    if (defenseCardId === 'graveyard' && !defenseEffectsCancelled) {
      pending.graveyardDefenseBonus = graveyardEmpoweredByTomb(state, defender, defenderCombatPosition) ? 1 : 0;
      state.log.unshift(pending.graveyardDefenseBonus
        ? `Graveyard has Value 4 because ${defender.name} is adjacent to or inside a Tomb.`
        : `Graveyard remains Value 3 because ${defender.name} is not adjacent to or inside a Tomb.`);
    }

    if (!defenseEffectsCancelled && (defenseCardId === 'thorns' || (defenseCardId === 'flurry-defensive-strikes' && distance(defenderCombatPosition, attackerCombatPosition) === 1))) {
      const damageEventStart = state.objectPushAnimations.length;
      const dealt = dealCombatCardEffectDamage(state, attacker, 1, defender.id, 'defense');
      if (defenseCardId === 'thorns') {
        // Snapshot the defending form and origin before subsequent combat effects.
        const thorns = { spirit: Boolean(pending.defenderWasInSpiritForm ?? defender.spiritForm), source: { ...defenderCombatPosition } };
        const damageEvent = state.objectPushAnimations.slice(damageEventStart).find(event => event.damage?.playerId === attacker.id);
        if (damageEvent) damageEvent.thorns = thorns;
        else state.objectPushAnimations.push({ id: state.turn + '-thorns-' + state.objectPushAnimations.length + '-' + state.log.length, objectId: '', from: { ...attackerCombatPosition }, to: { ...attackerCombatPosition }, dx: 0, dy: 0, collided: false, thorns });
      }
      if (defenseCardId === 'flurry-defensive-strikes') {
        for (const event of state.objectPushAnimations.slice(damageEventStart)) {
          if (event.damage?.playerId === attacker.id) event.damage.presentationTiming = 'flurry';
        }
      }
      state.log.unshift(`${cardDefinition({ instanceId: '', cardId: defenseCardId }).name} dealt ${dealt} Damage before combat.`);
      if (attacker.hp <= 0) {
        if (command.type === 'defend') {
          discardFromHand(defender, command.cardInstanceId, 'used');
          if (defender.carianReturnNextDefend) {
            defender.carianReturnNextDefend = false;
            returnDiscardedCardToHand(defender, command.cardInstanceId);
          }
        }
        resolveEvocationAttackDraw(state, attacker);
        if (pending.generatesMana) gainManaFromResolvedSpell(state, attacker);
        consumeAttackRage(attacker, pending);
        state.pendingAttack = null;
        state.phase = state.winner ? 'finished' : 'active';
        return ok(state);
      }
    }
  }
  if (pending.attackPreCombatResolved) return null;
  updateImmolateAttackValue(state);
  const attackEffectsCancelled = attackEffectsBlockedBy(defenseCardId);
  if (attackEffectsCancelled) {
    if (pending.cardId === 'bone-chill') {
      const meleeBonus = pending.attackModifiers?.find((modifier) => modifier.source === 'Bone Chill · melee');
      if (meleeBonus) {
        pending.attackValue -= meleeBonus.value;
        pending.attackModifiers = pending.attackModifiers?.filter((modifier) => modifier !== meleeBonus);
      }
    }
    if (pending.cardId === 'lightbringer') {
      const highGround = pending.attackModifiers?.find((modifier) => modifier.source.includes('Lightbringer') && modifier.source.includes('High Ground'));
      if (highGround) {
        const cancelledBonus = highGround.value / 2;
        pending.attackValue -= cancelledBonus;
        highGround.value -= cancelledBonus;
        highGround.source = 'High Ground advantage';
      }
    }
    pending.attackPreCombatResolved = true;
    state.log.unshift(`${cardDefinition({ instanceId: '', cardId: defenseCardId! }).name} cancelled ${cardDefinition({ instanceId: '', cardId: pending.cardId }).name}'s pre-combat effects.`);
    return null;
  }
  if (cleanseCanDispel(state, pending, defenseCardId)) {
    const blessings = defender.hand.filter(isBlessingCard);
    const buffsRemoved = dispelActiveBuffs(defender);
    for (const card of blessings) removeCard(defender, card.instanceId);
    if (pending.manaShieldCreated) delete pending.manaShieldCreated;
    if (buffsRemoved || blessings.length) {
      state.log.unshift(`Cleanse dispelled positive effects on ${defender.name} before combat.`);
    }
  }
  if (pending.cardId === 'bone-chill') {
    if (defender.hand.some((card) => card.cardId === 'grave-chill')) {
      const healed = healPlayer(state, attacker, 1);
      restoreAttackMovement(state, attacker, 'Bone Chill');
      state.log.unshift(`Bone Chill restored ${healed} HP because ${defender.name} is Chilled.`);
    } else if (!combatDefenderProtectedFromNegativeEffects(state, defender)
      && !blessingShieldBlocksCombatStatus(state, defender, 'grave-chill')
      && addForcedStatusCard(state, defender, 'grave-chill', 'discard', attacker.id, 'attack', true)) {
      state.log.unshift(`Bone Chill added Grave Chill to ${defender.name}'s Discard before combat.`);
    }
    if (defender.hp <= 0) {
      // The normal five-copy status cap can turn an excess copy into lethal Damage.
      if (command.type === 'defend') {
        discardFromHand(defender, command.cardInstanceId, 'used');
        if (defender.carianReturnNextDefend) {
          defender.carianReturnNextDefend = false;
          returnDiscardedCardToHand(defender, command.cardInstanceId);
        }
      }
      resolveEvocationAttackDraw(state, attacker);
      if (pending.generatesMana) gainManaFromResolvedSpell(state, attacker);
      consumeAttackRage(attacker, pending);
      state.pendingAttack = null;
      state.phase = state.winner ? 'finished' : 'active';
      return ok(state);
    }
  }
  if (pending.cardId === 'immolate-improved') {
    pending.attackPreCombatResolved = true;
    resolveImmolateFlames(state, attacker, defender);
    updateImmolateAttackValue(state);
    if (defender.hp <= 0 || attacker.hp <= 0) {
      if (command.type === 'defend') {
        discardFromHand(defender, command.cardInstanceId, 'used');
        if (defender.carianReturnNextDefend) {
          defender.carianReturnNextDefend = false;
          returnDiscardedCardToHand(defender, command.cardInstanceId);
        }
      }
      resolveEvocationAttackDraw(state, attacker);
      if (pending.generatesMana) gainManaFromResolvedSpell(state, attacker);
      state.pendingAttack = null;
      state.phase = state.winner ? 'finished' : 'active';
      return ok(state);
    }
  }
  if (pending.cardId === 'arch-beam' && (pending.fyrePoints ?? 0) > 0) {
    pending.attackValue += pending.fyrePoints!;
    (pending.attackModifiers ??= []).push({ value: pending.fyrePoints!, source: 'Arch Beam · Focus Lens FP' });
    state.log.unshift(`Focus Lens applied ${pending.fyrePoints} FP to Arch Beam in this combat.`);
  }
  if (pending.cardId === 'lightbringer') {
    const lightbringer = pending as LightbringerPendingAttack;
    if (!lightbringer.lightbringerSwapResolved) {
      lightbringer.lightbringerDefenseCommand = command;
      state.phase = 'choosing-lightbringer-swap' as GamePhase;
      state.log.unshift('Defender pre-combat effects resolved. Lightbringer may now swap positions.');
      return ok(state);
    }
  }
  if (pending.cardId === 'drain-strength' && !pending.defenderTombId) {
    const lockedDefenseId = command.type === 'defend' ? command.cardInstanceId : null;
    const available = defender.hand.filter((card) => card.instanceId !== lockedDefenseId && cardDefinition(card).kind === 'defend' && !cardDefinition(card).cannotBeDiscarded);
    pending.attackPreCombatResolved = true;
    if (!combatDefenderProtectedFromNegativeEffects(state, defender) && available.length > 0) {
      state.forceDisarm = { targetId: defender.id, cardKind: 'defend', source: 'drain-strength' } as unknown as typeof state.forceDisarm;
      state.phase = 'choosing-force-disarm-discard';
      state.log.unshift('Drain Strength: discard another Defend Card from Hand; the played Defend Card is already committed.');
      return ok(state);
    }
    if (available.length === 0) {
      pending.attackValue -= 2;
      (pending.attackModifiers ??= []).push({ value: -2, source: 'Drain Strength pre-combat: no remaining Defend Card' });
      if (!combatDefenderProtectedFromNegativeEffects(state, defender)
        && !preventShinobiStatus(state, defender, "Drain Strength's MOV theft")) {
        const previousRange = movementRangeForAdjustment(defender);
        defender.hexMovementPenalty = (defender.hexMovementPenalty ?? 0) + 2;
        defender.hexMovementStolenBy ??= {};
        defender.hexMovementStolenBy[attacker.id] = (defender.hexMovementStolenBy[attacker.id] ?? 0) + 2;
        adjustUnspentMovementForRangeChange(defender, previousRange);
        attacker.hexMovementBonus = (attacker.hexMovementBonus ?? 0) + 2;
        grantMovement(attacker, 2);
        showStatEffect(state, defender, -2, 'MOV');
        showStatEffect(state, attacker, 2, 'MOV');
        state.log.unshift('Drain Strength applied base Value 1 and stole 2 MOV after Defender pre-combat effects.');
      }
    }
  }
  applyHexBeforeCombat(state, command);
  if (pending.cardId === 'sting') restoreAttackMovement(state, attacker, 'Sting');
  const escalationDamage = pending.cardId === 'escalation' && (defender.removedDeck?.at(-1)?.cardId === 'headache' || defender.hand.some((card) => card.cardId === 'headache'));
  const dragonClawsDamage = pending.cardId === 'dragon-claws' && defender.hand.some((card) => isBurningCard(card));
  if (escalationDamage || dragonClawsDamage) {
    pending.attackPreCombatResolved = true;
    const negated = combatDamageNegated(state, command, defenseCardId);
    if (negated) recordCombatDamageBlocked(state, defender, 1);
    const dealt = negated ? 0 : dealCombatCardEffectDamage(state, defender, 1, attacker.id, 'attack');
    state.log.unshift(dragonClawsDamage ? `Dragon Claws dealt ${dealt} Damage before combat because ${defender.name} is Burning.` : `(Escalation) dealt ${dealt} Damage before combat because Headache was in ${defender.name}'s Hand or on top of their Removed Deck.`);
    if (defender.hp <= 0) {
      if (command.type === 'defend') {
        discardFromHand(defender, command.cardInstanceId, 'used');
        if (defender.carianReturnNextDefend) {
          defender.carianReturnNextDefend = false;
          returnDiscardedCardToHand(defender, command.cardInstanceId);
        }
      }
      resolveEvocationAttackDraw(state, attacker);
      if (pending.generatesMana) gainManaFromResolvedSpell(state, attacker);
      consumeAttackRage(attacker, pending);
      state.pendingAttack = null;
      state.phase = state.winner ? 'finished' : 'active';
      return ok(state);
    }
  }
  if (pending.cardId === 'fistbolt' && attacker.character === 'orkk' && attacker.rageStacks === 0) {
    attacker.rageStacks = 1;
    if (!attacker.traitBlocked && !isUndefendedTombAttack(pending, command)) {
      pending.attackValue += 1;
      pending.rageSpent = (pending.rageSpent ?? 0) + 1;
      (pending.attackModifiers ??= []).push({ value: 1, source: 'Fistbolt pre-combat Rage', kind: 'rage' });
    }
    state.log.unshift('Fistbolt generated 1 Rage after Defender pre-combat effects.');
  }

  pending.attackPreCombatResolved = true;
  return null;
}

function applyHexBeforeCombat(state: GameState, command: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>) {
  const pending = state.pendingAttack as (PendingAttack & { hexMovementApplied?: boolean }) | null;
  if (!pending || pending.cardId !== 'hex' || pending.hexMovementApplied) return;
  pending.hexMovementApplied = true;
  const defenseCardId = command.type === 'defend'
    ? state.players[pending.defenderId].hand.find((card) => card.instanceId === command.cardInstanceId)?.cardId ?? null
    : null;
  if (defenseCardId && attackEffectsBlockedBy(defenseCardId)) {
    state.log.unshift(`${cardDefinition({ instanceId: '', cardId: defenseCardId }).name} cancelled Hex's MOV restoration.`);
    return;
  }
  const attacker = state.players[pending.attackerId];
  restoreAttackMovement(state, attacker, 'Hex');
}

function restoreAttackMovement(state: GameState, player: PlayerState, source: string): void {
  const restored = Math.min(1, Math.max(0, effectiveMoveRange(player) - player.movementRemaining));
  if (restored <= 0) return;
  player.movementRemaining += restored;
  player.movementSpentThisTurn = Math.max(0, (player.movementSpentThisTurn ?? 0) - restored);
  showStatEffect(state, player, restored, 'MOV');
  state.log.unshift(`${source} restored ${restored} MOV to ${player.name}.`);
}

function applyTombBlockAfterCombat(state: GameState, defender: PlayerState) {
  const pending = state.pendingAttack as (PendingAttack & { tombBlockResolved?: boolean }) | null;
  if (!pending || pending.tombBlockResolved || defender.character !== 'wreckna') return;
  pending.tombBlockResolved = true;
  if ((pending as OrderedPreCombatAttack).tombBlockUsedInsideTomb ?? Boolean(pending.defenderTombId || occupiedWrecknaTomb(state, defender))) {
    state.log.unshift(`Tomb Block was used from inside a Tomb; no adjacent Tomb was created.`);
    return;
  }
  const adjacentSquares: Cell[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if (!dx && !dy) continue;
    const position = { x: defender.position.x + dx, y: defender.position.y + dy };
    if (position.x < 1 || position.x > boardWidth(state) || position.y < 0 || position.y >= boardHeight(state)) continue;
    if (Object.values(state.players).some((player) => player.position.x === position.x && player.position.y === position.y)) continue;
    const object = state.objects.find((entry) => entry.position.x === position.x && entry.position.y === position.y);
    if (object && isFixedWallObject(object)) continue;
    adjacentSquares.push(position);
  }
  const unoccupiedSquares = adjacentSquares.filter((position) => !state.objects.some((object) => object.position.x === position.x && object.position.y === position.y));
  const nonTombSquares = adjacentSquares.filter((position) => !state.objects.some((object) => object.kind === 'tomb' && object.position.x === position.x && object.position.y === position.y));
  const phylacterySafeSquares = nonTombSquares.filter((position) => !state.objects.some((object) => object.position.x === position.x && object.position.y === position.y && Boolean(object.phylacteryType)));
  const prioritizedSquares = unoccupiedSquares.length > 0 ? unoccupiedSquares : phylacterySafeSquares.length > 0 ? phylacterySafeSquares : nonTombSquares.length > 0 ? nonTombSquares : adjacentSquares;
  const tombSquare = prioritizedSquares.length > 0 ? prioritizedSquares[Math.floor(combatRandom() * prioritizedSquares.length)] : null;
  if (tombSquare) {
    const replacedObject = state.objects.find((object) => object.position.x === tombSquare.x && object.position.y === tombSquare.y);
    if (replacedObject) destroyObject(state, replacedObject.id, defender.id, 'Tomb Block');
    createWrecknaTomb(state, defender.id, tombSquare);
  } else state.log.unshift(`${defender.name} could not create a Tomb because no eligible adjacent Square was available.`);
}

function resolveWrecknaMightChoice(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-combat-stack' || !pending || pending.attackerId !== playerId) return fail(state, 'Phylactery of Might is not available in this Combat Stack.');
  if (pending.heatedDebateStackOnly && use) return fail(state, 'This choice is only for Narration Combat Cards.');
  if (!use) return ok(state);
  const player = state.players[playerId];
  if (!combatAttackBoostApplicable(state)) return fail(state, 'Phylactery of Might cannot increase Damage while this combat negates all Damage.');
  if (player.brainFreezeCombatBlocked) return fail(state, 'Brain Freeze prevents this Player from using Combat Effects this turn.');
  if (player.character !== 'wreckna' || !activeWrecknaPhylactery(state, playerId, 'might')) return fail(state, 'Phylactery of Might is not active.');
  if (player.movementRemaining < 1) return fail(state, 'Phylactery of Might requires 1 unspent MOV.');
  const localState = state as GameStateWithCombatStack;
  if (localState.combatStackSelections?.[playerId] !== undefined) return fail(state, 'This Player already locked a Combat Stack choice.');
  spendAppleMovement(player, 1);
  player.movementRemaining -= 1;
  pending.attackValue += 1; pending.wrecknaMightApplied = true;
  pending.attackModifiers = [...(pending.attackModifiers ?? []), { value: 1, source: 'Phylactery of Might (1 MOV)' }];
  state.combatReveal!.attackTotal += 1;
  state.log.unshift(`${player.name} spent 1 MOV on Phylactery of Might for +1 Attack Value.`);
  return submitLocalCombatStackChoice(state, playerId, []);
}

/** Every Attack on a character starts here, so Phylactery of Wisdom is offered whatever the Attack came through. */
function beginDefenseChoice(state: GameState, defender: PlayerState): void {
  if (defender.character === 'wreckna' && activeWrecknaPhylactery(state, defender.id, 'wisdom')) {
    (state as WrecknaChoiceState).wrecknaWisdom = { playerId: defender.id };
    state.phase = 'wreckna-wisdom-offer';
    state.log.unshift(`Phylactery of Wisdom may draw 1 Card before ${defender.name} chooses a Defend Card.`);
  } else state.phase = 'defending';
}

export function wrecknaWisdomPaymentAction(hand: readonly CardInstance[], card: CardInstance): 'discard' | 'remove' | null {
  const definition = cardDefinition(card);
  if (definition.kind === 'status') return 'remove';
  if (definition.cannotBeDiscarded) return null;
  const automatic = firstAutomaticDiscardCard(hand);
  return !automatic || automatic.instanceId === card.instanceId ? 'discard' : null;
}

function resolveWrecknaWisdomChoice(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const extended = state as WrecknaChoiceState;
  if (state.phase !== 'wreckna-wisdom-offer' || extended.wrecknaWisdom?.playerId !== playerId) return fail(state, 'Phylactery of Wisdom is not awaiting this choice.');
  if (!use) { extended.wrecknaWisdom = null; state.phase = 'defending'; return ok(state); }
  const player = state.players[playerId];
  if (!activeWrecknaPhylactery(state, playerId, 'wisdom')) return fail(state, 'Phylactery of Wisdom is no longer active.');
  const drawn = drawCards(player, 1);
  if (drawn < 1) { extended.wrecknaWisdom = null; state.phase = 'defending'; state.log.unshift(`Phylactery of Wisdom found no Card to draw.`); return ok(state); }
  // A drawn PERK Card only becomes a Hand Card once its Perk is chosen.
  if (!player.perkMode?.pendingChoices && !player.hand.some((card) => wrecknaWisdomPaymentAction(player.hand, card))) {
    extended.wrecknaWisdom = null; state.phase = 'defending';
    state.log.unshift(`${player.name} drew 1 Card with Phylactery of Wisdom and gains no DEF without an eligible Card to discard or Remove.`);
    return ok(state);
  }
  state.phase = 'wreckna-wisdom-discard';
  state.log.unshift(`${player.name} drew 1 Card with Phylactery of Wisdom and must discard 1 Card or Remove a Status Card before defending.`);
  return ok(state);
}

function resolveWrecknaWisdomDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  if (state.phase !== 'wreckna-wisdom-discard' || extended.wrecknaWisdom?.playerId !== playerId) return fail(state, 'Phylactery of Wisdom is not awaiting a Card choice.');
  const player = state.players[playerId];
  const card = player.hand.find((entry) => entry.instanceId === cardInstanceId);
  const payment = card ? wrecknaWisdomPaymentAction(player.hand, card) : null;
  if (!card || !payment) return fail(state, 'Choose an eligible discard or a Status Card to Remove.');
  if (payment === 'remove') {
    removeCard(player, cardInstanceId);
    if (card.cardId === 'hot-potato') {
      const potato = questPhases(state).hotPotato;
      if (potato?.carrierId === playerId) {
        potato.carrierId = null;
        state.log.unshift(`${player.name} returned the Hot Potato to the center of the arena.`);
      }
    }
  } else discardFromHand(player, cardInstanceId, 'discarded');
  extended.wrecknaWisdom = null; state.phase = 'defending';
  if (state.pendingAttack) state.pendingAttack.wisdomDefenseBonus = 1;
  state.log.unshift(`${player.name} ${payment === 'remove' ? 'Removed' : 'discarded'} ${cardDefinition(card).name}, gained +1 DEF in this combat and may now choose a Defend Card.`);
  return ok(state);
}

type YamatoChoiceState = GameState & { yamato?: { defenderId: PlayerId; defenseCommand: Extract<GameCommand, { type: 'defend' }> } | null };
export function prepareOracleDefense(state: GameState, pending: PendingAttack) {
  const defender = state.players[pending.defenderId];
  if (defender.character !== 'merylin' || pending.defenderBody === 'replica') return;
  const oracles = defender.hand.filter((card) => card.cardId === 'oracle');
  if (oracles.length === 0) return;
  const position = pending.defenderPosition ?? defender.position;
  const bannerBonus = !(state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack
    && !defender.chargeDebuff && defender.hand.some((card) => card.cardId === 'banner') ? 1 : 0;
  const summonBonus = defender.merylinSummonActive ? defender.merylinSummonedDefenseBonus ?? 0 : 0;
  const bonuses = defenseCardValueBonus(defender, 'oracle', false, state) + ownedDefenseBonus(defender, state, position)
    + spiritGuardianDefenseBonus(state, defender) + bannerBonus + summonBonus;
  pending.oracleInstanceId = oracles.reduce((best, card) => cardBaseValue(card) > cardBaseValue(best) ? card : best).instanceId;
  const required = oracles.filter((card) => cardBaseValue(card) + bonuses >= 3);
  if (required.length > 0) pending.oracleRequiredInstanceIds = required.map((card) => card.instanceId);
}

export function requiredOracleDefenses(state: GameState): string[] {
  const pending = state.pendingAttack;
  if (!pending?.oracleRequiredInstanceIds || pending.mockingjayDefenseDiscarded || state.players[pending.defenderId].chargeDebuff === 'stun') return [];
  const hand = state.players[pending.defenderId].hand;
  return pending.oracleRequiredInstanceIds.filter((id) => hand.some((card) => card.instanceId === id && card.cardId === 'oracle'));
}

export function canRevealWithOracle(state: GameState, playerId: PlayerId): boolean {
  const pending = state.pendingAttack;
  return state.phase === 'defending' && pending?.defenderId === playerId && !pending.oracleAttackRevealed
    && Boolean(pending.oracleInstanceId && state.players[playerId].hand.some((card) => card.instanceId === pending.oracleInstanceId && card.cardId === 'oracle'))
    && requiredOracleDefenses(state).length === 0;
}

function resolveOracleReveal(state: GameState, playerId: PlayerId): CommandResult {
  if (!canRevealWithOracle(state, playerId)) return fail(state, 'Oracle cannot reveal an Attack Card now.');
  const pending = state.pendingAttack!;
  const defender = state.players[playerId];
  const oracle = defender.hand.find((card) => card.instanceId === pending.oracleInstanceId)!;
  trackChallengeCard(defender, oracle, 'used');
  oracle.oracleValue = cardBaseValue(oracle) + 1;
  revealCardToOpponent(state, playerId, oracle.instanceId);
  pending.oracleAttackRevealed = true;
  state.log.unshift(`${defender.name} revealed Oracle and saw ${cardDefinition({ instanceId: '', cardId: pending.cardId }).name}. Oracle gained +1 Defend Value and cannot Defend against this Attack.`);
  return ok(state);
}

function yamatoAttackStillInRange(state: GameState, pending: PendingAttack, defenderPosition: Cell): boolean {
  if (pending.lensAttack) return distance(pending.lensAttack.position, defenderPosition) <= 2;
  const attacker = state.players[pending.attackerId];
  const origin = pending.attackerPosition ?? attacker.position;
  const attackDistance = distance(origin, defenderPosition);
  if (pending.cardId === 'dragon-claws') return attackDistance === 1 && attackDistance <= effectiveAttackRange(state, attacker);
  if (pending.cardId !== 'excalibur') return attackDistance <= effectiveAttackRange(state, attacker);
  const dx = Math.abs(defenderPosition.x - origin.x);
  const dy = Math.abs(defenderPosition.y - origin.y);
  return attackDistance <= 2 && (dx === 0 || dy === 0 || dx === dy);
}

type BlinkPendingAttack = PendingAttack & {
  blinkDefenseCommand?: Extract<GameCommand, { type: 'defend' }>;
  blinkMoveResolved?: boolean;
  blinkMissed?: boolean;
  blinkManaSpent?: number;
  blinkOrigin?: Cell;
  blinkDestination?: Cell;
};
type BlinkCombatReveal = CombatReveal & { blinkTeleport?: { defenderId: PlayerId; from: Cell; to: Cell; missed: boolean } };
export function blinkHandCostEligible(state: GameState, card: CardInstance,
  playedBlinkInstanceId = (state.pendingAttack as BlinkPendingAttack | null)?.blinkDefenseCommand?.cardInstanceId): boolean {
  return card.instanceId !== playedBlinkInstanceId && card.cardId !== 'pinned' && !cardDefinition(card).cannotBeDiscarded;
}

export function blinkTeleportRange(state: GameState, player: PlayerState): number {
  return player.blinkRangeBoosted || effectiveAttackRange(state, player) > 2 ? 3 : 2;
}

export function blinkDestinationValid(state: GameState, player: PlayerState, to: Cell): boolean {
  return to.x >= 1 && to.x <= boardWidth(state) && to.y >= 0 && to.y < boardHeight(state)
    && distance(player.position, to) <= blinkTeleportRange(state, player)
    && !Object.values(state.players).some(entry => entry.hp > 0 && distance(entry.position, to) === 0)
    && !state.objects.some(entry => distance(entry.position, to) === 0)
    && hasLineOfSight(state, player.position, to);
}

function hasBlinkDestination(state: GameState, player: PlayerState): boolean {
  const range = blinkTeleportRange(state, player);
  for (let x = player.position.x - range; x <= player.position.x + range; x++) {
    for (let y = player.position.y - range; y <= player.position.y + range; y++) {
      if (blinkDestinationValid(state, player, { x, y })) return true;
    }
  }
  return false;
}

function resolveYamatoMove(state: GameState, playerId: PlayerId, to: Cell | null): CommandResult {
  const extended = state as YamatoChoiceState;
  const choice = extended.yamato;
  const pending = state.pendingAttack;
  if ((state.phase as string) !== 'choosing-yamato-move' || !choice || !pending || choice.defenderId !== playerId || pending.defenderId !== playerId) return fail(state, 'Yamato is not waiting for this movement choice.');
  const defender = state.players[playerId];
  if (to) {
    if (distance(defender.position, to) !== 1) return fail(state, 'Yamato may move exactly 1 adjacent Square.');
    if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return fail(state, 'That Square is outside the Board.');
    if (Object.values(state.players).some((player) => player.id !== defender.id && player.hp > 0 && player.position.x === to.x && player.position.y === to.y) || state.objects.some((object) => object.position.x === to.x && object.position.y === to.y)) return fail(state, 'Yamato requires an empty destination Square.');
    if (diagonalMovementBlockedByObject(state, defender.position, to)) return fail(state, 'An Object blocks that diagonal movement.');
    if (isForbiddenHighGroundAscent(state, defender.position, to)) return fail(state, 'Yamato cannot climb onto High Ground from that direction.');
    const origin = { ...defender.position };
    moveCharacterTo(state, defender, to, [to], true);
    pending.defenderPosition = { ...to };
    defender.visualMovement = { from: origin, path: [{ ...to }], sourceCardId: 'yamato', fastRun: true };
    recordQuestMovement(state, defender.id, 1, false, to);
    markCharacterMoved(defender, 'own-card');
    state.log.unshift(`${defender.name} moved from ${cellLabel(origin)} to ${cellLabel(to)} with Yamato before combat.`);
  } else state.log.unshift(`${defender.name} chose not to move with Yamato.`);
  (pending as PendingAttack & { yamatoMoveResolved?: boolean }).yamatoMoveResolved = true;
  extended.yamato = null;
  if (yamatoAttackStillInRange(state, pending, defender.position)) {
    state.phase = 'defending';
    return resolveDefense(state, choice.defenseCommand);
  }

  const defenseInstance = defender.hand.find((card) => card.instanceId === choice.defenseCommand.cardInstanceId && card.cardId === 'yamato');
  if (!defenseInstance) return fail(state, 'Yamato is no longer in the defender\'s Hand.');
  discardFromHand(defender, defenseInstance.instanceId, 'used');
  let defendCardReturnedToHand = false;
  if (defender.carianReturnNextDefend) {
    defender.carianReturnNextDefend = false;
    defendCardReturnedToHand = returnDiscardedCardToHand(defender, defenseInstance.instanceId);
    if (defendCardReturnedToHand) state.log.unshift(`Carian Stance returned Yamato to ${defender.name}'s Hand after combat.`);
  }
  grantMerylinSummon(state, defender.id, 'Yamato');
  state.phase = 'active';
  state.log.unshift(`Combat forfeited: out of range. ${defendCardReturnedToHand ? 'The Attack Card was discarded; Carian Stance returned Yamato to Hand' : 'Both revealed Cards were discarded'}; ordinary post-combat effects did not trigger, but Yamato granted Summon.`);
  const visibleState = structuredClone(state);
  resolveEvocationAttackDraw(state, state.players[pending.attackerId]);
  state.pendingAttack = null;
  scorePendingDiscards(state);
  const deferredAfterCombatState = JSON.stringify(state);
  const attackCard = cardDefinition({ instanceId: '', cardId: pending.cardId });
  (visibleState as GameState & { combatReveal: CombatReveal & { forfeitReason?: string; defendCardReturnedToHand?: boolean } }).combatReveal = {
    attackCardId: pending.cardId,
    defendCardId: 'yamato',
    attackBase: attackCard.value,
    attackTotal: pending.attackValue,
    defendBase: 2,
    defendTotal: 2 + finalChampionCombatBonus(defender),
    attackModifiers: pending.attackModifiers ?? [],
    defendModifiers: defender.mortalKombatChampion ? [{ value: 1, source: FINAL_CHAMPION_STATUS }] : [],
    combatDamage: 0,
    forfeitReason: 'Combat forfeited: out of range',
    defendCardReturnedToHand,
    expiresAt: Date.now() + 10_000,
    acknowledged: [],
    deferredAfterCombatState,
  };
  return ok(visibleState);
}

type LightbringerPendingAttack = PendingAttack & {
  lightbringerSwapResolved?: boolean;
  lightbringerDefenseCommand?: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>;
};

function resolveLightbringerSwapDecision(state: GameState, playerId: PlayerId, swap: boolean): CommandResult {
  const objectChoice = (state as ObjectLightbringerState).objectLightbringer;
  if ((state.phase as string) === 'choosing-lightbringer-swap' && objectChoice) {
    if (objectChoice.playerId !== playerId) return fail(state, 'Lightbringer is not awaiting this Player\'s decision.');
    const attacker = state.players[playerId];
    const card = attacker.hand.find((entry) => entry.instanceId === objectChoice.cardInstanceId);
    if (!card) return fail(state, 'Lightbringer is no longer in Hand.');
    (state as ObjectLightbringerState).objectLightbringer = null;
    state.phase = 'active';
    return resolveObjectAttack(state, attacker, card, objectChoice.objectId, objectChoice.origin, objectChoice.range, swap, objectChoice.lensAttack);
  }
  const pending = state.pendingAttack as LightbringerPendingAttack | null;
  if ((state.phase as string) !== 'choosing-lightbringer-swap' || !pending?.lightbringerDefenseCommand || pending.attackerId !== playerId) return fail(state, 'Lightbringer is not awaiting this Player\'s decision.');
  const attacker = state.players[pending.attackerId];
  const defender = state.players[pending.defenderId];
  const swapPreventedByDefense = swap && combatDefenderProtectedFromNegativeEffects(state, defender);
  if (swapPreventedByDefense) state.log.unshift(`${combatProtectionName(state)} prevented Lightbringer from moving ${defender.name}.`);
  if (swap && !swapPreventedByDefense) {
    const attackerReplica = attackingSpectreReplica(state, pending);
    const defenderReplica = pending.defenderTombId ? state.objects.find((object) => object.id === pending.defenderTombId) : attackedSpectreReplica(state, pending);
    if (pending.attackerBody === 'replica' && !attackerReplica) return fail(state, 'The attacking replica no longer exists.');
    if (pending.defenderBody === 'replica' && !defenderReplica) return fail(state, 'The attacked replica no longer exists.');
    const attackerOrigin = { ...(attackerReplica?.position ?? attacker.position) };
    const defenderOrigin = { ...(defenderReplica?.position ?? defender.position) };
    const oldHighGround = pending.attackModifiers?.find((modifier) => modifier.source.includes('Lightbringer') && modifier.source.includes('High Ground'))?.value ?? 0;
    if (attackerReplica) {
      moveBoardObject(state, attackerReplica, defenderOrigin);
      state.objectPushAnimations.push({ id: `${state.turn}-lightbringer-swap-object-${attackerReplica.id}-${++instanceSequence}`, objectId: attackerReplica.id, from: attackerOrigin, to: defenderOrigin, dx: 0, dy: 0, collided: false, fastSwap: true });
    }
    else {
      moveCharacterTo(state, attacker, defenderOrigin, [defenderOrigin], true);
      markCharacterMoved(attacker, 'own-card');
      attacker.visualMovement = { from: attackerOrigin, path: [{ ...defenderOrigin }], kind: 'lightbringer-swap' };
    }
    if (defenderReplica) {
      moveBoardObject(state, defenderReplica, attackerOrigin);
      state.objectPushAnimations.push({ id: `${state.turn}-lightbringer-swap-object-${defenderReplica.id}-${++instanceSequence}`, objectId: defenderReplica.id, from: defenderOrigin, to: attackerOrigin, dx: 0, dy: 0, collided: false, fastSwap: true });
    }
    else {
      moveCharacterTo(state, defender, attackerOrigin);
      markCharacterMoved(defender, 'enemy-ability');
      defender.visualMovement = { from: defenderOrigin, path: [{ ...attackerOrigin }], kind: 'lightbringer-swap' };
    }
    pending.attackerPosition = { ...(attackerReplica?.position ?? attacker.position) };
    pending.defenderPosition = { ...(defenderReplica?.position ?? defender.position) };
    const newHighGround = highGroundAttackValueBonus(state, { ...attacker, position: pending.attackerPosition }, pending.defenderPosition) * 2;
    pending.attackValue += newHighGround - oldHighGround;
    pending.attackModifiers = [
      ...(pending.attackModifiers ?? []).filter((modifier) => !(modifier.source.includes('Lightbringer') && modifier.source.includes('High Ground'))),
      ...(newHighGround ? [{ value: newHighGround, source: 'Lightbringer · High Ground ×2' }] : []),
    ];
    state.log.unshift(`Lightbringer swapped ${attackerReplica ? `${attacker.name}'s attacking replica` : attacker.name} and ${defenderReplica ? `${defender.name}'s attacked replica` : defender.name} after the Defend Card was chosen.`);
  } else if (!swap) state.log.unshift(`${attacker.name} declined Lightbringer's position swap.`);
  pending.lightbringerSwapResolved = true;
  const defenseCommand = pending.lightbringerDefenseCommand;
  delete pending.lightbringerDefenseCommand;
  state.phase = 'defending';
  return resolveDefense(state, defenseCommand);
}

function resolveDefense(state: GameState, command: Extract<GameCommand, { type: 'defend' | 'pass-defense' }>, exhaustResolved = false, defenderAttachedExhaust = false, mockeryResolved = false, defenderMockery = 0): CommandResult {
  const pending = state.pendingAttack;
  const preCombatLogStart = state.log.length;
  if (state.phase !== 'defending' || !pending) return fail(state, 'There is no attack to defend.');
  if (pending.defenderId !== command.playerId) return fail(state, 'Only the targeted player may respond.');
  if (pending.combatResolutionCommitted) return ok(state);
  const defender = state.players[command.playerId];
  // Intrinsic choices can resume a combat after its private stack was resolved.
  const fullStackResolved = pending.combatStackResolved && !pending.heatedDebateStackOnly && Boolean(pending.combatStackDefenseCommand);
  if (fullStackResolved) {
    exhaustResolved = true;
    mockeryResolved = true;
    defenderAttachedExhaust = pending.combatStackDefenderAttachedExhaust ?? defenderAttachedExhaust;
    defenderMockery = pending.combatStackDefenderMockery ?? defenderMockery;
  }
  if (command.type === 'defend' && defender.chargeDebuff === 'stun') return fail(state, 'Stun prevents using Defend Cards. Take the Hit.');
  const requiredOracles = requiredOracleDefenses(state);
  if (requiredOracles.length > 0 && (command.type === 'pass-defense' || !requiredOracles.includes(command.cardInstanceId))) {
    return fail(state, 'Oracle began this combat with 3 or more DEF and must be used to Defend.');
  }
  if (command.type === 'defend' && command.cardInstanceId === pending.oracleInstanceId && pending.oracleAttackRevealed) return fail(state, 'Oracle revealed this Attack Card and cannot Defend against it.');
  const attackingUndefendedTomb = isUndefendedTombAttack(pending, command);
  if (attackingUndefendedTomb && pending.rageSpent) {
    // The declaration shows the boosted value Wreckna would face if he defended.
    // Strip it before pre-combat and clear the Rage budget for any card effects.
    pending.attackValue -= pending.rageSpent;
    pending.rageSpent = 0;
    pending.attackModifiers = pending.attackModifiers?.filter((modifier) =>
      modifier.kind !== 'rage' && !/^(?:\d+ Rage(?: Stacks?)?|Fistbolt pre-combat Rage)$/.test(modifier.source));
    state.log.unshift('Wreckna declined to defend. Da Orkk kept his Rage and attacked the Tomb without its bonus.');
  }
  if (command.type === 'defend') {
    const selectedDefense = defender.hand.find((card) => card.instanceId === command.cardInstanceId);
    if (!selectedDefense || cardDefinition(selectedDefense).kind !== 'defend') return fail(state, 'That Defend card is not in the hand.');
    const defenderInsideTomb = Boolean(defender.wrecknaInsideTombId && state.objects.some((object) => object.id === defender.wrecknaInsideTombId && object.kind === 'tomb'));
    if (defenderInsideTomb && !canDefendInsideTomb(defender, selectedDefense)) return fail(state, 'Only Defend Cards usable from inside a Tomb may Defend this Attack.');
    if (spiritFormBlocksCard(defender, cardDefinition(selectedDefense))) return fail(state, 'John Christ cannot use Cards containing “Bless” while in Spirit Form.');
    const forcedBlocks = soulStrikeForcedCards(defender, 'defend');
    if (requiredOracles.length === 0 && forcedBlocks.length > 0 && !forcedBlocks.some((card) => card.instanceId === selectedDefense.instanceId)) return fail(state, 'Soul Strike requires a marked Block Card to be used first, or you may take the hit.');
    if (selectedDefense.cardId === 'not-a-shinobi') {
      if (blessedMightCancelsDefenseCard(pending, selectedDefense.cardId, 'after-combat') || pending.heatedDebatePlayerIds?.includes(pending.attackerId)) delete pending.shinobiProtection;
      else pending.shinobiProtection ??= { prevented: false };
    }
    if (pending.cardId === 'mockingjay' && attackEffectsBlockedBy(selectedDefense.cardId)) pending.mockingjayResolved = true;
    if (pending.cardId === 'mockingjay' && !pending.mockingjayResolved && !attackEffectsBlockedBy(selectedDefense.cardId)) {
      pending.mockingjayDefenseCommand = command;
      state.phase = 'choosing-mockingjay-defense';
      state.combatReveal = {
        attackCardId: pending.cardId, defendCardId: selectedDefense.cardId,
        attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue,
        defendBase: cardBaseValue(selectedDefense), defendTotal: cardBaseValue(selectedDefense) + defenseCardValueBonus(defender, selectedDefense.cardId, false, state),
        expiresAt: Date.now() + 86_400_000, acknowledged: [],
      };
      state.log.unshift(`${defender.name} must discard the chosen Defend Card or let Kazka draw after combat for Mockingjay.`);
      return ok(state);
    }
    if (selectedDefense.cardId === 'devour' && !blessedMightCancelsDefenseCard(pending, selectedDefense.cardId) && spectreReplicas(state, defender.id).length > 0) pending.devourProtectionPlayerId = defender.id;
  }
  if (pending.cardId === 'mockingjay' && !pending.mockingjayResolved && command.type === 'pass-defense') {
    pending.mockingjayResolved = true;
    pending.mockingjayDrawAfterCombat = true;
  }
  if (pending.cardId === 'mockingjay' && pending.mockingjayResolved && !pending.mockingjayDefenseDiscarded && !pending.mockingjayBannerResolved && !(state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack) {
    pending.mockingjayBannerResolved = true;
    const attacker = state.players[pending.attackerId];
    const banner = attacker.hand.find((card) => card.cardId === 'banner');
    if (banner) {
      removeCard(attacker, banner.instanceId);
      pending.attackValue += 1;
      (pending.attackModifiers ??= []).push({ value: 1, source: 'The Banner' });
      state.log.unshift(`${attacker.name} applied The Banner for +1 ATT after the Mockingjay choice.`);
    }
  }
  if (command.type === 'defend') {
    const selectedDefense = defender.hand.find((card) => card.instanceId === command.cardInstanceId)!;
    const flurryPending = pending as PendingAttack & { flurryChoiceResolved?: boolean };
    if (selectedDefense.cardId === 'flurry-defensive-strikes' && !flurryPending.flurryChoiceResolved) {
      flurryPending.flurryChoiceResolved = true;
      if (!blessedMightCancelsDefenseCard(pending, selectedDefense.cardId, 'after-combat')) {
        const attacker = state.players[pending.attackerId];
        if (attacker.hand.some((card) => !cardDefinition(card).cannotBeDiscarded)) {
          state.flurry = { defenderId: defender.id, attackerId: attacker.id, resumePhase: 'defending', resumeDefenseCommand: command, remainingEnemyDiscards: 0 };
          state.phase = 'flurry-offer';
          state.log.unshift(`${defender.name} may lose 1 HP to force ${attacker.name} to discard 1 Card before combat.`);
          return ok(state);
        }
        state.log.unshift(`Flurry's optional effect was unavailable because ${attacker.name} had no eligible Card to discard.`);
      }
    }
  }
  const attackerCombatPosition = pending.attackerPosition ?? state.players[pending.attackerId].position;
  const defenderCombatPosition = pending.defenderPosition ?? defender.position;
  const defenderSpiritFormAtCombatStart = defender.spiritForm;
  if (defender.character === 'john-christ') pending.defenderWasInSpiritForm ??= defenderSpiritFormAtCombatStart;
  const shieldEquippedAtDefenseStart = defender.shieldEquipped;
  if (command.type === 'defend') {
    const selectedDefense = defender.hand.find((card) => card.instanceId === command.cardInstanceId);
    if (!selectedDefense || cardDefinition(selectedDefense).kind !== 'defend') return fail(state, 'That Defend card is not in the hand.');
    if (spiritFormBlocksCard(defender, cardDefinition(selectedDefense))) return fail(state, 'John Christ cannot use Cards containing “Bless” while in Spirit Form.');
    if (selectedDefense.cardId === 'yamato' && !(pending as PendingAttack & { yamatoMoveResolved?: boolean }).yamatoMoveResolved && !blessedMightCancelsDefenseCard(pending, selectedDefense.cardId)) {
      if (defenderCannotMove(defender)) {
        (pending as PendingAttack & { yamatoMoveResolved?: boolean }).yamatoMoveResolved = true;
        state.log.unshift(`Yamato's before-combat movement was skipped because ${defenderImmobilizedReason(defender)} prevents ${defender.name} from moving.`);
      } else {
        (state as GameState & { yamato?: { defenderId: PlayerId; defenseCommand: Extract<GameCommand, { type: 'defend' }> } }).yamato = { defenderId: defender.id, defenseCommand: command };
        (state as any).phase = 'choosing-yamato-move';
        state.log.unshift(`Yamato was revealed. ${defender.name} may move 1 Square before combat or stay in place.`);
        return ok(state);
      }
    }
    if (selectedDefense.cardId === 'blink' && !(pending as BlinkPendingAttack).blinkMoveResolved && !blessedMightCancelsDefenseCard(pending, selectedDefense.cardId)) {
      const blink = pending as BlinkPendingAttack;
      blink.blinkMoveResolved = true;
      const canPay = defender.manaPoints >= 1
        || defender.hand.some(card => blinkHandCostEligible(state, card, selectedDefense.instanceId));
      if (defender.chargeDebuff) {
        state.log.unshift(`Blink failed because ${defenderImmobilizedReason(defender)} prevents ${defender.name} from teleporting.`);
      } else if (!canPay || !hasBlinkDestination(state, defender)) {
        state.log.unshift(canPay ? 'Blink has no visible empty Square within Range.' : 'Blink has no Mana or Card available to pay its cost.');
      } else {
        blink.blinkDefenseCommand = command;
        if (defender.manaPoints >= 1) {
          blink.blinkManaSpent = 1;
          defender.manaPoints -= 1;
          state.phase = 'choosing-blink-teleport';
          state.log.unshift(`${defender.name} spent 1 Mana on Blink and must choose a visible empty Square within Range ${blinkTeleportRange(state, defender)}.`);
        } else {
          state.phase = 'choosing-blink-discard';
          state.log.unshift(`${defender.name} must discard another Card from Hand for Blink.`);
        }
        return ok(state);
      }
    }
    if (selectedDefense.cardId === 'blessed-block' && !pending.blessedBlockResolved) {
      pending.blessingShieldHeldBeforeBlessedBlock = defender.hand.some((card) => card.cardId === 'blessing-shield');
      queueBlessingCard(defender, 'blessing-shield');
      pending.blessedBlockResolved = true;
      state.log.unshift(`Blessed Block queued Blessing: Shield for the beginning of ${defender.name}'s next eligible turn.`);
    }
    if (selectedDefense.cardId === 'blessed-swiftness' && !pending.blessedSwiftnessResolved) {
      const attacker = state.players[pending.attackerId];
      const protectedFromAnnulment = !attacker.windwalkerUnrestrictedMovement && preventShinobiStatus(state, attacker, "Blessed Swiftness's MOV annulment");
      const annulledMovement = attacker.windwalkerUnrestrictedMovement || protectedFromAnnulment ? 0 : attacker.movementRemaining;
      if (!attacker.windwalkerUnrestrictedMovement && !protectedFromAnnulment) {
        spendAppleMovement(attacker, annulledMovement);
        attacker.movementRemaining = 0;
        attacker.movementAnnulledByBlessedSwiftness = true;
      }
      state.objectPushAnimations.push({
        id: `${state.turn}-swiftness-${state.objectPushAnimations.length}-${state.log.length}`,
        objectId: '', from: { ...(pending.attackerPosition ?? attacker.position) }, to: { ...attacker.position },
        dx: 0, dy: 0, collided: false,
        swiftness: { spirit: defender.spiritForm, targetId: attacker.id, annulledMovement },
      });
      queueBlessingCard(defender, 'blessing-swiftness');
      pending.blessedSwiftnessResolved = true;
      if (attacker.windwalkerUnrestrictedMovement) {
        state.log.unshift(`Windwalker Stance ignored Blessed Swiftness's MOV annulment; Blessing: Swiftness was still queued for ${defender.name}.`);
      } else if (protectedFromAnnulment) {
        state.log.unshift(`Blessed Swiftness queued Blessing: Swiftness for the beginning of ${defender.name}'s next eligible turn.`);
      } else {
        state.log.unshift(`Blessed Swiftness annulled ${annulledMovement} unspent MOV from ${attacker.name} and queued Blessing: Swiftness for the beginning of ${defender.name}'s next eligible turn.`);
      }
    }
    if (selectedDefense.cardId === 'brain-freeze' && !(pending as OrderedPreCombatAttack).defensePreCombatResolved && !blessedMightCancelsDefenseCard(pending, selectedDefense.cardId)) {
      const attacker = state.players[pending.attackerId];
      if (!attacker.brainFreezeCombatBlocked && !preventShinobiStatus(state, attacker, 'Brain Freeze')) {
        attacker.brainFreezeCombatBlocked = true;
        state.log.unshift(`Brain Freeze prevents ${attacker.name} from using Combat Cards and Combat Effects until the end of this turn.`);
      }
    }
  }
  // A sacrifice must be committed before attack effects can deal pre-combat Damage.
  if (!pending.combatStackResolved && command.type === 'defend'
    && defender.hand.find((card) => card.instanceId === command.cardInstanceId)?.cardId === 'immortality'
    && ownedSacrificablePhylacteries(state, defender.id).length > 0 && !blessedMightCancelsDefenseCard(pending, 'immortality')) {
    return beginMultiplayerCombatStack(state, command);
  }
  if (!pending.blessingFaithApplied) {
    const decided = pending.blessingFaithDecidedPlayerIds ?? [];
    const defenseId = command.type === 'defend' ? defender.hand.find((card) => card.instanceId === command.cardInstanceId)!.cardId : null;
    const defenderFaithDispelled = cleanseCanDispel(state, pending, defenseId);
    const faithPlayer = [state.players[pending.attackerId], defender].find((candidate) => !decided.includes(candidate.id)
      && !(candidate.id === pending.attackerId && (candidate.brainFreezeCombatBlocked || pending.mockingjayDefenseDiscarded))
      && !(candidate.id === defender.id && defenderFaithDispelled)
      && (candidate.id === pending.attackerId ? !pending.attackerWasInSpiritForm : !candidate.spiritForm)
      && candidate.hand.some((card) => card.cardId === 'blessing-faith')
      && combatOptionalCardWouldHelp(state, candidate.id, 'blessing-faith', command));
    if (faithPlayer) {
      const defenseInstance = command.type === 'defend' ? defender.hand.find((card) => card.instanceId === command.cardInstanceId)! : null;
      const defendCardId = defenseInstance?.cardId ?? null;
      const defendBase = defenseInstance ? cardBaseValue(defenseInstance) : 0;
      state.combatReveal = { attackCardId: pending.cardId, defendCardId, attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue, defendBase, defendTotal: defendBase + defenseCardValueBonus(defender, defendCardId, blessedMightCancelsDefenseCard(pending, defendCardId), state) + graveyardDefenseBonus(pending, defendCardId), expiresAt: Date.now() + 86_400_000, acknowledged: [], blessingFaith: { defenseCommand: command, playerId: faithPlayer.id } };
      state.phase = 'choosing-blessing-faith';
      state.log.unshift(`${faithPlayer.name} may apply Blessing: Faith to negate all Damage dealt to both sides in this combat.`);
      return ok(state);
    }
  }
  const preCombatChoice = resolveOrderedPreCombat(state, command);
  const preCombatEvents = state.log.slice(0, Math.max(0, state.log.length - preCombatLogStart)).reverse();
  ((pending as OrderedPreCombatAttack).preCombatLog ??= []).push(...preCombatEvents);
  if (preCombatChoice) return preCombatChoice;
  if ((state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack && !pending.combatStackResolved) {
    return beginMultiplayerCombatStack(state, command);
  }
  if (!pending.combatStackResolved && [state.players[pending.attackerId], defender].some((player) => player.hand.some((card) => ['heated-debate', 'overpower'].includes(card.cardId) && combatCardApplicable(state, player, card, command)))) {
    return beginMultiplayerCombatStack(state, command, true);
  }
  if (pending.blessingMightApplied === undefined) {
    const attacker = state.players[pending.attackerId];
    const blessing = attacker.hand.some((card) => card.cardId === 'blessing-might');
    if (blessing && !pending.attackerWasInSpiritForm && combatAttackBoostApplicable(state, command)) {
      let defendCardId: CardTypeId | null = null;
      let defendBase = 0;
      if (command.type === 'defend') {
        const instance = defender.hand.find((card) => card.instanceId === command.cardInstanceId)!;
        defendCardId = instance.cardId; defendBase = cardBaseValue(instance);
      }
      state.combatReveal = { attackCardId: pending.cardId, defendCardId, attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue, defendBase, defendTotal: defendBase + defenseCardValueBonus(defender, defendCardId, blessedMightCancelsDefenseCard(pending, defendCardId), state) + graveyardDefenseBonus(pending, defendCardId), expiresAt: Date.now() + 86_400_000, acknowledged: [], blessingMight: { defenseCommand: command, playerId: attacker.id } };
      state.phase = 'choosing-blessing-might';
      state.log.unshift(`${attacker.name} may apply Blessing: Might for +2 ATT.`);
      return ok(state);
    }
    pending.blessingMightApplied = false;
  }
  if (pending.blessingShieldApplied === undefined) {
    const shieldPlayer = [state.players[pending.attackerId], defender].find((player) => !(player.id === pending.attackerId && (player.brainFreezeCombatBlocked || pending.mockingjayDefenseDiscarded)) && player.hand.some((card) => card.cardId === 'blessing-shield') && !player.spiritForm && (player.id !== defender.id || !pending.blessedBlockResolved || pending.blessingShieldHeldBeforeBlessedBlock)
      && combatOptionalCardWouldHelp(state, player.id, 'blessing-shield', command));
    if (shieldPlayer) {
      let defendCardId: CardTypeId | null = null;
      let defendBase = 0;
      if (command.type === 'defend') {
        const instance = defender.hand.find((card) => card.instanceId === command.cardInstanceId)!;
        defendCardId = instance.cardId;
        defendBase = cardBaseValue(instance);
      }
      state.combatReveal = { attackCardId: pending.cardId, defendCardId, attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue, defendBase, defendTotal: defendBase + defenseCardValueBonus(defender, defendCardId, blessedMightCancelsDefenseCard(pending, defendCardId), state) + graveyardDefenseBonus(pending, defendCardId), expiresAt: Date.now() + 86_400_000, acknowledged: [], mythrilHelmet: { defenseCommand: command, playerId: shieldPlayer.id } };
      state.phase = 'choosing-mythril-helmet';
      state.log.unshift(`${shieldPlayer.name} may apply Blessing: Shield to absorb 1 Damage from an Attack or Defend Card effect.`);
      return ok(state);
    }
    pending.blessingShieldApplied = false;
  }
  if (pending.mythrilHelmetApplied === undefined) {
    const helmet = defender.hand.some((card) => card.cardId === 'mythril-helmet');
    if (helmet && combatOptionalCardWouldHelp(state, defender.id, 'mythril-helmet', command)) {
      let defendCardId: CardTypeId | null = null;
      let defendBase = 0;
      if (command.type === 'defend') {
        const instance = defender.hand.find((card) => card.instanceId === command.cardInstanceId)!;
        defendCardId = instance.cardId;
        defendBase = cardBaseValue(instance);
      }
      state.combatReveal = { attackCardId: pending.cardId, defendCardId, attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue, defendBase, defendTotal: defendBase + defenseCardValueBonus(defender, defendCardId, blessedMightCancelsDefenseCard(pending, defendCardId), state) + graveyardDefenseBonus(pending, defendCardId), expiresAt: Date.now() + 86_400_000, acknowledged: [], mythrilHelmet: { defenseCommand: command, playerId: defender.id } };
      state.phase = 'choosing-mythril-helmet';
      state.log.unshift(`${defender.name} may apply Mythril Helmet to negate all Damage in this combat.`);
      return ok(state);
    }
    pending.mythrilHelmetApplied = false;
  }
  const attackerForManaBarrage = state.players[pending.attackerId];
  if (pending.cardId === 'mana-barrage' && attackerForManaBarrage.manaMode !== 'consume' && pending.manaBarrageManaApplied === undefined) {
    if (attackerForManaBarrage.manaPoints > 0 && combatAttackBoostApplicable(state, command)) {
      let defendCardId: CardTypeId | null = null;
      let defendBase = 0;
      if (command.type === 'defend') {
        const instance = defender.hand.find((card) => card.instanceId === command.cardInstanceId)!;
        defendCardId = instance.cardId;
        defendBase = cardBaseValue(instance);
      }
      state.combatReveal = { attackCardId: pending.cardId, defendCardId, attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue, defendBase, defendTotal: defendBase + defenseCardValueBonus(defender, defendCardId, blessedMightCancelsDefenseCard(pending, defendCardId), state) + graveyardDefenseBonus(pending, defendCardId), expiresAt: Date.now() + 86_400_000, acknowledged: [], manaBarrage: { defenseCommand: command, playerId: pending.attackerId } };
      state.phase = 'choosing-mana-barrage';
      state.log.unshift(`${attackerForManaBarrage.name} may spend 1 Mana Point to make Mana Barrage deal 1 Damage during combat.`);
      return ok(state);
    }
    pending.manaBarrageManaApplied = false;
  }
  if (command.type === 'defend' && pending.blessingLightApplied === undefined) {
    const attacker = state.players[pending.attackerId];
    const blessing = attacker.hand.some((card) => card.cardId === 'blessing-light');
    if (blessing && combatAttackBoostApplicable(state, command) && combatOptionalCardWouldHelp(state, attacker.id, 'blessing-light', command, defenderMockery)) {
      const instance = defender.hand.find((card) => card.instanceId === command.cardInstanceId)!;
      const definition = cardDefinition(instance);
      const previewDefenseTotal = (definition.id === 'mana-baryer' && defender.shieldEquipped ? 5 + finalChampionCombatBonus(defender) : cardBaseValue(instance) + defenseCardValueBonus(defender, instance.cardId, blessedMightCancelsDefenseCard(pending, instance.cardId), state) + (defender.character === 'shinobi' && defender.lightsaberBuff && !defender.traitBlocked ? 1 : 0) + (defender.character === 'orkk' && defender.shieldEquipped ? 1 : 0)) + graveyardDefenseBonus(pending, definition.id) + ownedDefenseBonus(defender, state, defenderCombatPosition) + spiritGuardianDefenseBonus(state, defender) - spiritGuardianEnemyPenalty(state, defender) + tacticianDefenseBonus(state, defender, definition.id, defenderCombatPosition, blessedMightCancelsDefenseCard(pending, definition.id)) + (definition.id === 'double-jump' ? pinnedCount(attacker) : 0) + mythrilHelmetDefenseBonus(defender) - Number(defender.hand.some((card) => card.cardId === 'exhaust')) - (defender.spectreShadowDefensePenalty ?? 0);
      state.combatReveal = { attackCardId: pending.cardId, defendCardId: instance.cardId, attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue, defendBase: cardBaseValue(instance), defendTotal: Math.max(0, previewDefenseTotal), expiresAt: Date.now() + 86_400_000, acknowledged: [], blessingLight: { defenseCommand: command, playerId: attacker.id } };
      state.phase = 'choosing-blessing-light';
      state.log.unshift(`${attacker.name} may apply Blessing: Light to reduce the enemy Defend Card by 1.`);
      return ok(state);
    }
    pending.blessingLightApplied = false;
  }
  if (!mockeryResolved) {
    const attacker = state.players[pending.attackerId]; const eligible: PlayerId[] = [];
    if (combatAttackBoostApplicable(state, command) && attacker.hand.some((card) => card.cardId === 'vicious-mockery' || card.cardId === 'vicious-mockery-1')) eligible.push(attacker.id);
    const defenderMockeryCard = defender.hand.filter((card) => card.cardId === 'vicious-mockery' || card.cardId === 'vicious-mockery-1').sort((a, b) => cardDefinition(b).value - cardDefinition(a).value)[0];
    if (command.type === 'defend' && defenderMockeryCard && combatOptionalCardWouldHelp(state, defender.id, defenderMockeryCard.cardId, command, defenderMockery)) eligible.push(defender.id);
    if (eligible.length > 0) {
      let previewDefenseBase = 0; let previewDefenseTotal = 0; let previewDefenseCard: CardTypeId | null = null;
      if (command.type === 'defend') {
        const instance = defender.hand.find((card) => card.instanceId === command.cardInstanceId)!; const definition = cardDefinition(instance);
        previewDefenseCard = instance.cardId; previewDefenseBase = cardBaseValue(instance);
        previewDefenseTotal = (definition.id === 'mana-baryer' && defender.shieldEquipped ? 5 + finalChampionCombatBonus(defender) : cardBaseValue(instance) + defenseCardValueBonus(defender, instance.cardId, blessedMightCancelsDefenseCard(pending, instance.cardId), state) + (defender.character === 'shinobi' && defender.lightsaberBuff && !defender.traitBlocked ? 1 : 0) + (defender.character === 'orkk' && defender.shieldEquipped ? 1 : 0)) + graveyardDefenseBonus(pending, definition.id) + ownedDefenseBonus(defender, state, defenderCombatPosition) + spiritGuardianDefenseBonus(state, defender) - spiritGuardianEnemyPenalty(state, defender) + tacticianDefenseBonus(state, defender, definition.id, defenderCombatPosition, blessedMightCancelsDefenseCard(pending, definition.id)) + (definition.id === 'double-jump' ? pinnedCount(attacker) : 0) + mythrilHelmetDefenseBonus(defender) + (defender.merylinSummonActive ? defender.merylinSummonedDefenseBonus ?? 0 : 0) - Number(defender.hand.some((card) => card.cardId === 'exhaust')) - (defender.spectreShadowDefensePenalty ?? 0);
      }
      state.combatReveal = { attackCardId: pending.cardId, defendCardId: previewDefenseCard, attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue, defendBase: previewDefenseBase, defendTotal: Math.max(0, previewDefenseTotal), expiresAt: Date.now() + 86_400_000, acknowledged: [], viciousMockery: { defenseCommand: command, eligible, decided: [], applied: [], appliedValues: {} } };
      state.phase = 'choosing-vicious-mockery';
      state.log.unshift(`Vicious Mockery decision: ${eligible.map((id) => state.players[id].name).join(' and ')} may Remove their strongest available copy for its listed bonus to their combat Card.`);
      return ok(state);
    }
  }
  if (!exhaustResolved) {
    const attacker = state.players[pending.attackerId];
    const eligible: PlayerId[] = [];
    if (!attacker.brainFreezeCombatBlocked && !pending.mockingjayDefenseDiscarded && pending.attackValue > 0 && attacker.hand.some((card) => card.cardId === 'exhaust')) eligible.push(attacker.id);
    let previewDefenseBase = 0; let previewDefenseTotal = 0; let previewDefenseCard: CardTypeId | null = null;
    if (command.type === 'defend') {
      const instance = defender.hand.find((card) => card.instanceId === command.cardInstanceId);
      if (!instance || cardDefinition(instance).kind !== 'defend') return fail(state, 'That Defend card is not in the hand.');
      const definition = cardDefinition(instance); previewDefenseCard = instance.cardId; previewDefenseBase = cardBaseValue(instance);
      previewDefenseTotal = (definition.id === 'mana-baryer' && defender.shieldEquipped ? 5 + finalChampionCombatBonus(defender) : cardBaseValue(instance) + defenseCardValueBonus(defender, instance.cardId, blessedMightCancelsDefenseCard(pending, instance.cardId), state) + (defender.character === 'shinobi' && defender.lightsaberBuff && !defender.traitBlocked ? 1 : 0) + (defender.character === 'orkk' && defender.shieldEquipped ? 1 : 0)) + graveyardDefenseBonus(pending, definition.id) + ownedDefenseBonus(defender, state, defenderCombatPosition) + spiritGuardianDefenseBonus(state, defender) - spiritGuardianEnemyPenalty(state, defender)
        + tacticianDefenseBonus(state, defender, definition.id, defenderCombatPosition, blessedMightCancelsDefenseCard(pending, definition.id)) + (definition.id === 'double-jump' ? pinnedCount(attacker) : 0) + (!defender.chargeDebuff && defender.hand.some((card) => card.cardId === 'banner') ? 1 : 0) + mythrilHelmetDefenseBonus(defender) + (defender.merylinSummonActive ? defender.merylinSummonedDefenseBonus ?? 0 : 0) - Number(defender.hand.some((card) => card.cardId === 'exhaust')) - (defender.spectreShadowDefensePenalty ?? 0);
      if (!defender.chargeDebuff && previewDefenseTotal + defenderMockery > 0 && defender.hand.some((card) => card.cardId === 'exhaust')) eligible.push(defender.id);
    }
    if (eligible.length > 0) {
      state.combatReveal = { attackCardId: pending.cardId, defendCardId: previewDefenseCard, attackBase: cardDefinition({ instanceId: '', cardId: pending.cardId }).value, attackTotal: pending.attackValue, defendBase: previewDefenseBase, defendTotal: Math.max(0, previewDefenseTotal + defenderMockery), expiresAt: Date.now() + 86_400_000, acknowledged: [], exhaust: { defenseCommand: command, eligible, decided: [], attached: [], defenderMockery } };
      state.phase = 'choosing-exhaust';
      state.log.unshift(`Exhaust decision: ${eligible.map((id) => state.players[id].name).join(' and ')} may attach one Exhaust for -2 Value.`);
      return ok(state);
    }
  }
  resolveSoulStrikeAfterDefenseChosen(state, pending, command);
  if (defender.hp <= 0) return ok(state);
  let defenseValue = 0;
  let defenseBaseValue = 0;
  let defenseCardId: CardTypeId | null = null;
  let carianReturnDefenseInstanceId: string | null = null;
  let defendModifiers: CombatModifier[] = [];
  let tacticianEmpowered = false;
  if (command.type === 'defend') {
    const instance = defender.hand.find((card) => card.instanceId === command.cardInstanceId);
    if (!instance || cardDefinition(instance).kind !== 'defend') return fail(state, 'That Defend card is not in the hand.');
    defenseCardId = instance.cardId;
    const defenseCard = cardDefinition(instance);
    const defenseEffectsCancelled = blessedMightCancelsDefenseCard(pending, defenseCardId);
    defenseBaseValue = cardBaseValue(instance);
    const doubleJumpBonus = defenseCard.id === 'double-jump' && !defenseEffectsCancelled ? pinnedCount(state.players[pending.attackerId]) : 0;
    const simultaneousCombatStack = fullStackResolved || Boolean((state as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack);
    const defenderBanner = simultaneousCombatStack
      ? (pending.combatStackDefenderBanner ? { instanceId: 'combat-stack-banner', cardId: 'banner' as const } : undefined)
      : defender.chargeDebuff ? undefined : defender.hand.find((card) => card.cardId === 'banner');
    const bannerDefenseBonus = defenderBanner ? 1 : 0;
    const helmetDefenseBonus = pending.combatStackDefenderHelmet ? 2 : 0;
    const { championBonus, conditionalDefenseBonus, wisdomDefenseBonus: wisdomBonus, lightsaberDefenseBonus, equippedShieldBonus, manaBaryerTransformation,
      baseDefenseBonus, guardianDefenseBonus, carianStanceDefenseBonus, tacticianBonus } =
      defenseStatusValueBonuses(state, defender, instance, defenderCombatPosition, shieldEquippedAtDefenseStart, defenseEffectsCancelled);
    const guardianEnemyPenalty = spiritGuardianEnemyPenalty(state, defender);
    const heldExhaustPenalty = Number(defender.hand.some((card) => card.cardId === 'exhaust'));
    const shadowDaggerDefensePenalty = defender.spectreShadowDefensePenalty ?? 0;
    const graveyardBonus = graveyardDefenseBonus(pending, defenseCard.id);
    tacticianEmpowered = tacticianBonus > 0;
    defenseValue = Math.max(0, cardBaseValue(instance) + championBonus + conditionalDefenseBonus + wisdomBonus + graveyardBonus + manaBaryerTransformation + lightsaberDefenseBonus + equippedShieldBonus + baseDefenseBonus + guardianDefenseBonus + doubleJumpBonus + bannerDefenseBonus + helmetDefenseBonus + mythrilHelmetDefenseBonus(defender) + carianStanceDefenseBonus + tacticianBonus + defenderMockery - guardianEnemyPenalty - heldExhaustPenalty - shadowDaggerDefensePenalty - (defenderAttachedExhaust ? 2 : 0) - (pending.blessingLightApplied ? 1 : 0));
    defendModifiers = [
      championBonus && { value: championBonus, source: FINAL_CHAMPION_STATUS },
      conditionalDefenseBonus && { value: conditionalDefenseBonus, source: defenseCard.id === 'wall-of-fire' ? 'Wall of Fire · High Ground against Low Ground' : defenseCard.id === 'fire-shield' ? 'Fire Shield · Burning' : defenseCard.id === 'block-with-flames' ? 'Block with Flames · no Pyro Charges' : defenseCard.id === 'oracle' ? 'Oracle · painted Square' : 'Feed the Spirit · Spirit Form' },
      wisdomBonus && { value: wisdomBonus, source: 'Phylactery of Wisdom' },
      graveyardBonus && { value: graveyardBonus, source: 'Graveyard adjacent to or inside a Tomb' },
      manaBaryerTransformation && { value: manaBaryerTransformation, source: 'Mana Baryer with equipped Shield' },
      lightsaberDefenseBonus && { value: lightsaberDefenseBonus, source: 'Lightsaber status' },
      equippedShieldBonus && { value: equippedShieldBonus, source: 'equipped Shield' },
      baseDefenseBonus && { value: baseDefenseBonus, source: 'own Base' },
      guardianDefenseBonus && { value: guardianDefenseBonus, source: 'adjacent owned Spirit Guardian' },
      guardianEnemyPenalty && { value: -guardianEnemyPenalty, source: 'adjacent enemy Spirit Guardian' },
      doubleJumpBonus && { value: doubleJumpBonus, source: `${doubleJumpBonus} attacker Pinned Stack${doubleJumpBonus === 1 ? '' : 's'}` },
      bannerDefenseBonus && { value: bannerDefenseBonus, source: 'The Banner' },
      helmetDefenseBonus && { value: helmetDefenseBonus, source: 'Helmet' },
      carianStanceDefenseBonus && { value: carianStanceDefenseBonus, source: 'Carian Stance while Summoned' },
      tacticianBonus && tacticianDefenseModifier(state, defenderCombatPosition),
      defenderMockery && { value: defenderMockery, source: `Vicious Mockery +${defenderMockery}` },
      heldExhaustPenalty && { value: -1, source: 'one or more Exhaust Cards in Hand' },
      shadowDaggerDefensePenalty && { value: -shadowDaggerDefensePenalty, source: 'Shadow Dagger' },
      defenderAttachedExhaust && { value: -2, source: 'attached Exhaust' },
      pending.blessingLightApplied && { value: -1, source: 'Blessing: Light' },
    ].filter((modifier): modifier is CombatModifier => Boolean(modifier));
    if (defenderBanner && !simultaneousCombatStack) { removeCard(defender, defenderBanner.instanceId); state.log.unshift(`${defender.name} applied The Banner for +1 DEF and Removed it.`); }
    if (defender.carianReturnNextDefend) {
      defender.carianReturnNextDefend = false;
      carianReturnDefenseInstanceId = instance.instanceId;
    }
    discardFromHand(defender, instance.instanceId, 'used');
  }
  const attackerBeforeCombatEffects = state.players[pending.attackerId];
  const defenseBeforeCombatEffectsCancelled = blessedMightCancelsDefenseCard(pending, defenseCardId);
  const defenseEffectsCancelled = blessedMightCancelsDefenseCard(pending, defenseCardId, 'after-combat');
  const defenderImmobilized = defenderCannotMove(defender);
  if (defenseCardId === 'block') {
    const attacker = state.players[pending.attackerId];
    if (!blessingShieldBlocksCombatStatus(state, attacker, 'pinned')) {
      const previousPinnedStacks = pinnedCount(attacker);
      const pinnedStacks = applyPinned(attacker, 1, state, defender.id);
      if (pinnedStacks > previousPinnedStacks) state.log.unshift(`Block applied 1 Pinned stack to ${attacker.name} (${pinnedStacks} total).`);
    }
  }
  const resurrectionDestination = defenseCardId === 'resurrection' && !defenseEffectsCancelled && !defenderImmobilized ? availableOwnedBaseSquare(state, defender) : null;
  pending.resurrectionNegatesDamage = Boolean(resurrectionDestination);
  const defenderPinnedBeforeDefenseEffects = pinnedCount(defender);
  const calmnessNegatesDamage = calmnessProtectsFromDamage(state, pending, defenseCardId);
  (pending as PendingAttackWithCalmness).calmnessNegatesDamage = calmnessNegatesDamage;
  const devourReplicas = defenseCardId === 'devour' && !defenseBeforeCombatEffectsCancelled ? spectreReplicas(state, defender.id) : [];
  const devourNegatesDamage = devourReplicas.length > 0;
  const attackEffectsCancelled = attackEffectsBlockedBy(defenseCardId);
  const blinkMissed = Boolean((pending as BlinkPendingAttack).blinkMissed);
  const defenseNegatesDamage = combatDamageNegated(state, command, defenseCardId);
  let attackCardDebuffsPrevented = devourNegatesDamage || blinkMissed || Boolean(pending.defenderTombId);
  const calculatedDamage = Math.max(0, pending.attackValue - defenseValue);
  let damage = defenseNegatesDamage ? 0 : calculatedDamage;
  damage = absorbBlessingShieldDamage(state, defender, damage, pending.attackerId, true);
  if (pending.redirect && damage > 0) {
    const object = nextRedirectObject(state, defender);
    if (object) {
      damage -= 1;
      damageRedirectObject(state, object, pending.attackerId, 'combat Damage');
    }
  }
  if (!pending.defenderTombId) damage = absorbManaShieldDamage(state, defender, damage);
  if (defenseCardId === 'double' && !defenseBeforeCombatEffectsCancelled) {
    defender.doubleRageUntilEnemyTurnEnd = true;
    state.log.unshift(`Double! will double all Rage ${defender.name} receives until the end of ${state.players[pending.attackerId].name}'s turn.`);
  }
  pending.combatResolutionCommitted = true;
  const defenderDamageEventStart = ((state as GameState & { damageLog?: DamageLogEntry[] }).damageLog ?? []).length;
  const combatVisualStart = state.objectPushAnimations.length;
  const undefendedTomb = attackingUndefendedTomb
    ? state.objects.find((object) => object.id === pending.defenderTombId && object.kind === 'tomb') : undefined;
  if (undefendedTomb && damage > 0) destroyObject(state, undefendedTomb.id, pending.attackerId, 'undefended Tomb combat hit');
  const combatDamageDealt = attackingUndefendedTomb ? 0 : dealDamage(state, defender, damage, false, pending.attackerId, 'attack');
  attackCardDebuffsPrevented = devourNegatesDamage || blinkMissed
    || Boolean(pending.defenderTombId && state.objects.some((object) => object.id === pending.defenderTombId));
  if (pending.cardId === 'mana-barrage') {
    for (const event of state.objectPushAnimations.slice(combatVisualStart)) {
      if (event.damage) event.damage.presentationTiming = 'mana-barrage-combat';
    }
  }
  pending.feedSpiritCombatDamage = combatDamageDealt;
  if (pending.attackValue > defenseValue && !blinkMissed) {
    const potato = questPhases(state).currentQuest?.id === 'hot-potato' ? questPhases(state).hotPotato : null;
    if (potato?.carrierId === defender.id) {
      removeHotPotatoCard(defender);
      attackerBeforeCombatEffects.hand.push({ instanceId: `${attackerBeforeCombatEffects.id}-hot-potato-${++instanceSequence}`, cardId: 'hot-potato', revealedToOpponent: true });
      potato.carrierId = attackerBeforeCombatEffects.id;
      state.log.unshift(`${attackerBeforeCombatEffects.name} stole the Hot Potato from ${defender.name} with a successful Attack.`);
    }
  }
  recordCombatDamageBlocked(state, defender, pending.attackValue - damage);
  state.log.unshift(`${defender.name} ${defenseCardId ? `discarded ${cardDefinition({ instanceId: '', cardId: defenseCardId }).name} (${defenseValue})` : 'declined to defend'}${pending.defenderTombId ? `; the attacked Tomb ${state.objects.some((object) => object.id === pending.defenderTombId) ? 'survived combat' : 'was destroyed'}` : ` and received ${damage} damage`}.`);
  const attackerAfterCombat = state.players[pending.attackerId];
  const rageSpent = consumeAttackRage(attackerAfterCombat, pending);
  if (rageSpent > 0) {
    state.log.unshift(`${attackerAfterCombat.name} consumed all ${rageSpent} Rage Stack${rageSpent === 1 ? '' : 's'} applied to the Attack (${attackerAfterCombat.rageStacks} remaining).`);
  }
  const stateBeforeAfterCombatEffects = structuredClone(state);
  const attackPostCombatEffectsCancelled = attackEffectsCancelled || Boolean(pending.heatedDebatePlayerIds?.includes(pending.defenderId));
  const defensePostCombatEffectsCancelled = defenseEffectsCancelled || Boolean(pending.heatedDebatePlayerIds?.includes(pending.attackerId));
  if (defensePostCombatEffectsCancelled) delete pending.shinobiProtection;
  for (const id of pending.heatedDebatePlayerIds ?? []) {
    const enemyCardId = id === pending.attackerId ? defenseCardId : pending.cardId;
    if (enemyCardId) state.log.unshift(`(Heated Debate) cancelled ${cardDefinition({ instanceId: '', cardId: enemyCardId }).name}'s post-combat effects for ${state.players[id].name}.`);
  }
  const afterCombatDamageEventStart = ((state as GameState & { damageLog?: DamageLogEntry[] }).damageLog ?? []).length;
  if (attackerAfterCombat.character === 'merylin' && attackerAfterCombat.spellsingerSmartPush && combatDamageDealt > 0) {
    attackerAfterCombat.spellsingerSmartPush = false;
    const body = pending.defenderBody === 'replica'
      ? characterBody(state, 'replica', pending.defenderReplicaId ?? '')
      : characterBody(state, 'player', pending.defenderId);
    if (body && defender.hp > 0) resolveSmartPush(state, body, pending.attackerId);
  }
  if (defenseCardId === 'resurrection' && !defensePostCombatEffectsCancelled) {
    const drawn = drawCards(defender, 1);
    if (resurrectionDestination) {
      const origin = { ...defender.position };
      recordQuestMovement(state, defender.id, 1, true, resurrectionDestination);
      moveCharacterTo(state, defender, resurrectionDestination, [resurrectionDestination], true);
      defender.visualMovement = { from: origin, path: [{ ...resurrectionDestination }], sourceCardId: 'resurrection' };
      markCharacterMoved(defender, 'own-card');
      state.log.unshift(`Resurrection negated all Damage, teleported ${defender.name} to ${cellLabel(resurrectionDestination)}, and drew ${drawn} Card${drawn === 1 ? '' : 's'}.`);
      if (defender.stoicShell) {
        defender.stoicShell = false;
        defender.stoicShellStacks = 0;
        state.log.unshift(`Resurrection removed ${defender.name}'s Stoic Shell after teleportation.`);
      }
    } else state.log.unshift(`Resurrection could not teleport ${defender.name} because ${defenderImmobilized ? `${defenderImmobilizedReason(defender)} prevents movement` : 'no other Base Square was available'}, so Damage was not negated; ${defender.name} still drew ${drawn} Card.`);
  }
  if (calmnessNegatesDamage) state.log.unshift(`Calmness protected ${defender.name} from Damage during this combat because the attacker has -MOV stacks.`);
  if (attackEffectsCancelled) state.log.unshift(`${cardDefinition({ instanceId: '', cardId: defenseCardId! }).name} cancelled the Attack card's additional effects.`);
  if (devourNegatesDamage && !defensePostCombatEffectsCancelled) {
    if (devourReplicas.length === 1) destroySpectreReplicaById(state, defender.id, devourReplicas[0].id);
    addForcedStatusCard(state, defender, 'headache', 'hand', defender.id, 'defense', true, true);
    state.log.unshift(`Devour prevented all Damage and negative effects from this combat and added Headache to the shared Hand${devourReplicas.length === 1 ? ', automatically destroying the only replica' : ''}.`);
  }
  if (blinkMissed) state.log.unshift(`Blink made the Attack miss ${defender.name}: all Damage and negative effects on the defender were prevented, while other combat effects continued.`);
  if (defenseCardId === 'mana-shield' && defenseBeforeCombatEffectsCancelled) {
    state.log.unshift(`${cardDefinition({ instanceId: '', cardId: pending.cardId }).name} cancelled Mana Shield's effect. Its printed Defend Value still applied.`);
  } else if (defenseEffectsCancelled) state.log.unshift(`${cardDefinition({ instanceId: '', cardId: pending.cardId }).name} cancelled ${cardDefinition({ instanceId: '', cardId: defenseCardId! }).name}'s remaining Defend Card effects${pending.cardId === 'blessed-might' ? '; its pre-combat effects already resolved' : '; its printed Defend Value still applied'}.`);
  if (defenseCardId === 'tomb-block' && !defensePostCombatEffectsCancelled) applyTombBlockAfterCombat(state, defender);
  if (defenseCardId === 'block-with-flames' && !defensePostCombatEffectsCancelled
    && state.players[pending.attackerId].hand.some((card) => isBurningCard(card))) gainPyroCharge(state, defender, 'Block with Flames');
  if (defenseCardId === 'spellblock') {
    const blockedDamage = Math.max(0, Math.min(pending.attackValue, defenseValue));
    const gainedMana = grantMana(defender, blockedDamage);
    state.log.unshift(`SpellBlock blocked ${blockedDamage} Damage and generated ${gainedMana} Mana for ${defender.name} (${defender.manaPoints}/3).`);
  }
  if (defenseCardId === 'da-blokk' && damage > 0) {
    defender.rageStacks += 1;
    state.log.unshift(`Da Blokk generated 1 additional Rage; together with damage Rage, ${defender.name} gained 2 Rage from this combat (${defender.rageStacks} total).`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'light-the-saber') {
    const attacker = state.players[pending.attackerId];
    gainLightsaberStack(state, attacker, 'Light the Saber');
    if (!attackCardDebuffsPrevented) {
      if (!blessingShieldBlocksCombatStatus(state, defender, 'pinned') && !redirectCombatStatusEffect(state, defender, '1 -MOV stack', pending.attackerId)) {
        const previous = pinnedCount(defender);
        const pinnedStacks = applyPinned(defender, 1, state, pending.attackerId);
        if (pinnedStacks > previous) state.log.unshift(`Light the Saber added 1 Pinned stack to ${defender.name} (${pinnedStacks} total).`);
      }
    }
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'cut-them-legs') {
    if (!attackCardDebuffsPrevented) {
      if (!blessingShieldBlocksCombatStatus(state, defender, 'pinned') && !redirectCombatStatusEffect(state, defender, '1 -MOV stack', pending.attackerId)) {
        const previous = pinnedCount(defender);
        const pinnedStacks = applyPinned(defender, 1, state, pending.attackerId);
        if (pinnedStacks > previous) state.log.unshift(`Cut Them Legs added 1 Pinned stack to ${defender.name} (${pinnedStacks} total).`);
      }
    }
    if (damage > 0) {
      const attacker = state.players[pending.attackerId];
      const discardIndex = attacker.discard.findIndex((card) => card.instanceId === pending.cardInstanceId);
      if (discardIndex >= 0) {
        const [returnedCard] = attacker.discard.splice(discardIndex, 1);
        returnedCard.revealedToOpponent = false;
        attacker.hand.push(returnedCard);
        state.log.unshift(`Cut Them Legs won combat and returned to ${attacker.name}'s Hand.`);
      }
    }
  }
  if (pending.cardId === 'hello-there') {
    const additionalDamage = defenderPinnedBeforeDefenseEffects * 2;
    if (attackPostCombatEffectsCancelled && additionalDamage > 0) {
      recordCombatDamageBlocked(state, defender, additionalDamage);
      const source = pending.heatedDebatePlayerIds?.includes(pending.defenderId) ? '(Heated Debate)' : cardDefinition({ instanceId: '', cardId: defenseCardId! }).name;
      state.log.unshift(`${source} prevented ${additionalDamage} additional Damage from Hello There.`);
    } else if (!attackPostCombatEffectsCancelled && additionalDamage > 0 && !defenseNegatesDamage) {
      const dealt = dealCombatCardEffectDamage(state, defender, additionalDamage, pending.attackerId, 'attack');
      state.log.unshift(`Hello There dealt ${dealt} additional damage from ${defenderPinnedBeforeDefenseEffects} Pinned stack${defenderPinnedBeforeDefenseEffects === 1 ? '' : 's'}.`);
    } else if (!attackPostCombatEffectsCancelled && additionalDamage > 0) {
      recordCombatDamageBlocked(state, defender, additionalDamage);
      state.log.unshift(`${defenseCardId ? cardDefinition({ instanceId: '', cardId: defenseCardId }).name : 'The Defence effect'} negated ${additionalDamage} additional damage from Hello There.`);
    } else if (additionalDamage === 0) {
      state.log.unshift('Hello There found no Pinned stacks and dealt no additional damage.');
    }
    if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented) {
      if (!blessingShieldBlocksCombatStatus(state, defender, 'headache') && addForcedStatusCard(state, defender, 'headache', 'hand', pending.attackerId, 'attack', true)) {
        state.log.unshift(`Hello There added a Headache Status Card to ${defender.name}'s Hand.`);
      }
    } else state.log.unshift('The defending card prevented Hello There from applying Headache during this combat.');
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'blessed-light') {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'exhaust')) {
      if (addForcedStatusCard(state, defender, 'exhaust', 'deck', pending.attackerId, 'attack', false) && defender.deck.length > 1) defender.deck = shuffle(defender.deck);
    }
    const john = state.players[pending.attackerId];
    addBlessingCardToJohn(state, john, 'blessing-light', 'attack', !pending.attackerWasInSpiritForm);
    state.log.unshift(`Blessed Light created Blessing: Light for ${john.name}.`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'blessed-might') {
    const john = state.players[pending.attackerId];
    addBlessingCardToJohn(state, john, 'blessing-might', 'attack', !pending.attackerWasInSpiritForm);
    state.log.unshift(`Blessed Might created Blessing: Might for ${john.name} after combat.`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'dragon-claws') absorbFlames(state, pending.attackerId, pending.fyrePoints ?? 0);
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'arch-beam' && defender.hp > 0) {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'burning') && addForcedStatusCard(state, defender, 'burning', 'hand', pending.attackerId, 'attack', true)) {
      state.log.unshift(`Arch Beam added Burning to ${defender.name}'s Hand after combat.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'escalation' && defender.hp > 0) {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'headache') && addForcedStatusCard(state, defender, 'headache', 'hand', pending.attackerId, 'attack', true)) {
      state.log.unshift(`(Escalation) added Headache to ${defender.name}'s Hand after combat.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'cleanse' && defender.hp > 0) {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'burning')) {
      const applied = addForcedStatusCard(state, defender, 'burning', 'hand', pending.attackerId, 'attack', true);
      if (applied) {
        const targetPosition = pending.defenderPosition ?? defender.position;
        state.spellProjectiles.push({ id: `${state.turn}-cleanse-immolate-${defender.id}-${++instanceSequence}`, casterId: pending.attackerId, targetId: defender.id, from: { ...targetPosition }, to: { ...targetPosition }, path: [{ ...targetPosition }, { ...targetPosition }], count: 1, damage: 0, style: 'cleanse-immolate' });
      }
      if (applied) state.log.unshift(`Cleanse applied a Burning Status Card to ${defender.name}'s Hand after combat.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'excalibur') {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'headache') && addForcedStatusCard(state, defender, 'headache', 'hand', pending.attackerId, 'attack', true)) {
      state.log.unshift(`Excalibur added a Headache Status Card to ${defender.name}'s Hand after combat.`);
    }
  }
  if (pending.barbarianHeadache && !attackCardDebuffsPrevented) {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'headache')) {
      if (addForcedStatusCard(state, defender, 'headache', 'hand', pending.attackerId, 'attack', true)) {
        state.log.unshift(`Barbarian Stance added a Headache Status Card to ${defender.name}'s Hand after combat.`);
      }
    }
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'moonlight') {
    resolveMoonlightWave(state, state.players[pending.attackerId], pending.attackerPosition ?? state.players[pending.attackerId].position, pending.defenderPosition ?? defender.position);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'sting') {
    resolveStingAfterCombat(state, state.players[pending.attackerId], pending.cardInstanceId);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'judgement' && pending.attackValue > defenseValue) {
    const john = state.players[pending.attackerId];
    john.stoicShell = true;
    state.log.unshift(`Judgement won combat and granted Stoic Shell to ${john.name}.`);
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'frostmourne') {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'exhaust')) {
      if (addForcedStatusCard(state, defender, 'exhaust', 'deck', pending.attackerId, 'attack', false)) {
        defender.knownTopCardId = 'exhaust';
        state.log.unshift(`Frostmourne added Exhaust on top of ${defender.name}'s Deck after combat.`);
      }
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'enforce' && defender.hp > 0) {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'panic')) addForcedStatusCard(state, defender, 'panic', 'hand', pending.attackerId, 'attack', true);
    if (!blessingShieldBlocksCombatStatus(state, defender, 'headache')) addForcedStatusCard(state, defender, 'headache', 'hand', pending.attackerId, 'attack', true);
    state.log.unshift(`Enforce resolved its Panic and Headache effects against ${defender.name} after combat.`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'echo-strike') {
    const replicas = spectreReplicas(state, pending.attackerId);
    const victims = echoStrikeVictims(state, pending.attackerId);
    for (const victim of victims) combatDamageCharacterBody(state, victim, 1, pending.attackerId, 'attack');
    state.log.unshift(replicas.length > 0 ? `Echo Strike blasted ${victims.map((victim) => victim.name).join(', ') || 'no adjacent enemies'} around ${replicas.length === 1 ? 'the replica' : `${replicas.length} replicas`}.` : 'Echo Strike found no replica after combat.');
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'pocket-lens' && attackerAfterCombat.hp > 0) {
    const origin = pending.lensAttack?.origin ?? pending.attackerPosition ?? attackerAfterCombat.position;
    const target = pending.lensAttack?.entry?.position ?? pending.lensAttack?.position ?? pending.defenderPosition ?? defender.position;
    resolvePocketLensMovement(state, attackerAfterCombat, { ...origin }, { ...target }, pending.fyrePoints ?? 0, { ...(attackedSpectreReplica(state, pending)?.position ?? defender.position) });
    const won = !blinkMissed && pending.attackValue > defenseValue;
    if (!won && attackerAfterCombat.hp > 0) {
      if (returnDiscardedCardToHand(attackerAfterCombat, pending.cardInstanceId)) state.log.unshift('Pocket Lens did not win combat and returned to Hand.');
    } else if (won && attackerAfterCombat.hp > 0 && !attackCardDebuffsPrevented && defender.hp > 0 && !blessingShieldBlocksCombatStatus(state, defender, 'burning')) {
      if (addForcedStatusCard(state, defender, 'burning', 'hand', pending.attackerId, 'attack', true)) state.log.unshift(`Pocket Lens won combat and applied Burning to ${defender.name}.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && (!attackCardDebuffsPrevented || pending.defenderTombId) && pending.cardId === 'displace' && defender.hp > 0) {
    const targetObject = pending.defenderTombId ? state.objects.find((object) => object.id === pending.defenderTombId) : attackedSpectreReplica(state, pending);
    const targetPosition = targetObject?.position ?? defender.position;
    const attackingBodyPosition = pending.attackerPosition ?? state.players[pending.attackerId].position;
    const dx = Math.sign(targetPosition.x - attackingBodyPosition.x);
    const dy = Math.sign(targetPosition.y - attackingBodyPosition.y);
    const destination = { x: targetPosition.x + dx, y: targetPosition.y + dy };
    const blockedByDirection = !dx && !dy;
    const blockedByEdge = destination.x < 1 || destination.x > boardWidth(state) || destination.y < 0 || destination.y >= boardHeight(state);
    const blockingPlayer = Object.values(state.players).find((player) => player.hp > 0 && player.id !== defender.id && player.position.x === destination.x && player.position.y === destination.y);
    const blockingObject = state.objects.find((object) => object.id !== targetObject?.id && object.position.x === destination.x && object.position.y === destination.y);
    const blockedByAscent = !targetObject && isForbiddenHighGroundAscent(state, targetPosition, destination);
    const blocked = blockedByDirection || blockedByEdge || Boolean(blockingPlayer) || Boolean(blockingObject) || blockedByAscent;
    if (blocked) {
      if (blockingObject && !blockingPlayer && !blockedByAscent) collideWithBreakableObject(state, blockingObject, pending.attackerId);
      dealCombatCardEffectDamage(state, defender, 1, pending.attackerId, 'attack');
      const reason = blockedByAscent ? 'the terrain blocks the push onto High Ground'
        : blockingPlayer ? `${blockingPlayer.name} occupies ${cellLabel(destination)}`
        : blockingObject ? `${blockingObject.name} occupies ${cellLabel(destination)}`
        : blockedByEdge ? `${cellLabel(destination)} is outside the board`
        : 'Spectre and the target do not define a push direction';
      state.log.unshift(`Displace could not push the attacked ${pending.defenderBody === 'replica' ? 'replica' : 'character'} to ${cellLabel(destination)} because ${reason}, and dealt 1 extra Damage.`);
    } else if (targetObject) {
      const from = { ...targetObject.position };
      moveBoardObject(state, targetObject, destination);
      state.objectPushAnimations.push({ id: `${state.turn}-displace-${targetObject.id}-${++instanceSequence}`, objectId: targetObject.id, from, to: destination, dx, dy, collided: false, path: [destination] });
      applyElevationDropDamage(state, { kind: 'object', id: targetObject.id, position: from }, from, destination, pending.attackerId, 'attack');
      state.log.unshift(`Displace pushed the replica 1 Square away from the attacking body.`);
    } else {
      const from = { ...defender.position };
      recordQuestMovement(state, defender.id, 1, false, destination);
      moveCharacterTo(state, defender, destination);
      defender.visualMovement = { from, path: [destination] };
      markCharacterMoved(defender, 'enemy-ability');
      applySlideSquare(state, defender, from, { sourceId: pending.attackerId, sourceKind: 'attack' });
      applyElevationDropDamage(state, { kind: 'player', id: defender.id, position: from }, from, destination, pending.attackerId, 'attack');
      state.log.unshift(`Displace pushed ${defender.name} 1 Square away from the attacking body.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'repent') {
    const john = state.players[pending.attackerId];
    const allCombatDamageNegated = pending.blessingFaithApplied || pending.mythrilHelmetApplied;
    const selfDamage = john.hp > 0 && !allCombatDamageNegated ? dealCombatCardEffectDamage(state, john, 1, john.id, 'attack') : 0;
    if (john.hp > 0 && allCombatDamageNegated) recordCombatDamageBlocked(state, john, 1);
    state.log.unshift(`Repent! dealt ${selfDamage} Damage to ${john.name} after combat.`);
    if (john.hp > 0) {
      state.spellProjectiles.push({ id: `${state.turn}-repent-fire-${++instanceSequence}`, casterId: john.id, targetId: john.id, from: { ...john.position }, to: { ...john.position }, path: [], count: 1, damage: 0, style: 'repent-fire' });
      const impactTarget = pending.defenderBody === 'replica' ? state.objects.find((entry) => entry.id === pending.defenderReplicaId) : defender;
      const impactPosition = impactTarget?.position ?? pending.defenderPosition ?? defender.position;
      state.spellProjectiles.push({ id: `${state.turn}-repent-target-${++instanceSequence}`, casterId: john.id, targetId: impactTarget?.id ?? pending.defenderReplicaId ?? defender.id, from: { ...impactPosition }, to: { ...impactPosition }, path: [], count: 1, damage: 0, style: 'cleanse-immolate' });
      const adjacentEnemies = enemyBodies(state, john.id).filter((body) => distance(john.position, body.position) === 1);
      for (const enemy of adjacentEnemies.filter((body) => body.id !== (impactTarget?.id ?? pending.defenderReplicaId ?? defender.id))) state.spellProjectiles.push({ id: `${state.turn}-repent-immolate-${enemy.id}-${++instanceSequence}`, casterId: john.id, targetId: enemy.id, from: { ...enemy.position }, to: { ...enemy.position }, path: [{ ...enemy.position }, { ...enemy.position }], count: 1, damage: 2, style: 'cleanse-immolate' });
      const damagedEnemies = adjacentEnemies.map((enemy) => ({ enemy, dealt: enemy.ownerId === defender.id && defenseNegatesDamage ? 0 : enemy.ownerId === defender.id ? combatDamageCharacterBody(state, enemy, 2, john.id, 'attack', false, true) : dealDamage(state, state.players[enemy.ownerId], 2, false, john.id, 'attack', true, true) }));
      state.log.unshift(`Repent! dealt 2 Damage to ${damagedEnemies.filter(({ dealt }) => dealt > 0).map(({ enemy }) => enemy.name).join(', ') || 'no adjacent enemies'} after John survived.`);
    } else state.log.unshift('Repent! area Damage and flames were cancelled because John did not survive.');
  }
  if (attackCardDebuffsPrevented && !pending.defenderTombId && ['light-the-saber', 'cut-them-legs'].includes(pending.cardId)) {
    state.log.unshift(`${blinkMissed ? 'Blink' : 'Devour'} prevented the attacking card from applying debuffs during this combat.`);
  }
  if (pending.returnToHandAfterCombat && (pending.cardId !== 'snowball-effect' || !attackPostCombatEffectsCancelled)) {
    const attackerForReturn = state.players[pending.attackerId];
    const discardIndex = attackerForReturn.discard.findIndex((card) => card.instanceId === pending.cardInstanceId);
    if (discardIndex >= 0) {
      const [returnedCard] = attackerForReturn.discard.splice(discardIndex, 1);
      returnedCard.revealedToOpponent = false;
      attackerForReturn.hand.push(returnedCard);
      state.log.unshift(`${pending.cardId === 'snowball-effect' ? 'Snowball Effect' : 'Higround Advantage'} returned ${cardDefinition(returnedCard).name} to ${attackerForReturn.name}'s Hand.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'arcane-bolt') {
    const logan = state.players[pending.attackerId];
    const previousBonus = logan.arcaneBoltAttackBonus;
    logan.arcaneBoltAttackBonus = attackerBeforeCombatEffects.manaMode === 'consume' ? 2 : 1;
    showStatEffect(state, logan, Math.max(0, logan.arcaneBoltAttackBonus - previousBonus), 'ATT');
    state.log.unshift(`Arcane Bolt${attackerBeforeCombatEffects.manaMode === 'consume' ? ' (Consume)' : ''} granted ${logan.name} +${logan.arcaneBoltAttackBonus} ATT until end of turn.`);
  }
  let manaBarrageCombatDamage = 0;
  const barrageBonusVisualStart = state.objectPushAnimations.length;
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'mana-barrage' && attackerBeforeCombatEffects.manaMode === 'consume') {
    const dealt = dealCombatCardEffectDamage(state, defender, 2, pending.attackerId, 'attack');
    state.log.unshift(`Mana Barrage (Consume) dealt ${dealt} guaranteed Damage after combat.`);
  } else if (pending.cardId === 'mana-barrage' && pending.manaBarrageManaApplied) {
    if (attackEffectsCancelled || defenseNegatesDamage) {
      recordCombatDamageBlocked(state, defender, 1);
      state.log.unshift(`${defenseCardId ? cardDefinition({ instanceId: '', cardId: defenseCardId }).name : 'the Defence effect'} prevented Mana Barrage's 1 Mana-powered Damage.`);
    } else if (!attackingUndefendedTomb) {
      manaBarrageCombatDamage = dealCombatCardEffectDamage(state, defender, 1, pending.attackerId, 'attack', false, false, true);
      state.log.unshift(`Mana Barrage dealt ${manaBarrageCombatDamage} Damage from the Mana Point applied during combat.`);
    }
  }
  if (pending.cardId === 'mana-barrage') {
    for (const event of state.objectPushAnimations.slice(barrageBonusVisualStart)) {
      if (event.damage) event.damage.presentationTiming = 'mana-barrage-bonus';
    }
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'chain-punchin') {
    const orkk = state.players[pending.attackerId];
    if (pending.shieldEquippedAtStart) {
      const dropSquares: Cell[] = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const cell = { x: orkk.position.x + dx, y: orkk.position.y + dy };
        if (cell.x < 1 || cell.x > boardWidth(state) || cell.y < 0 || cell.y >= boardHeight(state)) continue;
        const occupied = Object.values(state.players).some((entry) => entry.position.x === cell.x && entry.position.y === cell.y)
          || state.objects.some((entry) => entry.position.x === cell.x && entry.position.y === cell.y);
        if (!occupied) dropSquares.push(cell);
      }
      const dropSquare = dropSquares[0];
      if (dropSquare) unequipOrkkShield(state, orkk.id, dropSquare);
      else state.log.unshift(`Chain Punchin could not drop ${orkk.name}'s Shield because no adjacent Square was empty.`);
      const drawn = drawCards(orkk, 1);
      state.log.unshift(`Chain Punchin drew ${drawn} Card after the equipped Shield was dropped.`);
    } else {
      orkk.actionsRemaining += 1;
      state.log.unshift(`Chain Punchin generated 1 extra Action because ${orkk.name}'s Shield was not equipped during combat.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'teef-strike') {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'exhaust') && addForcedStatusCard(state, defender, 'exhaust', 'hand', pending.attackerId, 'attack', true)) {
      state.log.unshift(`Teef Strike added an Exhaust Status Card to ${defender.name}'s Hand after combat.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'chip-cast') {
    const headacheCount = pending.rageSpent ?? 0;
    let added = 0;
    for (let index = 0; index < headacheCount; index++) if (!blessingShieldBlocksCombatStatus(state, defender, 'headache') && addForcedStatusCard(state, defender, 'headache', 'discard', pending.attackerId, 'attack', true)) added++;
    const isChipStatus = (card: CardInstance) => card.cardId === 'exhaust' || card.cardId === 'headache';
    const handStatuses = defender.hand.filter(isChipStatus);
    const discardStatuses = defender.discard.filter(isChipStatus);
    defender.hand = defender.hand.filter((card) => !isChipStatus(card));
    defender.discard = defender.discard.filter((card) => !isChipStatus(card));
    const shuffledStatuses = [...handStatuses, ...discardStatuses].map((card) => ({ ...card, revealedToOpponent: false }));
    defender.deck = shuffle([...defender.deck, ...shuffledStatuses]); defender.knownTopCardId = null;
    state.log.unshift(`Chip-cast added ${added} Headache Card${added === 1 ? '' : 's'} and shuffled ${shuffledStatuses.length} Exhaust and Headache Card${shuffledStatuses.length === 1 ? '' : 's'} into ${defender.name}'s Deck.`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'shield-bash' && !pending.shieldEquippedAtStart) {
    const orkk = state.players[pending.attackerId];
    const recall = nearestRecallableOrkkShield(state, orkk.id, orkk.position, 16);
    if (recall) {
      const { shield, path } = recall;
      if (path.length > 0) {
        const recallAnimationId = `${state.turn}-shield-bash-${state.objectPushAnimations.length}`;
        const crossedEnemyIds = new Set<string>();
        for (const [pathIndex, cell] of path.entries()) {
          const enemy = enemyBodyAt(state, orkk.id, cell);
          const enemyKey = enemy ? `${enemy.kind}:${enemy.id}` : '';
          if (!enemy || crossedEnemyIds.has(enemyKey)) continue;
          crossedEnemyIds.add(enemyKey);
          const damageAnimationStart = state.objectPushAnimations.length;
          combatDamageCharacterBody(state, enemy, 2, orkk.id, 'attack', true);
          for (const event of state.objectPushAnimations.slice(damageAnimationStart)) {
            if (!event.damage?.collision) continue;
            event.damage.triggerAnimationId = recallAnimationId;
            event.damage.triggerRouteProgress = (pathIndex + 1) / path.length;
          }
          state.log.unshift(`Shield Bash's Shield passed through ${enemy.name} and dealt 2 damage.`);
        }
        pullEnemiesAlongShieldRecall(state, shield, orkk.id, path, 'Shield Bash', recallAnimationId);
        state.objectPushAnimations.push({ id: recallAnimationId, objectId: shield.id, from: { ...shield.position }, to: { ...orkk.position }, dx: Math.sign(orkk.position.x - shield.position.x), dy: Math.sign(orkk.position.y - shield.position.y), collided: false, path: path.map((cell) => ({ ...cell })), removeOnComplete: true, equipPlayerId: orkk.id });
        state.objects = state.objects.filter((entry) => entry.id !== shield.id);
        orkk.shieldEquipped = true;
        state.log.unshift(`Shield Bash recalled and equipped ${orkk.name}'s Shield after combat.`);
      } else state.log.unshift(`Shield Bash could not find a walkable path from the Shield to ${orkk.name}.`);
    } else state.log.unshift('Shield Bash found no Shield on the Board to recall.');
  }
  if (!attackPostCombatEffectsCancelled && (!attackCardDebuffsPrevented || pending.defenderTombId) && pending.cardId === 'knee-blast') {
    const pushDistance = pending.rageSpent ?? 0;
    const attacker = state.players[pending.attackerId];
    const targetReplica = pending.defenderTombId ? state.objects.find((object) => object.id === pending.defenderTombId) : attackedSpectreReplica(state, pending);
    const target: PushEntity = targetReplica ? { kind: 'object', id: targetReplica.id, position: targetReplica.position } : { kind: 'player', id: defender.id, position: defender.position };
    const attackingBodyPosition = pending.attackerPosition ?? attacker.position;
    const dx = Math.sign(target.position.x - attackingBodyPosition.x);
    const dy = Math.sign(target.position.y - attackingBodyPosition.y);
    const pushAnimationStart = state.objectPushAnimations.length;
    const collided = pushDistance > 0 && pushEntity(state, target, dx, dy, pushDistance, 1, attacker.id, false, 'attack');
    if (target.kind === 'player' && state.players[target.id as PlayerId].visualMovement) {
      state.players[target.id as PlayerId].visualMovement!.sourceCardId = 'knee-blast';
    }
    state.log.unshift(`Knee Blast pushed ${targetReplica ? `${defender.name}'s attacked replica` : defender.name} ${pushDistance} Square${pushDistance === 1 ? '' : 's'} away from ${attacker.name}${collided ? ' until a collision' : ''}.`);
    if (collided) {
      const damageDealt = dealCombatCardEffectDamage(state, defender, 1, attacker.id, 'attack', true);
      if (damageDealt > 0) state.log.unshift(`Knee Blast's collision dealt ${damageDealt} Damage to ${defender.name}.`);
      if (!attackCardDebuffsPrevented && !blessingShieldBlocksCombatStatus(state, defender, 'headache')) {
        addForcedStatusCard(state, defender, 'headache', 'hand', pending.attackerId, 'attack', true);
        state.log.unshift(`Knee Blast's collision added a Headache Status Card to ${defender.name}'s Hand.`);
      }
    }
    for (const event of state.objectPushAnimations.slice(pushAnimationStart)) event.attackCardId = 'knee-blast';
  }
  if (defenseCardId === 'arcane-shield' && shieldEquippedAtDefenseStart && !defensePostCombatEffectsCancelled) {
    const adjacentEnemies = enemyBodies(state, defender.id).filter((body) => distance(defender.position, body.position) === 1);
    for (const enemy of adjacentEnemies) combatDamageCharacterBody(state, enemy, 1, defender.id, 'defense');
    state.log.unshift(`Arcane Shield dealt 1 Damage to ${adjacentEnemies.map((enemy) => enemy.name).join(', ') || 'no adjacent enemies'}.`);
  }
  if (defenseCardId === 'fire-shield' && !defensePostCombatEffectsCancelled && defender.hand.some((card) => isBurningCard(card))) {
    const attacker = state.players[pending.attackerId];
    if (attacker.hp > 0 && !blessingShieldBlocksCombatStatus(state, attacker, 'headache')) {
      const applied = addForcedStatusCard(state, attacker, 'headache', 'hand', defender.id, 'defense', true);
      if (applied) state.log.unshift(`Fire Shield applied Headache to ${attacker.name} after combat.`);
    }
  }
  if (defenseCardId === 'wall-of-fire' && !defensePostCombatEffectsCancelled && defender.hp > 0 && defenseValue > pending.attackValue) absorbFlames(state, defender.id);
  if (defenseCardId === 'breezy' && !defensePostCombatEffectsCancelled && defender.hp > 0 && attackerAfterCombat.hp > 0) {
    if (!blessingShieldBlocksCombatStatus(state, attackerAfterCombat, 'exhaust') && addForcedStatusCard(state, attackerAfterCombat, 'exhaust', 'hand', defender.id, 'defense', true)) {
      state.log.unshift(`Breezy added Exhaust to ${attackerAfterCombat.name}'s Hand after combat.`);
    }
  }
  if (defenseCardId === 'yamato' && !defensePostCombatEffectsCancelled) {
    if (pending.attackValue > defenseValue) {
      const adjacentEnemies = enemyBodies(state, defender.id).filter((body) => distance(defender.position, body.position) === 1);
      for (const enemy of adjacentEnemies) combatDamageCharacterBody(state, enemy, 2, defender.id, 'defense');
      state.log.unshift(`Yamato lost combat and dealt 2 Damage to ${adjacentEnemies.map((enemy) => enemy.name).join(', ') || 'no adjacent enemies'}.`);
    }
    grantMerylinSummon(state, defender.id, 'Yamato');
  }
  if (defenseCardId === 'brain-freeze' && !defensePostCombatEffectsCancelled && (state as GameState).phase !== 'finished') {
    const attacker = state.players[pending.attackerId];
    if (attacker.hp > 0 && !blessingShieldBlocksCombatStatus(state, attacker, 'grave-chill')
      && addForcedStatusCard(state, attacker, 'grave-chill', 'hand', defender.id, 'defense', true)) {
      state.log.unshift(`Brain Freeze added Grave Chill to ${attacker.name}'s Hand after combat.`);
    }
  }
  if (defenseCardId === 'oracle' && !defensePostCombatEffectsCancelled) {
    const attacker = state.players[pending.attackerId];
    const hiddenCards = attacker.hand.filter((card) => !isCardRevealedToOpponents(attacker, card, defender.id));
    if (hiddenCards.length > 0) {
      const revealed = hiddenCards[Math.floor(combatRandom() * hiddenCards.length)];
      revealCardToOpponent(state, attacker.id, revealed.instanceId);
      state.log.unshift(`Oracle revealed 1 Card in ${attacker.name}'s Hand after combat.`);
    }
  }
  if (defenseCardId === 'dispersion' && !defensePostCombatEffectsCancelled) {
    const reflectedDamage = Math.min(4, damage);
    const adjacentEnemies = enemyBodies(state, defender.id).filter((body) => distance(body.position, defenderCombatPosition) === 1);
    for (const enemy of adjacentEnemies) combatDamageCharacterBody(state, enemy, reflectedDamage, defender.id, 'defense');
    state.log.unshift(`Dispersion dealt ${reflectedDamage} Damage to ${adjacentEnemies.map((enemy) => enemy.name).join(', ') || 'no adjacent enemies'} around the attacked ${pending.defenderBody === 'replica' ? 'replica' : 'Spectre'}.`);
  }
  if (defenseCardId === 'accumulate' && !defensePostCombatEffectsCancelled) {
    const stored = Math.min(3, damage);
    defender.spectreAccumulateStored = (defender.spectreAccumulateStored ?? 0) + stored;
    state.log.unshift(`Accumulate stored +${stored} ATT for ${defender.name}'s next turn (${defender.spectreAccumulateStored} total stored).`);
  }
  if (defenseCardId === 'arcane-shield' && !shieldEquippedAtDefenseStart && !defensePostCombatEffectsCancelled) {
    const recall = nearestRecallableOrkkShield(state, defender.id, defender.position, 16);
    if (recall) {
      const { shield, path } = recall;
      if (path.length > 0) {
        const recallAnimationId = `${state.turn}-arcane-shield-${state.objectPushAnimations.length}`;
        state.objectPushAnimations.push({ id: recallAnimationId, objectId: shield.id, from: { ...shield.position }, to: { ...defender.position }, dx: Math.sign(defender.position.x - shield.position.x), dy: Math.sign(defender.position.y - shield.position.y), collided: false, path: path.map((cell) => ({ ...cell })), removeOnComplete: true, equipPlayerId: defender.id });
        state.objects = state.objects.filter((entry) => entry.id !== shield.id);
        defender.shieldEquipped = true;
        state.log.unshift(`Arcane Shield recalled and equipped ${defender.name}'s Shield after combat.`);
      } else state.log.unshift(`Arcane Shield could not find a walkable path from the Shield to ${defender.name}.`);
    } else state.log.unshift('Arcane Shield found no Shield on the Board to recall.');
  }
  if (defenseCardId === 'bak-door' && !defensePostCombatEffectsCancelled && defender.character === 'orkk' && defender.hp > 0) {
    state.bakDoor = { combat: structuredClone(pending) };
  }
  if (defenseCardId === 'countaspell' && !defensePostCombatEffectsCancelled && defender.hp > 0 && state.players[pending.attackerId].hp > 0 && defender.rageStacks > 0) {
    const effect = { playerId: defender.id, attackerId: pending.attackerId, combat: structuredClone(pending) };
    // Include the deferred effect when checking whether combat protection is useful.
    if (combatCardForecasts.has(state)) spendCountaSpellRage(state, effect);
    else state.countaSpell = effect;
  }
  if (defenseCardId === 'mana-baryer' && !shieldEquippedAtDefenseStart && !defensePostCombatEffectsCancelled) {
    const recall = nearestRecallableOrkkShield(state, defender.id, defender.position, 16);
    if (recall) {
      const { shield, path } = recall;
      if (path.length > 0) {
        const recallAnimationId = `${state.turn}-mana-baryer-${state.objectPushAnimations.length}`;
        const crossedEnemyIds = new Set<string>();
        for (const [pathIndex, cell] of path.entries()) {
          const enemy = enemyBodyAt(state, defender.id, cell);
          const enemyKey = enemy ? `${enemy.kind}:${enemy.id}` : '';
          if (!enemy || crossedEnemyIds.has(enemyKey)) continue;
          crossedEnemyIds.add(enemyKey);
          const damageAnimationStart = state.objectPushAnimations.length;
          combatDamageCharacterBody(state, enemy, 2, defender.id, 'defense', true);
          for (const event of state.objectPushAnimations.slice(damageAnimationStart)) {
            if (!event.damage?.collision) continue;
            event.damage.triggerAnimationId = recallAnimationId;
            event.damage.triggerRouteProgress = (pathIndex + 1) / path.length;
          }
          state.log.unshift(`Mana Baryer's Shield passed through ${enemy.name} and dealt 2 damage.`);
        }
        pullEnemiesAlongShieldRecall(state, shield, defender.id, path, 'Mana Baryer', recallAnimationId);
        state.objectPushAnimations.push({ id: recallAnimationId, objectId: shield.id, from: { ...shield.position }, to: { ...defender.position }, dx: Math.sign(defender.position.x - shield.position.x), dy: Math.sign(defender.position.y - shield.position.y), collided: false, path: path.map((cell) => ({ ...cell })), removeOnComplete: true, equipPlayerId: defender.id });
        state.objects = state.objects.filter((entry) => entry.id !== shield.id);
        defender.shieldEquipped = true;
        state.log.unshift(`Mana Baryer recalled and equipped ${defender.name}'s Shield after combat.`);
      } else state.log.unshift(`Mana Baryer could not find a walkable path from the Shield to ${defender.name}.`);
    } else state.log.unshift('Mana Baryer found no Shield on the Board to recall.');
  }
  if (defenseCardId === 'arcane-barrier' && !defensePostCombatEffectsCancelled) {
    if (pending.cardId === 'pyrodash' && !attackPostCombatEffectsCancelled) {
      state.pendingArcaneBarrier = { combat: structuredClone(pending) };
    } else resolveArcaneBarrier(state, pending);
  }
  let counterspellPresentation: CombatReveal['counterspell'];
  if (defenseCardId === 'counterspell' && !defensePostCombatEffectsCancelled) {
    counterspellPresentation = { empowered: defender.manaPoints > 0 };
    const retaliation = defender.manaPoints > 0 ? 1 : 0;
    if (retaliation > 0) dealCombatCardEffectDamage(state, state.players[pending.attackerId], retaliation, defender.id, 'defense');
    const counterTarget = state.players[pending.attackerId];
    if (!blessingShieldBlocksCombatStatus(state, counterTarget, 'headache')) {
      addForcedStatusCard(state, counterTarget, 'headache', 'deck', defender.id, 'defense', false);
      counterTarget.knownTopCardId = 'headache';
      state.log.unshift(`Counterspell ${retaliation > 0 ? `dealt 1 Damage to ${counterTarget.name} and ` : ''}placed Headache on top of their Deck${retaliation > 0 ? ' because Logan had stored Mana' : ''}.`);
    }
  }
  if (defenseCardId === 'tactician' && !defensePostCombatEffectsCancelled) {
    const tacticianAttacker = state.players[pending.attackerId];
    if (tacticianEmpowered) state.log.unshift(`Tactician had Value 3 because ${defender.name} was orthogonally adjacent to an eligible High Ground Square or Column.`);
    else if (!blessingShieldBlocksCombatStatus(state, tacticianAttacker, 'exhaust')) {
      if (addForcedStatusCard(state, tacticianAttacker, 'exhaust', 'deck', defender.id, 'defense', false)) {
        tacticianAttacker.knownTopCardId = 'exhaust';
        state.log.unshift(`Tactician had Value 1 and added Exhaust on top of ${tacticianAttacker.name}'s Deck.`);
      }
    }
  }
  if (defenseCardId === 'blink' && !defensePostCombatEffectsCancelled && (pending as BlinkPendingAttack).blinkDestination) {
    const blink = pending as BlinkPendingAttack;
    const payment = blink.blinkManaSpent ? `spending ${blink.blinkManaSpent} Mana` : 'discarding a Card from Hand';
    state.log.unshift(`${defender.name} paid for Blink by ${payment} and will teleport after the combat window closes.`);
  }
  if (pending.generatesMana) gainManaFromResolvedSpell(state, state.players[pending.attackerId]);
  const attacker = state.players[pending.attackerId];
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'mockingjay' && pending.mockingjayDrawAfterCombat && attacker.hp > 0) {
    const drawn = drawCards(attacker, 1);
    state.log.unshift(`Mockingjay drew ${drawn} Card for ${attacker.name} after combat.`);
  }
  resolveEvocationAttackDraw(state, attacker);
  resolveTsuruAfterCombat(state, pending, defenseCardId, {
    attack: !attackPostCombatEffectsCancelled,
    defense: defenseCardId !== null && !blessedMightCancelsDefenseCard(pending, defenseCardId),
  });
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'qombucha' && (blinkMissed || pending.attackValue <= defenseValue) && attacker.hp > 0) {
    attacker.hand.push({ instanceId: `${attacker.id}-heated-debate-${++instanceSequence}`, cardId: 'heated-debate', revealedToOpponent: true });
    state.log.unshift(`Qombucha created (Heated Debate) in ${attacker.name}'s Hand after combat.`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'fistbolt') {
    attacker.rageStacks += 1;
    state.log.unshift(`Fistbolt generated 1 Rage after combat (${attacker.rageStacks} total).`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'shield-bash' && pending.shieldEquippedAtStart) {
    attacker.rageStacks += 1;
    state.log.unshift(`Shield Bash generated 1 Rage after all combat effects resolved because ${attacker.name}'s Shield was already equipped (${attacker.rageStacks} total).`);
  }
  let postCombatChoicePending = false;
  if (attacker.hp === 0 || defender.hp === 0) {
    state.phase = state.winner ? 'finished' : 'active';
  }
  else if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'force-disarm') {
    state.phase = 'active';
    const attackCards = defender.hand.filter((card) => cardDefinition(card).kind === 'attack');
    if (attackCards.length > 0) {
      state.phase = 'choosing-force-disarm-discard';
      state.forceDisarm = { targetId: defender.id, cardKind: 'attack', source: 'force-disarm' };
      state.log.unshift(`${defender.name} must discard 1 Attack card due to Force Disarm.`);
    } else {
      defender.hand.forEach((card) => { card.revealedToOpponent = true; });
      if (!blessingShieldBlocksCombatStatus(state, defender, 'exhaust') && addForcedStatusCard(state, defender, 'exhaust', 'hand', pending.attackerId, 'attack', true)) {
        state.log.unshift(`${defender.name} had no Attack Card; Force Disarm added an Exhaust Card to their Hand.`);
      }
    }
  }
  else if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'teef-strike') {
    const defendCards = defender.hand.filter((card) => cardDefinition(card).kind === 'defend');
    state.phase = 'active';
    if (defendCards.length > 0) {
      state.phase = 'choosing-force-disarm-discard';
      state.forceDisarm = { targetId: defender.id, cardKind: 'defend', source: 'teef-strike' };
      state.log.unshift(`${defender.name} must discard 1 Defend Card due to Teef Strike.`);
    } else if (defendCards.length === 0) {
      state.log.unshift(`${defender.name} had no Defend Card to discard for Teef Strike.`);
    }
  }
  else if (!attackPostCombatEffectsCancelled && pending.cardId === 'dance-through') {
    state.phase = 'dance-through';
    state.danceThrough = { combat: pending.breezyNegatesDamage ? pending : undefined, playerId: pending.attackerId, stepsRemaining: 3, enemyUnderfoot: null, objectUnderfoot: null, damagePrevented: false, pinnedEnemyIds: [] } as typeof state.danceThrough & { objectUnderfoot: string | null; pinnedEnemyIds: PlayerId[] };
    state.log.unshift('Dance Through: Obi Wan Shinobi may move 1 square up to 3 times.');
  } else state.phase = 'active';
  if (devourNegatesDamage && !defensePostCombatEffectsCancelled && devourReplicas.length > 1 && state.phase !== 'finished') {
    const replicas = spectreReplicas(state, defender.id);
    if (replicas.length > 0) {
      (state as SpectreTargetingState).spectrePerkOrigin = { casterId: defender.id, perkId: 'devour', level: 1, origin: 'replica', replicaId: replicas[0].id, undo: null };
      state.phase = 'choosing-spectre-perk-origin';
      postCombatChoicePending = true;
      state.log.unshift('Devour: choose one replica to destroy after combat.');
    }
  }
  if (!attackPostCombatEffectsCancelled && !blinkMissed && pending.cardId === 'mana-blast' && defender.hp > 0 && state.phase !== 'finished') {
    const discardable = defender.hand.filter((card) => !cardDefinition(card).cannotBeDiscarded);
    if (discardable.length > 0) {
      state.phase = 'mana-blast-offer';
      postCombatChoicePending = true;
      state.log.unshift(`${defender.name} may discard 1 Card to prevent ${attacker.name} from gaining Mana from Mana Blast.`);
    } else if (discardable.length === 0) {
      state.log.unshift(`${defender.name} had no Card they could discard; Mana Blast grants no Mana.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'grimoire-cleanse' && defender.hp > 0 && state.phase !== 'finished') {
    const eligibleCount = defender.hand.filter((card) => !cardDefinition(card).cannotBeDiscarded).length;
    const removals = Math.min(2, combatDamageDealt, eligibleCount);
    if (removals > 0) {
      pending.grimoireDiscardsRemaining = removals;
      state.phase = 'choosing-grimoire-discard';
      postCombatChoicePending = true;
      state.log.unshift(`${defender.name} must Remove ${removals} Card${removals === 1 ? '' : 's'} for Grimoire Cleanse.`);
    } else if (combatDamageDealt === 0) state.log.unshift('Grimoire Cleanse dealt no combat Damage.');
    else if (!eligibleCount) state.log.unshift(`${defender.name} had no eligible Cards to Remove for Grimoire Cleanse.`);
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'hex' && state.phase !== 'finished' && defender.hp > 0) {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'grave-chill')
      && addForcedStatusCard(state, defender, 'grave-chill', 'hand', attacker.id, 'attack', true)) {
      state.log.unshift(`Hex added Grave Chill to ${defender.name}'s Hand.`);
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'enfeeble' && state.phase !== 'finished') {
    if (!blessingShieldBlocksCombatStatus(state, defender, 'exhaust')
      && addForcedStatusCard(state, defender, 'exhaust', 'hand', attacker.id, 'attack', true)) {
      state.log.unshift(`Enfeeble added Exhaust to ${defender.name}'s Hand.`);
    }
    const attackCards = defender.hand.filter((card) => cardDefinition(card).kind === 'attack');
    if (defender.hp <= 0) {
      state.log.unshift(`Enfeeble's remaining effects were skipped because ${defender.name} was defeated.`);
    } else if (attackCards.length > 0) {
      const discarded = attackCards[Math.floor(combatRandom() * attackCards.length)];
      discardFromHand(defender, discarded.instanceId);
      state.log.unshift(`Enfeeble forced ${defender.name} to randomly discard ${cardDefinition(discarded).name}.`);
    } else {
      if (!blessingShieldBlocksCombatStatus(state, defender, 'grave-chill')
        && addForcedStatusCard(state, defender, 'grave-chill', 'hand', attacker.id, 'attack', true)) {
        state.log.unshift(`Enfeeble found no Attack Card to discard and added Grave Chill to ${defender.name}'s Hand.`);
      }
    }
  }
  if (!attackPostCombatEffectsCancelled && !attackCardDebuffsPrevented && pending.cardId === 'finger-of-death' && state.phase !== 'finished'
    && addForcedStatusCard(state, defender, 'headache', 'deck', attacker.id, 'attack', true)) {
    state.log.unshift(`Finger of Death added Headache on top of ${defender.name}'s Deck.`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'shadow-barter' && state.phase !== 'finished') {
    const drawn = drawCards(attacker, 1);
    const discardable = defender.hand.filter((card) => !cardDefinition(card).cannotBeDiscarded);
    if (attackCardDebuffsPrevented) {
      const protection = pending.defenderTombId ? 'the Tomb' : blinkMissed ? 'Blink' : 'Devour';
      state.log.unshift(`Shadow Barter: ${attacker.name} drew ${drawn} Card; ${protection} prevented ${defender.name}'s forced discard.`);
      if (beginShadowBarterTombChoice(state, attacker.id)) postCombatChoicePending = true;
    } else if (discardable.length > 0) {
      (state as ShadowBarterState).shadowBarter = { attackerId: attacker.id, defenderId: defender.id };
      state.phase = 'choosing-shadow-barter-discard';
      postCombatChoicePending = true;
      state.log.unshift(`Shadow Barter: ${attacker.name} drew ${drawn} Card; ${defender.name} must discard 1 Card.`);
    } else {
      state.log.unshift(`Shadow Barter: ${attacker.name} drew ${drawn} Card; ${defender.name} had no eligible Card to discard.`);
      if (beginShadowBarterTombChoice(state, attacker.id)) postCombatChoicePending = true;
    }
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'snowball-effect' && attacker.manaMode === 'consume' && state.phase !== 'finished') {
    const drawn = drawCards(attacker, 1);
    state.phase = 'choosing-snowball-discard';
    state.log.unshift(`Snowball Effect (Consume): ${attacker.name} drew ${drawn} Card and must discard 1 Card from Hand.`);
  }
  if (defenseCardId === 'double-jump' && !defensePostCombatEffectsCancelled && defender.hp > 0 && state.phase !== 'finished') {
    if (defenderImmobilized) {
      state.log.unshift(`Double Jump movement was skipped because ${defenderImmobilizedReason(defender)} prevents ${defender.name} from moving.`);
    } else {
      const resumePhase = state.phase;
      state.phase = 'double-jump';
      state.doubleJump = { playerId: defender.id, stepsRemaining: 2, enemyUnderfoot: null, objectUnderfoot: null, resumePhase, pinnedEnemyIds: [] } as typeof state.doubleJump & { objectUnderfoot: string | null; pinnedEnemyIds: PlayerId[] };
      state.log.unshift('Double Jump: Obi Wan Shinobi must move 1 square twice.');
    }
  }
  if (defenseCardId === 'feed-the-spirit' && !defensePostCombatEffectsCancelled && defender.hp > 0 && state.phase !== 'finished') {
    if (!defenderSpiritFormAtCombatStart && defender.spiritForm) {
      const healed = healPlayer(state, defender, 2);
      state.log.unshift(`Feed the Spirit restored ${healed} Hit Points because ${defender.name} entered Spirit Form during combat.`);
    }
    const blessings = defender.hand.filter((card) => cardDefinition(card).name.startsWith('Blessing:'));
    if (blessings.length > 0) {
      // Feed the Spirit uses the same phase as Mana Blast and resumes any attack choice afterward.
      pending.feedSpiritOffered = true;
      pending.feedSpiritResumePhase = state.phase;
      state.phase = 'mana-blast-offer';
      postCombatChoicePending = true;
      state.log.unshift(`${defender.name} may Remove a Blessing Card to restore ${pending.feedSpiritCombatDamage ?? 0} Hit Point${(pending.feedSpiritCombatDamage ?? 0) === 1 ? '' : 's'} lost from combat Damage with Feed the Spirit.`);
    }
  }
  if (defenseCardId === 'thorns' && !defensePostCombatEffectsCancelled && !defenderSpiritFormAtCombatStart && defender.spiritForm && state.phase !== 'finished') {
    if (attacker.windwalkerUnrestrictedMovement) {
      state.log.unshift(`Windwalker Stance ignored Thorns's MOV annulment after ${defender.name} entered Spirit Form.`);
    } else if (!preventShinobiStatus(state, attacker, "Thorns's MOV annulment")) {
      const annulledMovement = attacker.movementRemaining;
      spendAppleMovement(attacker, annulledMovement);
      attacker.movementRemaining = 0;
      if (attacker.character === 'john-christ') attacker.johnCumulativeMovementRemaining = 0;
      attacker.movementAnnulledByBlessedSwiftness = true;
      state.log.unshift(`Thorns annulled ${annulledMovement} unspent MOV from ${attacker.name} after ${defender.name} entered Spirit Form.`);
    }
  }
  if (defenseCardId === 'split' && defender.hp > 0 && !defensePostCombatEffectsCancelled && state.phase !== 'finished') {
    (state as SpectreTargetingState).pendingSplit = { defenderId: defender.id, origin: { ...defender.position } };
    postCombatChoicePending = true;
  }
  const defenderSufferedDamage = ((state as GameState & { damageLog?: DamageLogEntry[] }).damageLog ?? []).slice(defenderDamageEventStart).some((event) => event.eventType === 'damage' && event.targetId === defender.id && event.amount > 0);
  if (defenseCardId === 'anguish' && defender.hp > 0 && !defensePostCombatEffectsCancelled && state.phase !== 'finished') {
    (state as SpectreTargetingState).pendingAnguish = { defenderId: defender.id, attackerId: attacker.id, sufferedDamage: defenderSufferedDamage };
    postCombatChoicePending = true;
  }
  if (defenseCardId === 'sacrifice' && !defensePostCombatEffectsCancelled && pending.attackValue > defenseValue && defender.character === 'wreckna' && state.phase !== 'finished') {
    attacker.hp = Math.max(0, attacker.hp - 1);
    state.log.unshift(`${attacker.name} lost 1 HP for ${defender.name}'s Sacrifice.`);
    if (attacker.hp === 0) registerCharacterDefeat(state, attacker, defender.id);
    if (attacker.hp > 0 && !blessingShieldBlocksCombatStatus(state, attacker, 'grave-chill')
      && addForcedStatusCard(state, attacker, 'grave-chill', 'hand', defender.id, 'defense', true)) {
      state.log.unshift(`Sacrifice added Grave Chill to ${attacker.name}'s Hand.`);
    }
    if (!state.winner && defender.hp > 0) {
      const hasEligibleSquare = availableWrecknaTombSquares(state, defender.id).length > 0;
      if (hasEligibleSquare) {
        const resumePhase = state.phase;
        (state as WrecknaChoiceState).sacrificeTomb = { casterId: defender.id, resumePhase };
        state.phase = 'choosing-sacrifice-tomb-square';
        postCombatChoicePending = true;
        state.log.unshift(`Sacrifice: ${defender.name} must choose an empty Square within attacking range to create a Tomb.`);
      } else state.log.unshift(`Sacrifice created no Tomb because no eligible Square is within ${defender.name}'s attacking range.`);
    }
  }
  if (defenseCardId === 'immortality' && !pending.immortalityNegatesDamage && !defensePostCombatEffectsCancelled && defender.character === 'wreckna'
    && !blinkMissed && pending.attackValue > defenseValue
    && defender.hp > 0 && state.phase !== 'finished') {
    const available = state.objects.some((object) => testPhylacteryTargetEligible(state, defender, object, 'immortality'));
    if (available) {
      (state as WrecknaChoiceState).testPhylactery = { casterId: defender.id, level: 1, undo: null, resumePhase: state.phase, source: 'immortality' };
      state.phase = 'choosing-test-phylactery-target';
      postCombatChoicePending = true;
      state.log.unshift(`Immortality: ${defender.name} lost combat and can infuse a visible Object within Range ${IMMORTALITY_PHYLACTERY_RANGE}.`);
    } else state.log.unshift(`Immortality could create no Phylactery because no eligible Object is visible within Range ${IMMORTALITY_PHYLACTERY_RANGE}.`);
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'frostmourne' && state.phase !== 'finished') {
    const attacker = state.players[pending.attackerId];
    if (beginFrostmourneChoice(state, attacker, pending.cardInstanceId, state.phase)) postCombatChoicePending = true;
  }
  if (defenseCardId === 'counterflame' && !defensePostCombatEffectsCancelled) state.pendingCounterflame = { combat: structuredClone(pending) };
  if (pending.lensBurning && !preventShinobiStatus(state, defender, 'Lens Burning', true)) state.pendingLensBurning = { casterId: attacker.id, targetId: defender.id };
  if (pending.shinobiProtection && defender.hp > 0) {
    const removed = removeShinobiDebuffs(state, defender);
    if (removed > 0) state.log.unshift(`Not a Shinobi You Looking For removed ${removed} negative status${removed === 1 ? '' : 'es'} from ${defender.name} after combat.`);
    if (pending.shinobiProtection.prevented) rewardShinobiCleanse(state, defender, pending.shinobiProtection);
    // Pyrodash and Dance Through can still apply this Attack's Status Card after combat.
    defender.shinobiTurnProtection = { rewarded: Boolean(pending.shinobiProtection.rewarded) };
    delete pending.shinobiProtection;
    state.log.unshift(`${defender.name} is protected from negative statuses until the next turn starts.`);
  }
  if (carianReturnDefenseInstanceId && returnDiscardedCardToHand(defender, carianReturnDefenseInstanceId)) state.log.unshift(`Carian Stance returned ${cardDefinition({ instanceId: '', cardId: defenseCardId! }).name} to ${defender.name}'s Hand after combat.`);
  if (!postCombatChoicePending) state.pendingAttack = null;
  if ((pending as PendingAttack & { flurryDiscardAfterCombat?: boolean }).flurryDiscardAfterCombat && state.phase !== 'finished') {
    if (attacker.hand.some((card) => !cardDefinition(card).cannotBeDiscarded)) {
      state.flurry = { defenderId: defender.id, attackerId: attacker.id, resumePhase: state.phase, remainingEnemyDiscards: 1 };
      state.phase = 'choosing-flurry-enemy-discard';
      state.log.unshift(`${attacker.name} must discard 1 Card after the combat window closes.`);
    } else state.log.unshift(`${attacker.name} had no Card eligible for Flurry's forced discard after combat.`);
  }
  state.combatReveal = null;
  beginQueuedNarration(state, !attackPostCombatEffectsCancelled && pending.cardId === 'escalation' ? [pending.attackerId] : []);
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'pyrodash' && attacker.hp > 0 && state.phase !== 'finished') {
    const lens = pending.lensAttack ? { ...pending.lensAttack, position: { ...(state.objects.find((object) => object.id === pending.lensAttack!.lensId)?.position ?? pending.lensAttack.position) }, target: { ...(attackedSpectreReplica(state, pending)?.position ?? defender.position) } } : undefined;
    state.pyrodash = { playerId: attacker.id, fp: pending.fyrePoints ?? 0, target: { ...(lens?.entry?.position ?? lens?.position ?? attackedSpectreReplica(state, pending)?.position ?? defender.position) }, lens, returnTo: { ...(pending.pyrodashOrigin ?? attacker.position) }, combat: structuredClone(pending) };
  }
  if (!attackPostCombatEffectsCancelled && pending.cardId === 'mockingjay') beginMockingjayNarrativeSpend(state, pending.attackerId);
  // Finalize discard-based quest progress in the deferred result now. The
  // acknowledgement command receives a deserialized state and therefore cannot
  // reuse this command's WeakMap discard baseline later.
  resolvePendingCounterflame(state);
  scorePendingDiscards(state);
  const deferredAfterCombatState = JSON.stringify(state);
  const attackCard = cardDefinition({ instanceId: '', cardId: pending.cardId });
  stateBeforeAfterCombatEffects.combatReveal = { attackCardId: pending.cardId, defendCardId: defenseCardId, attackBase: attackCard.value, attackTotal: pending.attackValue, defendBase: defenseBaseValue, defendTotal: defenseValue, attackModifiers: pending.attackModifiers ?? [], defendModifiers, combatWinnerId: blinkMissed ? pending.defenderId : pending.attackValue > defenseValue ? pending.attackerId : pending.defenderId, combatDamage: combatDamageDealt + manaBarrageCombatDamage, combatStackApplied: pending.combatStackApplied, soulStrikeResult: pending.soulStrikeResult, expiresAt: Date.now() + 10_000, acknowledged: [], deferredAfterCombatState };
  stateBeforeAfterCombatEffects.combatReveal.counterspell = counterspellPresentation;
  // Use actual damage events so prevention, healing, and defensive retaliation
  // cannot make a harmless attack look like it will land a hit.
  stateBeforeAfterCombatEffects.combatReveal.afterCombatAttackDamage = ((state as GameState & { damageLog?: DamageLogEntry[] }).damageLog ?? [])
    .slice(afterCombatDamageEventStart)
    .filter((event) => event.eventType === 'damage' && event.sourceId === pending.attackerId && event.targetId === pending.defenderId)
    .reduce((total, event) => total + event.amount, 0);
  const blink = pending as BlinkPendingAttack;
  if (blink.blinkOrigin && blink.blinkDestination) {
    stateBeforeAfterCombatEffects.players[defender.id].position = { ...blink.blinkOrigin };
    delete stateBeforeAfterCombatEffects.players[defender.id].visualMovement;
    (stateBeforeAfterCombatEffects.combatReveal as BlinkCombatReveal).blinkTeleport = {
      defenderId: defender.id, from: blink.blinkOrigin, to: blink.blinkDestination, missed: Boolean(blink.blinkMissed),
    };
  }
  return ok(stateBeforeAfterCombatEffects);
}

function acknowledgeCombat(state: GameState, playerId: PlayerId, combatExpiresAt?: number): CommandResult {
  if (state.phase === 'choosing-mockingjay-defense') return fail(state, 'Resolve the Mockingjay defense choice before continuing combat.');
  if (state.phase === 'choosing-combat-stack') return fail(state, 'Submit your Combat Stack choice before acknowledging the result.');
  const reveal = state.combatReveal;
  if (!reveal) return ok(state);
  if (combatExpiresAt != null && reveal.expiresAt !== combatExpiresAt) return ok(state);
  const participants = state.pendingAttack ? [state.pendingAttack.attackerId, state.pendingAttack.defenderId] : (Object.keys(state.players) as PlayerId[]).slice(0, 2);
  if (!participants.includes(playerId)) return fail(state, 'Only players in this combat may acknowledge its result.');
  if (!reveal.acknowledged.includes(playerId)) reveal.acknowledged.push(playerId);
  if (participants.every((id) => reveal.acknowledged.includes(id))) {
    if (reveal.deferredAfterCombatState) {
      const resolvedState = JSON.parse(reveal.deferredAfterCombatState) as GameState;
      resolvedState.combatReveal = null;
      return ok(resolvedState);
    }
    state.combatReveal = null;
  }
  return ok(state);
}

function resumeFlurryCombat(state: GameState, flurry: NonNullable<GameState['flurry']>): CommandResult {
  state.phase = flurry.resumePhase;
  state.flurry = null;
  return flurry.resumeDefenseCommand ? resolveDefense(state, flurry.resumeDefenseCommand) : ok(state);
}

function resolveFlurryDecline(state: GameState, playerId: PlayerId): CommandResult {
  if (state.phase !== 'flurry-offer' || state.flurry?.defenderId !== playerId) return fail(state, 'No Flurry choice is pending for this player.');
  const flurry = state.flurry;
  state.log.unshift(`${state.players[playerId].name} declined the Flurry discard.`);
  return resumeFlurryCombat(state, flurry);
}

function resolveFlurryPay(state: GameState, playerId: PlayerId, _cardInstanceId: string): CommandResult {
  const flurry = state.flurry;
  if (state.phase !== 'flurry-offer' || !flurry || flurry.defenderId !== playerId) return fail(state, 'No Flurry choice is pending for this player.');
  const defender = state.players[playerId];
  {
    const attacker = state.players[flurry.attackerId];
    defender.hp = Math.max(0, defender.hp - 1);
    state.log.unshift(`${defender.name} lost 1 HP to activate Flurry's forced discard.`);
    if (defender.hp === 0) {
      if (flurry.resumeDefenseCommand?.type === 'defend') discardFromHand(defender, flurry.resumeDefenseCommand.cardInstanceId);
      registerCharacterDefeat(state, defender, attacker.id);
      state.pendingAttack = null;
      state.flurry = null;
      state.phase = state.winner ? 'finished' : 'active';
      return ok(state);
    }
    if (state.pendingAttack) (state.pendingAttack as PendingAttack & { flurryDiscardAfterCombat?: boolean }).flurryDiscardAfterCombat = true;
    return resumeFlurryCombat(state, flurry);
  }
}

function resolveFlurryEnemyDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const flurry = state.flurry;
  if (state.phase !== 'choosing-flurry-enemy-discard' || !flurry || flurry.attackerId !== playerId) return fail(state, 'No Flurry enemy discard is pending for this player.');
  const attacker = state.players[playerId];
  const card = attacker.hand.find((entry) => entry.instanceId === cardInstanceId);
  if (!card) return fail(state, 'That card is not in the attacker’s Hand.');
  const definition = cardDefinition(card);
  if (definition.cannotBeDiscarded) return fail(state, `${definition.name} cannot be discarded.`);
  const name = definition.name;
  discardFromHand(attacker, cardInstanceId, 'discarded');
  flurry.remainingEnemyDiscards -= 1;
  state.log.unshift(`${attacker.name} discarded ${name} (${flurry.remainingEnemyDiscards} remaining).`);
  if (flurry.remainingEnemyDiscards === 0 || !attacker.hand.some((entry) => !cardDefinition(entry).cannotBeDiscarded)) {
    return resumeFlurryCombat(state, flurry);
  }
  return ok(state);
}

function resolveForceDisarmDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  if (state.phase !== 'choosing-force-disarm-discard' || state.forceDisarm?.targetId !== playerId) return fail(state, 'No Force Disarm discard is pending for this player.');
  const player = state.players[playerId];
  const card = player.hand.find((entry) => entry.instanceId === cardInstanceId);
  const requiredKind = state.forceDisarm.cardKind ?? 'attack';
  const forceDisarmSource = state.forceDisarm.source as string | undefined;
  const lockedDefense = (state.pendingAttack as OrderedPreCombatAttack | null)?.preCombatDefenseCommand;
  if (forceDisarmSource === 'drain-strength' && lockedDefense?.type === 'defend' && lockedDefense.cardInstanceId === cardInstanceId) return fail(state, 'The played Defend Card is already committed; choose another Card from Hand.');
  const fearJustice = 'remainingTargetIds' in state.forceDisarm;
  const mindBlast = 'mindBlastLevel' in state.forceDisarm;
  const source = mindBlast ? 'Mind Blast' : fearJustice ? 'Fear the Justice' : forceDisarmSource === 'drain-strength' ? 'Drain Strength' : forceDisarmSource === 'teef-strike' ? 'Teef Strike' : 'Force Disarm';
  const automaticBanner = card?.cardId === 'banner' || card?.cardId === 'banner-draw' || card?.cardId === 'overpower';
  if (!card || cardDefinition(card).cannotBeDiscarded || (!automaticBanner && !mindBlast && cardDefinition(card).kind !== requiredKind)) return fail(state, mindBlast ? 'Mind Blast requires a discardable Card.' : `${source} requires a ${requiredKind === 'attack' ? 'Attack' : 'Defend'} Card to be discarded.`);
  const name = cardDefinition(card).name;
  discardFromHand(player, cardInstanceId, 'discarded');
  state.log.unshift(`${player.name} discarded ${name} due to ${source}.`);
  if (forceDisarmSource === 'drain-strength') {
    state.forceDisarm = null;
    state.phase = 'defending';
    if (lockedDefense) return resolveDefense(state, lockedDefense);
    return ok(state);
  }
  if (mindBlast) {
    const pending = state.forceDisarm as typeof state.forceDisarm & { mindBlastLevel: number; mindBlastCasterId: PlayerId };
    finishMindBlast(state, state.players[pending.mindBlastCasterId], player, pending.mindBlastLevel);
    return ok(state);
  }
  const remainingTargetIds = fearJustice ? ((state.forceDisarm as typeof state.forceDisarm & { remainingTargetIds: PlayerId[] }).remainingTargetIds ?? []) : [];
  const nextTargetId = remainingTargetIds.find((id) => state.players[id].hand.some((entry) => cardDefinition(entry).kind === 'defend'));
  if (nextTargetId) {
    const nextIndex = remainingTargetIds.indexOf(nextTargetId);
    state.forceDisarm = { targetId: nextTargetId, cardKind: 'defend', source: 'force-disarm', remainingTargetIds: remainingTargetIds.slice(nextIndex + 1) } as typeof state.forceDisarm & { remainingTargetIds: PlayerId[] };
    state.log.unshift(`Fear the Justice requires ${state.players[nextTargetId].name} to discard 1 Defend Card.`);
  } else {
    state.forceDisarm = null;
    state.phase = 'active';
  }
  return ok(state);
}

type PushEntity = { kind: 'player' | 'object'; id: string; position: Cell };
function snapshotPerkTargeting(player: PlayerState): PerkTargetingUndo {
  return structuredClone({ challengeCards: player.challengeCards, deck: player.deck, hand: player.hand, discard: player.discard, spellEcho: player.spellEcho, actionsRemaining: player.actionsRemaining, perkUsed: player.perkUsed, manaPoints: player.manaPoints, dakkothRangeBonus: player.dakkothRangeBonus, spellsingerExtraPerkUses: player.spellsingerExtraPerkUses });
}
function attachTargetingUndo(state: GameState, playerId: PlayerId, undo: PerkTargetingUndo) {
  const spectre = state as SpectreTargetingState;
  const rewardTargeting = state as GameState & { fireball?: { casterId: PlayerId; undo: PerkTargetingUndo } | null; portal?: { casterId: PlayerId; undo: PerkTargetingUndo } | null };
  if (rewardTargeting.fireball?.casterId === playerId) rewardTargeting.fireball.undo = undo;
  if (rewardTargeting.portal?.casterId === playerId) rewardTargeting.portal.undo = undo;
  if (spectre.spectreReplicaPlacement?.casterId === playerId) spectre.spectreReplicaPlacement.undo = undo;
  if (spectre.spectrePerkOrigin?.casterId === playerId) spectre.spectrePerkOrigin.undo = undo;
  if (spectre.spectreShadow?.casterId === playerId) spectre.spectreShadow.undo = undo;
  const guardian = (state as GameState & { spiritGuardian?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null } | null }).spiritGuardian;
  if (guardian?.casterId === playerId) guardian.undo = undo;
  if (state.charge?.casterId === playerId) state.charge.undo = undo;
  if (state.forceThrow?.casterId === playerId) state.forceThrow.undo = undo;
  if (state.forcePull?.casterId === playerId) state.forcePull.undo = undo;
  if (state.arkaneArow?.casterId === playerId) state.arkaneArow.undo = undo;
  if (state.armDaWiz?.casterId === playerId) state.armDaWiz.undo = undo;
  if (state.preparation?.casterId === playerId) state.preparation.undo = undo;
  if (state.arcaneMissle?.casterId === playerId) state.arcaneMissle.undo = undo;
  if (state.chainLightning?.casterId === playerId) state.chainLightning.undo = undo;
  if (state.magicHand?.casterId === playerId) state.magicHand.undo = undo;
  if (state.shizzle?.casterId === playerId) state.shizzle.undo = undo;
  if (state.mindTricks?.casterId === playerId) state.mindTricks.undo = undo;
  const testPhylactery = (state as WrecknaChoiceState).testPhylactery;
  if (testPhylactery?.casterId === playerId) testPhylactery.undo = undo;
  const lichdom = (state as WrecknaChoiceState).lichdom;
  if (lichdom?.casterId === playerId) lichdom.undo = undo;
  const dakkoth = (state as WrecknaChoiceState).dakkoth;
  if (dakkoth?.casterId === playerId) dakkoth.undo = undo;
  const sap = (state as WrecknaChoiceState).sap;
  if (sap?.casterId === playerId) sap.undo = undo;
  const necronomicon = (state as WrecknaChoiceState).necronomicon;
  if (necronomicon?.casterId === playerId) necronomicon.undo = undo;
  const decay = (state as WrecknaChoiceState).decay;
  if (decay?.casterId === playerId) decay.undo = undo;
}

function resolveLichdomTarget(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.lichdom;
  if (state.phase !== 'choosing-lichdom-target' || !pending || pending.casterId !== playerId || pending.stage !== 'target') return fail(state, 'Lichdom is not waiting for an Object.');
  const object = state.objects.find((entry) => entry.id === objectId);
  if (!object || isFixedWallObject(object) || object.kind === 'spirit-guardian' || object.kind === 'orkk-shield') return fail(state, 'Lichdom cannot infuse a Column, Flood Button, or Da Orkk\'s Shield.');
  if (!wrecknaPerkTargetInRange(state, state.players[playerId], object.position)) return fail(state, `Lichdom requires an Object within Range ${effectiveAttackRange(state, state.players[playerId])} and line of sight.`);
  pending.stage = 'phylactery';
  const result = beginWrecknaPhylacteryChoice(state, playerId, objectId, { hp: 1 });
  if (!result.ok) { pending.stage = 'target'; return result; }
  const resultState = result.state as WrecknaChoiceState;
  if (!resultState.wrecknaPhylacteryChoice) completeLichdomAfterPhylactery(result.state, playerId);
  else result.state.log.unshift(`${result.state.players[playerId].name} selected ${object.name} for Lichdom.`);
  return result;
}

function declineLichdomPhylactery(state: GameState, playerId: PlayerId): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.lichdom;
  if (state.phase !== 'choosing-lichdom-target' || !pending || pending.casterId !== playerId || pending.stage !== 'target') return fail(state, 'Lichdom is not waiting for a Phylactery decision.');
  state.log.unshift(`${state.players[playerId].name} declined Lichdom's Phylactery creation without sacrificing HP.`);
  completeLichdomAfterPhylactery(state, playerId);
  return ok(state);
}

function resolveLichdomCopyChoice(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.lichdom;
  if (state.phase !== 'choosing-lichdom-copy' || !pending || pending.casterId !== playerId || pending.stage !== 'copy') return fail(state, 'Lichdom is not waiting for a Card choice.');
  const player = state.players[playerId];
  const original = player.hand.find((card) => card.instanceId === cardInstanceId);
  if (!original) return fail(state, 'That Card is not in Wreckna\'s Hand.');
  const copy: CardInstance = { instanceId: `${playerId}-lichdom-copy-${++instanceSequence}`, cardId: original.cardId, revealedToOpponent: false, sourcePlayerId: playerId, oneTimeCopy: true };
  takeCardIntoHand(player, copy);
  if (copy.cardId === 'pinned') player.pinnedStacks += 1;
  extended.lichdom = null;
  state.phase = 'active';
  state.log.unshift(`Lichdom created a one-time copy of ${cardDefinition(original).name}. It will be Removed when used or discarded.`);
  return ok(state);
}

function completeDakkoth(state: GameState, playerId: PlayerId) {
  const extended = state as WrecknaChoiceState;
  const pending = extended.dakkoth;
  if (!pending || pending.casterId !== playerId) return;
  const player = state.players[playerId];
  if (pending.level >= 3) {
    player.spellsingerExtraAttacks = (player.spellsingerExtraAttacks ?? 0) + 1;
    player.dakkothRangeBonus = (player.dakkothRangeBonus ?? 0) + 1;
    player.movementRemaining += 1;
    state.log.unshift(`Dakkoth level 3: ${player.name} gained 1 Attack-only Action, +1 Attack Range until the start of their next turn, and 1 MOV.`);
  }
  extended.dakkoth = null;
  state.phase = 'active';
}

function resolveDakkothTombSquare(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.dakkoth;
  const extraTomb = dakkothExtraTombAvailable(state);
  if (!pending || pending.casterId !== playerId || (!extraTomb && ((state.phase as string) !== 'choosing-dakkoth-tomb-square' || pending.stage !== 'tomb'))) return fail(state, 'Dakkoth is not waiting for a Tomb Square.');
  const caster = state.players[playerId];
  if (!wrecknaPerkTargetInRange(state, caster, to)) return fail(state, `Dakkoth must create its Tomb within Range ${effectiveAttackRange(state, caster)} and line of sight.`);
  if (!createWrecknaTomb(state, playerId, to)) return fail(state, 'Dakkoth requires an empty Square for its Tomb.');
  if (extraTomb) state.log.unshift(`Dakkoth level 2: ${caster.name} created another Tomb instead of a Phylactery.`);
  if (extraTomb || pending.level < 2) { completeDakkoth(state, playerId); return ok(state); }
  if (activeWrecknaPhylacteryCount(state, playerId) >= MAX_ACTIVE_PHYLACTERIES) {
    pending.replacementTombCost = !Boolean(activeWrecknaPhylactery(state, playerId, 'ritual'));
    pending.stage = 'target';
    state.phase = 'choosing-dakkoth-phylactery-target' as GamePhase;
    state.log.unshift(`Dakkoth: choose an Object within range to transfer or replace one of ${caster.name}'s active Phylacteries, or an empty Square for another Tomb.`);
    return ok(state);
  }
  if (activeWrecknaPhylactery(state, playerId, 'ritual')) {
    pending.stage = 'target';
    state.phase = 'choosing-dakkoth-phylactery-target' as GamePhase;
    state.log.unshift(`Phylactery of Ritual ignored Dakkoth's Tomb sacrifice. Choose another non-Column Object to infuse.`);
  } else {
    pending.stage = 'sacrifice';
    state.phase = 'choosing-dakkoth-tomb-sacrifice' as GamePhase;
    state.log.unshift(`Dakkoth level 2: choose one of ${caster.name}'s Tombs to sacrifice.`);
  }
  return ok(state);
}

function resolveDakkothTombSacrifice(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.dakkoth;
  if ((state.phase as string) !== 'choosing-dakkoth-tomb-sacrifice' || !pending || pending.casterId !== playerId || !['sacrifice', 'replacement-sacrifice'].includes(pending.stage)) return fail(state, 'Dakkoth is not waiting for a Tomb sacrifice.');
  const tomb = state.objects.find((object) => object.id === objectId && object.kind === 'tomb' && object.ownerId === playerId);
  if (!tomb) return fail(state, 'Dakkoth requires one of Wreckna\'s Tombs.');
  const choice = extended.wrecknaPhylacteryChoice;
  if (pending.stage === 'replacement-sacrifice' && tomb.id === choice?.objectId) return fail(state, 'Dakkoth cannot sacrifice the new Phylactery target.');
  if (!wrecknaPerkTargetInRange(state, state.players[playerId], tomb.position)) return fail(state, `Dakkoth requires a Tomb within Range ${effectiveAttackRange(state, state.players[playerId])} and line of sight.`);
  destroyObject(state, tomb.id, playerId, 'Dakkoth');
  if (pending.stage === 'replacement-sacrifice') {
    pending.stage = 'phylactery';
    return finishWrecknaPhylacteryChoice(state, playerId, choice!.selectedType!);
  }
  pending.stage = 'target';
  state.phase = 'choosing-dakkoth-phylactery-target' as GamePhase;
  const extraTomb = dakkothExtraTombAvailable(state);
  state.log.unshift(`${state.players[playerId].name} sacrificed ${tomb.name}; ${extraTomb ? 'no Object in range can be infused, so choose a Square for another Tomb' : 'choose another non-Column Object to infuse'}.`);
  if (extraTomb && availableWrecknaTombSquares(state, playerId).length === 0) {
    state.log.unshift('Dakkoth found no empty Square in range for another Tomb.');
    completeDakkoth(state, playerId);
  }
  return ok(state);
}

function resolveDakkothPhylacteryTarget(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.dakkoth;
  if ((state.phase as string) !== 'choosing-dakkoth-phylactery-target' || !pending || pending.casterId !== playerId || pending.stage !== 'target') return fail(state, 'Dakkoth is not waiting for a Phylactery Object.');
  const object = state.objects.find((entry) => entry.id === objectId);
  if (!object || isFixedWallObject(object) || object.kind === 'spirit-guardian' || object.kind === 'orkk-shield') return fail(state, 'Dakkoth cannot infuse a Column, Flood Button, or Da Orkk\'s Shield.');
  if (!wrecknaPerkTargetInRange(state, state.players[playerId], object.position)) return fail(state, `Dakkoth requires an Object within Range ${effectiveAttackRange(state, state.players[playerId])} and line of sight.`);
  pending.stage = 'phylactery';
  const result = beginWrecknaPhylacteryChoice(state, playerId, objectId);
  if (!result.ok) { pending.stage = 'target'; return result; }
  if (!(result.state as WrecknaChoiceState).wrecknaPhylacteryChoice) completeDakkoth(result.state, playerId);
  return result;
}

function finishSap(state: GameState, pending: NonNullable<WrecknaChoiceState['sap']>, target: PlayerState): CommandResult {
  if (pending.level >= 2 && addForcedStatusCard(state, target, 'grave-chill', 'hand', pending.casterId, 'perk', true)) {
    state.log.unshift(`Sap added Grave Chill to ${target.name}'s Hand.`);
  }
  if (pending.level >= 3) {
    const echoIndex = [2, 1, 0].find((index) => Boolean(target.spellEcho[index]));
    if (echoIndex == null) state.log.unshift(`Sap level 3 found no Perk in ${target.name}'s Spell Echo.`);
    else {
      const discarded = target.spellEcho[echoIndex]!;
      target.spellEcho[echoIndex] = null;
      if (!discarded.oneTimeCopy) {
        discarded.revealedToOpponent = false;
        discarded.revealedToPlayerIds = [];
        target.discard.push(prepareCardForDiscard(discarded));
      }
      state.log.unshift(`Sap level 3 ${discarded.oneTimeCopy ? 'Removed the one-time copy of' : 'discarded'} ${cardDefinition(discarded).name} from ${target.name}'s Spell Echo level ${echoIndex + 1}.`);
    }
  }
  (state as WrecknaChoiceState).sap = null;
  state.phase = 'active';
  return ok(state);
}

function revealSapDefendCards(state: GameState, pending: NonNullable<WrecknaChoiceState['sap']>, target: PlayerState, cards: CardInstance[]) {
  for (const card of cards) {
    card.revealedToPlayerIds = [...new Set([...(card.revealedToPlayerIds ?? []), pending.casterId])];
  }
  const message = `You have revealed ${cardDefinition(cards[0]).name} to Wreckna.`;
  (state as PrivateNoticeState).privateNotice = { id: `sap-reveal-${state.turn}-${++instanceSequence}`, playerId: target.id, message, createdAt: Date.now() };
  state.log.unshift(`${target.name} revealed ${cardDefinition(cards[0]).name} to ${state.players[pending.casterId].name} for Sap.`);
}

function resolveSapTarget(state: GameState, playerId: PlayerId, targetId: string, targetKind: 'player' | 'replica' = 'player'): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.sap;
  if ((state.phase as string) !== 'choosing-sap-target' || !pending || pending.casterId !== playerId) return fail(state, 'Sap is not waiting for a target.');
  const caster = state.players[playerId];
  const body = characterBody(state, targetKind, targetId);
  const target = body ? state.players[body.ownerId] : undefined;
  if (!body || !target || body.ownerId === playerId || target.hp <= 0) return fail(state, 'Sap requires a living enemy target.');
  if (target.spectreShadowCloakActive) return fail(state, 'Shadow Cloak makes that character ineligible as a Perk target.');
  if (!wrecknaPerkTargetInRange(state, caster, body.position, pending.range)) return fail(state, `Sap requires an enemy within Range ${pending.range} and line of sight.`);
  pending.targetId = target.id;
  pending.targetKind = targetKind;
  const defendCards = target.hand.filter((card) => cardDefinition(card).kind === 'defend');
  if (defendCards.length === 0) {
    const message = `${target.name} has no Defend Card to reveal for Sap.`;
    (state as PrivateNoticeState).privateNotice = { id: `sap-no-defend-${state.turn}-${++instanceSequence}`, playerId, message, createdAt: Date.now() };
    state.log.unshift(message);
    return finishSap(state, pending, target);
  }
  if (defendCards.length === 1) {
    revealSapDefendCards(state, pending, target, defendCards);
    return finishSap(state, pending, target);
  }
  state.phase = 'choosing-sap-defend';
  state.log.unshift(`Sap: ${target.name} must choose a Defend Card to reveal to ${caster.name}.`);
  return ok(state);
}

function resolveSapDefendReveal(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const pending = (state as WrecknaChoiceState).sap;
  if (state.phase !== 'choosing-sap-defend' || !pending?.targetId || pending.targetId !== playerId) return fail(state, 'Sap is not waiting for this player to reveal a Defend Card.');
  const target = state.players[playerId];
  const card = target?.hand.find((instance) => instance.instanceId === cardInstanceId);
  if (!card || cardDefinition(card).kind !== 'defend') return fail(state, 'Sap requires a Defend Card from the target\'s Hand.');
  revealSapDefendCards(state, pending, target, [card]);
  return finishSap(state, pending, target);
}

function resolveNecronomiconTombTarget(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.necronomicon;
  if ((state.phase as string) !== 'choosing-necronomicon-tomb' || !pending || pending.casterId !== playerId || pending.stage !== 'tomb') return fail(state, 'Necronomicon is not waiting for a Tomb.');
  const tomb = state.objects.find((object) => object.id === objectId && object.kind === 'tomb');
  if (!tomb) return fail(state, 'Necronomicon requires a Tomb Object.');
  if (tomb.phylacteryType) return fail(state, 'That Tomb is already a Phylactery.');
  if (!wrecknaPerkTargetInRange(state, state.players[playerId], tomb.position)) return fail(state, `Necronomicon requires a Tomb within Range ${effectiveAttackRange(state, state.players[playerId])} and line of sight.`);
  pending.stage = 'phylactery';
  pending.tombObjectId = objectId;
  const result = beginWrecknaPhylacteryChoice(state, playerId, objectId);
  if (!result.ok) { pending.stage = 'tomb'; pending.tombObjectId = undefined; return result; }
  if (!(result.state as WrecknaChoiceState).wrecknaPhylacteryChoice) completeNecronomiconAfterPhylactery(result.state, playerId);
  return result;
}

function completeNecronomiconAfterPhylactery(state: GameState, playerId: PlayerId) {
  const extended = state as WrecknaChoiceState;
  const pending = extended.necronomicon;
  if (!pending || pending.casterId !== playerId) return;
  const caster = state.players[playerId];
  const tomb = pending.tombObjectId ? state.objects.find((object) => object.id === pending.tombObjectId && object.kind === 'tomb' && object.phylacteryOwnerId === playerId && Boolean(object.phylacteryType)) : undefined;
  if (pending.level >= 2) {
    if (tomb) {
      const origin = { ...caster.position };
      moveCharacterTo(state, caster, tomb.position, [tomb.position], true);
      caster.wrecknaInsideTombId = tomb.id;
      caster.visualMovement = { from: origin, path: [{ ...tomb.position }], sourceCardId: 'necronomicon' };
      markCharacterMoved(caster, 'own-card');
      recordQuestMovement(state, playerId, distance(origin, tomb.position), true, tomb.position);
      state.log.unshift(`Necronomicon level 2 teleported ${caster.name} into the infused Tomb at ${cellLabel(tomb.position)}.`);
    } else state.log.unshift(`Necronomicon level 2 could not teleport ${caster.name} because the selected Tomb was not infused.`);
  }
  if (pending.level >= 3) {
    const healed = healPlayer(state, caster, 1);
    const drawn = drawCards(caster, 1);
    state.log.unshift(`Necronomicon level 3 restored ${healed} HP and drew ${drawn} Card for ${caster.name}.`);
  }
  extended.necronomicon = null;
  state.phase = 'active';
  if (pending.level >= 2 && tomb) {
    (state as GameState & NecronomiconPlacementState).necronomiconExtraTomb = { casterId: playerId, origin: { ...tomb.position } };
    if (availableNecronomiconTombSquares(state).length) {
      state.phase = 'choosing-necronomicon-extra-tomb';
      state.log.unshift('Necronomicon: optionally create another Tomb adjacent to the infused Tomb.');
    } else (state as GameState & NecronomiconPlacementState).necronomiconExtraTomb = null;
  }
}

function resolveNecronomiconExtraTomb(state: GameState, playerId: PlayerId, to: Cell | null): CommandResult {
  const extended = state as GameState & NecronomiconPlacementState;
  if (state.phase !== 'choosing-necronomicon-extra-tomb' || extended.necronomiconExtraTomb?.casterId !== playerId) return fail(state, 'Necronomicon is not waiting for this Player to place a Tomb.');
  if (to) {
    if (!availableNecronomiconTombSquares(state).some(cell => distance(cell, to) === 0)) return fail(state, 'Choose an empty Square adjacent to the infused Tomb.');
    if (!createWrecknaTomb(state, playerId, to)) return fail(state, 'That Square cannot hold a Tomb.');
  } else state.log.unshift(`${state.players[playerId].name} declined Necronomicon's additional Tomb.`);
  extended.necronomiconExtraTomb = null;
  state.phase = 'active';
  return ok(state);
}

function resolveDecayTarget(state: GameState, playerId: PlayerId, targetId: string, targetKind: 'player' | 'replica' = 'player'): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.decay;
  if ((state.phase as string) !== 'choosing-decay-target' || !pending || pending.casterId !== playerId) return fail(state, 'Curse is not waiting for a target.');
  const caster = state.players[playerId];
  const body = characterBody(state, targetKind, targetId);
  const target = body ? state.players[body.ownerId] : undefined;
  if (!body || !target || body.ownerId === playerId || target.hp <= 0) return fail(state, 'Curse requires a living enemy target.');
  if (target.wrecknaInsideTombId && state.objects.some((object) => object.id === target.wrecknaInsideTombId && object.kind === 'tomb')) return fail(state, 'Curse cannot affect Wreckna inside a Tomb.');
  if (target.spectreShadowCloakActive) return fail(state, 'Shadow Cloak makes that character ineligible as a Perk target.');
  if (!wrecknaPerkTargetInRange(state, caster, body.position)) return fail(state, `Curse requires an enemy within Range ${effectiveAttackRange(state, caster)} and line of sight.`);
  if (!preventShinobiStatus(state, target, 'Curse')) {
    const previousTargetRange = movementRangeForAdjustment(target);
    target.hexMovementPenalty = (target.hexMovementPenalty ?? 0) + 1;
    adjustUnspentMovementForRangeChange(target, previousTargetRange);
    caster.decayMovementBonus = (caster.decayMovementBonus ?? 0) + 1;
    grantMovement(caster, 1);
    showStatEffect(state, target, -1, 'MOV');
    showStatEffect(state, caster, 1, 'MOV');
    state.log.unshift(`Curse level 1 stole 1 MOV from ${target.name}; Wreckna keeps the gained MOV until turn end and the penalty lasts through the target's next turn.`);
    if (pending.level >= 2) {
      addForcedStatusCard(state, target, 'grave-chill', 'discard', playerId, 'perk', true);
      state.log.unshift(`Curse level 2 added Grave Chill to ${target.name}'s Discard.`);
    }
    if (pending.level >= 3) {
      target.traitBlocked = true;
      state.log.unshift(`Curse level 3 blocked ${target.name}'s Trait until the end of their turn.`);
    }
  }
  if (pending.level >= 3) createRandomWrecknaTomb(state, playerId);
  extended.decay = null;
  state.phase = 'active';
  return ok(state);
}

function resolveDecayDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.decay;
  if ((state.phase as string) !== 'choosing-decay-discard' || !pending || pending.targetId !== playerId || pending.remaining <= 0) return fail(state, 'Curse is not waiting for this discard.');
  const target = state.players[playerId];
  const card = target.hand.find((entry) => entry.instanceId === cardInstanceId);
  if (!card || cardDefinition(card).cannotBeDiscarded) return fail(state, 'Choose a discardable Card from Hand.');
  discardFromHand(target, cardInstanceId, 'discarded');
  pending.remaining -= 1;
  state.log.unshift(`${target.name} discarded ${cardDefinition(card).name} because of Curse.`);
  if (pending.remaining <= 0 || !target.hand.some((entry) => !cardDefinition(entry).cannotBeDiscarded)) {
    extended.decay = null;
    state.phase = 'active';
  }
  return ok(state);
}

export const IMMORTALITY_PHYLACTERY_RANGE = 3;

function testPhylacteryObjectCanBeInfused(object: BoardObject): boolean {
  return !object.phylacteryType && !isFixedWallObject(object) && object.kind !== 'spirit-guardian' && object.kind !== 'orkk-shield';
}

export function testPhylacteryTargetEligible(state: GameState, caster: PlayerState, object: BoardObject,
  source = (state as WrecknaChoiceState).testPhylactery?.source): boolean {
  return testPhylacteryObjectCanBeInfused(object)
    && wrecknaPerkTargetInRange(state, caster, object.position, source === 'immortality' ? IMMORTALITY_PHYLACTERY_RANGE : undefined);
}

function resolveTestPhylacteryTarget(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.testPhylactery;
  if (state.phase !== 'choosing-test-phylactery-target' || !pending || pending.casterId !== playerId) return fail(state, 'Phylactery creation is not waiting for an Object.');
  const effectName = pending.source === 'immortality' ? 'Immortality' : 'Test Phylactery';
  const object = state.objects.find((entry) => entry.id === objectId);
  if (!object || !testPhylacteryObjectCanBeInfused(object)) return fail(state, 'Choose an uninfused Object other than a Column, Flood Button, Spirit Guardian, or Da Orkk\'s Shield.');
  const caster = state.players[playerId];
  if (!testPhylacteryTargetEligible(state, caster, object)) {
    const range = pending.source === 'immortality' ? IMMORTALITY_PHYLACTERY_RANGE : effectiveAttackRange(state, caster);
    return fail(state, `${effectName} requires an Object within Range ${range} and line of sight.`);
  }
  extended.testPhylactery = null;
  const resumePhase = pending.resumePhase ?? 'active';
  state.phase = resumePhase;
  const result = beginWrecknaPhylacteryChoice(state, playerId, objectId, { hp: pending.source === 'immortality' ? 0 : 1 });
  if (result.ok) {
    if ((result.state as WrecknaChoiceState).wrecknaPhylacteryChoice) (result.state as WrecknaChoiceState).wrecknaPhylacteryChoice!.resumePhase = pending.resumePhase;
    if (pending.source === 'immortality' && !resumesAttackChoice(resumePhase)) result.state.pendingAttack = null;
    state.log.unshift(`${state.players[playerId].name} selected ${object.name} for ${effectName}.`);
  }
  return result;
}

function resolveSpiritGuardianSquare(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const extended = state as GameState & { spiritGuardian?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null } | null };
  const pending = extended.spiritGuardian;
  if (state.phase !== 'choosing-spirit-guardian-square' || pending?.casterId !== playerId) return fail(state, 'Spirit Guardian is not waiting for this Square.');
  const caster = state.players[playerId];
  if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return fail(state, 'That Square is outside the Gaming Board.');
  if (!spiritGuardianSquareInRange(state, caster, to)) return fail(state, `Spirit Guardian must be created within Range ${SPIRIT_GUARDIAN_RANGE}.`);
  if (Object.values(state.players).some((player) => player.hp > 0 && player.position.x === to.x && player.position.y === to.y) || state.objects.some((object) => object.position.x === to.x && object.position.y === to.y)) return fail(state, 'Spirit Guardian requires an empty Square.');
  removeOwnedGuardian(state, playerId, 'when a new Guardian was created');
  state.objects.push({ id: `${playerId}-spirit-guardian-${++instanceSequence}`, name: 'Spirit Guardian', kind: 'spirit-guardian', hp: 2, maxHp: 2, position: { ...to }, ownerId: playerId, guardianLevel: pending.level, heavy: pending.level >= 2 });
  extended.spiritGuardian = null;
  state.phase = 'active';
  state.log.unshift(`${caster.name} created a level ${pending.level} Spirit Guardian at ${cellLabel(to)}${pending.level >= 2 ? ' as an immovable Heavy Wall Object' : ''}.`);
  return ok(state);
}

function resolveFireballTarget(state: GameState, playerId: PlayerId, targetId: string, targetKind: 'player' | 'replica' = 'player'): CommandResult {
  const extended = state as GameState & { fireball?: { casterId: PlayerId; undo: PerkTargetingUndo; source?: 'fireball' | 'firebolt' } | null };
  const pending = extended.fireball;
  if (state.phase !== 'choosing-fireball-target' || pending?.casterId !== playerId) return fail(state, 'A fire spell is not waiting for this target.');
  const caster = state.players[playerId];
  const body = characterBody(state, targetKind, targetId);
  const target = body ? state.players[body.ownerId] : undefined;
  if (!body || !target || body.ownerId === playerId || target.hp <= 0) return fail(state, 'Choose a living enemy.');
  const source = pending.source ?? 'fireball';
  if (source === 'firebolt' && target.spectreShadowCloakActive) return fail(state, 'Shadow Cloak makes that character ineligible as a Perk target.');
  const range = 3;
  if (distance(caster.position, body.position) > range) return fail(state, `${source === 'fireball' ? 'Fireball' : 'Firebolt'} has Range ${range}.`);
  if (!hasLineOfSight(state, caster.position, body.position)) return fail(state, `A Wall Object blocks ${source === 'fireball' ? 'Fireball' : 'Firebolt'} line of sight.`);
  const firstVisualEvent = state.objectPushAnimations.length;
  const animationId = `${state.turn}-${source}-${++instanceSequence}`;
  const baseDamage = source === 'fireball' ? 2 : 1;
  const damage = baseDamage + meleeHighGroundDamageBonus(state, caster, body.position);
  const dealt = source === 'fireball'
    ? dealDamage(state, target, damage, false, playerId, 'other', false, false, Infinity, { playerId, kind: 'other', isPerkDamage: true })
    : damageCharacterBody(state, body, damage, false, playerId, 'perk');
  if (target.hp > 0) addForcedStatusCard(state, target, 'burning', 'hand', playerId, source === 'fireball' ? 'other' : 'perk', true);
  state.spellProjectiles.push({ id: animationId, casterId: playerId, targetId: body.id, from: { ...caster.position }, to: { ...body.position }, path: [{ ...caster.position }, { ...body.position }], count: 1, damage: dealt, style: source });
  for (const event of state.objectPushAnimations.slice(firstVisualEvent)) {
    if (event.damage) event.damage.triggerAnimationId = animationId;
  }
  extended.fireball = null; state.phase = 'active';
  state.log.unshift(`${caster.name}'s ${source === 'fireball' ? 'Fireball' : 'Firebolt'} dealt ${dealt} Damage to ${body.name}${damage > baseDamage ? ', including +1 from High Ground' : ''} and applied Burning to ${target.name}${source === 'fireball' ? '; the main Reward Card was Removed from the game' : ''}.`);
  return ok(state);
}

function resolvePortalTeleport(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const extended = state as GameState & { portal?: { casterId: PlayerId; undo: PerkTargetingUndo; source?: 'portal' | 'portal-perk' } | null };
  const pending = extended.portal;
  if (state.phase !== 'choosing-portal-target' || pending?.casterId !== playerId) return fail(state, 'Portal is not waiting for this destination.');
  if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return fail(state, 'That Square is outside the Gaming Board.');
  if (Object.values(state.players).some((player) => player.hp > 0 && player.position.x === to.x && player.position.y === to.y) || state.objects.some((object) => object.position.x === to.x && object.position.y === to.y)) return fail(state, 'Portal requires an empty Square.');
  const player = state.players[playerId]; const from = { ...player.position };
  if (!hasLineOfSight(state, from, to)) return fail(state, 'Portal can only land on a Square currently visible from its caster.');
  recordQuestMovement(state, playerId, 1, true, to);
  player.visualMovement = { from, path: [{ ...to }], sourceCardId: pending.source ?? 'portal' };
  moveCharacterTo(state, player, to, [to], true);
  markCharacterMoved(player, 'own-card');
  extended.portal = null; state.phase = 'active';
  state.log.unshift(`${player.name} used Portal as ${pending.source === 'portal-perk' ? 'a Perk' : 'a Free Action'} to teleport from ${cellLabel(from)} to ${cellLabel(to)}${pending.source === 'portal-perk' ? '.' : '. Portal was Removed from the game.'}`);
  return ok(state);
}

export function sweetPotatoStatusCount(player: PlayerState): number {
  return allNegativeStatusCards(player).length;
}
function resolveSweetPotatoChoice(state: GameState, playerId: PlayerId, choice: 'heal' | 'cleanse' | 'cancel'): CommandResult {
  const extended = state as GameState & { sweetPotato?: { casterId: PlayerId; undo: PerkTargetingUndo } | null };
  if ((state.phase as string) !== 'choosing-sweet-potato' || extended.sweetPotato?.casterId !== playerId) return fail(state, 'Sweet Potato is not waiting for this choice.');
  const player = state.players[playerId];
  if (choice === 'cancel') {
    const undo = extended.sweetPotato.undo;
    if (player.challengeCards) player.challengeCards = undo.challengeCards;
    player.deck = undo.deck; player.hand = undo.hand; player.discard = undo.discard; player.spellEcho = undo.spellEcho;
    player.actionsRemaining = undo.actionsRemaining; player.perkUsed = undo.perkUsed; player.spellsingerExtraPerkUses = undo.spellsingerExtraPerkUses ?? 0; player.manaPoints = undo.manaPoints; player.dakkothRangeBonus = undo.dakkothRangeBonus ?? 0;
    state.log.unshift(`${player.name} cancelled Sweet Potato and returned it to their Hand.`);
  } else if (choice === 'heal') {
    const healed = healPlayer(state, player, 2);
    state.log.unshift(`Sweet Potato restored ${healed} Hit Point${healed === 1 ? '' : 's'} to ${player.name}.`);
  } else {
    const cards = allNegativeStatusCards(player);
    if (cards.some((card) => player.deck.includes(card))) { player.knownTopCardId = null; player.knownTopCardIds = []; }
    for (const card of cards) removeCard(player, card.instanceId);
    state.log.unshift(`Sweet Potato Removed ${cards.length} negative Status Card${cards.length === 1 ? '' : 's'} from ${player.name}'s Hand, Deck and Discard.`);
  }
  if (choice !== 'cancel') {
    state.objectPushAnimations.push({ id: `${state.turn}-sweet-potato-${playerId}-${++instanceSequence}`, objectId: '', from: { ...player.position }, to: { ...player.position }, dx: 0, dy: 0, collided: false, sweetPotato: { playerId, choice } });
  }
  extended.sweetPotato = null;
  state.phase = 'active';
  return ok(state);
}

function cancelCardTargeting(state: GameState, playerId: PlayerId): CommandResult {
  if (state.phase === 'choosing-test-phylactery-target' && (state as WrecknaChoiceState).testPhylactery?.source === 'immortality') return fail(state, 'Immortality requires Wreckna to create a Phylactery.');
  if (state.phase === 'choosing-sacrifice-tomb-square' && (state as WrecknaChoiceState).sacrificeTomb?.casterId === playerId) return fail(state, 'Sacrifice requires Wreckna to choose an eligible Square.');
  if (state.phase === 'choosing-spectre-perk-origin' && (state as SpectreTargetingState).spectrePerkOrigin?.perkId === 'devour') return fail(state, 'Devour requires Spectre to choose a replica to destroy.');
  if (state.phase === 'choosing-boomerang-target' && state.boomerang?.casterId === playerId) {
    state.boomerang = null; state.phase = 'active';
    state.log.unshift(`${state.players[playerId].name} cancelled Boomerang before resolving it.`);
    return ok(state);
  }
  const extended = state as GameState & WrecknaChoiceState & SpectreTargetingState & { fireball?: { casterId: PlayerId; undo: PerkTargetingUndo } | null; portal?: { casterId: PlayerId; undo: PerkTargetingUndo } | null; spiritGuardian?: { casterId: PlayerId; level: number; undo: PerkTargetingUndo | null } | null };
  const force = state.charge ?? state.forceThrow ?? state.forcePull ?? state.arkaneArow ?? state.armDaWiz ?? state.preparation ?? state.arcaneMissle ?? state.chainLightning ?? state.magicHand ?? state.shizzle ?? state.mindTricks ?? extended.fireball ?? extended.portal ?? extended.spiritGuardian ?? extended.testPhylactery ?? extended.spectreReplicaPlacement ?? extended.spectrePerkOrigin ?? extended.spectreShadow ?? extended.lichdom ?? extended.dakkoth ?? extended.sap ?? extended.necronomicon ?? extended.decay;
  const forceThrowIsPending = state.phase === 'choosing-force-throw-target' || state.phase === 'choosing-force-throw-direction' || state.phase === 'choosing-kyk-target' || state.phase === 'choosing-kyk-direction';
  const chargeIsPending = state.phase === 'choosing-charge-target';
  const forcePullIsPending = state.phase === 'choosing-force-pull-target';
  const arkaneArowIsPending = state.phase === 'choosing-arkane-arow-target';
  const armDaWizIsPending = state.phase === 'choosing-arm-da-wiz-choice' || state.phase === 'choosing-arm-da-wiz-create-payment' || state.phase === 'choosing-arm-da-wiz-target';
  const mindTricksIsPending = state.phase === 'choosing-mind-tricks-discard' && state.mindTricks?.discarded === 0;
  const preparationIsPending = state.phase === 'choosing-preparation-teleport';
  const arcaneMissleIsPending = state.phase === 'choosing-arcane-missle-target';
  const chainLightningIsPending = state.phase === 'choosing-chain-lightning-target';
  const magicHandIsPending = state.phase === 'choosing-magic-hand-target' || state.phase === 'choosing-magic-hand-direction';
  const shizzleIsPending = state.phase === 'choosing-shizzle-destination' || (state.phase === 'shizzle-move' && state.shizzle?.started === false);
  const fireballIsPending = state.phase === 'choosing-fireball-target';
  const portalIsPending = state.phase === 'choosing-portal-target';
  const spectreReplicaIsPending = state.phase === 'choosing-spirit-guardian-square' && Boolean(extended.spectreReplicaPlacement);
  const spectrePerkOriginIsPending = state.phase === 'choosing-spectre-perk-origin' && Boolean(extended.spectrePerkOrigin);
  const spectreShadowIsPending = state.phase === 'choosing-arkane-arow-target' && Boolean(extended.spectreShadow);
  const spiritGuardianIsPending = state.phase === 'choosing-spirit-guardian-square' && !spectreReplicaIsPending;
  const testPhylacteryIsPending = state.phase === 'choosing-test-phylactery-target';
  const lichdomIsPending = state.phase === 'choosing-lichdom-target';
  const dakkothIsPending = (state.phase as string) === 'choosing-dakkoth-tomb-square';
  const sapIsPending = (state.phase as string) === 'choosing-sap-target';
  const necronomiconIsPending = (state.phase as string) === 'choosing-necronomicon-tomb';
  const decayIsPending = (state.phase as string) === 'choosing-decay-target';
  if ((!chargeIsPending && !forceThrowIsPending && !forcePullIsPending && !arkaneArowIsPending && !armDaWizIsPending && !mindTricksIsPending && !preparationIsPending && !arcaneMissleIsPending && !chainLightningIsPending && !magicHandIsPending && !shizzleIsPending && !fireballIsPending && !portalIsPending && !spiritGuardianIsPending && !spectreReplicaIsPending && !spectrePerkOriginIsPending && !spectreShadowIsPending && !testPhylacteryIsPending && !lichdomIsPending && !dakkothIsPending && !sapIsPending && !necronomiconIsPending && !decayIsPending) || !force || force.casterId !== playerId) return fail(state, 'This card can no longer be cancelled.');
  if (force.undo) {
    const player = state.players[playerId];
    if (player.challengeCards) player.challengeCards = force.undo.challengeCards;
    player.deck = force.undo.deck; player.hand = force.undo.hand; player.discard = force.undo.discard; player.spellEcho = force.undo.spellEcho;
    player.actionsRemaining = force.undo.actionsRemaining; player.perkUsed = force.undo.perkUsed; player.spellsingerExtraPerkUses = force.undo.spellsingerExtraPerkUses ?? 0; player.manaPoints = force.undo.manaPoints; player.dakkothRangeBonus = force.undo.dakkothRangeBonus;
  }
  const cardName = chargeIsPending ? 'Krash Landin' : decayIsPending ? 'Curse' : necronomiconIsPending ? 'Necronomicon' : sapIsPending ? 'Sap' : dakkothIsPending ? 'Dakkoth' : lichdomIsPending ? 'Lichdom' : spectreReplicaIsPending ? 'Replicate' : spectrePerkOriginIsPending ? cardDefinition({ instanceId: `${extended.spectrePerkOrigin!.perkId}-cancel`, cardId: extended.spectrePerkOrigin!.perkId }).name : spectreShadowIsPending ? 'Shadow Dagger' : testPhylacteryIsPending ? 'Test Phylactery' : spiritGuardianIsPending ? 'Spirit Guardian' : portalIsPending ? 'Portal' : fireballIsPending ? 'Fireball' : preparationIsPending ? 'Preparation' : arcaneMissleIsPending ? 'Arcane Missile' : chainLightningIsPending ? 'Chain Lightning' : magicHandIsPending ? 'Magic Hand' : shizzleIsPending ? 'Shizzle' : mindTricksIsPending ? 'Mind Tricks' : armDaWizIsPending ? 'Arm da Wiz' : arkaneArowIsPending ? 'ARKANE AROW' : forcePullIsPending ? 'Force Pull' : state.phase.startsWith('choosing-kyk') ? 'Kyk' : 'Force Throw';
  state.charge = null; state.forceThrow = null; state.forcePull = null; state.arkaneArow = null; state.armDaWiz = null; state.preparation = null; state.arcaneMissle = null; state.chainLightning = null; state.magicHand = null; state.shizzle = null; state.mindTricks = null; (state as GameState & { mindBlast?: unknown }).mindBlast = null; state.phase = 'active';
  extended.fireball = null;
  extended.portal = null;
  extended.spiritGuardian = null;
  extended.testPhylactery = null;
  if (extended.spectreReplicaPlacement?.source === 'split') state.pendingAttack = null;
  extended.spectreReplicaPlacement = null;
  extended.spectrePerkOrigin = null;
  if (spectreShadowIsPending) extended.spectreShadow = null;
  extended.lichdom = null;
  extended.dakkoth = null;
  extended.sap = null;
  extended.necronomicon = null;
  extended.decay = null;
  state.log.unshift(`${state.players[playerId].name} cancelled ${cardName} before resolving it.`);
  return ok(state);
}
function resolveMindTricksDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const mind = state.mindTricks;
  if (state.phase !== 'choosing-mind-tricks-discard' || !mind || mind.casterId !== playerId) return fail(state, 'Mind Tricks is not waiting for this discard.');
  if (mind.discarded >= mind.maxDiscards) return fail(state, 'Mind Tricks has reached its discard limit.');
  const player = state.players[playerId];
  const card = player.hand.find((entry) => entry.instanceId === cardInstanceId);
  if (!card) return fail(state, 'That card is not in the Hand.');
  if (card.revealedToOpponent || mind.revealedInstanceIds.includes(card.instanceId)) return fail(state, 'That card is already revealed to the opponent.');
  card.revealedToOpponent = true;
  const name = cardDefinition(card).name;
  mind.revealedInstanceIds.push(card.instanceId); mind.discarded += 1;
  state.log.unshift(`${player.name} revealed ${name} for Mind Tricks and kept it in Hand (${mind.discarded}/${mind.maxDiscards}).`);
  if (mind.discarded >= mind.maxDiscards) return finishMindTricksSelection(state, playerId);
  return ok(state);
}
function finishMindTricksSelection(state: GameState, playerId: PlayerId): CommandResult {
  const mind = state.mindTricks;
  if (state.phase !== 'choosing-mind-tricks-discard' || !mind || mind.casterId !== playerId) return fail(state, 'Mind Tricks selection is not active.');
  const enemyIds = [mind.enemyId, ...(mind.remainingEnemyIds ?? [])];
  if (mind.level >= 2) {
    for (const enemyId of enemyIds) {
      const enemy = state.players[enemyId];
      if (!addForcedStatusCard(state, enemy, 'headache', 'deck', playerId, 'perk', false)) continue;
      enemy.deck = shuffle(enemy.deck);
      enemy.knownTopCardId = null;
      enemy.knownTopCardIds = [];
      state.log.unshift(`Mind Tricks shuffled a Headache into ${enemy.name}'s Deck.`);
    }
  }
  advanceMindTricksDiscards(state, mind, enemyIds);
  return ok(state);
}

function advanceMindTricksDiscards(state: GameState, mind: NonNullable<GameState['mindTricks']>, enemyIds: PlayerId[]): void {
  for (const [index, enemyId] of enemyIds.entries()) {
    const enemy = state.players[enemyId];
    if (enemy.hp <= 0) continue;
    const count = Math.min(mind.discarded, enemy.hand.filter((card) => !cardDefinition(card).cannotBeDiscarded).length);
    if (count === 0) continue;
    mind.enemyId = enemyId;
    mind.remainingEnemyIds = enemyIds.slice(index + 1);
    mind.enemyDiscardsRemaining = count;
    state.phase = 'choosing-mind-tricks-enemy-discard';
    state.log.unshift(`${enemy.name} must discard ${count} card${count === 1 ? '' : 's'} due to Mind Tricks.`);
    return;
  }
  state.mindTricks = null;
  if (state.phase !== 'finished') state.phase = 'active';
}

function resolveMindTricksEnemyDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const mind = state.mindTricks;
  if (state.phase !== 'choosing-mind-tricks-enemy-discard' || !mind || mind.enemyId !== playerId) return fail(state, 'Mind Tricks is not waiting for this enemy discard.');
  const enemy = state.players[playerId];
  const card = enemy.hand.find((entry) => entry.instanceId === cardInstanceId);
  if (!card) return fail(state, 'That card is not in the Hand.');
  if (cardDefinition(card).cannotBeDiscarded) return fail(state, `${cardDefinition(card).name} cannot be discarded.`);
  discardFromHand(enemy, cardInstanceId, 'discarded'); mind.enemyDiscardsRemaining -= 1;
  if (mind.enemyDiscardsRemaining <= 0 || !enemy.hand.some((entry) => !cardDefinition(entry).cannotBeDiscarded)) {
    advanceMindTricksDiscards(state, mind, mind.remainingEnemyIds ?? []);
  }
  return ok(state);
}

function resolvePreparationTeleport(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const preparation = state.preparation;
  if (state.phase !== 'choosing-preparation-teleport' || !preparation || preparation.casterId !== playerId) return fail(state, 'Preparation is not waiting for an Object to swap.');
  const player = state.players[playerId];
  const object = state.objects.find((entry) => entry.id === objectId);
  if (!object || isImmovableObject(object)) return fail(state, 'Preparation requires a movable Object or an unequipped Shield.');
  if (!hasLineOfSight(state, player.position, object.position)) return fail(state, 'Preparation can only swap with an Object currently visible from its caster.');
  const playerOrigin = { ...player.position };
  const objectOrigin = { ...object.position };
  recordQuestMovement(state, player.id, 1, true, objectOrigin);
  moveCharacterTo(state, player, objectOrigin, [objectOrigin], true);
  player.visualMovement = { from: playerOrigin, path: [{ ...objectOrigin }], sourceCardId: 'preparation' };
  moveBoardObject(state, object, playerOrigin);
  markCharacterMoved(player, 'own-card');
  state.objectPushAnimations.push({ id: `${state.turn}-preparation-swap-${object.id}-${state.objectPushAnimations.length}`, objectId: object.id, from: objectOrigin, to: playerOrigin, dx: 0, dy: 0, collided: false, teleport: true });
  state.preparation = null;
  state.phase = 'active';
  state.log.unshift(`Preparation (Consume): ${player.name} swapped places with ${object.name}, teleporting from ${cellLabel(playerOrigin)} to ${cellLabel(objectOrigin)}.`);
  return ok(state);
}

function resolveBlinkTeleport(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const pending = state.pendingAttack as BlinkPendingAttack | null;
  if (state.phase !== 'choosing-blink-teleport' || pending?.defenderId !== playerId || !pending.blinkDefenseCommand) return fail(state, 'Blink is not waiting for this teleport destination.');
  const player = state.players[playerId];
  if (!blinkDestinationValid(state, player, to)) return fail(state, `Blink requires a visible empty Square within Range ${blinkTeleportRange(state, player)}.`);
  const from = { ...player.position };
  recordQuestMovement(state, player.id, 1, true, to);
  moveCharacterTo(state, player, to, [to], true);
  player.visualMovement = { from, path: [{ ...to }], sourceCardId: 'blink' };
  pending.defenderPosition = { ...to };
  pending.blinkOrigin = from;
  pending.blinkDestination = { ...to };
  markCharacterMoved(player, 'own-card');
  const defenseCommand = pending.blinkDefenseCommand;
  delete pending.blinkDefenseCommand;
  pending.blinkMissed = true;
  state.phase = 'defending';
  return resolveDefense(state, defenseCommand);
}

function resolveBlinkDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const pending = state.pendingAttack as BlinkPendingAttack | null;
  if (state.phase !== 'choosing-blink-discard' || pending?.defenderId !== playerId || !pending.blinkDefenseCommand) return fail(state, 'Blink is not waiting for this discard.');
  const player = state.players[playerId];
  const card = player.hand.find(entry => entry.instanceId === cardInstanceId);
  if (!card || !blinkHandCostEligible(state, card)) return fail(state, 'Blink requires another discardable Card from Hand.');
  discardFromHand(player, cardInstanceId, 'discarded');
  state.phase = 'choosing-blink-teleport';
  return ok(state);
}

function resolvePreparationDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const preparation = state.preparation;
  if (state.phase !== 'choosing-preparation-discard' || !preparation || preparation.casterId !== playerId) return fail(state, 'Preparation is not waiting for a discard.');
  const player = state.players[playerId];
  const instance = player.hand.find((entry) => entry.instanceId === cardInstanceId);
  if (!instance) return fail(state, 'That Card is not in the Hand.');
  if (cardDefinition(instance).cannotBeDiscarded) return fail(state, `${cardDefinition(instance).name} cannot be discarded.`);
  const name = cardDefinition(instance).name;
  discardFromHand(player, cardInstanceId, 'discarded');
  if (preparation.consume) {
    state.phase = 'choosing-preparation-teleport';
    state.log.unshift(`${player.name} discarded ${name}; Preparation now requires a visible Object to swap with.`);
  } else {
    state.preparation = null;
    state.phase = 'active';
    gainManaFromResolvedSpell(state, player);
    state.log.unshift(`${player.name} discarded ${name} to finish Preparation.`);
  }
  return ok(state);
}

function resolveSnowballDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  if (state.phase !== 'choosing-snowball-discard' || state.activePlayerId !== playerId) return fail(state, 'Snowball Effect is not waiting for this discard.');
  const player = state.players[playerId];
  const instance = player.hand.find((card) => card.instanceId === cardInstanceId);
  if (!instance) return fail(state, 'That Card is not in the Hand.');
  const card = cardDefinition(instance);
  if (card.cannotBeDiscarded) return fail(state, `${card.name} cannot be discarded.`);
  discardFromHand(player, cardInstanceId, 'discarded');
  state.phase = 'active';
  state.log.unshift(`${player.name} discarded ${card.name} to finish Snowball Effect's Consume effect.`);
  return ok(state);
}

function resolveManaBlastDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const pending = state.pendingAttack;
  if (state.phase !== 'mana-blast-offer' || !pending || pending.feedSpiritOffered || pending.cardId !== 'mana-blast' || pending.defenderId !== playerId) return fail(state, 'Mana Blast is not waiting for this discard.');
  const defender = state.players[playerId];
  const instance = defender.hand.find((card) => card.instanceId === cardInstanceId);
  if (!instance) return fail(state, 'That Card is not in the Hand.');
  const card = cardDefinition(instance);
  if (card.cannotBeDiscarded) return fail(state, `${card.name} cannot be discarded.`);
  discardFromHand(defender, cardInstanceId, 'discarded');
  state.pendingAttack = null; state.phase = 'active';
  state.log.unshift(`${defender.name} discarded ${card.name}; Mana Blast generated no Mana.`);
  return ok(state);
}

function resolveManaBlastRefuse(state: GameState, playerId: PlayerId): CommandResult {
  const pending = state.pendingAttack;
  if (state.phase !== 'mana-blast-offer' || !pending || pending.feedSpiritOffered || pending.cardId !== 'mana-blast' || pending.defenderId !== playerId) return fail(state, 'Mana Blast is not waiting for this decision.');
  const attacker = state.players[pending.attackerId];
  const amount = attacker.manaMode === 'consume' ? 3 : 1;
  const gained = grantMana(attacker, amount);
  state.pendingAttack = null; state.phase = 'active';
  state.log.unshift(`${state.players[playerId].name} refused to discard; ${attacker.name} gained ${gained} Mana from Mana Blast (${attacker.manaPoints}/3).`);
  return ok(state);
}

function resolveGrimoireRemoval(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const pending = state.pendingAttack;
  if (state.phase !== 'choosing-grimoire-discard' || !pending || pending.cardId !== 'grimoire-cleanse' || pending.defenderId !== playerId || !pending.grimoireDiscardsRemaining) return fail(state, 'Grimoire Cleanse is not waiting for this removal.');
  const defender = state.players[playerId];
  const instance = defender.hand.find((card) => card.instanceId === cardInstanceId);
  if (!instance) return fail(state, 'That Card is not in the Hand.');
  const card = cardDefinition(instance);
  if (card.cannotBeDiscarded) return fail(state, `${card.name} cannot be Removed by Grimoire Cleanse.`);
  removeCard(defender, cardInstanceId);
  const logan = state.players[pending.attackerId];
  const consume = logan.manaMode === 'consume';
  if (consume) logan.movementRemaining += 1;
  pending.grimoireDiscardsRemaining -= 1;
  state.log.unshift(`${defender.name} Removed ${card.name}${consume ? `; Grimoire Cleanse (Consume) granted ${logan.name} +1 MOV (${logan.movementRemaining} available)` : ''}.`);
  const eligibleRemain = defender.hand.some((entry) => !cardDefinition(entry).cannotBeDiscarded);
  if (pending.grimoireDiscardsRemaining <= 0 || !eligibleRemain) { state.pendingAttack = null; state.phase = 'active'; }
  return ok(state);
}

type ShadowBarterState = GameState & { shadowBarter?: { attackerId: PlayerId; defenderId?: PlayerId } | null };

function beginShadowBarterTombChoice(state: GameState, attackerId: PlayerId): boolean {
  const attacker = state.players[attackerId];
  if (availableWrecknaTombSquares(state, attackerId).length === 0) {
    (state as ShadowBarterState).shadowBarter = null;
    state.log.unshift(`Shadow Barter created no Tomb because no eligible Square is within ${attacker.name}'s attacking range.`);
    return false;
  }
  (state as ShadowBarterState).shadowBarter = { attackerId };
  state.phase = 'choosing-shadow-barter-tomb-square';
  state.log.unshift(`Shadow Barter: ${attacker.name} must create a Tomb within Range ${effectiveAttackRange(state, attacker)}.`);
  return true;
}

function resolveShadowBarterDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const pending = (state as ShadowBarterState).shadowBarter;
  if (state.phase !== 'choosing-shadow-barter-discard' || !pending || pending.defenderId !== playerId) return fail(state, 'Shadow Barter is not waiting for this discard.');
  const defender = state.players[playerId];
  const card = defender.hand.find((entry) => entry.instanceId === cardInstanceId);
  if (!card || cardDefinition(card).cannotBeDiscarded) return fail(state, 'Choose a Card that can be discarded.');
  discardFromHand(defender, cardInstanceId, 'discarded');
  state.log.unshift(`${defender.name} discarded ${cardDefinition(card).name} for Shadow Barter.`);
  state.phase = 'active';
  if (!beginShadowBarterTombChoice(state, pending.attackerId)) state.pendingAttack = null;
  return ok(state);
}

function resolveShadowBarterTombSquare(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const pending = (state as ShadowBarterState).shadowBarter;
  if (state.phase !== 'choosing-shadow-barter-tomb-square' || !pending || pending.attackerId !== playerId) return fail(state, 'Shadow Barter is not waiting for this Tomb Square.');
  const attacker = state.players[playerId];
  if (!wrecknaPerkTargetInRange(state, attacker, to)) return fail(state, `Shadow Barter must create its Tomb within Range ${effectiveAttackRange(state, attacker)} and line of sight.`);
  if (!createWrecknaTomb(state, playerId, to)) return fail(state, 'Shadow Barter requires an empty Square for its Tomb.');
  state.phase = 'active'; state.pendingAttack = null; (state as ShadowBarterState).shadowBarter = null;
  return ok(state);
}

function resolveSacrificeTombSquare(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const extended = state as WrecknaChoiceState;
  const pending = extended.sacrificeTomb;
  if (state.phase !== 'choosing-sacrifice-tomb-square' || !pending || pending.casterId !== playerId) return fail(state, 'Sacrifice is not waiting for a Tomb Square.');
  const caster = state.players[playerId];
  if (!wrecknaPerkTargetInRange(state, caster, to)) return fail(state, `Sacrifice must create its Tomb within Range ${effectiveAttackRange(state, caster)} and line of sight.`);
  if (!createWrecknaTomb(state, playerId, to)) return fail(state, 'Sacrifice requires an empty Square for its Tomb.');
  const resumePhase = pending.resumePhase;
  extended.sacrificeTomb = null;
  state.phase = resumePhase;
  if (resumePhase === 'active') state.pendingAttack = null;
  return ok(state);
}

export function arcaneMisslePath(state: GameState, caster: PlayerState, target: PlayerState, level: number): Cell[] | null {
  if (level >= 3) return [{ ...caster.position }, { ...target.position }];
  if (level === 1) {
    return distance(caster.position, target.position) <= effectiveAttackRange(state, caster) && hasLineOfSight(state, caster.position, target.position)
      ? [{ ...caster.position }, { ...target.position }] : null;
  }
  const range = 4;
  const key = (cell: Cell) => `${cell.x},${cell.y}`;
  const blocked = new Set(state.objects.map((object) => key(object.position)));
  Object.values(state.players).filter((entry) => entry.id !== caster.id && entry.id !== target.id).forEach((entry) => blocked.add(key(entry.position)));
  const queue: Cell[][] = [[{ ...caster.position }]];
  const visited = new Set([key(caster.position)]);
  while (queue.length) {
    const path = queue.shift()!;
    const last = path[path.length - 1];
    if (last.x === target.position.x && last.y === target.position.y) return path;
    if (path.length - 1 >= range) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const next = { x: last.x + dx, y: last.y + dy };
      const nextKey = key(next);
      if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state) || visited.has(nextKey) || (blocked.has(nextKey) && nextKey !== key(target.position))) continue;
      visited.add(nextKey); queue.push([...path, next]);
    }
  }
  return null;
}

export function mindBlastCanTarget(state: GameState, caster: PlayerState, target: PlayerState): boolean {
  return target.id !== caster.id && target.hp > 0 && !target.spectreShadowCloakActive && distance(caster.position, target.position) <= effectiveAttackRange(state, caster) && hasLineOfSight(state, caster.position, target.position);
}

function finishMindBlast(state: GameState, caster: PlayerState, target: PlayerState, level: number) {
  state.forceDisarm = null;
  (state as GameState & { mindBlast?: { casterId: PlayerId; level: number } | null }).mindBlast = null;
  if (level >= 2) {
    const dealt = dealDamage(state, target, 1, false, caster.id, 'perk');
    state.log.unshift(`Mind Blast dealt ${dealt} Damage to ${target.name}.`);
  }
  if (level >= 3 && target.hp > 0) {
    let added = 0;
    for (let index = 0; index < 2; index += 1) added += Number(addForcedStatusCard(state, target, 'headache', 'deck', caster.id, 'perk', true));
    if (added > 0) target.knownTopCardId = 'headache';
    state.log.unshift(`Mind Blast added 2 Headache Cards on top of ${target.name}'s Deck.`);
  }
  if (state.phase !== 'finished') state.phase = 'active';
}

function resolveArcaneMissleTarget(state: GameState, playerId: PlayerId, targetId: string, targetKind: 'player' | 'replica' = 'player'): CommandResult {
  const missile = state.arcaneMissle;
  if (state.phase !== 'choosing-arcane-missle-target' || !missile || missile.casterId !== playerId) return fail(state, 'Arcane Missile is not waiting for a target.');
  const caster = state.players[playerId];
  const body = characterBody(state, targetKind, targetId);
  const target = body ? state.players[body.ownerId] : undefined;
  if (!body || !target || body.ownerId === playerId) return fail(state, 'Arcane Missile must target an enemy.');
  if (target.spectreShadowCloakActive) return fail(state, 'Shadow Cloak makes that character ineligible as a Perk target.');
  const positionalTarget = { ...target, position: body.position };
  const mindBlast = (state as GameState & { mindBlast?: { casterId: PlayerId; level: number } | null }).mindBlast;
  if (mindBlast) {
    if (!mindBlastCanTarget(state, caster, positionalTarget)) return fail(state, `Mind Blast requires an enemy within Range ${effectiveAttackRange(state, caster)} and line of sight.`);
    state.spellProjectiles.push({ id: `${state.turn}-mind-blast-${++instanceSequence}`, casterId: playerId, targetId: body.id, from: { ...caster.position }, to: { ...body.position }, path: [{ ...body.position }], count: 1, damage: 0, style: 'mind-blast' });
    state.arcaneMissle = null;
    const eligible = target.hand.some((card) => !cardDefinition(card).cannotBeDiscarded);
    if (eligible) {
      state.forceDisarm = { targetId: target.id, source: 'force-disarm', mindBlastLevel: mindBlast.level, mindBlastCasterId: playerId } as typeof state.forceDisarm & { mindBlastLevel: number; mindBlastCasterId: PlayerId };
      state.phase = 'choosing-force-disarm-discard';
      state.log.unshift(`Mind Blast forces ${target.name} to choose 1 Card to discard.`);
    } else {
      state.log.unshift(`${target.name} has no Card that Mind Blast can discard.`);
      finishMindBlast(state, caster, target, mindBlast.level);
    }
    return ok(state);
  }
  const path = arcaneMisslePath(state, caster, positionalTarget, missile.level);
  if (!path) return fail(state, missile.level === 1 ? `Target must be within Range ${effectiveAttackRange(state, caster)} and direct line of sight.` : 'Target cannot be reached within Arcane Missile range.');
  const dealt = damageCharacterBody(state, body, missile.damage, false, playerId, 'perk');
  state.spellProjectiles.push({ id: `${state.turn}-arcane-${++instanceSequence}`, casterId: playerId, targetId: body.id, from: { ...caster.position }, to: { ...body.position }, path, count: missile.level, damage: dealt });
  state.arcaneMissle = null;
  state.phase = 'active';
  gainManaFromResolvedSpell(state, caster);
  state.log.unshift(`${caster.name} cast Arcane Missile level ${missile.level} at ${body.name} for ${dealt} Damage${missile.damage > 1 ? ' with Consume' : ''}.`);
  return ok(state);
}

type ChainTarget = { kind: 'player' | 'object'; id: string; position: Cell };

export function chainLightningCanTarget(state: GameState, casterId: PlayerId, targetId: string, targetKind: 'player' | 'replica' | 'object' = 'player'): boolean {
  const caster = state.players[casterId];
  const object = targetKind === 'object' ? state.objects.find((entry) => entry.id === targetId) : undefined;
  const body = targetKind === 'object' ? (object?.kind === 'spectre-replica' ? characterBody(state, 'replica', targetId) : null) : characterBody(state, targetKind, targetId);
  if (targetKind === 'object' && !object) return false;
  if (body && (body.ownerId === casterId || state.players[body.ownerId].hp <= 0 || state.players[body.ownerId].spectreShadowCloakActive)) return false;
  const position = object?.position ?? body?.position;
  return Boolean(caster && position && distance(caster.position, position) <= effectiveAttackRange(state, caster) && hasLineOfSight(state, caster.position, position));
}

// Small beam search keeps crowded boards bounded while looking beyond the nearest target.
function preferredChainBounce(state: GameState, casterId: PlayerId, current: ChainTarget, range: number, remaining: number): ChainTarget | undefined {
  type Route = { current: ChainTarget; first?: ChainTarget; objects: BoardObject[]; hp: Map<PlayerId, number>; hits: number; destroyed: number };
  const enemies = [...new Map(Object.values(state.players).filter((player) => player.id !== casterId && !player.spectreShadowCloakActive).map((player) => [player.id, player])).values()];
  let routes: Route[] = [{ current, objects: state.objects, hp: new Map(Object.values(state.players).map((player) => [player.id, player.hp])), hits: 0, destroyed: 0 }];
  const compare = (a: Route, b: Route) => (b.hits + b.destroyed) - (a.hits + a.destroyed)
    || Math.min(b.hits, b.destroyed) - Math.min(a.hits, a.destroyed)
    || b.destroyed - a.destroyed;
  let best = routes[0];
  for (let depth = 0; depth < remaining; depth++) {
    const expanded: Route[] = [];
    for (const route of routes) {
      const projected = { ...state, objects: route.objects };
      const candidates: ChainTarget[] = [
        ...enemies.filter((player) => (route.hp.get(player.id) ?? 0) > 0).map((player): ChainTarget => ({ kind: 'player', id: player.id, position: player.position })),
        ...route.objects.filter((object) => !isFixedWallObject(object)
          && !(object.kind === 'spectre-replica' && object.ownerId && (state.players[object.ownerId]?.spectreShadowCloakActive || (route.hp.get(object.ownerId) ?? 0) <= 0)))
          .map((object): ChainTarget => ({ kind: 'object', id: object.id, position: object.position })),
      ];
      for (const candidate of candidates) {
        if (candidate.kind === route.current.kind && candidate.id === route.current.id) continue;
        if (distance(route.current.position, candidate.position) > range || !hasLineOfSight(projected, route.current.position, candidate.position)) continue;
        const hp = new Map(route.hp);
        const object = candidate.kind === 'object' ? route.objects.find((entry) => entry.id === candidate.id) : undefined;
        const damageTarget = candidate.kind === 'player' ? candidate.id as PlayerId : object?.kind === 'spectre-replica' ? object.ownerId : undefined;
        if (damageTarget) hp.set(damageTarget, hp.get(damageTarget)! - 1);
        const destroysObject = candidate.kind === 'object' && !damageTarget;
        expanded.push({ current: candidate, first: route.first ?? candidate, hp,
          objects: destroysObject ? route.objects.filter((object) => object.id !== candidate.id) : route.objects,
          hits: route.hits + Number(Boolean(damageTarget) && damageTarget !== casterId), destroyed: route.destroyed + Number(destroysObject) });
      }
    }
    if (!expanded.length) break;
    expanded.sort(compare);
    routes = expanded.slice(0, 128);
    if (compare(routes[0], best) < 0) best = routes[0];
  }
  return best.first;
}

function resolveChainLightningTarget(state: GameState, playerId: PlayerId, targetId: string, targetKind: 'player' | 'replica' | 'object' = 'player'): CommandResult {
  const chain = state.chainLightning;
  if (state.phase !== 'choosing-chain-lightning-target' || !chain || chain.casterId !== playerId) return fail(state, 'Chain Lightning is not waiting for a target.');
  const caster = state.players[playerId];
  if (!chainLightningCanTarget(state, playerId, targetId, targetKind)) return fail(state, `Initial target must be an eligible enemy or Object within Range ${effectiveAttackRange(state, caster)} and line of sight. Columns and Flood Buttons remain intact.`);
  const initial = targetKind === 'object' ? state.objects.find((object) => object.id === targetId)! : characterBody(state, targetKind, targetId)!;
  let current: ChainTarget = { kind: targetKind === 'player' ? 'player' : 'object', id: initial.id, position: { ...initial.position } };
  const strike = (from: Cell, target: ChainTarget, hop: number) => {
    const firstImpactEvent = state.objectPushAnimations.length;
    const targetObject = target.kind === 'object' ? state.objects.find((candidate) => candidate.id === target.id) : null;
    const targetReplica = targetObject?.kind === 'spectre-replica' && targetObject.ownerId ? targetObject : null;
    if (target.kind === 'player') dealDamage(state, state.players[target.id as PlayerId], 1, false, playerId, 'perk');
    else {
      if (targetReplica) dealDamage(state, state.players[targetReplica.ownerId!], 1, false, playerId, 'perk');
      else destroyObject(state, target.id, playerId, 'Chain Lightning');
    }
    const projectileId = `${state.turn}-chain-${++instanceSequence}`;
    for (const event of state.objectPushAnimations.slice(firstImpactEvent)) {
      if (event.damage) event.damage.triggerAnimationId = projectileId;
      if (event.destroy) event.triggerAnimationId = projectileId;
    }
    state.spellProjectiles.push({ id: projectileId, casterId: playerId, targetId: target.id, from: { ...from }, to: { ...target.position }, path: [{ ...from }, { ...target.position }], count: 1, damage: target.kind === 'player' || targetReplica ? 1 : 0, style: 'lightning' });
    state.log.unshift(`Chain Lightning strike ${hop + 1} hit ${target.kind === 'player' ? state.players[target.id as PlayerId].name : targetObject?.name ?? 'an Object'}.`);
  };

  strike(caster.position, current, 0);
  for (let bounce = 0; bounce < chain.bounces; bounce++) {
    const next = preferredChainBounce(state, caster.id, current, chain.bounceRange, chain.bounces - bounce);
    if (!next) { state.log.unshift(`Chain Lightning stopped after ${bounce} completed bounce${bounce === 1 ? '' : 's'}: no target was in range and line of sight.`); break; }
    const from = { ...current.position };
    current = next;
    strike(from, current, bounce + 1);
  }
  state.chainLightning = null;
  state.phase = 'active';
  gainManaFromResolvedSpell(state, caster);
  return ok(state);
}

function selectForcePullTarget(state: GameState, playerId: PlayerId, targetKind: 'player' | 'object', targetId: string): CommandResult {
  const pull = state.forcePull;
  if (state.phase !== 'choosing-force-pull-target' || !pull || pull.casterId !== playerId) return fail(state, 'Force Pull is not waiting for a target.');
  if (targetKind === 'player' && targetId === playerId) return fail(state, 'Force Pull cannot target its caster.');
  if (isShadowCloakedPerkTarget(state, targetKind, targetId)) return fail(state, 'Shadow Cloak makes that character ineligible as a Perk target.');
  if (targetKind === 'object' && state.objects.some((object) => object.id === targetId && isImmovableObject(object))) return fail(state, 'Immovable Objects cannot be pulled.');
  const target = getPushEntity(state, targetKind, targetId);
  if (!target) return fail(state, 'That Force Pull target does not exist.');
  const caster = state.players[playerId];
  if (distance(caster.position, target.position) > pull.targetRange) return fail(state, 'That target is outside Force Pull range.');
  if (targetKind === 'player' && !hasLineOfSight(state, caster.position, target.position)) return fail(state, 'A Wall Object blocks line of sight to that Player.');
  const path = shortestPullPath(state, target, caster.position);
  const pulledObject = target.kind === 'object' ? state.objects.find((object) => object.id === target.id) : null;
  let steps = Math.min(pulledObject?.heavy ? 1 : pull.distance, path.length);
  if (target.kind === 'player') {
    const moved = state.players[target.id as PlayerId];
    const origin = { ...moved.position };
    const travelled: Cell[] = [];
    const slideSections: SlideSection[] = [];
    let route = path;
    let pulledSteps = 0;
    while (pulledSteps < steps && route.length > 0 && moved.hp > 0 && (state.phase as GamePhase) !== 'finished') {
      const [next, ...rest] = route;
      const from = { ...moved.position };
      recordQuestMovement(state, moved.id, 1, false, next);
      moveCharacterTo(state, moved, next);
      travelled.push(next);
      pulledSteps++;
      const slide = applySlideSquare(state, moved, from, { sourceId: playerId, sourceKind: 'perk' }, null);
      if (slide) {
        appendSlidePath(travelled, slideSections, slide);
        if (slide.collided) break;
      } else if (moved.hp > 0 && (state.phase as GamePhase) !== 'finished') {
        applyElevationDropDamage(state, target, from, next, playerId, 'perk');
      }
      route = slide && pulledSteps < steps ? shortestPullPath(state, { ...target, position: moved.position }, caster.position) : rest;
    }
    steps = pulledSteps;
    if (steps > 0) {
      moved.visualMovement = recordSlideSections(state, { from: origin, path: travelled, sourceCardId: 'force-pull' }, slideSections);
      markCharacterMoved(moved, 'enemy-ability');
    }
  } else {
    const obstacle = pulledObject?.kind === 'tomb' ? pulledTombObstacle(state, target, caster.position) : undefined;
    if (obstacle) {
      steps = 0;
      const dx = obstacle.position.x - target.position.x, dy = obstacle.position.y - target.position.y;
      const impact = { id: `${state.turn}-force-pull-${target.id}-${++instanceSequence}`, objectId: target.id,
        from: { ...target.position }, to: { ...target.position }, dx, dy, collided: true, path: [] };
      state.log.unshift(`Force Pull dragged ${pulledObject!.name} into ${obstacle.name}.`);
      state.objectPushAnimations.push(impact);
      collideWithBreakableObject(state, obstacle, playerId, impact.id);
      collideWithBreakableObject(state, pulledObject!, playerId, impact.id);
    }
    const traversed = path.slice(0, steps);
    let previous = target.position;
    for (const next of traversed) { applyElevationDropDamage(state, target, previous, next, playerId, 'perk'); previous = next; }
    const moved = state.objects.find((object) => object.id === target.id);
    if (moved) moveBoardObject(state, moved, previous, traversed);
    recordObjectEffect(state, target.id, playerId, 'Force Pull');
  }
  const pulledReplica = target.kind === 'object' ? state.objects.find((object) => object.id === target.id && object.kind === 'spectre-replica' && object.ownerId !== playerId) : null;
  const statusTarget = target.kind === 'player' ? state.players[target.id as PlayerId] : pulledReplica?.ownerId ? state.players[pulledReplica.ownerId] : null;
  const previousPinned = statusTarget ? pinnedCount(statusTarget) : 0;
  const appliedPinned = pull.level >= 3 && statusTarget && statusTarget.hp > 0
    && applyPinned(statusTarget, 1, state, playerId) > previousPinned;
  state.log.unshift(`Force Pull moved ${entityName(state, target)} ${steps} square${steps === 1 ? '' : 's'} toward ${caster.name}${appliedPinned ? ` and applied Pinned to ${statusTarget.name}` : ''}.`);
  state.forcePull = null;
  if ((state.phase as GamePhase) !== 'finished') state.phase = 'active';
  return ok(state);
}
/** A Tomb is dragged straight at the caster instead of being steered around Objects in its way. */
function pulledTombObstacle(state: GameState, target: PushEntity, casterCell: Cell): BoardObject | undefined {
  if (distance(target.position, casterCell) <= 1) return undefined;
  const next = shortestPullPath({ ...state, objects: state.objects.filter((object) => object.id === target.id) }, target, casterCell)[0];
  return next && state.objects.find((object) => object.id !== target.id && object.position.x === next.x && object.position.y === next.y);
}
function shortestPullPath(state: GameState, target: PushEntity, casterCell: Cell): Cell[] {
  const key = (cell: Cell) => `${cell.x},${cell.y}`;
  const origin = { ...target.position };
  const lineX = casterCell.x - origin.x;
  const lineY = casterCell.y - origin.y;
  const lineDeviation = (cell: Cell) => Math.abs(lineX * (cell.y - origin.y) - lineY * (cell.x - origin.x));
  const queue: { cell: Cell; path: Cell[] }[] = [{ cell: origin, path: [] }];
  const visited = new Set([key(origin)]);
  while (queue.length) {
    const current = queue.shift()!;
    if (distance(current.cell, casterCell) === 1) return current.path;
    const neighbors: { cell: Cell; diagonal: boolean }[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      neighbors.push({ cell: { x: current.cell.x + dx, y: current.cell.y + dy }, diagonal: dx !== 0 && dy !== 0 });
    }
    neighbors.sort((a, b) => distance(a.cell, casterCell) - distance(b.cell, casterCell)
      || lineDeviation(a.cell) - lineDeviation(b.cell)
      || Number(a.diagonal) - Number(b.diagonal)
      || a.cell.x - b.cell.x
      || a.cell.y - b.cell.y);
    for (const { cell: next } of neighbors) {
      if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state) || visited.has(key(next))) continue;
      if (next.x === casterCell.x && next.y === casterCell.y) continue;
      if (target.kind === 'player' && isForbiddenHighGroundAscent(state, current.cell, next)) continue;
      if (entityAt(state, next, target)) continue;
      visited.add(key(next)); queue.push({ cell: next, path: [...current.path, next] });
    }
  }
  return [];
}

export function arkaneArowPath(state: GameState, caster: PlayerState, target: Cell, range: number): Cell[] {
  const key = (cell: Cell) => `${cell.x},${cell.y}`;
  const deltaX = target.x - caster.position.x; const deltaY = target.y - caster.position.y;
  const directSteps = Math.max(Math.abs(deltaX), Math.abs(deltaY));
  const isStraightLine = deltaX === 0 || deltaY === 0 || Math.abs(deltaX) === Math.abs(deltaY);
  if (isStraightLine && directSteps > 0 && directSteps <= range) {
    const stepX = Math.sign(deltaX); const stepY = Math.sign(deltaY);
    const directPath = Array.from({ length: directSteps }, (_, index) => ({ x: caster.position.x + stepX * (index + 1), y: caster.position.y + stepY * (index + 1) }));
    return directPath;
  }
  const queue: { cell: Cell; path: Cell[] }[] = [{ cell: { ...caster.position }, path: [] }];
  const visited = new Set([key(caster.position)]);
  while (queue.length) {
    const current = queue.shift()!;
    if (current.cell.x === target.x && current.cell.y === target.y) return current.path;
    if (current.path.length >= range) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const next = { x: current.cell.x + dx, y: current.cell.y + dy };
      if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state) || visited.has(key(next))) continue;
      const isTarget = next.x === target.x && next.y === target.y;
      const occupied = Object.values(state.players).some((entry) => entry.id !== caster.id && entry.position.x === next.x && entry.position.y === next.y)
        || state.objects.some((entry) => entry.position.x === next.x && entry.position.y === next.y);
      if (occupied && !isTarget) continue;
      visited.add(key(next)); queue.push({ cell: next, path: [...current.path, next] });
    }
  }
  return [];
}

export function shieldRecallEnemyCount(state: GameState, ownerId: PlayerId, path: Cell[]): number {
  return enemyBodies(state, ownerId).filter((body) => path.some((cell) => cell.x === body.position.x && cell.y === body.position.y)).length;
}

export function armDaWizPreview(state: GameState, shieldId: string) {
  const arm = state.armDaWiz;
  const shield = state.objects.find((object) => object.id === shieldId && object.kind === 'orkk-shield' && object.ownerId === arm?.casterId);
  if (state.phase !== 'choosing-arm-da-wiz-target' || !arm || !shield) return null;
  const path = armDaWizPath(state, shield, state.players[arm.casterId].position, arm.range);
  if (!path.length) return null;
  const copy = structuredClone(state);
  const sequence = instanceSequence;
  combatForecastDepth++;
  try {
    return { path, hits: applyArmDaWizPasses(copy, shield, arm.casterId, path, arm.level) };
  } finally {
    instanceSequence = sequence;
    combatForecastDepth--;
  }
}

function applyArmDaWizPasses(state: GameState, shield: BoardObject, playerId: PlayerId, path: Cell[], level: number, animationId?: string) {
  const hits: { cell: Cell; pathIndex: number; damage: number; pulls: boolean; destroysTomb: boolean }[] = [];
  const seen = new Set<string>();
  const orkk = state.players[playerId];
  for (const [pathIndex, cell] of path.entries()) {
    const firstEvent = state.objectPushAnimations.length;
    const tomb = state.objects.find((object) => object.kind === 'tomb' && object.position.x === cell.x && object.position.y === cell.y);
    if (tomb) destroyObject(state, tomb.id, playerId, "Arm da Wiz's Shield");
    const enemy = enemyBodyAt(state, playerId, cell);
    const enemyKey = enemy && `${enemy.kind}:${enemy.id}`;
    const pulls = enemyKey !== undefined && !seen.has(enemyKey);
    if (enemyKey) seen.add(enemyKey);
    if (!tomb && !pulls) continue;
    let damage = 0;
    if (enemy && pulls && level >= 2) {
      const amount = 1 + meleeHighGroundDamageBonus(state, orkk, enemy.position, shield.position);
      damage = damageCharacterBody(state, enemy, amount, true, playerId, 'perk');
      if (damage) state.log.unshift(`Arm da Wiz's Shield passed through ${enemy.name}'s Square and dealt ${damage} Damage.`);
    }
    if (animationId) {
      const trigger = { triggerAnimationId: animationId, triggerRouteProgress: (pathIndex + 1) / path.length };
      for (const event of state.objectPushAnimations.slice(firstEvent)) {
        if (event.destroy && event.objectId === tomb?.id) Object.assign(event, trigger);
        if (event.damage?.collision) Object.assign(event.damage, trigger);
      }
    }
    hits.push({ cell: { ...cell }, pathIndex, damage, pulls, destroysTomb: Boolean(tomb) });
  }
  return hits;
}

export function armDaWizPath(state: GameState, shield: BoardObject, orkkCell: Cell, range: number, { breaksTombs = true } = {}): Cell[] {
  const key = (cell: Cell) => `${cell.x},${cell.y}`;
  const solidObjects = state.objects.filter((entry) => entry.id !== shield.id
    && !(entry.kind === 'spectre-replica' && entry.ownerId !== shield.ownerId));
  const cornerObstacles = new Set(solidObjects.map((entry) => key(entry.position)));
  const blockedSquares = new Set(solidObjects.filter((entry) => !(breaksTombs && entry.kind === 'tomb')).map((entry) => key(entry.position)));
  type RecallRoute = { cell: Cell; path: Cell[]; diagonalSteps: number; enemiesCrossed: number; turns: number; lineDeviation: number };
  const enemyAt = (cell: Cell) => Boolean(shield.ownerId && enemyBodyAt(state, shield.ownerId, cell));
  const lineX = orkkCell.x - shield.position.x;
  const lineY = orkkCell.y - shield.position.y;
  const deviationFromDirectLine = (cell: Cell) => Math.abs(lineX * (cell.y - shield.position.y) - lineY * (cell.x - shield.position.x));
  const isBetterRoute = (candidate: RecallRoute, existing: RecallRoute) => candidate.enemiesCrossed > existing.enemiesCrossed
    || (candidate.enemiesCrossed === existing.enemiesCrossed && candidate.diagonalSteps < existing.diagonalSteps)
    || (candidate.enemiesCrossed === existing.enemiesCrossed && candidate.diagonalSteps === existing.diagonalSteps && candidate.turns < existing.turns)
    || (candidate.enemiesCrossed === existing.enemiesCrossed && candidate.diagonalSteps === existing.diagonalSteps && candidate.turns === existing.turns && candidate.lineDeviation < existing.lineDeviation);
  let frontier: RecallRoute[] = [{ cell: { ...shield.position }, path: [], diagonalSteps: 0, enemiesCrossed: 0, turns: 0, lineDeviation: 0 }];
  // Each frontier is one exact movement distance. The first destination layer
  // is therefore shortest; within it, prefer crossing enemies before cosmetic
  // tie-breaks. Never squeeze diagonally between two solid Objects.
  for (let step = 1; step <= range && frontier.length > 0; step++) {
    const nextFrontier = new Map<string, RecallRoute>();
    for (const current of frontier) {
      const neighbors: Cell[] = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        neighbors.push({ x: current.cell.x + dx, y: current.cell.y + dy });
      }
      neighbors.sort((a, b) => distance(a, orkkCell) - distance(b, orkkCell) || a.x - b.x || a.y - b.y);
      for (const next of neighbors) {
        if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state)) continue;
        const isOrkk = next.x === orkkCell.x && next.y === orkkCell.y;
        if (blockedSquares.has(key(next)) && !isOrkk) continue;
        if (next.x !== current.cell.x && next.y !== current.cell.y
          && cornerObstacles.has(key({ x: next.x, y: current.cell.y }))
          && cornerObstacles.has(key({ x: current.cell.x, y: next.y }))) continue;
        if ((next.x === shield.position.x && next.y === shield.position.y) || current.path.some((cell) => cell.x === next.x && cell.y === next.y)) continue;
        const previousCell = current.path.length > 1 ? current.path[current.path.length - 2] : shield.position;
        const previousDx = Math.sign(current.cell.x - previousCell.x);
        const previousDy = Math.sign(current.cell.y - previousCell.y);
        const nextDx = Math.sign(next.x - current.cell.x);
        const nextDy = Math.sign(next.y - current.cell.y);
        const nextKey = `${key(next)}:${nextDx},${nextDy}`;
        const changedDirection = current.path.length > 0 && (previousDx !== nextDx || previousDy !== nextDy);
        const candidate: RecallRoute = {
          cell: next,
          path: [...current.path, next],
          diagonalSteps: current.diagonalSteps + Number(nextDx !== 0 && nextDy !== 0),
          enemiesCrossed: current.enemiesCrossed + Number(enemyAt(next)),
          turns: current.turns + Number(changedDirection),
          lineDeviation: current.lineDeviation + deviationFromDirectLine(next),
        };
        const existing = nextFrontier.get(nextKey);
        if (!existing || isBetterRoute(candidate, existing)) nextFrontier.set(nextKey, candidate);
      }
    }
    const destination = [...nextFrontier.values()]
      .filter((route) => route.cell.x === orkkCell.x && route.cell.y === orkkCell.y)
      .reduce<RecallRoute | null>((best, route) => !best || isBetterRoute(route, best) ? route : best, null);
    if (destination) return destination.path;
    frontier = [...nextFrontier.values()];
  }
  return [];
}

function nearestRecallableOrkkShield(state: GameState, ownerId: PlayerId, orkkCell: Cell, range: number): { shield: BoardObject; path: Cell[] } | null {
  return state.objects
    .filter((entry) => entry.kind === 'orkk-shield' && entry.ownerId === ownerId)
    .map((shield) => {
      const path = armDaWizPath(state, shield, orkkCell, range, { breaksTombs: false });
      return { shield, path, enemiesCrossed: shieldRecallEnemyCount(state, ownerId, path) };
    })
    .filter((entry) => entry.path.length > 0)
    .sort((a, b) => b.enemiesCrossed - a.enemiesCrossed
      || distance(a.shield.position, orkkCell) - distance(b.shield.position, orkkCell)
      || a.path.length - b.path.length
      || a.shield.id.localeCompare(b.shield.id))[0] ?? null;
}

function pullEnemiesAlongShieldRecall(state: GameState, shield: BoardObject, orkkId: PlayerId, path: Cell[], sourceName: string, triggerAnimationId?: string): void {
  const orkk = state.players[orkkId];
  const passes: { body: CharacterBody; pathIndex: number }[] = [];
  for (const [pathIndex, cell] of path.entries()) {
    const enemy = enemyBodyAt(state, orkkId, cell);
    if (!enemy || passes.some((entry) => entry.body.kind === enemy.kind && entry.body.id === enemy.id)) continue;
    passes.push({ body: enemy, pathIndex });
  }
  for (const pass of passes.sort((a, b) => b.pathIndex - a.pathIndex)) {
    const enemy = pass.body;
    const pushTarget = pushEntityForBody(enemy);
    const current = getPushEntity(state, pushTarget.kind, pushTarget.id);
    if (!current) continue;
    const from = { ...current.position };
    const currentDistance = distance(from, orkk.position);
    const closerSquares: Cell[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const next = { x: from.x + dx, y: from.y + dy };
      const nextDistance = distance(next, orkk.position);
      if (nextDistance > 0 && nextDistance < currentDistance
        && next.x >= 1 && next.x <= boardWidth(state) && next.y >= 0 && next.y < boardHeight(state)) closerSquares.push(next);
    }
    // Prefer the direct step toward Da Orkk, then try other closer Squares if blocked.
    const remainingOffset = (cell: Cell) => Math.abs(cell.x - orkk.position.x) + Math.abs(cell.y - orkk.position.y);
    const destination = closerSquares.sort((a, b) => remainingOffset(a) - remainingOffset(b)).find((next) => !(
      (current.kind === 'player' && isForbiddenHighGroundStep(state, from, next))
      || Object.values(state.players).some((entry) => !(current.kind === 'player' && entry.id === current.id) && entry.position.x === next.x && entry.position.y === next.y)
      || state.objects.some((entry) => entry.id !== shield.id && !(current.kind === 'object' && entry.id === current.id) && entry.position.x === next.x && entry.position.y === next.y)
    ));
    if (!destination) {
      state.log.unshift(`${sourceName} could not pull ${enemy.name} closer because the next Square toward ${orkk.name} was blocked.`);
      continue;
    }
    if (current.kind === 'player') {
      const moved = state.players[current.id as PlayerId];
      recordQuestMovement(state, moved.id, 1, false, destination);
      moveCharacterTo(state, moved, destination);
      markCharacterMoved(moved, 'enemy-ability');
      moved.visualMovement = { from, path: [{ ...destination }], triggerAnimationId, triggerRouteProgress: triggerAnimationId ? (pass.pathIndex + 1) / path.length : undefined };
      applySlideSquare(state, moved, from, { sourceId: orkkId, sourceKind: 'other' });
    } else {
      moveBoardObject(state, state.objects.find((object) => object.id === current.id)!, destination);
      state.objectPushAnimations.push({ id: `${state.turn}-${sourceName}-pull-${current.id}-${++instanceSequence}`, objectId: current.id, from, to: { ...destination }, dx: Math.sign(destination.x - from.x), dy: Math.sign(destination.y - from.y), collided: false, path: [{ ...destination }] });
    }
    applyElevationDropDamage(state, current, from, destination, orkkId, 'other');
    state.log.unshift(`${sourceName} pulled ${enemy.name} 1 Square toward ${orkk.name}, to ${cellLabel(destination)}.`);
  }
}

function resolveArmDaWizChoice(state: GameState, playerId: PlayerId, choice: 'recall' | 'create'): CommandResult {
  const arm = state.armDaWiz;
  if (state.phase !== 'choosing-arm-da-wiz-choice' || !arm || arm.casterId !== playerId) return fail(state, 'Arm da Wiz is not waiting for this choice.');
  if (choice === 'create') {
    if (!arm.canCreate) return fail(state, 'A new Shield cannot be created right now.');
    state.phase = 'choosing-arm-da-wiz-create-payment';
    state.log.unshift(`${state.players[playerId].name} must spend 1 HP or 1 Rage Stack to create a Shield.`);
    return ok(state);
  }
  if (!arm.canRecall) return fail(state, 'There is no Shield on the Board with a valid recall path.');
  state.phase = 'choosing-arm-da-wiz-target';
  state.log.unshift('Arm da Wiz: target a Shield anywhere on the Board to recall.');
  return ok(state);
}

function resolveArmDaWizCreatePayment(state: GameState, playerId: PlayerId, payment: 'hp' | 'rage'): CommandResult {
  const arm = state.armDaWiz;
  if (state.phase !== 'choosing-arm-da-wiz-create-payment' || !arm || arm.casterId !== playerId) return fail(state, 'Arm da Wiz is not waiting for a Shield creation payment.');
  const player = state.players[playerId];
  if (payment === 'rage') {
    if (player.rageStacks < 1) return fail(state, 'Da Orkk has no Rage Stack to spend.');
    player.rageStacks -= 1;
    state.log.unshift(`${player.name} spent 1 Rage Stack to create a Shield (${player.rageStacks} remaining).`);
  } else {
    if (player.hp < 1) return fail(state, 'Da Orkk has no HP to spend.');
    player.hp -= 1;
    state.log.unshift(`${player.name} spent 1 HP to create a Shield (${player.hp} remaining).`);
  }
  player.shieldEquipped = true;
  if (arm.level >= 3) {
    player.rageStacks += 1;
    state.log.unshift(`Arm da Wiz generated 1 Rage Stack (${player.rageStacks} total).`);
  }
  state.armDaWiz = null;
  if (player.hp === 0) {
    state.phase = 'finished';
    state.winner = (Object.keys(state.players) as PlayerId[]).find((id) => id !== playerId && state.players[id].hp > 0) ?? null;
    state.log.unshift(`${player.name} was defeated${state.winner ? `; ${state.players[state.winner].name} wins the match!` : '.'}`);
  } else state.phase = 'active';
  state.log.unshift(`${player.name} created and instantly equipped a new Iron Shield. Existing Shields remain on the Board.`);
  return ok(state);
}

function resolveArmDaWizTarget(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const arm = state.armDaWiz;
  if (state.phase !== 'choosing-arm-da-wiz-target' || !arm || arm.casterId !== playerId) return fail(state, 'Arm da Wiz is not waiting for a Shield target.');
  const shield = state.objects.find((entry) => entry.id === objectId && entry.kind === 'orkk-shield' && entry.ownerId === playerId);
  if (!shield) return fail(state, 'That is not one of Da Orkk’s Shields.');
  const orkk = state.players[playerId];
  const path = armDaWizPath(state, shield, orkk.position, arm.range);
  if (path.length === 0) return fail(state, 'That Shield has no valid recall path to Da Orkk.');
  const recallAnimationId = `${state.turn}-arm-da-wiz-${shield.id}-${state.objectPushAnimations.length}`;
  const hits = applyArmDaWizPasses(state, shield, playerId, path, arm.level, recallAnimationId);
  pullEnemiesAlongShieldRecall(state, shield, playerId, path, 'Arm da Wiz', recallAnimationId);
  state.objectPushAnimations.push({
    id: recallAnimationId,
    objectId: shield.id,
    from: { ...shield.position },
    to: { ...orkk.position },
    dx: Math.sign(orkk.position.x - shield.position.x),
    dy: Math.sign(orkk.position.y - shield.position.y),
    collided: false,
    path: path.map((cell) => ({ ...cell })),
    removeOnComplete: true,
    equipPlayerId: playerId,
  });
  state.objects = state.objects.filter((entry) => entry.id !== shield.id);
  orkk.shieldEquipped = true;
  state.log.unshift(`${orkk.name} recalled and equipped his Shield.`);
  if (arm.level >= 3) {
    const crossedEnemies = hits.filter((hit) => hit.pulls).length;
    const rageGained = 1 + crossedEnemies * 2;
    orkk.rageStacks += rageGained;
    state.log.unshift(`Arm da Wiz generated ${rageGained} Rage Stack${rageGained === 1 ? '' : 's'}: 1 base and ${crossedEnemies * 2} from crossed enemies (${orkk.rageStacks} total).`);
  }
  state.armDaWiz = null; state.phase = 'active';
  return ok(state);
}

/** Squares Da Orkk crosses to land next to the target, or null when Krash Landin cannot reach it. */
export function chargePath(state: GameState, casterId: PlayerId, targetId: string, targetKind: 'player' | 'replica' = 'player'): Cell[] | null {
  const from = state.players[casterId].position;
  const body = characterBody(state, targetKind, targetId);
  if (!body || body.ownerId === casterId || state.players[body.ownerId].spectreShadowCloakActive) return null;
  if (!isStraightAttackLine(from, body.position) || !hasLineOfSight(state, from, body.position)) return null;
  const dx = Math.sign(body.position.x - from.x);
  const dy = Math.sign(body.position.y - from.y);
  const path = Array.from({ length: distance(from, body.position) - 1 }, (_, index) => ({ x: from.x + dx * (index + 1), y: from.y + dy * (index + 1) }));
  // The leap clears terrain and Wooden Boxes; the landing Square must be empty.
  const blocked = path.some((cell, index) => state.objects.some((object) => distance(object.position, cell) === 0 && (object.kind !== 'wooden-box' || index === path.length - 1))
    || Object.values(state.players).some((player) => player.hp > 0 && distance(player.position, cell) === 0));
  return blocked ? null : path;
}

/** Every enemy body Krash Landin can reach, with the Squares flown over; the last one is the landing. */
export function chargeTargets(state: GameState, casterId: PlayerId): { targetId: string; targetKind: 'player' | 'replica'; path: Cell[] }[] {
  return enemyBodies(state, casterId).flatMap((body) => {
    const path = chargePath(state, casterId, body.id, body.kind);
    return path ? [{ targetId: body.id, targetKind: body.kind, path }] : [];
  });
}

function resolveChargeTarget(state: GameState, playerId: PlayerId, targetId: string, targetKind: 'player' | 'replica' = 'player'): CommandResult {
  const charge = state.charge;
  if (state.phase !== 'choosing-charge-target' || charge?.casterId !== playerId) return fail(state, 'Krash Landin is not waiting for a target.');
  const path = chargePath(state, playerId, targetId, targetKind);
  if (!path) return fail(state, 'Krash Landin requires a visible enemy on a clear straight line.');
  const body = characterBody(state, targetKind, targetId)!;
  const target = state.players[body.ownerId];
  const player = state.players[playerId];
  state.charge = null;
  state.phase = 'active';
  const landing = path.at(-1);
  // An adjacent target leaves Da Orkk on his Square, so there is no room for the Shield.
  const shieldDropped = Boolean(landing) && unequipOrkkShield(state, playerId, { ...player.position }, true);
  if (landing) {
    player.visualMovement = { animationId: `${state.turn}-charge-${++instanceSequence}`, from: { ...player.position }, path: path.map((cell) => ({ ...cell })), sourceCardId: 'charge', fastRun: true };
    recordQuestMovement(state, playerId, path.length, false, landing);
    // Airborne Squares are skipped: only leaving the first and entering the last can Burn him.
    moveCharacterTo(state, player, landing, [landing], true);
    markCharacterMoved(player, 'own-card');
  }
  // A reaction to the landing can defeat Da Orkk.
  if (player.hp <= 0) return ok(state);
  if (shieldDropped) player.rageStacks += 1;
  state.log.unshift(`${player.name} leapt at ${body.name} with Krash Landin${landing ? `, landing on ${cellLabel(landing)}` : ''}${shieldDropped ? `. Dropping his Shield generated 1 Rage (${player.rageStacks} total)` : ''}.`);
  if (charge.level >= 2) {
    const debuff = charge.level >= 3 ? 'stun' : 'concussion';
    const name = debuff === 'stun' ? 'Stun' : 'Concussion';
    if (target.hp > 0 && !preventShinobiStatus(state, target, name)) {
      if (target.chargeDebuff !== 'stun') target.chargeDebuff = debuff;
      state.log.unshift(`Krash Landin applied ${name} to ${target.name} until the end of the turn.`);
    }
  }
  return ok(state);
}

/** Panic and Krash Landin's Concussion / Stun prevent the defender from changing position. */
function defenderCannotMove(player: PlayerState): boolean {
  return Boolean(player.chargeDebuff) || player.hand.some((card) => card.cardId === 'panic');
}
function defenderImmobilizedReason(player: PlayerState): string {
  return player.chargeDebuff ? (player.chargeDebuff === 'stun' ? 'Stun' : 'Concussion') : 'Panic';
}

function resolveArkaneArowTarget(state: GameState, playerId: PlayerId, target: Cell): CommandResult {
  const throwState = state.arkaneArow;
  if (state.phase !== 'choosing-arkane-arow-target' || !throwState || throwState.casterId !== playerId) return fail(state, 'ARKANE AROW is not waiting for a target Square.');
  const caster = state.players[playerId];
  if (!caster.shieldEquipped) return fail(state, 'Da Orkk no longer has his Shield equipped.');
  const path = arkaneArowPath(state, caster, target, throwState.range);
  if (path.length === 0) return fail(state, `That Square cannot be reached within Range ${throwState.range}.`);
  const collisionIndex = path.findIndex((cell) => Object.values(state.players).some((entry) => entry.id !== playerId && entry.position.x === cell.x && entry.position.y === cell.y)
    || state.objects.some((entry) => entry.position.x === cell.x && entry.position.y === cell.y));
  const collisionCell = collisionIndex >= 0 ? path[collisionIndex] : target;
  const travelledPath = collisionIndex >= 0 ? path.slice(0, collisionIndex + 1) : path;
  const targetEnemy = enemyBodyAt(state, playerId, collisionCell);
  const obstacle = state.objects.find((entry) => entry.position.x === collisionCell.x && entry.position.y === collisionCell.y && entry.id !== (targetEnemy?.kind === 'replica' ? targetEnemy.id : ''));
  const collision = Boolean(targetEnemy || obstacle);
  const shieldId = `${playerId}-iron-shield-${state.turn}-${++instanceSequence}`;
  const shieldAnimationId = `${state.turn}-arkane-arow-${shieldId}`;
  const damageAnimationStart = state.objectPushAnimations.length;
  const previous = travelledPath.length > 1 ? travelledPath[travelledPath.length - 2] : caster.position;
  const isClear = (cell: Cell) => !Object.values(state.players).some((entry) => entry.position.x === cell.x && entry.position.y === cell.y)
    && !state.objects.some((entry) => entry.position.x === cell.x && entry.position.y === cell.y);
  let shieldLanding = { ...target };
  if (collision) {
    if (isClear(previous)) shieldLanding = { ...previous };
    else {
      const approaches: Cell[] = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const candidate = { x: collisionCell.x + dx, y: collisionCell.y + dy };
        if (candidate.x < 1 || candidate.x > boardWidth(state) || candidate.y < 0 || candidate.y >= boardHeight(state) || !isClear(candidate)) continue;
        if (arkaneArowPath(state, caster, candidate, throwState.range).length > 0) approaches.push(candidate);
      }
      approaches.sort((a, b) => distance(a, previous) - distance(b, previous));
      if (!approaches[0]) return fail(state, 'The Shield has no clear approach Square on which it can stop after this collision.');
      shieldLanding = approaches[0];
    }
  }
  // A Tomb takes the impact for Wreckna inside it.
  const enemy = obstacle?.kind === 'tomb' ? undefined : targetEnemy;
  let pushed = false;
  if (enemy) {
    const baseCollisionDamage = throwState.level >= 2 ? 2 : 1;
    const collisionDamage = baseCollisionDamage + meleeHighGroundDamageBonus(state, caster, enemy.position);
    damageCharacterBody(state, enemy, collisionDamage, true, playerId, 'perk');
    state.log.unshift(`ARKANE AROW collided with ${enemy.name} and dealt ${collisionDamage} damage.`);
    if (throwState.level >= 3) {
      const dx = Math.sign(collisionCell.x - previous.x); const dy = Math.sign(collisionCell.y - previous.y);
      const pushTarget = pushEntityForBody(enemy);
      const previousMovement = state.players[enemy.ownerId].visualMovement;
      const blocked = pushEntity(state, pushTarget, dx, dy, 1, throwState.level, playerId, false, 'perk');
      if (!blocked) {
        const destination = getPushEntity(state, pushTarget.kind, pushTarget.id)!.position;
        const movement = state.players[enemy.ownerId].visualMovement;
        if (pushTarget.kind === 'player' && movement && movement !== previousMovement) movement.triggerAnimationId = shieldAnimationId;
        pushed = true;
        state.log.unshift(`ARKANE AROW pushed ${enemy.name} to ${cellLabel(destination)}.`);
      } else {
        damageCharacterBody(state, enemy, 1, true, playerId, 'perk');
        state.log.unshift(`${enemy.name} could not be pushed and received 1 additional damage.`);
      }
    }
  } else if (obstacle) {
    state.log.unshift(`ARKANE AROW collided with ${obstacle.name}.`);
    if (hasCollisionDurability(obstacle)) {
      collideWithBreakableObject(state, obstacle, playerId);
      Object.assign(state.objectPushAnimations.at(-1)!, { triggerAnimationId: shieldAnimationId, triggerRouteProgress: 1 });
    }
  }
  for (const event of state.objectPushAnimations.slice(damageAnimationStart)) {
    if (event.damage?.collision) event.damage.triggerAnimationId = shieldAnimationId;
  }
  const shieldSlideOrigin = { ...shieldLanding };
  shieldLanding = shieldLandingAfterSlide(state, shieldLanding, previous);
  caster.shieldEquipped = false;
  state.objects.push({ id: shieldId, name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: playerId, hp: 3, maxHp: 3, position: { ...shieldLanding }, heavy: true });
  const animationPath = collision ? travelledPath.slice(0, -1) : travelledPath;
  if (shieldLanding.x !== shieldSlideOrigin.x || shieldLanding.y !== shieldSlideOrigin.y) {
    if (animationPath.at(-1)?.x !== shieldSlideOrigin.x || animationPath.at(-1)?.y !== shieldSlideOrigin.y) animationPath.push(shieldSlideOrigin);
    animationPath.push({ ...shieldLanding });
    state.log.unshift(`Da Orkk's Shield slid from ${cellLabel(shieldSlideOrigin)} to ${cellLabel(shieldLanding)}.`);
  }
  state.objectPushAnimations.push({
    id: shieldAnimationId,
    objectId: shieldId,
    from: { ...caster.position },
    to: { ...shieldLanding },
    dx: Math.sign(collisionCell.x - previous.x),
    dy: Math.sign(collisionCell.y - previous.y),
    collided: collision,
    path: animationPath.map((cell) => ({ ...cell })),
    collisionAt: collision ? { ...collisionCell } : undefined,
    collisionTargetKind: enemy ? 'player' : obstacle ? 'object' : undefined,
    collisionTargetId: enemy?.id ?? obstacle?.id,
  });
  state.arkaneArow = null; state.phase = 'active';
  state.log.unshift(collision ? `Da Orkk's Shield Wall stopped at ${cellLabel(shieldLanding)}, adjacent to the collision at ${cellLabel(collisionCell)}${enemy && pushed ? ', after pushing the enemy away' : ''}.` : `Da Orkk's Shield Wall now stands at ${cellLabel(shieldLanding)}.`);
  return ok(state);
}

export function kykDirectionAllowed(orkk: Cell, object: Cell, to: Cell): boolean {
  const rawX = to.x - object.x; const rawY = to.y - object.y;
  if (!rawX && !rawY) return false;
  const dirX = Math.sign(rawX); const dirY = Math.sign(rawY);
  const linear = rawX === 0 || rawY === 0 || Math.abs(rawX) === Math.abs(rawY);
  if (!linear) return false;
  const relativeX = object.x - orkk.x; const relativeY = object.y - orkk.y;
  if (relativeX !== 0 && relativeY !== 0) return dirX === relativeX && dirY === relativeY;
  if (dirX !== 0 && dirY !== 0) return false;
  return !(dirX === -relativeX && dirY === -relativeY);
}

function selectKykTarget(state: GameState, playerId: PlayerId, objectId: string): CommandResult {
  const kyk = state.forceThrow;
  if (state.phase !== 'choosing-kyk-target' || !kyk || kyk.casterId !== playerId) return fail(state, 'Kyk is not waiting for a target.');
  const object = state.objects.find((entry) => entry.id === objectId);
  const enemy = state.players[objectId as PlayerId];
  if (object && isImmovableObject(object)) return fail(state, 'Immovable Objects cannot be moved.');
  const target = object ?? (enemy?.id !== playerId ? enemy : null);
  if (!target || distance(target.position, state.players[playerId].position) !== 1) return fail(state, 'Kyk requires an Object or enemy adjacent to Da Orkk.');
  if (isShadowCloakedPerkTarget(state, object ? 'object' : 'player', objectId)) return fail(state, 'Shadow Cloak makes that character ineligible as a Perk target.');
  kyk.targetKind = object ? 'object' : 'player'; kyk.targetId = objectId; state.phase = 'choosing-kyk-direction';
  state.log.unshift('Kyk: select a highlighted legal push direction.');
  return ok(state);
}

function resolveKykDirection(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const kyk = state.forceThrow;
  if (state.phase !== 'choosing-kyk-direction' || !kyk || kyk.casterId !== playerId || !kyk.targetId) return fail(state, 'Kyk is not waiting for a push direction.');
  const target = getPushEntity(state, kyk.targetKind!, kyk.targetId);
  if (!target) return fail(state, 'The selected target no longer exists.');
  if (target.kind === 'object' && state.objects.some((object) => object.id === target.id && isImmovableObject(object))) return fail(state, 'Immovable Objects cannot be moved.');
  const orkk = state.players[playerId];
  if (!kykDirectionAllowed(orkk.position, target.position, to)) return fail(state, 'That direction is not legal for this target’s position relative to Da Orkk.');
  const dx = Math.sign(to.x - target.position.x); const dy = Math.sign(to.y - target.position.y);
  if (target.kind === 'player') {
    const collisionBonus = meleeHighGroundDamageBonus(state, orkk, target.position);
    pushEntity(state, target, dx, dy, kyk.distance, kyk.level, playerId, true, 'perk', true, collisionBonus);
    state.forceThrow = null; state.phase = 'active';
    state.log.unshift(`Kyk pushed ${entityName(state, target)} up to ${kyk.distance} Squares.`);
    return ok(state);
  }
  const object = state.objects.find((entry) => entry.id === target.id)!;
  const start = { ...object.position }; const traveled: Cell[] = [];
  let current = { ...start }; let hitEnemy: CharacterBody | null = null; let hitObject: BoardObject | null = null; let collided = false;
  for (let step = 0; step < kyk.distance; step++) {
    const next = { x: current.x + dx, y: current.y + dy };
    if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state)) { collided = true; break; }
    const enemyBody = enemyBodyAt(state, playerId, next);
    const enemy = enemyBody?.kind === 'player' && state.objects.some((entry) => entry.id === state.players[enemyBody.ownerId].wrecknaInsideTombId && entry.kind === 'tomb') ? undefined : enemyBody;
    const blockingObject = state.objects.find((entry) => entry.id !== object.id && entry.id !== (enemy?.kind === 'replica' ? enemy.id : '') && entry.position.x === next.x && entry.position.y === next.y);
    const blockedByOrkk = orkk.position.x === next.x && orkk.position.y === next.y;
    if (enemy || blockingObject || blockedByOrkk) { hitEnemy = enemy ?? null; hitObject = blockingObject ?? null; collided = true; break; }
    current = next; traveled.push({ ...current });
  }
  moveBoardObject(state, object, current, traveled);
  if (hitEnemy) {
    const baseDamage = kyk.level >= 3 ? 3 : 1;
    const damage = baseDamage + meleeHighGroundDamageBonus(state, orkk, hitEnemy.position);
    damageCharacterBody(state, hitEnemy, damage, true, playerId, 'perk');
    state.log.unshift(`Kyk's Object collided with ${hitEnemy.name} and dealt ${damage} damage.`);
  }
  const flight = { id: `${state.turn}-kyk-${++instanceSequence}`, objectId: object.id, from: start, to: { ...current }, dx, dy, collided, path: traveled };
  state.objectPushAnimations.push(flight);
  if (hitObject) collideWithBreakableObject(state, hitObject, playerId, flight.id);
  if (kyk.level >= 3) {
    if (destroyObject(state, object.id, playerId, 'Kyk')) state.objectPushAnimations.at(-1)!.waitForAnimationId = flight.id;
  } else if (collided && hasCollisionDurability(object)) collideWithBreakableObject(state, object, playerId, flight.id);
  else recordObjectEffect(state, object.id, playerId, 'Kyk');
  state.forceThrow = null; state.phase = 'active';
  state.log.unshift(`Kyk pushed ${object.name} up to ${kyk.distance} Squares.`);
  return ok(state);
}
function removeManaShield(state: GameState, player: PlayerState, action: 'Shizzle' | 'Dash'): void {
  if ((player.manaShieldAbsorption ?? 0) <= 0) return;
  player.manaShieldAbsorption = 0;
  state.log.unshift(`${action} removed ${player.name}'s Mana Shield.`);
}

function resolveShizzleDestination(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const shizzle = state.shizzle;
  if (state.phase !== 'choosing-shizzle-destination' || !shizzle || shizzle.casterId !== playerId) return fail(state, 'Shizzle is not waiting for a destination.');
  if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return fail(state, 'That Square is outside the board.');
  const player = state.players[playerId];
  const dxTotal = to.x - player.position.x; const dyTotal = to.y - player.position.y;
  const steps = Math.max(Math.abs(dxTotal), Math.abs(dyTotal));
  const linear = dxTotal === 0 || dyTotal === 0 || Math.abs(dxTotal) === Math.abs(dyTotal);
  if (steps < 1 || steps > shizzle.stepsRemaining || !linear) return fail(state, `Choose a Square in a direct line up to ${shizzle.stepsRemaining} Squares away.`);
  const dx = Math.sign(dxTotal); const dy = Math.sign(dyTotal);
  const path = Array.from({ length: steps }, (_, index) => ({ x: player.position.x + dx * (index + 1), y: player.position.y + dy * (index + 1) }));
  if (path.some((cell, index) => isForbiddenHighGroundAscentForPlayer(state, player, index === 0 ? player.position : path[index - 1], cell))) return fail(state, 'Choose a route that climbs onto High Ground orthogonally from an eligible Square.');
  if (state.objects.some((object) => object.position.x === to.x && object.position.y === to.y)) return fail(state, 'Shizzle must finish on an empty Square.');
  if (Object.values(state.players).some((entry) => entry.id !== playerId && entry.hp > 0 && entry.position.x === to.x && entry.position.y === to.y)) return fail(state, 'Shizzle must finish on an empty Square.');
  const passedEnemies = shizzle.level >= 2 ? enemyBodies(state, playerId).filter((entry) => path.slice(0, -1).some((cell) => cell.x === entry.position.x && cell.y === entry.position.y)) : [];
  removeManaShield(state, player, 'Shizzle');
  recordQuestMovement(state, player.id, steps, false, to);
  const enteredFrom = path.length > 1 ? path[path.length - 2] : { ...player.position };
  player.visualMovement = { from: { ...player.position }, path: path.map((cell) => ({ ...cell })), sourceCardId: 'shizzle' };
  moveCharacterTo(state, player, to, path, true);
  applySlideSquare(state, player, enteredFrom, 'voluntary');
  markCharacterMoved(player, 'own-card');
  for (const enemy of passedEnemies) damageCharacterBody(state, enemy, 1, true, playerId, 'perk');
  state.shizzle = null; state.phase = 'active';
  gainManaFromResolvedSpell(state, player);
  state.log.unshift(`Shizzle moved ${player.name} ${steps} Squares to ${cellLabel(to)}${passedEnemies.length ? ` and dealt 1 Damage to ${passedEnemies.map((enemy) => enemy.name).join(', ')}` : ''}.`);
  return ok(state);
}

function moveShizzle(state: GameState, player: PlayerState, to: Cell): CommandResult {
  const shizzle = state.shizzle;
  if (state.phase !== 'shizzle-move' || !shizzle || shizzle.casterId !== player.id) return fail(state, 'Shizzle Consume movement is not active.');
  if (distance(player.position, to) !== 1) return fail(state, 'Shizzle Consume moves exactly one Square at a time.');
  if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return fail(state, 'That Square is outside the board.');
  if (isForbiddenHighGroundAscentForPlayer(state, player, player.position, to)) return fail(state, 'Choose a route that climbs onto High Ground orthogonally from an eligible Square.');
  const targetObject = state.objects.find((object) => object.position.x === to.x && object.position.y === to.y);
  if (targetObject && shizzle.stepsRemaining <= 1) return fail(state, 'Shizzle must finish on an empty Square.');
  const targetEnemy = enemyBodyAt(state, player.id, to);
  if (targetEnemy && shizzle.stepsRemaining <= 1) return fail(state, 'Shizzle must finish on an empty Square.');
  if (!shizzle.started) removeManaShield(state, player, 'Shizzle');
  const shizzleBodies = shizzle as typeof shizzle & { bodyUnderfoot?: CharacterBody | null };
  const passedEnemy = shizzleBodies.bodyUnderfoot ?? (shizzle.enemyUnderfoot ? characterBody(state, 'player', shizzle.enemyUnderfoot) : null);
  const enteredFrom = { ...player.position };
  recordQuestMovement(state, player.id, 1, false, to);
  player.visualMovement = { from: enteredFrom, path: [{ ...to }], sourceCardId: 'shizzle' };
  moveCharacterTo(state, player, to, [to], true);
  applySlideSquare(state, player, enteredFrom, 'voluntary');
  markCharacterMoved(player, 'own-card');
  shizzle.started = true; shizzle.stepsRemaining -= 1; shizzle.enemyUnderfoot = targetEnemy?.kind === 'player' ? targetEnemy.ownerId : null; shizzleBodies.bodyUnderfoot = targetEnemy ?? null;
  if (passedEnemy && shizzle.level >= 2) damageCharacterBody(state, passedEnemy, 1, true, player.id, 'perk');
  state.log.unshift(`${player.name} Shizzled to ${cellLabel(to)} (${shizzle.stepsRemaining} steps remain)${passedEnemy && shizzle.level >= 2 ? `, dealing 1 Damage to ${passedEnemy.name}` : ''}.`);
  if (shizzle.stepsRemaining === 0) {
    state.shizzle = null; state.phase = 'active'; gainManaFromResolvedSpell(state, player);
    state.log.unshift('Shizzle Consume movement completed.');
  }
  return ok(state);
}
function selectMagicHandTarget(state: GameState, playerId: PlayerId, targetKind: 'player' | 'object', targetId: string): CommandResult {
  const hand = state.magicHand;
  if (state.phase !== 'choosing-magic-hand-target' || !hand || hand.casterId !== playerId) return fail(state, 'Magic Hand is not waiting for a target.');
  if (targetKind === 'player' && hand.level < 3) return fail(state, 'Magic Hand can push enemies only at Level 3.');
  if (targetKind === 'player' && targetId === playerId) return fail(state, 'Magic Hand cannot target its caster.');
  if (isShadowCloakedPerkTarget(state, targetKind, targetId)) return fail(state, 'Shadow Cloak makes that character ineligible as a Perk target.');
  if (targetKind === 'object' && state.objects.some((object) => object.id === targetId && isImmovableObject(object))) return fail(state, 'Immovable Objects cannot be pushed by Magic Hand.');
  const target = getPushEntity(state, targetKind, targetId);
  if (!target) return fail(state, 'That Magic Hand target does not exist.');
  const caster = state.players[playerId];
  if (hand.level < 2 && distance(caster.position, target.position) > 5) return fail(state, 'Magic Hand Level 1 has Range 5.');
  hand.targetKind = targetKind; hand.targetId = targetId;
  state.phase = 'choosing-magic-hand-direction';
  state.log.unshift('Magic Hand: select the destination Square in a straight line within the target movement limit.');
  return ok(state);
}

export function magicHandDestinationValid(state: GameState, to: Cell): boolean {
  const hand = state.magicHand;
  if (state.phase !== 'choosing-magic-hand-direction' || !hand?.targetKind || !hand.targetId) return false;
  const target = getPushEntity(state, hand.targetKind, hand.targetId);
  if (!target || to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return false;
  if (target.kind === 'object' && state.objects.some((object) => object.id === target.id && isImmovableObject(object))) return false;
  const dx = to.x - target.position.x; const dy = to.y - target.position.y;
  const selectedDistance = Math.max(Math.abs(dx), Math.abs(dy));
  if (selectedDistance < 1 || !(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy))) return false;
  if (target.kind === 'player') return selectedDistance <= hand.distance;
  const object = state.objects.find((entry) => entry.id === target.id)!;
  const limit = object.heavy || object.kind === 'orkk-shield' ? Math.min(1, hand.distance) : hand.distance;
  return selectedDistance <= limit;
}

function resolveMagicHandDirection(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const hand = state.magicHand;
  if (state.phase !== 'choosing-magic-hand-direction' || !hand || hand.casterId !== playerId || !hand.targetKind || !hand.targetId) return fail(state, 'Magic Hand is not waiting for a direction.');
  const target = getPushEntity(state, hand.targetKind, hand.targetId);
  if (!target) return fail(state, 'The Magic Hand target no longer exists.');
  const rawDx = to.x - target.position.x; const rawDy = to.y - target.position.y;
  const selectedDistance = Math.max(Math.abs(rawDx), Math.abs(rawDy));
  if (!magicHandDestinationValid(state, to)) return fail(state, 'Choose a Square in a straight line within the target\'s movement limit. Heavy Objects move at most 1 Square.');
  const dx = Math.sign(rawDx); const dy = Math.sign(rawDy);
  const caster = state.players[playerId];
  const movement = selectedDistance;
  pushEntity(state, target, dx, dy, movement, hand.level, playerId, false, 'perk');
  if (hand.consume) {
    caster.actionsRemaining += 1;
    state.log.unshift(`Magic Hand (Consume) granted ${caster.name} 1 Action (${caster.actionsRemaining} available).`);
  }
  state.magicHand = null; state.phase = 'active';
  gainManaFromResolvedSpell(state, caster);
  state.log.unshift(`Magic Hand moved ${entityName(state, target)} toward the selected Square ${cellLabel(to)} with ${movement} MOV. Any unused travel distance transfers on collision. Characters take no collision Damage.`);
  return ok(state);
}
function selectForceThrowTarget(state: GameState, playerId: PlayerId, targetKind: 'player' | 'object', targetId: string): CommandResult {
  const force = state.forceThrow;
  if (state.phase !== 'choosing-force-throw-target' || !force || force.casterId !== playerId) return fail(state, 'Force Throw is not waiting for a target.');
  if (targetKind === 'player' && force.level < 3) return fail(state, 'Only level 3 Force Throw can target enemy Players.');
  if (targetKind === 'player' && targetId === playerId) return fail(state, 'Force Throw cannot target its caster.');
  if (isShadowCloakedPerkTarget(state, targetKind, targetId)) return fail(state, 'Shadow Cloak makes that character ineligible as a Perk target.');
  if (targetKind === 'object' && state.objects.some((object) => object.id === targetId && isImmovableObject(object))) return fail(state, 'Immovable Objects cannot be pushed.');
  const target = getPushEntity(state, targetKind, targetId);
  if (!target) return fail(state, 'That Force Throw target does not exist.');
  const caster = state.players[playerId];
  if (distance(caster.position, target.position) > force.targetRange) return fail(state, 'That target is outside Force Throw range.');
  if (targetKind === 'player' && !hasLineOfSight(state, caster.position, target.position)) return fail(state, 'A Wall Object blocks line of sight to that Player.');
  force.targetKind = targetKind; force.targetId = targetId; state.phase = 'choosing-force-throw-direction';
  state.log.unshift('Force Throw: select an adjacent square to set the push direction.');
  return ok(state);
}

function resolveForceThrowDirection(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const force = state.forceThrow;
  if (state.phase !== 'choosing-force-throw-direction' || !force || force.casterId !== playerId || !force.targetKind || !force.targetId) return fail(state, 'Force Throw is not waiting for a direction.');
  const target = getPushEntity(state, force.targetKind, force.targetId);
  if (!target) return fail(state, 'The Force Throw target no longer exists.');
  if (target.kind === 'object' && state.objects.some((object) => object.id === target.id && isImmovableObject(object))) return fail(state, 'Immovable Objects cannot be pushed.');
  const rawDx = to.x - target.position.x; const rawDy = to.y - target.position.y;
  const selectedDistance = Math.max(Math.abs(rawDx), Math.abs(rawDy));
  const linear = rawDx === 0 || rawDy === 0 || Math.abs(rawDx) === Math.abs(rawDy);
  if (selectedDistance < 1 || selectedDistance > force.distance || !linear) return fail(state, `Choose a linear direction within ${force.distance} squares.`);
  const dx = Math.sign(rawDx); const dy = Math.sign(rawDy);
  const caster = state.players[playerId];
  const awayX = target.position.x - caster.position.x; const awayY = target.position.y - caster.position.y;
  if (dx * awayX + dy * awayY < 0) return fail(state, 'Force Throw cannot pull a target toward its caster.');
  state.objectPushAnimations = [];
  // Collision Damage stays at 1 regardless of terrain. Only Level 3 can
  // continue by pushing the enemy hit by an Object.
  pushEntity(state, target, dx, dy, force.distance, force.level, playerId, true, 'perk', true, 0, force.targetKind === 'object', force.level >= 3);
  state.objects = state.objects.filter((object) => object.hp > 0);
  state.forceThrow = null; state.phase = 'active';
  state.log.unshift('Force Throw resolved.');
  return ok(state);
}

function getPushEntity(state: GameState, kind: 'player' | 'object', id: string): PushEntity | null {
  if (kind === 'player') {
    const player = state.players[id as PlayerId];
    const tomb = player?.wrecknaInsideTombId ? state.objects.find((object) => object.id === player.wrecknaInsideTombId && object.kind === 'tomb') : null;
    if (tomb) return { kind: 'object', id: tomb.id, position: tomb.position };
  }
  const entity = kind === 'player' ? state.players[id as PlayerId] : state.objects.find((object) => object.id === id);
  return entity ? { kind, id, position: entity.position } : null;
}
function entityAt(state: GameState, cell: Cell, excluding: PushEntity): PushEntity | null {
  const player = Object.values(state.players).find((candidate) => !(excluding.kind === 'player' && candidate.id === excluding.id) && candidate.position.x === cell.x && candidate.position.y === cell.y
    && !state.objects.some((object) => object.id === candidate.wrecknaInsideTombId && object.kind === 'tomb' && object.position.x === cell.x && object.position.y === cell.y));
  if (player) return { kind: 'player', id: player.id, position: player.position };
  const object = state.objects.find((candidate) => !(excluding.kind === 'object' && candidate.id === excluding.id) && candidate.position.x === cell.x && candidate.position.y === cell.y);
  return object ? { kind: 'object', id: object.id, position: object.position } : null;
}
function pushEntity(state: GameState, entity: PushEntity, dx: number, dy: number, movement: number, level: number, casterId: PlayerId, dealCollisionDamage = true, sourceKind: 'attack' | 'perk' | 'other' = 'other', dealElevationDamage = true, collisionDamageBonus = 0, destroyObjectOnPlayerCollision = false, transferRemainingMovement = true, lensDisplacesOnCollision = false, objectMomentumOnly = false): boolean {
  const pushedObject = entity.kind === 'object' ? state.objects.find((candidate) => candidate.id === entity.id) : null;
  if (pushedObject && isImmovableObject(pushedObject)) return true;
  const start = { ...entity.position };
  const travelled: Cell[] = [];
  const slideSections: SlideSection[] = [];
  const animationId = entity.kind === 'object' ? `${state.turn}-push-${entity.id}-${++instanceSequence}` : undefined;
  const finishObjectAnimation = (collided: boolean, forceDestroy = false) => {
    if (!animationId) {
      if (travelled.length > 0) state.players[entity.id as PlayerId].visualMovement = recordSlideSections(state, { from: start, path: travelled }, slideSections);
      return;
    }
    const current = getPushEntity(state, entity.kind, entity.id);
    if (current) {
      const destroyedByRepeatedEffect = recordObjectEffect(state, entity.id, casterId, 'push');
      const destroyedByCollision = forceDestroy && pushedObject != null && !hasCollisionDurability(pushedObject) && destroyObject(state, entity.id, casterId, 'Force Throw collision with a Player');
      const destroyed = destroyedByRepeatedEffect || destroyedByCollision;
      state.objectPushAnimations.push({ id: animationId, objectId: entity.id, from: start, to: { ...current.position }, dx, dy, collided, path: travelled.map((cell) => ({ ...cell })), removeOnComplete: destroyed });
      if (collided && pushedObject) collideWithBreakableObject(state, pushedObject, casterId, animationId);
    }
  };
  let remaining = pushedObject?.heavy || pushedObject?.kind === 'orkk-shield' ? Math.min(1, movement) : movement;
  let lensSliding = false;
  while (remaining > 0) {
    const current = getPushEntity(state, entity.kind, entity.id); if (!current) return false;
    const movementOrigin = { ...current.position };
    const next = { x: current.position.x + dx, y: current.position.y + dy };
    if (current.kind === 'player' && isForbiddenHighGroundAscent(state, current.position, next)) {
      state.log.unshift(`${entityName(state, current)} could not be pushed onto High Ground from that direction.`);
      finishObjectAnimation(true);
      return true;
    }
    if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state)) {
      if (dealCollisionDamage) damageCollisionEntity(state, current, level, casterId, sourceKind, collisionDamageBonus);
      state.log.unshift(`${entityName(state, current)} collided with the board edge${dealCollisionDamage && current.kind === 'player' && current.id !== casterId ? ' and took 1 Damage' : ''}.`);
      finishObjectAnimation(true);
      return true;
    }
    const occupant = entityAt(state, next, current);
    if (occupant) {
      if (dealCollisionDamage) { damageCollisionEntity(state, current, level, casterId, sourceKind, collisionDamageBonus); damageCollisionEntity(state, occupant, level, casterId, sourceKind, collisionDamageBonus); }
      state.log.unshift(`${entityName(state, current)} collided with ${entityName(state, occupant)}.`);
      const struck = occupant.kind === 'object' && state.objects.find(object => object.id === occupant.id);
      // Wait for the incoming Object unless a follow-up impact can start before it finishes.
      const waitForThrow = struck && (pushedObject?.kind === 'wooden-box' || pushedObject?.kind === 'tomb' || struck.kind === 'tomb' || struck.kind === 'spirit-guardian') &&
        (struck.hp < struck.maxHp || isImmovableObject(struck) || !transferRemainingMovement || remaining === 1);
      const objectBroke = struck && collideWithBreakableObject(state, struck, casterId, waitForThrow ? animationId : undefined);
      if (lensDisplacesOnCollision && pushedObject?.kind === 'lens') {
        const displaced = getPushEntity(state, occupant.kind, occupant.id);
        if (displaced && (occupant.kind !== 'player' || state.players[occupant.id as PlayerId].hp > 0)) {
          // The collision grants one displacement step independently of the Lens's budget.
          // A blocked target uses ordinary collision rules, without moving a chain of Objects.
          pushEntity(state, displaced, dx, dy, 1, level, casterId, dealCollisionDamage, sourceKind, dealElevationDamage, collisionDamageBonus, false, false);
        }
        const stillOccupied = state.objects.some((object) => object.id !== current.id && cellLabel(object.position) === cellLabel(next))
          || Object.values(state.players).some((player) => player.hp > 0 && cellLabel(player.position) === cellLabel(next));
        if (stillOccupied) { finishObjectAnimation(true); return true; }
        state.log.unshift(`Lens took the vacated Square ${cellLabel(next)} after its collision.`);
      } else {
        const transferred = remaining - 1;
        if (!objectBroke && transferRemainingMovement && transferred > 0 && (!objectMomentumOnly || occupant.kind === 'object')) pushEntity(state, occupant, dx, dy, transferred, level, casterId, dealCollisionDamage, sourceKind, dealElevationDamage, collisionDamageBonus, false, true, false, objectMomentumOnly);
        finishObjectAnimation(true, destroyObjectOnPlayerCollision && current.kind === 'object' && occupant.kind === 'player');
        return true;
      }
    }
    let slide: ReturnType<typeof applySlideSquare> = null;
    if (current.kind === 'player') {
      const movedPlayer = state.players[current.id as PlayerId];
      const enteredFrom = { ...current.position };
      recordQuestMovement(state, current.id as PlayerId, 1, false, next);
      moveCharacterTo(state, movedPlayer, next);
      slide = applySlideSquare(state, movedPlayer, enteredFrom, { sourceId: casterId, sourceKind }, null);
      markCharacterMoved(movedPlayer, current.id === casterId ? 'own-card' : 'enemy-ability');
    }
    else moveBoardObject(state, state.objects.find((object) => object.id === current.id)!, next);
    travelled.push({ ...next });
    if (slide) appendSlidePath(travelled, slideSections, slide);
    // The Slide already resolved the impact. Do not resume the push into it.
    if (slide?.collided) { finishObjectAnimation(false); return false; }
    const ownerId = current.kind === 'player' ? current.id as PlayerId : pushedObject?.kind === 'spectre-replica' ? pushedObject.ownerId : undefined;
    if ((ownerId && state.players[ownerId].hp <= 0) || state.phase === 'finished') { finishObjectAnimation(false); return true; }
    if (dealElevationDamage) applyElevationDropDamage(state, current, movementOrigin, next, casterId, sourceKind);
    remaining -= 1;
    if (pushedObject && (pushedObject.kind === 'lens' || objectMomentumOnly) && (isHighGroundSlideEntry(state, movementOrigin, next)
      || lensSliding && arenaForState(state).id === 'pipe' && isShallowWater(state, next))) {
      remaining += 1;
      lensSliding = true;
      state.log.unshift(`${pushedObject.name} continued its Slide from ${cellLabel(next)} without spending push distance.`);
    }
  }
  finishObjectAnimation(false);
  return false;
}
function resolveSmartPush(state: GameState, body: CharacterBody, casterId: PlayerId): void {
  const from = { ...body.position };
  const options: Array<{ to: Cell; object?: BoardObject; fall: boolean }> = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if (!dx && !dy) continue;
    const to = { x: from.x + dx, y: from.y + dy };
    if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state) || isForbiddenHighGroundAscent(state, from, to)) continue;
    if (characterBodies(state).some((other) => other.id !== body.id && other.position.x === to.x && other.position.y === to.y)) continue;
    const objects = state.objects.filter((object) => object.id !== body.id && object.position.x === to.x && object.position.y === to.y);
    if (objects.length > 1) continue;
    if (objects.some((object) => isFixedWallObject(object) || object.kind === 'spectre-replica')) continue;
    const object = objects[0];
    const fall = isHighGround(state, from) && !isHighGround(state, to) && !isHighGroundSlideEntry(state, from, to);
    if (object || fall) options.push({ to, object, fall });
  }
  // Prefer an Object that will break, then one that can take a hit, then a fall.
  const priority = (object?: BoardObject) => !object ? 0 : hasCollisionDurability(object) && object.hp === object.maxHp ? 1 : 2;
  options.sort((a, b) => priority(b.object) - priority(a.object) || a.to.x - b.to.x || a.to.y - b.to.y);
  const choice = options[0];
  if (!choice) { state.log.unshift(`Smart Push was consumed, but ${body.name} remained in place: no damaging adjacent destination was available.`); return; }
  if (choice.object && hasCollisionDurability(choice.object)) {
    if (!collideWithBreakableObject(state, choice.object, casterId)) {
      damageCharacterBody(state, body, 1, true, casterId, 'perk');
      const name = choice.object.kind === 'wooden-box' ? 'The Box' : choice.object.kind === 'tomb' ? choice.object.name : `The ${choice.object.name}`;
      state.log.unshift(`${name} stopped Smart Push. ${body.name} stayed in place.`);
      return;
    }
  } else if (choice.object && !destroyObject(state, choice.object.id, casterId, 'Smart Push')) return;
  const entity = pushEntityForBody(body);
  if (entity.kind === 'player') {
    const target = state.players[body.ownerId];
    recordQuestMovement(state, target.id, 1, false, choice.to);
    moveCharacterTo(state, target, choice.to);
    target.wrecknaInsideTombId = null;
    target.visualMovement = { from, path: [{ ...choice.to }], sourceCardId: 'spellsinger-stance' };
    applySlideSquare(state, target, from, { sourceId: casterId, sourceKind: 'perk' });
    markCharacterMoved(target, 'enemy-ability');
  } else {
    const replica = state.objects.find((object) => object.id === entity.id)!;
    moveBoardObject(state, replica, choice.to);
    state.objectPushAnimations.push({ id: `${state.turn}-smart-push-${++instanceSequence}`, objectId: replica.id, from, to: { ...choice.to }, dx: choice.to.x - from.x, dy: choice.to.y - from.y, collided: Boolean(choice.object) });
  }
  if (choice.object) damageCharacterBody(state, body, 1, true, casterId, 'perk');
  if (choice.fall) applyElevationDropDamage(state, entity, from, choice.to, casterId, 'perk');
  state.log.unshift(`Smart Push moved ${body.name} 1 Square to ${cellLabel(choice.to)}${choice.object ? `, destroying ${choice.object.name} and dealing 1 collision Damage` : ''}${choice.fall ? ', causing a fall for 1 Damage' : ''}.`);
}

function damageCollisionEntity(state: GameState, entity: PushEntity, level: number, casterId: PlayerId, sourceKind: 'attack' | 'perk' | 'other' = 'other', bonus = 0) {
  if (entity.kind === 'player' && entity.id !== casterId) {
    const target = state.players[entity.id as PlayerId];
    dealDamage(state, target, 1 + (isLowGroundOrProtected(state, target.position) ? bonus : 0), true, casterId, sourceKind);
  }
  if (entity.kind === 'object') {
    const replica = state.objects.find((object) => object.id === entity.id && object.kind === 'spectre-replica');
    if (replica?.ownerId && replica.ownerId !== casterId) dealDamage(state, state.players[replica.ownerId], 1 + (isLowGroundOrProtected(state, replica.position) ? bonus : 0), true, casterId, sourceKind);
  }
}

function resolveSpectreReplicaSquare(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const extended = state as SpectreTargetingState;
  const pending = extended.spectreReplicaPlacement;
  if (state.phase !== 'choosing-spirit-guardian-square' || !pending || pending.casterId !== playerId) return fail(state, 'Spectre is not waiting for a replica Square.');
  const caster = state.players[playerId];
  if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return fail(state, 'That Square is outside the Gaming Board.');
  const placementOrigin = pending.origin ?? caster.position;
  if (distance(placementOrigin, to) > pending.range) return fail(state, `The replica must be created within Range ${pending.range}.`);
  const placementFromBox = placementOrigin.x === caster.position.x && placementOrigin.y === caster.position.y && Boolean(caster.spectreOnBoxId);
  if (!hasReplicaPlacementLineOfSight(state, placementOrigin, to, placementFromBox)) return fail(state, 'Replica placement line of sight is blocked.');
  const supportingBox = pending.source === 'replicate'
    ? state.objects.find((object) => object.kind === 'wooden-box' && object.position.x === to.x && object.position.y === to.y)
    : undefined;
  const destinationBlocked = state.objects.some((object) => object.position.x === to.x && object.position.y === to.y
    && object.kind !== 'wooden-box'
    && !(pending.source === 'replicate' && object.kind === 'spectre-replica' && object.ownerId === playerId));
  if (Object.values(state.players).some((player) => player.hp > 0 && player.position.x === to.x && player.position.y === to.y) || destinationBlocked) return fail(state, 'The replica requires an empty Square or a Wooden Box.');
  const replica = pending.source === 'split' ? createSpectreReplica(state, playerId, to) : createOrReplaceSpectreReplica(state, playerId, to, supportingBox?.id ?? null);
  if (pending.source === 'replicate') {
    const drawn = drawCards(caster, 1);
    state.log.unshift(`Replicate created a replica and drew ${drawn} Card${drawn === 1 ? '' : 's'}.`);
  }
  if (pending.source === 'replicate' && pending.level >= 2) {
    const enemies = enemyBodies(state, playerId)
      .filter((enemy) => !state.players[enemy.ownerId].spectreShadowCloakActive && distance(replica.position, enemy.position) <= 2)
      .sort((a, b) => a.id.localeCompare(b.id));
    for (const enemy of enemies) {
      const from = { ...enemy.position };
      if (distance(replica.position, from) === 1) {
        state.log.unshift(`Replicate found ${enemy.name} already adjacent to the replica.`);
        continue;
      }
      const pushTarget = pushEntityForBody(enemy);
      const destination = shortestPullPath(state, pushTarget, replica.position)[0];
      if (!destination) {
        state.log.unshift(`Replicate could not pull ${enemy.name} toward the replica because no legal route was available.`);
        continue;
      }
      if (enemy.kind === 'player') {
        const moved = state.players[enemy.ownerId];
        recordQuestMovement(state, moved.id, 1, false, destination);
        moveCharacterTo(state, moved, destination);
        moved.visualMovement = { from, path: [{ ...destination }], kind: 'replicate-pull', source: { ...replica.position }, tetherSource: { ...replica.position }, sourceObjectId: replica.id, sourcePlayerId: playerId, delayMs: 500, durationMs: 1000 };
        markCharacterMoved(moved, 'enemy-ability');
        applySlideSquare(state, moved, from, { sourceId: playerId, sourceKind: 'perk' });
      } else moveBoardObject(state, state.objects.find((object) => object.id === enemy.id)!, destination);
      applyElevationDropDamage(state, pushTarget, from, destination, playerId, 'perk');
      state.log.unshift(`Replicate pulled ${enemy.name} 1 Square toward the replica, to ${cellLabel(destination)}.`);
    }
    const adjacentEnemies = enemyBodies(state, playerId).filter((enemy) => !state.players[enemy.ownerId].spectreShadowCloakActive && distance(replica.position, enemy.position) === 1);
    if (pending.level >= 3) {
      for (const enemy of adjacentEnemies) addForcedStatusCard(state, state.players[enemy.ownerId], 'panic', 'hand', playerId, 'perk', true);
      state.log.unshift(`Replicate added Panic to ${adjacentEnemies.length > 0 ? adjacentEnemies.map((enemy) => enemy.name).join(', ') : 'no enemies'} adjacent to the replica after the pull.`);
      for (const enemy of adjacentEnemies) damageCharacterBody(state, enemy, 1, false, playerId, 'perk');
      state.log.unshift(`Replicate level 3 dealt 1 Damage to ${adjacentEnemies.length > 0 ? adjacentEnemies.map((enemy) => enemy.name).join(', ') : 'no adjacent enemies'} after the pull.`);
    }
  }
  if (pending.source === 'split') state.pendingAttack = null;
  extended.spectreReplicaPlacement = null;
  state.phase = 'active';
  state.log.unshift(`${caster.name} created a replica at ${cellLabel(to)}.`);
  return ok(state);
}

function selectSpectrePerkOrigin(state: GameState, playerId: PlayerId, origin: 'spectre' | 'replica', replicaId?: string | null): CommandResult {
  const pending = (state as SpectreTargetingState).spectrePerkOrigin;
  if (state.phase !== 'choosing-spectre-perk-origin' || !pending || pending.casterId !== playerId) return fail(state, 'Spectre is not waiting for a Perk origin.');
  if (origin === 'spectre' && pending.perkId !== 'shadow-dagger') return fail(state, `${cardDefinition({ instanceId: `${pending.perkId}-target`, cardId: pending.perkId }).name} must target one of Spectre’s replicas.`);
  const replicas = spectreReplicas(state, playerId);
  if (origin === 'replica' && state.players[playerId].traitBlocked) return fail(state, 'Curse prevents Spectre from targeting a replica with a Perk Card.');
  const selectedReplica = origin === 'replica' ? replicas.find((replica) => replica.id === replicaId) ?? (!replicaId ? replicas[0] : undefined) : undefined;
  if (origin === 'replica' && !selectedReplica) return fail(state, 'That replica is not available to use with this Perk.');
  pending.origin = origin;
  pending.replicaId = selectedReplica?.id ?? null;
  return ok(state);
}

const compassSteps: Cell[] = [
  { x: 0, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 0 }, { x: 1, y: 1 },
  { x: 0, y: 1 }, { x: -1, y: 1 }, { x: -1, y: 0 }, { x: -1, y: -1 },
];

function closestEnemyFacingStep(state: GameState, character: PlayerState): Cell | null {
  let closest: PlayerState | null = null;
  let closestSquaredDistance = Number.POSITIVE_INFINITY;
  for (const candidate of Object.values(state.players)) {
    if (candidate.id === character.id || candidate.hp <= 0) continue;
    const dx = candidate.position.x - character.position.x;
    const dy = candidate.position.y - character.position.y;
    const squaredDistance = dx * dx + dy * dy;
    if (squaredDistance < closestSquaredDistance) {
      closest = candidate;
      closestSquaredDistance = squaredDistance;
    }
  }
  if (!closest) return null;
  const dx = closest.position.x - character.position.x;
  const dy = closest.position.y - character.position.y;
  return compassSteps.reduce((best, step) => {
    const score = (dx * step.x + dy * step.y) / Math.hypot(step.x, step.y);
    const bestScore = (dx * best.x + dy * best.y) / Math.hypot(best.x, best.y);
    return score > bestScore ? step : best;
  });
}

function hauntReplicaDestination(state: GameState, enemy: PlayerState): { position: Cell; boxId: string | null } | null {
  const facing = closestEnemyFacingStep(state, enemy);
  if (!facing) return null;
  const behind = { x: -facing.x, y: -facing.y };
  const behindIndex = compassSteps.findIndex((step) => step.x === behind.x && step.y === behind.y);
  const rankedSteps = compassSteps
    .map((step, index) => ({ step, clockwiseOffset: (index - behindIndex + compassSteps.length) % compassSteps.length }))
    .sort((a, b) => Math.min(a.clockwiseOffset, compassSteps.length - a.clockwiseOffset) - Math.min(b.clockwiseOffset, compassSteps.length - b.clockwiseOffset)
      || a.clockwiseOffset - b.clockwiseOffset)
    .map((entry) => entry.step);
  for (const step of rankedSteps) {
    const position = { x: enemy.position.x + step.x, y: enemy.position.y + step.y };
    if (position.x < 1 || position.x > boardWidth(state) || position.y < 0 || position.y >= boardHeight(state)) continue;
    if (Object.values(state.players).some((entry) => entry.hp > 0 && entry.position.x === position.x && entry.position.y === position.y)) continue;
    const objects = state.objects.filter((object) => object.position.x === position.x && object.position.y === position.y);
    if (objects.length === 0) return { position, boxId: null };
    if (objects.length === 1 && objects[0].kind === 'wooden-box') return { position, boxId: objects[0].id };
  }
  return null;
}

function resolveSpectreHaunt(state: GameState, player: PlayerState, level: number) {
  const enemies = Object.values(state.players).filter((enemy) => enemy.id !== player.id && enemy.hp > 0);
  state.objects = state.objects.filter((object) => object.kind !== 'spectre-replica' || object.ownerId !== player.id);
  const created: BoardObject[] = [];
  for (const enemy of enemies) {
    const destination = hauntReplicaDestination(state, enemy);
    if (destination) created.push(createSpectreReplica(state, player.id, destination.position, destination.boxId));
    else state.log.unshift(`Haunt could not create a replica behind ${enemy.name}.`);
    if (level >= 2) {
      const blocks = enemy.hand.filter((card) => cardDefinition(card).kind === 'defend');
      const revealed = blocks.length > 0 ? blocks[Math.floor(rulesRandom() * blocks.length)] : null;
      if (revealed) {
        revealed.revealedToPlayerIds = [...new Set([...(revealed.revealedToPlayerIds ?? []), player.id])];
        revealed.soulStrikeForcedUse = 'defend';
        state.log.unshift(`Haunt privately revealed and marked ${cardDefinition(revealed).name} in ${enemy.name}'s Hand; that Block Card must be used first.`);
      } else state.log.unshift(`Haunt found no Block Card in ${enemy.name}'s Hand.`);
    }
  }
  player.spectreAttackBonus = (player.spectreAttackBonus ?? 0) + 1;
  showStatEffect(state, player, 1, 'ATT');
  if (level >= 3) player.actionsRemaining += 1;
  state.log.unshift(`Haunt created ${created.length} replica${created.length === 1 ? '' : 's'}, granted +1 ATT until end of turn${level >= 3 ? ', and granted 1 Action' : ''}.`);
}

function resolveSpectreRelocate(state: GameState, player: PlayerState, replica: BoardObject, level: number): CommandResult {
  const origin = { ...player.position };
  const replicaOrigin = { ...replica.position };
  const originBoxId = player.spectreOnBoxId ?? null;
  const lineVictims = enemiesBetweenCells(state, player.id, origin, replicaOrigin);
  for (const enemy of lineVictims) damageCharacterBody(state, enemy, 1, false, player.id, 'perk');
  state.log.unshift(`Relocate's tether dealt 1 Damage to ${lineVictims.length > 0 ? lineVictims.map((enemy) => enemy.name).join(', ') : 'no enemies'} on tiles intersected by the line.`);
  moveCharacterTo(state, player, replicaOrigin, [replicaOrigin], true);
  player.spectreOnBoxId = replica.spectreOnBoxId ?? null;
  replica.position = origin;
  replica.spectreOnBoxId = originBoxId;
  player.spectreRelocateTetherReplicaId = replica.id;
  player.visualMovement = { from: origin, path: [{ ...player.position }], kind: 'relocate', sourceObjectId: replica.id, sourceCardId: 'relocate', durationMs: 280 };
  state.objectPushAnimations.push({
    id: `${state.turn}-spectre-relocate-${replica.id}-${state.objectPushAnimations.length}`,
    objectId: replica.id,
    from: replicaOrigin,
    to: origin,
    dx: 0,
    dy: 0,
    collided: false,
  });
  markCharacterMoved(player, 'own-card');
  if (level >= 2) {
    grantMovement(player, 1);
    showStatEffect(state, player, 1, 'MOV');
  }
  if (level >= 3) player.actionsRemaining += 1;
  const statuses = player.hand.filter(isNegativeStatusCard);
  if (level >= 2 && statuses.length > 0) {
    (state as SpectreTargetingState).spectreStatusChoice = { playerId: player.id, mode: 'relocate' };
    state.phase = 'choosing-blessed-prayer-discard';
    state.log.unshift(`Relocate swapped Spectre with the replica at ${cellLabel(player.position)}, granted +1 MOV, and requires 1 negative Status Card to be Removed.`);
  } else {
    state.phase = 'active';
    state.log.unshift(`Relocate swapped Spectre with the replica at ${cellLabel(player.position)}${level >= 2 ? ' and granted +1 MOV' : ''}${level >= 3 ? ' and 1 Action' : ''}.`);
  }
  return ok(state);
}

function confirmSpectrePerkOrigin(state: GameState, playerId: PlayerId): CommandResult {
  const extended = state as SpectreTargetingState;
  const pending = extended.spectrePerkOrigin;
  if (state.phase !== 'choosing-spectre-perk-origin' || !pending || pending.casterId !== playerId) return fail(state, 'Spectre is not waiting for a Perk origin confirmation.');
  const caster = state.players[playerId];
  const replica = pending.origin === 'replica'
    ? spectreReplicas(state, playerId).find((candidate) => candidate.id === pending.replicaId)
    : undefined;
  if (pending.origin === 'replica' && !replica) return fail(state, 'Spectre has no replica to use as this Perk’s origin.');
  const originPosition = pending.origin === 'replica' ? { ...replica!.position } : { ...caster.position };
  extended.spectrePerkOrigin = null;
  if (pending.perkId === 'devour') {
    destroySpectreReplicaById(state, playerId, replica!.id);
    state.pendingAttack = null;
    state.phase = 'active';
    state.log.unshift(`Devour destroyed the selected replica at ${cellLabel(originPosition)}.`);
    return ok(state);
  }
  if (pending.perkId === 'relocate') return resolveSpectreRelocate(state, caster, replica!, pending.level);
  if (pending.perkId === 'shadow-dagger') {
    extended.spectreShadow = { casterId: playerId, level: pending.level, origin: pending.origin, originPosition, trail: [], undo: pending.undo };
    state.phase = 'choosing-arkane-arow-target';
    state.log.unshift(`Shadow Dagger origin confirmed at ${cellLabel(originPosition)} (${pending.origin === 'replica' ? 'replica' : 'Spectre'}). Choose a horizontal, vertical, or diagonal direction.`);
    return ok(state);
  }
  return fail(state, 'That Spectre Perk does not use origin confirmation.');
}

function resolveSpectreShadowDirection(state: GameState, playerId: PlayerId, to: Cell): CommandResult {
  const extended = state as SpectreTargetingState;
  const pending = extended.spectreShadow;
  if (state.phase !== 'choosing-arkane-arow-target' || !pending || pending.casterId !== playerId) return fail(state, 'Shadow Dagger is not waiting for a direction.');
  const caster = state.players[playerId];
  const origin = pending.originPosition ?? caster.position;
  const dx = to.x - origin.x; const dy = to.y - origin.y;
  if ((dx === 0 && dy === 0) || !(dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy))) return fail(state, 'Choose a horizontal, vertical, or diagonal direction.');
  const stepX = Math.sign(dx); const stepY = Math.sign(dy);
  const trail: Cell[] = [];
  let cursor = { ...origin };
  while (true) {
    const next = { x: cursor.x + stepX, y: cursor.y + stepY };
    if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state)) break;
    trail.push(next); cursor = next;
  }
  pending.trail = trail;
  caster.spectreShadowMoveBonus = (caster.spectreShadowMoveBonus ?? 0) + 1;
  grantMovement(caster, 1);
  showStatEffect(state, caster, 1, 'MOV');
  const projectileId = `${playerId}-shadow-dagger-${++instanceSequence}`;
  const enemies = enemyBodies(state, playerId).filter((enemy) => !state.players[enemy.ownerId].spectreShadowCloakActive && trail.some((cell) => cell.x === enemy.position.x && cell.y === enemy.position.y));
  for (const enemy of enemies) {
    const owner = state.players[enemy.ownerId];
    if (pending.level >= 3 && !preventShinobiStatus(state, owner, "Shadow Dagger's DEF penalty")) {
      owner.spectreShadowDefensePenalty = (owner.spectreShadowDefensePenalty ?? 0) + 1;
      showStatEffect(state, owner, -1, 'DEF');
    }
    if (pending.level >= 2) {
      const damageEventStart = state.objectPushAnimations.length;
      damageCharacterBody(state, enemy, 1, false, playerId, 'perk');
      const collisionIndex = trail.findIndex((cell) => cell.x === enemy.position.x && cell.y === enemy.position.y);
      for (const event of state.objectPushAnimations.slice(damageEventStart)) if (event.damage) {
        event.damage.triggerAnimationId = projectileId;
        event.damage.triggerRouteProgress = (collisionIndex + 1) / Math.max(1, trail.length);
      }
    }
  }
  if (trail.length > 0) state.spellProjectiles.push({ id: projectileId, casterId: playerId, targetId: `shadow-trail-${playerId}`, from: { ...origin }, to: { ...trail[trail.length - 1] }, path: trail.map((cell) => ({ ...cell })), count: 1, damage: pending.level >= 2 ? 1 : 0, style: 'missile' });
  state.phase = 'active';
  state.log.unshift(`Shadow Dagger from ${pending.origin === 'replica' ? 'the replica' : 'Spectre'} travelled to ${trail.length > 0 ? cellLabel(trail[trail.length - 1]) : cellLabel(origin)} and hit ${enemies.length} enem${enemies.length === 1 ? 'y' : 'ies'}${pending.level >= 3 ? ', reducing their next Defend Card by 1' : ''}.`);
  return ok(state);
}

function resolveSpectreStatusChoice(state: GameState, playerId: PlayerId, cardInstanceId: string | null): CommandResult {
  const extended = state as SpectreTargetingState;
  const choice = extended.spectreStatusChoice;
  if (state.phase !== 'choosing-blessed-prayer-discard' || !choice || choice.playerId !== playerId) return fail(state, 'Spectre is not waiting for a Status choice.');
  const player = state.players[playerId];
  if (choice.mode === 'relocate') {
    if (!cardInstanceId) return fail(state, 'Relocate must Remove one available negative Status Card.');
    if (cardInstanceId) {
      const selected = player.hand.find((card) => card.instanceId === cardInstanceId && isNegativeStatusCard(card));
      if (!selected) return fail(state, 'Relocate requires a negative Status Card from Spectre’s Hand.');
      removeCard(player, selected.instanceId);
      state.log.unshift(`Relocate Removed ${cardDefinition(selected).name} from ${player.name}'s Hand.`);
    }
  } else if (choice.mode === 'anguish' && cardInstanceId && choice.attackerId) {
    const selected = player.hand.find((card) => card.instanceId === cardInstanceId && isNegativeStatusCard(card));
    if (!selected) return fail(state, 'Anguish requires a negative Status Card from Spectre’s Hand.');
    const attacker = state.players[choice.attackerId];
    const blocked = blessingShieldBlocksCombatStatus(state, attacker, selected.cardId);
    if (!blocked) {
      removeCard(player, selected.instanceId);
      selected.revealedToOpponent = true;
      takeCardIntoHand(attacker, selected);
      state.log.unshift(`Anguish transferred ${cardDefinition(selected).name} to ${attacker.name}.`);
    }
  }
  if (choice.mode === 'anguish' && choice.attackerId && state.pendingAttack && !state.pendingAttack.returnToHandAfterCombat) {
    const attacker = state.players[choice.attackerId];
    const restoredAttack = attacker.hand.find((card) => card.instanceId === state.pendingAttack!.cardInstanceId);
    if (restoredAttack) discardFromHand(attacker, restoredAttack.instanceId);
  }
  extended.spectreStatusChoice = null;
  if (choice.mode === 'anguish') state.pendingAttack = null;
  state.phase = 'active';
  return ok(state);
}

function beginPendingSplit(state: GameState) {
  const extended = state as SpectreTargetingState;
  const pending = extended.pendingSplit;
  if (!pending || state.phase !== 'active' || state.combatReveal) return;
  extended.pendingSplit = null;
  const defender = state.players[pending.defenderId];
  if (!defender) { state.pendingAttack = null; return; }
  const hasLegalSquare = Array.from({ length: 9 }, (_, index) => ({ x: pending.origin.x + index % 3 - 1, y: pending.origin.y + Math.floor(index / 3) - 1 }))
    .some((cell) => distance(cell, pending.origin) === 1 && cell.x >= 1 && cell.x <= boardWidth(state) && cell.y >= 0 && cell.y < boardHeight(state)
      && hasLineOfSight(state, pending.origin, cell)
      && !Object.values(state.players).some((player) => player.hp > 0 && player.position.x === cell.x && player.position.y === cell.y)
      && !state.objects.some((object) => object.position.x === cell.x && object.position.y === cell.y));
  if (hasLegalSquare) {
    extended.spectreReplicaPlacement = { casterId: defender.id, level: 1, range: 1, source: 'split', origin: { ...pending.origin }, undo: null };
    state.phase = 'choosing-spirit-guardian-square';
    state.log.unshift(`Split: ${defender.name} must create a replica within Range 1 of Spectre.`);
  } else {
    state.pendingAttack = null;
    state.log.unshift('Split found no legal adjacent Square and created no replica.');
  }
}

function beginPendingAnguish(state: GameState) {
  const extended = state as SpectreTargetingState;
  const pending = extended.pendingAnguish;
  if (!pending || state.phase !== 'active' || state.combatReveal) return;
  extended.pendingAnguish = null;
  const defender = state.players[pending.defenderId];
  const attacker = state.players[pending.attackerId];
  if (!defender || !attacker) { state.pendingAttack = null; return; }
  if (pending.sufferedDamage) {
    const drawn = drawCards(defender, 1);
    state.log.unshift(`Anguish drew ${drawn} Card for ${defender.name} after suffering Damage.`);
  }
  if (attacker.hp > 0 && defender.hand.some(isNegativeStatusCard)) {
    extended.spectreStatusChoice = { playerId: defender.id, mode: 'anguish', attackerId: attacker.id };
    state.phase = 'choosing-blessed-prayer-discard';
    state.log.unshift(`Anguish: ${defender.name} may transfer 1 negative Status Card to ${attacker.name}.`);
  } else state.pendingAttack = null;
}
function applyElevationDropDamage(state: GameState, entity: PushEntity, from: Cell, to: Cell, sourceId: PlayerId = state.activePlayerId, sourceKind: 'attack' | 'perk' | 'other' = 'other') {
  const elevation = (cell: Cell) => state.elevations[cellLabel(cell)] ?? 0;
  // Slide Squares bridge the elevation change, including entry by forced movement.
  if (isHighGroundSlideEntry(state, from, to)) return;
  if (elevation(from) <= elevation(to)) return;
  if (entity.kind === 'player') {
    const playerId = entity.id as PlayerId;
    const dealt = dealDamage(state, state.players[playerId], 1, false, sourceId, sourceKind);
    if (dealt === 1) enqueueCharacterCallout(state, playerId, 'Fall');
  } else {
    const replica = state.objects.find((object) => object.id === entity.id && object.kind === 'spectre-replica');
    if (replica?.ownerId) dealDamage(state, state.players[replica.ownerId], 1, false, sourceId, sourceKind);
  }
  state.log.unshift(`${entityName(state, entity)} moved from High Ground to Low Ground and received 1 damage.`);
}
function entityName(state: GameState, entity: PushEntity) { return entity.kind === 'player' ? state.players[entity.id as PlayerId].name : state.objects.find((object) => object.id === entity.id)?.name ?? 'Object'; }

function moveDanceThrough(state: GameState, player: PlayerState, to: Cell): CommandResult {
  const dance = state.danceThrough;
  if (!dance || state.phase !== 'dance-through') return fail(state, 'Dance Through is not active.');
  if (distance(player.position, to) !== 1) return fail(state, 'Dance Through moves exactly one square at a time.');
  if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return fail(state, 'That Square is outside the board.');
  if (isForbiddenHighGroundAscentForPlayer(state, player, player.position, to)) return fail(state, 'Choose a route that climbs onto High Ground orthogonally from an eligible Square.');
  const targetEnemyBody = enemyBodyAt(state, player.id, to);
  const targetEnemy = targetEnemyBody?.kind === 'player' ? state.players[targetEnemyBody.ownerId] : null;
  const targetObject = state.objects.find((object) => object.position.x === to.x && object.position.y === to.y);
  if ((targetEnemy || targetObject) && dance.stepsRemaining <= 1) return fail(state, 'Not enough Dance Through movement remains to leave the occupied Square.');
  const danceWithTransit = dance as typeof dance & { objectUnderfoot?: string | null; pinnedEnemyIds?: PlayerId[]; pinnedBodyIds?: string[] };
  const passedReplica = danceWithTransit.objectUnderfoot ? characterBody(state, 'replica', danceWithTransit.objectUnderfoot) : null;
  const passedEnemy = passedReplica ?? (dance.enemyUnderfoot ? characterBody(state, 'player', dance.enemyUnderfoot) : null);
  const enteredFrom = { ...player.position };
  recordQuestMovement(state, player.id, 1, false, to);
  player.visualMovement = { from: enteredFrom, path: [{ ...to }], sourceCardId: 'dance-through' };
  moveCharacterTo(state, player, to, [to], true);
  applySlideSquare(state, player, enteredFrom, 'voluntary');
  markCharacterMoved(player, 'own-card');
  dance.stepsRemaining -= 1;
  dance.enemyUnderfoot = targetEnemy?.id ?? null;
  danceWithTransit.objectUnderfoot = targetObject?.id ?? null;
  state.log.unshift(`${player.name} danced to ${cellLabel(to)} (${dance.stepsRemaining} steps left).`);
  if (passedEnemy) {
    const danceWithPins = danceWithTransit;
    danceWithPins.pinnedBodyIds ??= [];
    const bodyKey = `${passedEnemy.kind}:${passedEnemy.id}`;
    if (!danceWithPins.pinnedBodyIds.includes(bodyKey)) {
      danceWithPins.pinnedBodyIds.push(bodyKey);
      const enemy = state.players[passedEnemy.ownerId];
      const previous = pinnedCount(enemy);
      const pinnedStacks = applyPinned(enemy, 1, state, player.id);
      if (pinnedStacks > previous) state.log.unshift(`Dance Through passed through ${passedEnemy.name} and applied 1 Pinned stack (${pinnedStacks} total).`);
    } else state.log.unshift(`Dance Through had already applied Pinned to ${passedEnemy.name} during this movement.`);
  }
  if (dance.stepsRemaining === 0) { state.phase = 'active'; state.danceThrough = null; state.log.unshift('Dance Through movement completed.'); }
  return ok(state);
}

function endDance(state: GameState, playerId: PlayerId): CommandResult {
  if (state.phase !== 'dance-through' || !state.danceThrough || playerId !== state.activePlayerId) return fail(state, 'Dance Through is not active.');
  if (state.danceThrough.enemyUnderfoot) return fail(state, 'Obi Wan Shinobi must leave the enemy-occupied square.');
  if ((state.danceThrough as typeof state.danceThrough & { objectUnderfoot?: string | null }).objectUnderfoot) return fail(state, 'Obi Wan Shinobi must leave the Object-occupied Square.');
  state.phase = 'active'; state.danceThrough = null;
  state.log.unshift('Obi Wan Shinobi ended Dance Through movement.');
  return ok(state);
}

function moveDoubleJump(state: GameState, player: PlayerState, to: Cell): CommandResult {
  const jump = state.doubleJump;
  if (!jump || state.phase !== 'double-jump' || jump.playerId !== player.id) return fail(state, 'Double Jump is not active.');
  if (distance(player.position, to) !== 1) return fail(state, 'Double Jump moves exactly one square at a time.');
  if (to.x < 1 || to.x > boardWidth(state) || to.y < 0 || to.y >= boardHeight(state)) return fail(state, 'That Square is outside the board.');
  if (isForbiddenHighGroundAscentForPlayer(state, player, player.position, to)) return fail(state, 'Choose a route that climbs onto High Ground orthogonally from an eligible Square.');
  const targetEnemyBody = enemyBodyAt(state, player.id, to);
  const targetEnemy = targetEnemyBody?.kind === 'player' ? state.players[targetEnemyBody.ownerId] : null;
  const targetObject = state.objects.find((object) => object.position.x === to.x && object.position.y === to.y);
  if ((targetEnemy || targetObject) && jump.stepsRemaining <= 1) return fail(state, 'Shinobi must end Double Jump on an unoccupied Square.');
  const jumpWithTransit = jump as typeof jump & { objectUnderfoot?: string | null; pinnedEnemyIds?: PlayerId[]; pinnedBodyIds?: string[] };
  const passedReplica = jumpWithTransit.objectUnderfoot ? characterBody(state, 'replica', jumpWithTransit.objectUnderfoot) : null;
  const passedEnemy = passedReplica ?? (jump.enemyUnderfoot ? characterBody(state, 'player', jump.enemyUnderfoot) : null);
  const enteredFrom = { ...player.position };
  recordQuestMovement(state, player.id, 1, false, to);
  player.visualMovement = { from: enteredFrom, path: [{ ...to }], sourceCardId: 'double-jump', doubleJumpStep: jump.stepsRemaining > 1 ? 1 : 2 };
  moveCharacterTo(state, player, to, [to], true);
  applySlideSquare(state, player, enteredFrom, 'voluntary');
  if (player.hp <= 0) {
    state.doubleJump = null;
    if (state.phase === 'double-jump') state.phase = jump.resumePhase;
    return ok(state);
  }
  markCharacterMoved(player, 'own-card');
  jump.stepsRemaining -= 1;
  jump.enemyUnderfoot = targetEnemy?.id ?? null;
  jumpWithTransit.objectUnderfoot = targetObject?.id ?? null;
  state.log.unshift(`${player.name} double-jumped to ${cellLabel(to)} (${jump.stepsRemaining} steps left).`);
  if (passedEnemy) {
    const jumpWithPins = jumpWithTransit;
    jumpWithPins.pinnedBodyIds ??= [];
    const bodyKey = `${passedEnemy.kind}:${passedEnemy.id}`;
    if (!jumpWithPins.pinnedBodyIds.includes(bodyKey)) {
      jumpWithPins.pinnedBodyIds.push(bodyKey);
      const protectedEnemy = state.players[passedEnemy.ownerId].wrecknaInsideTombId && state.objects.some((object) => object.id === state.players[passedEnemy.ownerId].wrecknaInsideTombId && object.kind === 'tomb');
      const pinnedStacks = applyPinned(state.players[passedEnemy.ownerId], 1, state, player.id);
      state.log.unshift(protectedEnemy ? `Double Jump passed through ${passedEnemy.name}'s Tomb without applying Pinned.` : `Double Jump passed through ${passedEnemy.name} and applied 1 Pinned stack (${pinnedStacks} total).`);
    } else state.log.unshift(`Double Jump had already applied Pinned to ${passedEnemy.name} during this movement.`);
  }
  if (jump.stepsRemaining === 0) {
    state.phase = jump.resumePhase;
    state.doubleJump = null;
    state.log.unshift('Double Jump movement completed.');
  }
  return ok(state);
}

function finishFyrestarterDash(state: GameState, player: PlayerState): void {
  if (!player.fyrestarter) return;
  clearFyrestarterDash(player);
  state.dashCancellation = null;
  state.log.unshift(`${player.name}'s Fyrestarter Dash ended; normal movement rules resume.`);
}

function clearFyrestarterDash(player: PlayerState) {
  if (player.fyrestarter?.stage === 'active') {
    player.movementRemaining = Math.min(player.movementRemaining, player.fyrestarter.savedMovement);
    player.fyrestarterDashUsedThisTurn = true;
  }
  delete player.fyrestarter;
}

function resolveFyrestarterDash(state: GameState, playerId: PlayerId, use: boolean): CommandResult {
  const player = state.players[playerId];
  const dash = player?.fyrestarter;
  if (playerId !== state.activePlayerId || !dash || !['choosing-fyrestarter-dash', 'active'].includes(state.phase)
    || use && dash.stage !== 'offered') return fail(state, 'Fyrestarter is not offering this Dash.');
  if (!use) {
    finishFyrestarterDash(state, player); state.phase = 'active';
    return ok(state);
  }
  const burning = player.hand.some((card) => isBurningCard(card));
  if (!burning && !player.hand.some((card) => !cardDefinition(card).cannotBeDiscarded && !isBlessingCard(card) && card.cardId !== 'judgement')) return fail(state, 'There is no eligible Card to pay for Dash.');
  dash.stage = 'paying';
  state.dashCancellation = { previousMovementRemaining: player.movementRemaining, discardedCard: null };
  if (!burning) {
    state.phase = 'choosing-dash-discard';
    state.log.unshift('Fyrestarter: select a non-Blessing Card to pay for Dash, or cancel to keep only the absorption.');
    return ok(state);
  }
  dash.stage = 'active'; dash.ignorePenalties = true;
  const dashMovement = effectiveMoveRange(player);
  const savedMovement = player.movementRemaining;
  grantMovement(player, dashMovement);
  state.log.unshift(`Fyrestarter Dash MOV: ${savedMovement} unspent + ${dashMovement} for Dash = ${player.movementRemaining} before Burning bonuses.`);
  state.phase = 'active';
  return ok(resolveBurningDash(state, player));
}

function burningDamage(state: GameState, player: PlayerState, sourceId: PlayerId, environmental = false): number {
  if (player.fyrestarterBurningProtection) {
    state.log.unshift(`Fyrestarter prevented 1 Burning Damage to ${player.name}.`);
    return 0;
  }
  // Classification affects statistics only; Burning keeps its existing Damage protections.
  const damageStatKind = state.players[sourceId]?.character === 'fyrebanks' ? 'attack' : 'perk';
  return dealDamage(state, player, 1, false, environmental ? player.id : sourceId, 'perk', false, false, 1, { playerId: sourceId, kind: damageStatKind, isPerkDamage: false });
}

export function burningResistance(player: PlayerState): number {
  return player.character === 'fyrebanks' && !player.traitBlocked ? Math.max(0, Math.min(2, player.pyroCharges ?? 0)) : 0;
}

/** One shared resistance allowance for this batch, never one per Burning Card. */
function resolveBurningDamage(state: GameState, player: PlayerState, cards: CardInstance[]): number {
  const prevented = player.fyrestarterBurningProtection ? 0 : Math.min(cards.length, burningResistance(player));
  if (prevented) state.log.unshift(`${player.name}'s Pyro Charges prevented ${prevented} Burning Damage without spending Charges.`);
  let damage = 0;
  for (const burning of cards.slice(prevented)) {
    const sourceId = burning.sourcePlayerId && state.players[burning.sourcePlayerId] ? burning.sourcePlayerId : player.id;
    damage += burningDamage(state, player, sourceId, burning.environmentalBurning);
  }
  return damage;
}

function resolveFinishingDiscard(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  if (playerId !== state.activePlayerId || !['choosing-guard-discard', 'choosing-dash-discard', 'choosing-end-discard', 'choosing-hot-potato-discard'].includes(state.phase as string)) return fail(state, 'No discard is pending.');
  const player = state.players[playerId];
  const card = player.hand.find((entry) => entry.instanceId === cardInstanceId);
  if (!card) return fail(state, 'That card is not in the hand.');
  if (cardDefinition(card).cannotBeDiscarded) return fail(state, `${cardDefinition(card).name} cannot be discarded.`);
  if ((state.phase === 'choosing-guard-discard' || state.phase === 'choosing-dash-discard') && card.cardId === 'judgement') return fail(state, 'Judgement cannot be discarded to pay for Guard or Dash.');
  if (state.phase === 'choosing-dash-discard' && isBlessingCard(card)) return fail(state, 'Blessing Cards cannot be discarded to pay for Dash.');
  if (state.phase === 'choosing-end-discard' && !canDiscardAtHandLimit(cardDefinition(card))) return fail(state, 'This Status Card cannot be discarded during end-of-turn hand-limit discarding.');
  if (state.phase === 'choosing-dash-discard' && state.dashCancellation) {
    const quest = questPhases(state).currentQuest;
    state.dashCancellation.discardedCard = { ...card };
    state.dashCancellation.payment = {
      handIndex: player.hand.indexOf(card),
      pinnedStacks: player.pinnedStacks,
      appleMovementRemaining: player.appleMovementRemaining,
      knownTopCardId: player.knownTopCardId,
      gambler: quest?.id === 'the-gambler' ? { announcedRound: quest.announcedRound, progress: quest.progress[playerId] } : undefined,
    };
  }
  discardFromHand(player, cardInstanceId, 'discarded');
  state.log.unshift(`${player.name} discarded ${cardDefinition(card).name}.`);
  if ((state.phase as string) === 'choosing-hot-potato-discard') {
    const potato = questPhases(state).hotPotato;
    if (potato) potato.endDiscardCompletedTurn = `${playerId}:${state.turn}`;
    state.phase = 'active';
    return ok(endTurn(state));
  }
  if (state.phase === 'choosing-end-discard') {
    if (player.hand.length > 5) {
      state.log.unshift(`${player.name} must discard ${player.hand.length - 5} more card${player.hand.length - 5 === 1 ? '' : 's'}.`);
      return ok(state);
    }
    state.log.unshift(`${player.name} may discard more eligible cards or select End Turn.`);
    return ok(state);
  }
  if (state.phase === 'choosing-guard-discard') return ok(endTurn(state));
  if (player.fyrestarter?.stage === 'paying') {
    player.fyrestarter.stage = 'active';
    state.phase = 'active';
    grantMovement(player, effectiveMoveRange(player));
    state.log.unshift(`${player.name} paid for Fyrestarter Dash (${player.movementRemaining} MOV); spending all Dash MOV or selecting End Turn ends the turn.`);
    if (player.movementRemaining === 0) return ok(beginFyrebanksLanding(state, player));
    return ok(state);
  }
  state.phase = 'dashing';
  const dashMovement = effectiveMoveRange(player);
  grantMovement(player, dashMovement);
  state.log.unshift(`${player.name} begins Dash and adds ${dashMovement} movement (${player.movementRemaining} total).`);
  if (player.hand.some((entry) => isBurningCard(entry))) return ok(resolveBurningDash(state, player));
  if (player.movementRemaining === 0) return ok(endTurn(state));
  return ok(state);
}

function spendMovementRandomly(state: GameState, player: PlayerState, effectName: string, movementCause: 'voluntary' | 'own-card' | 'enemy-ability'): Cell[] {
  const start = { ...player.position }; const path: Cell[] = [];
  const slideSections: SlideSection[] = [];
  while (player.movementRemaining > 0 && player.hp > 0 && state.phase !== 'finished') {
    const candidates: Cell[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const candidate = { x: player.position.x + dx, y: player.position.y + dy };
      if (candidate.x < 1 || candidate.x > boardWidth(state) || candidate.y < 0 || candidate.y >= boardHeight(state)) continue;
      if (isForbiddenHighGroundAscent(state, player.position, candidate)) continue;
      if (diagonalMovementBlockedByObject(state, player.position, candidate)) continue;
      if (state.objects.some((object) => object.position.x === candidate.x && object.position.y === candidate.y)) continue;
      if (Object.values(state.players).some((entry) => entry.id !== player.id && entry.position.x === candidate.x && entry.position.y === candidate.y)) continue;
      candidates.push(candidate);
    }
    if (candidates.length === 0) {
      state.log.unshift(`${player.name}'s ${effectName} movement had no legal adjacent empty Square; the remaining movement was lost.`);
      spendAppleMovement(player, player.movementRemaining);
      player.movementRemaining = 0;
      break;
    }
    const destination = candidates[Math.floor(rulesRandom() * candidates.length)];
    const enteredFrom = { ...player.position };
    recordQuestMovement(state, player.id, 1, false, destination);
    spendAppleMovement(player, 1);
    moveCharacterTo(state, player, destination, [destination], movementCause !== 'enemy-ability'); path.push({ ...destination }); player.movementRemaining -= 1;
    if (player.character === 'fyrebanks') player.movementSpentThisTurn = (player.movementSpentThisTurn ?? 0) + 1;
    const slide = applySlideSquare(state, player, enteredFrom, undefined, null);
    if (slide) appendSlidePath(path, slideSections, slide);
  }
  if (path.length > 0) {
    player.visualMovement = recordSlideSections(state, { from: start, path }, slideSections);
    markCharacterMoved(player, movementCause);
  }
  return path;
}

function finishDefeatedBurningDash(state: GameState, player: PlayerState): GameState {
  finishFyrestarterDash(state, player);
  state.dashCancellation = null;
  delete state.fyrebanksControlledBurningDash;
  player.movementRemaining = 0;
  player.johnCumulativeMovementRemaining = 0;
  if (state.phase !== 'finished') state.phase = 'active';
  return state;
}

function resolveBurningDash(state: GameState, player: PlayerState): GameState {
  removeManaShield(state, player, 'Dash');
  const burningCards = player.hand.filter((card) => isBurningCard(card));
  player.rageGainLocked = false;
  const damage = resolveBurningDamage(state, player, burningCards);
  const burningIds = burningCards.map((card) => card.instanceId);
  const chargedBonus = player.character === 'fyrebanks' && !player.traitBlocked && (player.pyroCharges ?? 0) > 0;
  const fyrestarterControl = player.character === 'fyrebanks' && player.fyrestarter?.stage === 'active';
  const controlled = chargedBonus || fyrestarterControl;
  for (const instanceId of burningIds) removeCard(player, instanceId);
  if (burningIds.length) showBurningTransition(state, player.id, player.position, player.id, 'burning-extinguish');
  state.log.unshift(`${player.name} received ${damage} Damage from Burning before Dash movement.`);
  if (player.hp <= 0) return finishDefeatedBurningDash(state, player);
  if (state.winner) return state;
  if (controlled) {
    const movementBeforeBonus = player.movementRemaining;
    if (chargedBonus) grantMovement(player, burningIds.length);
    if (chargedBonus && state.phase === 'dashing') state.fyrebanksControlledBurningDash = true;
    state.dashCancellation = null;
    state.log.unshift(chargedBonus
      ? `Fyrebanks Removed ${burningIds.length} Burning Card${burningIds.length === 1 ? '' : 's'} used for Dash, gained +${burningIds.length} bonus MOV (${player.movementRemaining} total, including remaining MOV and normal Dash MOV), and controls the remaining Dash movement.`
      : `Fyrebanks Removed ${burningIds.length} Burning Card${burningIds.length === 1 ? '' : 's'} used for Fyrestarter Dash and controls the remaining ${player.movementRemaining} MOV regardless of Pyro Charges.`);
    if (fyrestarterControl && chargedBonus) {
      state.log.unshift(`Fyrestarter Dash MOV: ${movementBeforeBonus} before the bonus + ${burningIds.length} for Burning = ${player.movementRemaining} total.`);
    }
    if (isFyrebanksPiloting(state, player.id) && player.movementRemaining === 0) return beginFyrebanksLanding(state, player);
    return state;
  }
  const path = spendMovementRandomly(state, player, 'Burning Dash', 'voluntary');
  if (path.length > 0 && player.visualMovement) {
    player.visualMovement.fastRun = true;
    player.visualMovement.dash = true;
  }
  state.log.unshift(`${player.name} Removed ${burningIds.length} Burning Status Card${burningIds.length === 1 ? '' : 's'} by Dashing and moved randomly ${path.length} Square${path.length === 1 ? '' : 's'}.`);
  state.dashCancellation = null;
  if (player.hp <= 0) return finishDefeatedBurningDash(state, player);
  if (state.phase === 'finished') return state;
  if (player.fyrestarter?.stage === 'active') { finishFyrestarterDash(state, player); return state; }
  return endTurn(state);
}

function beginFyrebanksLanding(state: GameState, player: PlayerState, squares = 0): GameState {
  finishFyrestarterDash(state, player);
  delete state.fyrebanksControlledBurningDash;
  state.movementUndo = null;
  state.phase = 'finishing-fyrebanks-dash';
  state.fyrebanksShovedDelayMs = fyrebanksShovedDelay(squares);
  return state;
}

function cancelDash(state: GameState, playerId: PlayerId): CommandResult {
  if (playerId !== state.activePlayerId || !(['choosing-dash-discard', 'dashing'].includes(state.phase) || state.phase === 'active' && state.players[playerId].fyrestarter?.stage === 'active') || !state.dashCancellation) return fail(state, 'Dash can no longer be cancelled.');
  const player = state.players[playerId];
  const { discardedCard, payment, previousMovementRemaining, previousJohnCumulativeMovementRemaining } = state.dashCancellation;
  if (discardedCard && !player.hand.some((card) => card.instanceId === discardedCard.instanceId)) {
    // Dash costs can be discarded, put on the Deck, or Removed entirely.
    const discardIndex = player.discard.findIndex((card) => card.instanceId === discardedCard.instanceId);
    for (const pile of [player.discard, player.deck, player.removedDeck ?? []]) {
      const index = pile.findIndex((card) => card.instanceId === discardedCard.instanceId);
      if (index >= 0) pile.splice(index, 1);
    }
    player.hand.splice(payment?.handIndex ?? player.hand.length, 0, discardedCard);
    const counts = player.challengeCards?.totals[discardedCard.cardId];
    if (counts && counts.discarded > 0) counts.discarded--;
    if (payment) {
      player.pinnedStacks = payment.pinnedStacks;
      if (payment.appleMovementRemaining === undefined) delete player.appleMovementRemaining;
      else player.appleMovementRemaining = payment.appleMovementRemaining;
      player.knownTopCardId = payment.knownTopCardId;
    } else {
      if (discardedCard.cardId === 'pinned') player.pinnedStacks += 1;
      if (discardedCard.cardId === 'boomerang' || discardedCard.cardId === 'boomerang-draw') player.knownTopCardId = player.knownTopCardIds?.[0] ?? null;
    }
    const quest = questPhases(state).currentQuest;
    if (discardIndex >= 0 && quest?.id === 'the-gambler') {
      if (payment?.gambler?.announcedRound === quest.announcedRound) {
        if (payment.gambler.progress === undefined) delete quest.progress[playerId];
        else quest.progress[playerId] = payment.gambler.progress;
      } else if (!payment && (quest.progress[playerId] ?? 0) > 0) {
        quest.progress[playerId] = quest.progress[playerId]! - 1;
      }
    }
  }
  player.movementRemaining = previousMovementRemaining;
  if (player.character === 'john-christ' && previousJohnCumulativeMovementRemaining !== undefined) player.johnCumulativeMovementRemaining = previousJohnCumulativeMovementRemaining;
  state.dashCancellation = null;
  if (player.fyrestarter) delete player.fyrestarter;
  state.phase = 'active';
  state.log.unshift(`${player.name} cancelled Dash before moving.`);
  return ok(state);
}

function endTurn(state: GameState): GameState {
  state.movementUndo = null;
  (state as GuardianPerkDamageState).currentGuardianPerkActionId = null;
  const current = state.players[state.activePlayerId];
  finishFyrestarterDash(state, current);
  current.rageGainLocked = false;
  if (!current.turnEndBurningResolved) {
    current.turnEndBurningResolved = true;
    const burningCards = current.hand.filter(isBurningCard);
    const waterExtinguishesBurning = burningCards.length > 0 && isShallowWater(state, current.position);
    const burningDamageTaken = resolveBurningDamage(state, current, burningCards);
    for (const burning of burningCards) if (waterExtinguishesBurning) removeCard(current, burning.instanceId);
    if (burningCards.length > 0) state.log.unshift(`${current.name} received ${burningDamageTaken} Damage from Burning at the end of the turn${waterExtinguishesBurning ? `; Shallow Water Removed ${burningCards.length} Burning Status Card${burningCards.length === 1 ? '' : 's'}` : ''}.`);
  }
  if (current.hp <= 0 || state.winner) return state;
  const hotPotato = questPhases(state).currentQuest?.id === 'hot-potato' ? questPhases(state).hotPotato : null;
  if (hotPotato?.carrierId === current.id && hotPotato.endDiscardCompletedTurn !== `${current.id}:${state.turn}`) {
    const discardable = current.hand.filter((card) => card.cardId !== 'hot-potato' && !cardDefinition(card).cannotBeDiscarded);
    if (discardable.length > 0) {
      state.phase = 'choosing-hot-potato-discard' as GamePhase;
      state.log.unshift(`${current.name} holds the Hot Potato and must discard 1 Card before ending the turn.`);
      return state;
    }
    removeHotPotatoCard(current);
    hotPotato.carrierId = null;
    hotPotato.endDiscardCompletedTurn = `${current.id}:${state.turn}`;
    state.log.unshift(`${current.name} had no Card to discard, lost the Hot Potato, and returned it to the center of the arena.`);
  }
  if (current.brainFreezeCombatBlocked) {
    current.brainFreezeCombatBlocked = false;
    state.log.unshift(`Brain Freeze expired for ${current.name} at the end of the turn.`);
  }
  if ((current.brainFreezeMovementBonus ?? 0) > 0) {
    state.log.unshift(`Brain Freeze's stolen +${current.brainFreezeMovementBonus} MOV expired for ${current.name} at the end of the turn.`);
    current.brainFreezeMovementBonus = 0;
  }
  current.spellsingerExtraPerkUses = 0;
  current.spellsingerExtraAttacks = 0;
  current.movementAnnulledByBlessedSwiftness = false;
  if (current.spiritSiphonedMovement > 0) {
    state.log.unshift(`${current.name}'s Spirit Form movement siphon penalty expired at the end of the turn.`);
    current.spiritSiphonedMovement = 0;
  }
  if ((current.hexMovementPenalty ?? 0) > 0) {
    releaseStolenMovement(state, current);
    state.log.unshift(`${current.name}'s stolen movement penalty expired at the end of the turn.`);
    current.hexMovementPenalty = 0;
  }
  const expiredJudgements = current.hand.filter((card) => card.cardId === 'judgement');
  for (const judgement of expiredJudgements) removeCard(current, judgement.instanceId);
  if (expiredJudgements.length > 0) state.log.unshift(`Judgement was automatically Removed at the end of ${current.name}'s turn.`);
  let removedSwiftness = 0;
  while (current.hand.length >= 6) {
    const automaticBlessing = current.hand.find((card) => card.cardId === 'blessing-swiftness');
    if (!automaticBlessing) break;
    removeCard(current, automaticBlessing.instanceId);
    removedSwiftness += 1;
  }
  if (removedSwiftness > 0) state.log.unshift(`${removedSwiftness} Blessing: Swiftness Card${removedSwiftness === 1 ? '' : 's'} ${removedSwiftness === 1 ? 'was' : 'were'} automatically Removed at the beginning of ${current.name}'s end-turn process.`);
  scorePendingDiscards(state);
  const expiredPrayerCount = current.hand.filter((card) => card.cardId === 'blessing-prayer').length;
  if (expiredPrayerCount > 0) {
    current.hand = current.hand.filter((card) => card.cardId !== 'blessing-prayer');
    state.log.unshift(`${expiredPrayerCount} Blessing: Prayer Card${expiredPrayerCount === 1 ? '' : 's'} expired and ${expiredPrayerCount === 1 ? 'was' : 'were'} Removed at the end of ${current.name}'s turn.`);
  }
  if (!current.turnEndPinnedRemoved) {
    removePinnedAtTurnEnd(state, current);
    current.turnEndPinnedRemoved = true;
  }
  if (current.hand.length > 5) {
    const requiredDiscards = current.hand.length - 5;
    const eligibleDiscards = current.hand.filter((card) => canDiscardAtHandLimit(cardDefinition(card))).length;
    if (eligibleDiscards < requiredDiscards) {
      current.hp = 0;
      state.phase = 'active';
      state.log.unshift(`${current.name} could not discard enough Cards to meet the Hand limit.`);
      registerCharacterDefeat(state, current);
      return state;
    }
    state.phase = 'choosing-end-discard';
    state.log.unshift(`${current.name} must discard ${current.hand.length - 5} card${current.hand.length - 5 === 1 ? '' : 's'} before ending the turn.`);
    return state;
  }
  for (const player of Object.values(state.players)) {
    if (!player.doubleRageUntilEnemyTurnEnd) continue;
    player.doubleRageUntilEnemyTurnEnd = false;
    state.log.unshift(`Double! expired for ${player.name} at the end of ${current.name}'s turn.`);
  }
  updateLightsaberAtTurnEnd(state, current);
  exitSpiritForm(state, current, 'at the end of the turn');
  if (current.character === 'magician') {
    // Retain the turn's enhanced range for reactive Blink until Logan's next turn.
    current.blinkRangeBoosted = effectiveAttackRange(state, current) > 2;
    current.manaMode = 'generate';
  }
  advanceSpellEchoAtTurnEnd(state, current);
  if (current.character === 'orkk' && current.rageStacks > 0) {
    current.rageStacks -= 1;
    state.log.unshift(`${current.name} lost 1 Rage at the end of the turn (${current.rageStacks} remaining).`);
  }
  if (current.arcaneBoltAttackBonus > 0) state.log.unshift(`Arcane Bolt's +${current.arcaneBoltAttackBonus} ATT bonus expired for ${current.name}.`);
  current.arcaneBoltAttackBonus = 0;
  if ((current.onceUponRangeBonus ?? 0) > 0) state.log.unshift(`(Once upon a time)'s +${current.onceUponRangeBonus} Attack Range expired for ${current.name} at turn end.`);
  current.onceUponRangeBonus = 0;
  if ((current.evocationRangeBonus ?? 0) > 0) state.log.unshift(`Evocation's +${current.evocationRangeBonus} Attack Range expired for ${current.name} at turn end.`);
  current.evocationRangeBonus = 0;
  if (current.character === 'spectre') {
    current.spectreAttackBonus = 0;
    current.spectreRelocateTetherReplicaId = null;
    current.spectreAccumulateActive = 0;
    current.spectreShadowMoveBonus = 0;
    (state as SpectreTargetingState).spectreShadow = null;
    for (const player of Object.values(state.players)) {
      player.spectreShadowDefensePenalty = 0;
    }
    state.log.unshift(`${current.name}'s Shadow trail and temporary ATT effects expired at the end of the turn.`);
  }
  if ((current.decayMovementBonus ?? 0) > 0) state.log.unshift(`Curse's stolen +${current.decayMovementBonus} MOV expired for ${current.name} at turn end.`);
  current.decayMovementBonus = 0;
  if ((current.windwalkerMoveBonus ?? 0) > 0) state.log.unshift(`Windwalker Stance's +${current.windwalkerMoveBonus} MOV${current.windwalkerUnrestrictedMovement ? ' and enhanced traversal' : ''} expired for ${current.name}.`);
  current.windwalkerActive = false;
  current.windwalkerMoveBonus = 0;
  current.windwalkerUnrestrictedMovement = false;
  current.swiftformMoveBonus = 0; current.grimoireMoveBonus = 0; current.swiftformCanPassEnemies = false; current.swiftformPinsPassedEnemies = false; current.swiftformLightsaberAtTurnEnd = false; current.swiftformEnemyUnderfoot = null; current.swiftformPinnedEnemyIds = [];
  current.spiritSiphonedEnemyIds = [];
  if (current.traitBlocked) {
    current.traitBlocked = false;
    state.log.unshift(`Curse expired and restored ${current.name}'s Trait at the end of their turn.`);
  }
  current.movedThisTurn = false;
  delete current.movedWithLightsaber;
  return finalizeTurn(state);
}

function returnOnceUponCard(player: PlayerState, instanceId: string): void {
  const previousMoveRange = movementRangeForAdjustment(player);
  const index = player.hand.findIndex((card) => card.instanceId === instanceId);
  const [card] = player.hand.splice(index, 1);
  if (card.cardId === 'pinned') {
    player.pinnedStacks = Math.max(0, player.pinnedStacks - 1);
    player.pinnedGainedThisTurn = Math.max(0, player.pinnedGainedThisTurn - 1);
  }
  player.deck.push(card);
  player.knownTopCardIds = [card.cardId, ...(player.knownTopCardIds ?? [])];
  player.knownTopCardId = card.cardId;
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
}

function resolveOnceUponReturn(state: GameState, playerId: PlayerId, cardInstanceId: string): CommandResult {
  const pending = (state as GameStateWithOnceUpon).onceUponReturn;
  if (state.phase !== 'choosing-once-upon-return' || !pending || pending.playerId !== playerId) return fail(state, 'No Once upon a time Card return is pending for this Player.');
  if (!pending.drawnInstanceIds.includes(cardInstanceId) || !state.players[playerId].hand.some((card) => card.instanceId === cardInstanceId)) return fail(state, 'Choose one of the Cards drawn by Once upon a time.');
  const player = state.players[playerId];
  const cardName = cardDefinition(player.hand.find((card) => card.instanceId === cardInstanceId)!).name;
  returnOnceUponCard(player, cardInstanceId);
  (state as GameStateWithOnceUpon).onceUponReturn = null;
  state.phase = 'active';
  state.log.unshift(`${player.name} returned ${cardName} to the top of the Deck with (Once upon a time).`);
  if (pending.level >= 2) beginNarrativeEffect(state, playerId);
  return ok(state);
}

function resolveMockingjayDefenseChoice(state: GameState, playerId: PlayerId, choice: 'discard' | 'draw'): CommandResult {
  const pending = state.pendingAttack;
  const command = pending?.mockingjayDefenseCommand;
  if (state.phase !== 'choosing-mockingjay-defense' || !pending || !command || pending.defenderId !== playerId || pending.mockingjayResolved) return fail(state, 'No Mockingjay defense choice is pending for this Player.');
  const defender = state.players[playerId];
  const card = defender.hand.find((card) => card.instanceId === command.cardInstanceId);
  if (!card) return fail(state, 'The nominated Defend Card is no longer in Hand.');
  if (choice === 'discard' && cardDefinition(card).cannotBeDiscarded) return fail(state, 'This Defend Card cannot be discarded.');
  pending.mockingjayResolved = true;
  state.combatReveal = null;
  state.phase = 'defending';
  if (choice === 'discard') {
    discardFromHand(defender, card.instanceId, 'discarded');
    pending.mockingjayDefenseDiscarded = true;
    state.log.unshift(`${defender.name} discarded the nominated ${cardDefinition(card).name} for Mockingjay and takes the hit; the Attacker cannot apply Combat Cards.`);
    return resolveDefense(state, { type: 'pass-defense', playerId });
  }
  pending.mockingjayDrawAfterCombat = true;
  state.log.unshift(`${defender.name} kept ${cardDefinition(card).name}; Kazka will draw 1 Card after combat.`);
  return resolveDefense(state, command);
}

export function narrativeCardsInHand(state: GameState, playerId: PlayerId): CardInstance[] {
  return state.players[playerId].hand.filter((card) => cardDefinition(card).narrative && !cardDefinition(card).cannotBeDiscarded);
}

function beginMockingjayNarrativeSpend(state: GameState, playerId: PlayerId): boolean {
  const player = state.players[playerId];
  if (state.phase === 'finished' || player.hp <= 0 || player.character !== 'kazka' || narrativeCardsInHand(state, playerId).length === 0) return false;
  (state as GameStateWithMockingjay).mockingjayNarrativeSpend = { playerId, resumePhase: state.phase };
  state.phase = 'choosing-mockingjay-narrative';
  state.log.unshift(`${player.name} may discard a Narrative Card from Hand to trigger Mockingjay's Narrative effect.`);
  return true;
}

function resolveMockingjayNarrativeChoice(state: GameState, playerId: PlayerId, cardInstanceId: string | null): CommandResult {
  const pending = (state as GameStateWithMockingjay).mockingjayNarrativeSpend;
  if (state.phase !== 'choosing-mockingjay-narrative' || !pending || pending.playerId !== playerId) return fail(state, 'No Mockingjay Narrative cost is pending for this Player.');
  if (cardInstanceId !== null && !narrativeCardsInHand(state, playerId).some((card) => card.instanceId === cardInstanceId)) return fail(state, 'Choose a Narrative Card from Hand or decline.');
  (state as GameStateWithMockingjay).mockingjayNarrativeSpend = null;
  state.phase = pending.resumePhase;
  if (cardInstanceId !== null) {
    const card = state.players[playerId].hand.find((card) => card.instanceId === cardInstanceId)!;
    discardFromHand(state.players[playerId], cardInstanceId, 'discarded');
    state.log.unshift(`${state.players[playerId].name} spent ${cardDefinition(card).name} for Mockingjay's Narrative effect.`);
    beginNarrativeEffect(state, playerId);
  } else state.log.unshift(`${state.players[playerId].name} declined Mockingjay's Narrative effect.`);
  return ok(state);
}

/** Called at the timing specified by a played or spent Narrative Card. */
export function beginNarrativeEffect(state: GameState, kazkaId: PlayerId): boolean {
  const kazka = state.players[kazkaId];
  const narrative = state as GameStateWithNarrative;
  if (!kazka || kazka.character !== 'kazka' || kazka.hp <= 0 || state.phase === 'finished' || narrative.narrativeChoice) return false;
  narrative.narrativeChoice = { id: `${state.turn}-narrative-${++instanceSequence}`, kazkaId, resumePhase: state.phase };
  state.phase = 'choosing-narrative';
  state.log.unshift(`${kazka.name} may choose a Narrative effect or refuse it.`);
  return true;
}

function beginQueuedNarration(state: GameState, playerIds: PlayerId[]): void {
  const eligible = playerIds.filter((id) => state.players[id]?.character === 'kazka' && state.players[id].hp > 0);
  const [first, ...remaining] = eligible;
  if (first && beginNarrativeEffect(state, first)) (state as GameStateWithNarrative).narrativeChoice!.queuedKazkaIds = remaining;
}

export function narrativeEligibleEnemies(state: GameState, kazkaId: PlayerId): PlayerId[] {
  const kazka = state.players[kazkaId];
  if (!kazka || kazka.character !== 'kazka' || kazka.hp <= 0) return [];
  return (Object.keys(state.players) as PlayerId[]).filter((id) => {
    const enemy = state.players[id];
    return id !== kazkaId && enemy.hp > 0 && !enemy.spectreShadowCloakActive
      && distance(kazka.position, enemy.position) <= effectiveAttackRange(state, kazka)
      && hasLineOfSight(state, kazka.position, enemy.position);
  });
}

export function narrativeStartSquareAvailable(state: GameState, playerId: PlayerId): boolean {
  const player = state.players[playerId];
  const square = player?.turnStartRecord?.position;
  if (!square || (player.position.x === square.x && player.position.y === square.y)) return false;
  return !Object.values(state.players).some((other) => other.id !== playerId && other.hp > 0 && other.position.x === square.x && other.position.y === square.y)
    && !state.objects.some((object) => object.position.x === square.x && object.position.y === square.y);
}

export function narrativeHpChanged(state: GameState, playerId: PlayerId): boolean {
  const player = state.players[playerId];
  return Boolean(player?.turnStartRecord && player.hp !== player.turnStartRecord.hp);
}

export function narrativeTargets(state: GameState, kazkaId: PlayerId, effect: NarrativeEffect): PlayerId[] {
  const enemies = narrativeEligibleEnemies(state, kazkaId);
  if (effect === 'enemy-position') return enemies.filter((id) => narrativeStartSquareAvailable(state, id));
  if (effect === 'enemy-hp') return enemies.filter((id) => narrativeHpChanged(state, id));
  if (effect === 'copy-status') return enemies.filter((id) => (state.players[id].removedDeck?.length ?? 0) > 0);
  return [];
}

function returnNarrativeCharacter(state: GameState, player: PlayerState, cause: 'own-card' | 'enemy-ability'): void {
  const destination = player.turnStartRecord!.position;
  const from = { ...player.position };
  if (from.x === destination.x && from.y === destination.y) return;
  recordQuestMovement(state, player.id, 1, true, destination);
  moveCharacterTo(state, player, destination, [destination], cause === 'own-card');
  player.visualMovement = { from, path: [{ ...destination }] };
  player.wrecknaInsideTombId = null;
  player.spectreOnBoxId = null;
  markCharacterMoved(player, cause);
}

function resolveNarrativeChoice(state: GameState, playerId: PlayerId, effect: NarrativeEffect, targetId?: PlayerId): CommandResult {
  const narrative = state as GameStateWithNarrative;
  const pending = narrative.narrativeChoice;
  if ((state.phase !== 'choosing-narrative' && state.phase !== 'choosing-narrative-target') || !pending || pending.kazkaId !== playerId) return fail(state, 'No Narrative effect is pending for this Player.');
  const kazka = state.players[playerId];
  const enemyEffect = effect === 'enemy-position' || effect === 'enemy-hp' || effect === 'copy-status';
  if (state.phase === 'choosing-narrative-target' && effect !== 'refuse' && effect !== pending.selectedEffect) return fail(state, 'Choose a target for the selected Narrative effect or cancel it.');
  if (enemyEffect && state.phase === 'choosing-narrative' && !targetId) {
    const eligible = narrativeTargets(state, playerId, effect);
    if (!eligible.length) return fail(state, 'No visible enemy in range has an available effect.');
    const livingEnemies = Object.values(state.players).filter((player) => player.id !== playerId && player.hp > 0);
    if (livingEnemies.length === 1) targetId = eligible[0];
    else {
      pending.selectedEffect = effect;
      state.phase = 'choosing-narrative-target';
      return ok(state);
    }
  }
  const target = enemyEffect && targetId && narrativeTargets(state, playerId, effect).includes(targetId) ? state.players[targetId] : null;
  if (enemyEffect && !target) return fail(state, 'Choose a visible enemy in range with an available effect.');
  if (effect === 'self-position' && !narrativeStartSquareAvailable(state, playerId)) return fail(state, 'Kazka is already on her starting Square or it is occupied.');
  if (effect === 'self-hp' && !narrativeHpChanged(state, playerId)) return fail(state, 'Kazka already has her turn-start HP.');

  if (effect === 'enemy-position' || effect === 'self-position') {
    const character = target ?? kazka;
    returnNarrativeCharacter(state, character, character.id === playerId ? 'own-card' : 'enemy-ability');
    state.log.unshift(`Narrative returned ${character.name} to their turn-start Square ${cellLabel(character.position)}.`);
  } else if (effect === 'enemy-hp' || effect === 'self-hp') {
    const character = target ?? kazka;
    character.hp = character.turnStartRecord!.hp;
    state.log.unshift(`Narrative reverted ${character.name} to ${character.hp} turn-start HP.`);
  } else if (effect === 'copy-status') {
    const top = target!.removedDeck!.at(-1)!;
    const added = addForcedStatusCard(state, target!, top.cardId, 'hand', playerId, 'perk', true);
    state.log.unshift(`Narrative ${added ? 'copied' : 'could not copy'} ${cardDefinition(top).name} from the top of ${target!.name}'s Removed Deck into their Hand.`);
  } else state.log.unshift(`${kazka.name} refused the Narrative effect.`);

  narrative.narrativeChoice = null;
  if ((state.phase as GamePhase) !== 'finished') state.phase = pending.resumePhase;
  beginQueuedNarration(state, pending.queuedKazkaIds ?? []);
  return ok(state);
}

function queueWeaverChoice(state: GameState): boolean {
  const kazka = Object.values(state.players).find((player) => player.character === 'kazka' && player.hp > 0 && !player.traitBlocked);
  if (!kazka || state.weaverChoiceLastRound === state.turn) return false;
  const enemies = Object.values(state.players).filter((player) => player.id !== kazka.id && player.hp > 0);
  const target = [state.players[state.activePlayerId], ...enemies.filter((player) => player.id !== state.activePlayerId)]
    .find((player) => player && player.id !== kazka.id && player.hp > 0 && (player.removedDeck?.length ?? 0) - (player.weaverRemovedAtLastChoice ?? 0) >= 3);
  if (!target) return false;
  target.weaverRemovedAtLastChoice = target.removedDeck?.length ?? 0;
  state.weaverChoiceLastRound = state.turn;
  state.weaverChoice = { targetId: target.id, kazkaId: kazka.id };
  state.phase = 'choosing-weaver-story';
  state.log.unshift(`Weaver of Stories: ${target.name} must choose how to pay for ${target.removedDeck?.length ?? 0} Removed negative Status Cards.`);
  return true;
}

function resolveWeaverChoice(state: GameState, playerId: PlayerId, choice: 'draw' | 'discard', cardInstanceId?: string): CommandResult {
  const pending = state.weaverChoice;
  if (state.phase !== 'choosing-weaver-story' || !pending || pending.targetId !== playerId) return fail(state, 'No Weaver of Stories choice is pending for this Player.');
  const target = state.players[playerId];
  const kazka = state.players[pending.kazkaId];
  if (choice === 'draw') {
    if (target.hp < 1) return fail(state, 'This Player has no HP to spend.');
    target.hp -= 1;
    const drawn = drawCards(target, 1);
    const healed = healPlayer(state, kazka, 1);
    state.log.unshift(`${target.name} spent 1 HP and drew ${drawn} Card for Weaver of Stories; ${kazka.name} restored ${healed} HP.`);
  } else {
    const card = target.hand.find((entry) => entry.cardId === 'overpower') ?? target.hand.find((entry) => entry.instanceId === cardInstanceId);
    if (!card || cardDefinition(card).cannotBeDiscarded) return fail(state, 'Choose a Card from Hand that can be discarded.');
    const name = cardDefinition(card).name;
    discardFromHand(target, card.instanceId);
    const drawn = drawCards(kazka, 1);
    state.log.unshift(`${target.name} discarded ${name} for Weaver of Stories; ${kazka.name} drew ${drawn} Card.`);
  }
  state.weaverChoice = undefined;
  state.phase = 'active';
  if (target.hp <= 0) registerCharacterDefeat(state, target, kazka.id);
  return ok((state.phase as GamePhase) === 'finished' ? state : finalizeTurn(state));
}

function finalizeTurn(state: GameState): GameState {
  const endingPlayer = state.players[state.activePlayerId];
  const startingSquare = endingPlayer.turnStartRecord?.position;
  if (startingSquare && startingSquare.x === endingPlayer.position.x && startingSquare.y === endingPlayer.position.y) endingPlayer.weaverHologramExpired = true;
  if (queueWeaverChoice(state)) return state;
  const flameVisit = state.flameVisits?.[endingPlayer.id];
  if (isBurningSquare(state, endingPlayer.position) && !(flameVisit?.square === cellLabel(endingPlayer.position) && flameVisit.paid)) {
    receiveFlamesBurning(state, endingPlayer, 1, [state.flameSquareCreators?.[cellLabel(endingPlayer.position)] ?? endingPlayer.id]);
    (state.flameVisits ??= {})[endingPlayer.id] = { square: cellLabel(endingPlayer.position), paid: true };
  }
  delete endingPlayer.fyrestarterBurningProtection;
  const pendingBurning = state.pendingDashBurning?.[endingPlayer.id] ?? 0;
  if (pendingBurning) {
    receiveFlamesBurning(state, endingPlayer, pendingBurning, state.pendingDashBurningSources?.[endingPlayer.id]);
    delete state.pendingDashBurning![endingPlayer.id];
    if (state.pendingDashBurningSources) delete state.pendingDashBurningSources[endingPlayer.id];
  }
  for (const player of Object.values(state.players)) {
    const appleMovement = player.appleMovementRemaining ?? 0;
    if (appleMovement > 0) {
      player.movementRemaining = Math.max(0, player.movementRemaining - appleMovement);
      if (player.character === 'john-christ') player.johnCumulativeMovementRemaining = Math.max(0, player.johnCumulativeMovementRemaining - appleMovement);
    }
    delete player.appleMovementRemaining;
    delete player.shinobiTurnProtection;
    player.panicAnimationSourceIds = (player.panicAnimationSourceIds ?? []).filter((sourceId) => sourceId !== state.activePlayerId);
  }
  const endingQuest = questPhases(state);
  endingQuest.objectEffectsThisTurn = {};
  if (endingQuest.currentQuest?.id === 'provocateur' && endingQuest.turnStartedOnHighGround[state.activePlayerId] && isHighGround(state, state.players[state.activePlayerId].position)) {
    endingQuest.currentQuest.progress[state.activePlayerId] = (endingQuest.currentQuest.progress[state.activePlayerId] ?? 0) + 1;
    state.log.unshift(`${state.players[state.activePlayerId].name} started and ended the turn on High Ground, gaining 1 Provocateur progress.`);
  }
  if (endingQuest.currentQuest?.id === 'the-spy') {
    const currentPlayer = state.players[state.activePlayerId];
    const position = cellLabel(currentPlayer.position);
    const endedOnEnemyBase = (Object.keys(state.players) as PlayerId[]).some((playerId) => playerId !== currentPlayer.id && ownedBaseSquares(state, playerId).has(position));
    if (endedOnEnemyBase) {
      endingQuest.currentQuest.progress[currentPlayer.id] = (endingQuest.currentQuest.progress[currentPlayer.id] ?? 0) + 1;
      state.log.unshift(`${currentPlayer.name} ended the turn on an enemy Base Square, gaining 1 The Spy progress.`);
    }
  }
  const allPlayerIds = Object.keys(state.players) as PlayerId[];
  const turnOrder = allPlayerIds.filter((id) => state.players[id].hp > 0);
  const currentIndex = allPlayerIds.indexOf(state.activePlayerId);
  const nextId = Array.from({ length: allPlayerIds.length }, (_, offset) => allPlayerIds[(currentIndex + offset + 1) % allPlayerIds.length])
    .find((id) => state.players[id].hp > 0) ?? turnOrder[0];
  let roundFirstPlayerId = (state as GameStateWithRound).roundFirstPlayerId ?? turnOrder[0];
  if (!turnOrder.includes(roundFirstPlayerId)) {
    const allIds = Object.keys(state.players) as PlayerId[];
    const previousIndex = allIds.indexOf(roundFirstPlayerId);
    roundFirstPlayerId = Array.from({ length: allIds.length }, (_, offset) => allIds[(previousIndex + offset + 1) % allIds.length]).find((id) => state.players[id].hp > 0) ?? turnOrder[0];
    (state as GameStateWithRound).roundFirstPlayerId = roundFirstPlayerId;
    state.log.unshift(`${state.players[roundFirstPlayerId].name} became the first Player for Round counting.`);
  }
  const beginsNewRound = nextId === roundFirstPlayerId;
  if (beginsNewRound) {
    state.turn += 1;
  }
  const nextRespawn = endingQuest.objectRespawns?.[0];
  if (beginsNewRound && nextRespawn?.dueRound !== null && nextRespawn?.dueRound !== undefined && nextRespawn.dueRound <= state.turn) {
    if (spawnReplacementBox(state)) {
      endingQuest.objectRespawns!.shift();
      const nextDelay = activateNextObjectRespawn(state);
      if (nextDelay !== null) state.log.unshift(`The next destroyed starting Object will respawn in ${nextDelay} Rounds.`);
    } else {
      nextRespawn.dueRound = state.turn + 1;
      state.log.unshift('The next Object respawn was delayed by 1 Round because no eligible Square was empty.');
    }
  }
  for (const player of Object.values(state.players)) {
    if (!player.chargeDebuff) continue;
    state.log.unshift(`${defenderImmobilizedReason(player)} expired for ${player.name} at the end of the turn.`);
    player.chargeDebuff = null;
  }
  state.charge = null;
  state.activePlayerId = nextId; state.phase = 'active'; state.pendingAttack = null; state.dashCancellation = null; state.danceThrough = null; state.doubleJump = null; state.forceThrow = null; state.forcePull = null; state.arkaneArow = null; state.armDaWiz = null; state.preparation = null; state.arcaneMissle = null; state.chainLightning = null; state.magicHand = null; state.shizzle = null; state.mindTricks = null; state.forceDisarm = null; state.flurry = null; state.pendingManaChoice = null;
  (state as GameStateWithManaChoiceQueue).queuedManaChoice = false;
  if (arenaForState(state).id === 'pipe') {
    state.pipeTurnIndex = (state.pipeTurnIndex ?? 0) + 1;
    for (const zone of [1, 2] as const) {
      if ((state.pipeFloodUntil?.[zone] ?? 0) <= state.pipeTurnIndex && state.pipeFloodUntil?.[zone]) {
        delete state.pipeFloodUntil[zone];
        state.log.unshift(`The Pipe's Zone ${zone} drained after four turns.`);
      }
    }
  }
  const next = state.players[nextId];
  delete next.blinkRangeBoosted;
  delete next.frostmourneSacrificedThisTurn;
  for (const player of Object.values(state.players)) player.pyroChargesGainedThisTurn = 0;
  const guardian = ownedGuardian(state, nextId);
  if (guardian && isBurningSquare(state, guardian.position)) {
    const flameCreatorId = state.flameSquareCreators?.[cellLabel(guardian.position)] ?? nextId;
    destroyObject(state, guardian.id, flameCreatorId, 'Patch of Flames at the start of the turn');
  }
  expireFlameSquares(state, next);
  if (next.flameWard) {
    const reward = next.flameWard.level >= 3 && !next.flameWard.triggered;
    delete next.flameWard;
    state.log.unshift(`${next.name}'s Flame Ward expired${reward ? ' without being triggered' : ''}.`);
    if (reward) gainPyroCharge(state, next, 'Untriggered Flame Ward');
    if ((state.phase as GamePhase) === 'finished') return state;
  }
  updateLightsaberAtTurnStart(state, next);
  recordTurnStart(next, state.turn);
  if (next.necronomiconTombDefenseActive) {
    next.necronomiconTombDefenseActive = false;
    state.log.unshift(`Necronomicon's permission to use any Defend Card inside a Tomb expired for ${next.name} at the start of their turn.`);
  }
  if (next.character === 'wreckna' && (next.dakkothRangeBonus ?? 0) > 0) {
    state.log.unshift(`Dakkoth's +${next.dakkothRangeBonus} Attack Range expired for ${next.name} at the start of their turn.`);
    next.dakkothRangeBonus = 0;
  }
  if (next.character === 'spectre' && next.spectreShadowCloakActive) {
    next.spectreShadowCloakActive = false;
    state.log.unshift(`${next.name}'s Shadow Cloak expired at the beginning of their turn.`);
  }
  // The last qualifying turn-start check belongs to the Quest that just ended.
  // Resolve the Quest only after this check, before the next Round can score progress.
  resolveCaptureTheFlagAtTurnStart(state);
  if ((state.phase as GamePhase) === 'finished') return state;
  if (endingQuest.currentQuest?.id === 'provocateur') endingQuest.turnStartedOnHighGround[nextId] = isHighGround(state, next.position);
  for (const player of Object.values(state.players)) player.damagedDuringEnemyTurn = false;
  delete next.fyrestarterDashUsedThisTurn;
  next.actionsRemaining = 2; next.perkUsed = false; next.spellsingerExtraPerkUses = 0; next.spellsingerExtraAttacks = 0; next.freeMoveUsed = false; next.movementRemaining = 0; next.movementSpentThisTurn = 0; next.johnCumulativeMovementRemaining = 0; next.spiritMovementDepleted = false; next.spiritMovementSpentThisTurn = false; next.pinnedGainedThisTurn = 0; next.turnEndPinnedRemoved = false; delete next.turnEndBurningResolved;
  if (next.character === 'spectre') {
    next.spectreAccumulateActive = next.spectreAccumulateStored ?? 0;
    next.spectreAccumulateStored = 0;
    if (next.spectreAccumulateActive > 0) {
      showStatEffect(state, next, next.spectreAccumulateActive, 'ATT');
      state.log.unshift(`Accumulate granted ${next.name} +${next.spectreAccumulateActive} ATT for this turn.`);
    }
  }
  if (next.character === 'john-christ') {
    next.stoicShellHealedTurn = null;
    next.stoicShellHealEventId = null;
    next.stoicShellHealAmount = 0;
    const beganWithStoicShell = next.stoicShell;
    next.stoicShellStacks = 0; // Retained for saved-state compatibility; healing no longer stacks.
    if (beganWithStoicShell && next.hp < next.maxHp && !next.traitBlocked) {
      const healed = healPlayer(state, next, 1);
      if (healed > 0) {
        next.stoicShellHealedTurn = state.turn;
        next.stoicShellHealEventId = `stoic-shell-heal-${next.id}-${++instanceSequence}`;
        next.stoicShellHealAmount = healed;
      }
      state.log.unshift(`${next.name}'s Stoic Shell restored ${healed} HP. Stoic Shell remains until HP Damage removes it.`);
    } else if (beganWithStoicShell && !next.traitBlocked) {
      state.log.unshift(`${next.name} began the turn at maximum HP, so Stoic Shell remained active without healing.`);
    }
    if (next.queuedBlessingCardIds.length > 0) {
      const queued = next.queuedBlessingCardIds.splice(0);
      for (const cardId of queued) addBlessingCardToJohn(state, next, cardId, 'block');
    }
  }
  if (next.character === 'wreckna') {
    const tomb = next.wrecknaInsideTombId ? state.objects.find((object) => object.id === next.wrecknaInsideTombId && object.kind === 'tomb' && object.position.x === next.position.x && object.position.y === next.position.y) : null;
    if (tomb && !next.traitBlocked) {
      const healed = healPlayer(state, next, 1);
      state.log.unshift(`${next.name} began the turn Entombed and restored ${healed} Hit Point${healed === 1 ? '' : 's'}.`);
    } else next.wrecknaInsideTombId = null;
  }
  const expiringFaith = next.hand.filter((card) => card.cardId === 'blessing-faith');
  for (const faith of expiringFaith) removeCard(next, faith.instanceId);
  if (expiringFaith.length > 0) state.log.unshift(`${next.name} Removed ${expiringFaith.length} unused Blessing: Faith Card${expiringFaith.length === 1 ? '' : 's'} at the beginning of the turn.`);
  if (canDrawSquareBonus(state, next)) {
    const drawn = drawCards(next, 1);
    state.log.unshift(`${next.name} started the turn on ${cellLabel(next.position)} and drew ${drawn} additional Card${drawn === 1 ? '' : 's'}.`);
  }
  if (next.character === 'orkk' && !next.traitBlocked && !next.shieldEquipped && next.rageStacks === 0) {
    next.rageStacks = 1;
    state.log.unshift(`${next.name} began the turn without his Shield and gained 1 Rage.`);
  }
  if (next.character === 'magician') {
    next.manaMode = 'generate';
    if (next.manaPoints === 3 && !next.traitBlocked) {
      state.pendingManaChoice = next.id;
      (state as GameStateWithManaChoiceQueue).queuedManaChoice = true;
      state.log.unshift(`${next.name} has 3 Mana. Choose Consume for advanced spell effects this turn, or Generate to retain Mana and continue charging after spells resolve.`);
    }
  }
  const completedPhase = beginsNewRound ? completedPhaseAtRoundStart(state.turn) : null;
  const currentQuest = questPhases(state).currentQuest;
  if (completedPhase !== null) {
    // Phase boundaries are the authoritative Action Quest restart schedule.
    // Keeping this tied to PHASE_LENGTH_ROUNDS makes future Phase-length
    // changes automatically move both Quest resolution and announcement.
    resolveCurrentActionQuest(state);
    if ((state.phase as GamePhase) === 'finished') return state;
    if (!announceActionQuest(state, state.turn)) return state;
    // Match 3 resets the Round/Quest clock, while its caught-up Card progression continues.
    const inheritedPhase = state.series?.match === 3
      ? Math.max(state.series.winningSnapshots.P1?.phase ?? 0, state.series.winningSnapshots.P2?.phase ?? 0)
      : 0;
    const rewardPhase = completedPhase + inheritedPhase;
    if (rewardPhase <= 3) {
      startPhaseReward(state, rewardPhase as 1 | 2 | 3);
      return state;
    }
  } else if (beginsNewRound && currentQuest && state.turn > currentQuest.endsAfterRound) {
    resolveCurrentActionQuest(state);
    if ((state.phase as GamePhase) === 'finished') return state;
  }
  state.log.unshift(beginsNewRound ? `Round ${state.turn}: ${next.name} begins the new Round.` : `${next.name} begins their move in Round ${state.turn}.`);
  return state;
}

function resolveManaChoice(state: GameState, playerId: PlayerId, consume: boolean): CommandResult {
  const player = state.players[playerId];
  const choiceStillAvailable = player.actionsRemaining === 2 && !player.freeMoveUsed;
  if (!['choosing-mana-mode', 'active'].includes(state.phase) || state.pendingManaChoice !== playerId || state.activePlayerId !== playerId || player.character !== 'magician' || !choiceStillAvailable) return fail(state, 'Classic Wizardry must be chosen before using an Action or Free Movement + Draw.');
  if (consume) {
    if (player.traitBlocked) return fail(state, 'Curse blocks Classic Wizardry, so stored Mana cannot trigger Consume.');
    if (player.manaPoints < 3) return fail(state, 'Consume requires 3 Mana Points.');
    player.manaPoints = 0;
    player.manaMode = 'consume';
    player.manaConsumeEventId = `mana-consume-${state.turn}-${player.id}-${++instanceSequence}`;
    state.log.unshift(`${player.name} consumed 3 Mana: +1 Attack Range this turn. Attack and Perk spells gain their advanced effects, but normal spell resolution cannot generate Mana.`);
  } else {
    player.manaMode = 'generate';
    state.log.unshift(`${player.name} retained 3 Mana and chose Generate for this turn.`);
  }
  state.pendingManaChoice = null;
  (state as GameStateWithManaChoiceQueue).queuedManaChoice = false;
  state.phase = 'active';
  return ok(state);
}

function minimizeManaChoice(state: GameState, playerId: PlayerId): CommandResult {
  if (state.phase !== 'choosing-mana-mode' || state.pendingManaChoice !== playerId || state.activePlayerId !== playerId) return fail(state, 'Classic Wizardry is not waiting for this Player.');
  state.phase = 'active';
  (state as GameStateWithManaChoiceQueue).queuedManaChoice = false;
  state.log.unshift(`${state.players[playerId].name} minimized the Consume decision to review the Hand and battlefield.`);
  return ok(state);
}

export function grantMana(player: PlayerState, amount = 1): number {
  if (player.character === 'magician' && player.traitBlocked) return 0;
  const gained = Math.max(0, Math.min(amount, 3 - player.manaPoints));
  player.manaPoints += gained;
  return gained;
}

function gainManaFromResolvedSpell(state: GameState, player: PlayerState) {
  if (player.character !== 'magician' || player.manaMode !== 'generate') return;
  const gained = grantMana(player, 1);
  state.log.unshift(gained > 0 ? `${player.name} generated 1 Mana after resolving a spell (${player.manaPoints}/3).` : `${player.name}'s Mana storage is already full (3/3).`);
}

export function shieldLandingAfterSlide(state: GameState, position: Cell, approach: Cell): Cell {
  if (!arenaForState(state).slideSquares?.includes(cellLabel(position))) return { ...position };
  const directions: Cell[] = [];
  const addDirection = (dx: number, dy: number) => {
    if ((!dx && !dy) || directions.some((direction) => direction.x === dx && direction.y === dy)) return;
    directions.push({ x: dx, y: dy });
  };
  if (isHighGround(state, approach) && distance(approach, position) === 1) addDirection(position.x - approach.x, position.y - approach.y);
  for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) {
    if (!dx && !dy) continue;
    const uphill = { x: position.x - dx, y: position.y - dy };
    if (uphill.x >= 1 && uphill.x <= boardWidth(state) && uphill.y >= 0 && uphill.y < boardHeight(state) && isHighGround(state, uphill)) addDirection(dx, dy);
  }
  addDirection(Math.sign(position.x - approach.x), Math.sign(position.y - approach.y));
  for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) addDirection(dx, dy);
  for (const { x: dx, y: dy } of directions) {
    const next = { x: position.x + dx, y: position.y + dy };
    if (next.x < 1 || next.x > boardWidth(state) || next.y < 0 || next.y >= boardHeight(state) || isHighGround(state, next)) continue;
    if (state.objects.some((object) => object.position.x === next.x && object.position.y === next.y)) continue;
    if (Object.values(state.players).some((player) => player.hp > 0 && player.position.x === next.x && player.position.y === next.y)) continue;
    return next;
  }
  return { ...position };
}

export function unequipOrkkShield(state: GameState, playerId: PlayerId, position: Cell, beforeTeleport = false): boolean {
  const player = state.players[playerId];
  if (player.character !== 'orkk' || !player.shieldEquipped) return false;
  if (Object.values(state.players).some(entry => distance(entry.position, position) === 0 && (!beforeTeleport || entry.id !== playerId))) return false;
  if (state.objects.some((entry) => entry.position.x === position.x && entry.position.y === position.y)) return false;
  const landing = beforeTeleport ? { ...position } : shieldLandingAfterSlide(state, position, player.position);
  player.shieldEquipped = false;
  state.objects.push({ id: `${playerId}-iron-shield-${state.turn}-${++instanceSequence}`, name: "Da Orkk's Iron Shield", kind: 'orkk-shield', ownerId: playerId, hp: 3, maxHp: 3, position: landing, heavy: true });
  state.log.unshift(`${player.name} unequipped his Shield at ${cellLabel(position)}${landing.x !== position.x || landing.y !== position.y ? `; it slid to ${cellLabel(landing)}` : ''}.`);
  return true;
}

export function equipOrkkShield(state: GameState, playerId: PlayerId): boolean {
  const player = state.players[playerId];
  const index = state.objects.findIndex((entry) => entry.kind === 'orkk-shield' && entry.ownerId === playerId);
  if (player.character !== 'orkk' || player.shieldEquipped || index < 0) return false;
  state.objects.splice(index, 1);
  player.shieldEquipped = true;
  state.log.unshift(`${player.name} equipped his Iron Shield.`);
  return true;
}

function resolveEvocationAttackDraw(state: GameState, player: PlayerState): void {
  const count = player.evocationNextAttackDraws ?? 0;
  if (count <= 0) return;
  player.evocationNextAttackDraws = 0;
  if (player.hp <= 0) return;
  const drawn = drawCards(player, count);
  state.log.unshift(`Evocation drew ${drawn} Card${drawn === 1 ? '' : 's'} for ${player.name} after their Attack.`);
}

function takeTopDeckCard(player: PlayerState): CardInstance | undefined {
  const card = player.deck.pop();
  if (!card) return;
  if (player.knownTopCardIds?.[0] === card.cardId) player.knownTopCardIds.shift();
  else player.knownTopCardIds = [];
  player.knownTopCardId = player.knownTopCardIds[0] ?? null;
  return card;
}

export function drawCards(player: PlayerState, count: number): number {
  const previousMoveRange = movementRangeForAdjustment(player);
  let drawn = 0;
  for (let index = 0; index < count; index++) {
    if (player.deck.length === 0 && player.discard.length > 0) { player.deck = shuffle(player.discard.splice(0)); player.knownTopCardId = null; player.knownTopCardIds = []; }
    const card = takeTopDeckCard(player);
    if (!card) break;
    if (card.cardId === 'perk-draw') {
      if (player.perkMode && drawnPerkCandidates(player).length) player.perkMode.pendingChoices++;
      drawn++;
      cardDrawSequence++;
      continue;
    }
    if (card.cardId === 'oracle') delete card.oracleValue;
    takeCardIntoHand(player, card);
    if (cardDefinition(card).kind === 'status' || (player.character === 'john-christ' && /\bBlessing\b/i.test(cardDefinition(card).name))) card.revealedToOpponent = true;
    if (card.cardId === 'pinned') {
      player.pinnedStacks += 1;
      player.pinnedGainedThisTurn = (player.pinnedGainedThisTurn ?? 0) + 1;
    }
    drawn += 1;
    cardDrawSequence++;
  }
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  return drawn;
}
function teleportTestObject(state: GameState, playerId: PlayerId, objectId: string, to: Cell): CommandResult {
  if (state.phase !== 'active' || state.activePlayerId !== playerId) return fail(state, 'The test object can only be moved during the active player’s turn.');
  const object = state.objects.find((entry) => entry.id === objectId && entry.name === 'Wooden Box');
  if (!object) return fail(state, 'Only the Wooden Box can be teleported with this test control.');
  const occupiedByPlayer = Object.values(state.players).some((entry) => entry.position.x === to.x && entry.position.y === to.y);
  const occupiedByObject = state.objects.some((entry) => entry.id !== object.id && entry.position.x === to.x && entry.position.y === to.y);
  if (occupiedByPlayer || occupiedByObject) return fail(state, 'The Wooden Box can only teleport to an empty Square.');
  const from = { ...object.position };
  moveBoardObject(state, object, to);
  state.objectPushAnimations.push({ id: `${state.turn}-box-teleport-${state.objectPushAnimations.length}`, objectId, from, to: { ...to }, dx: 0, dy: 0, collided: false, teleport: true });
  state.log.unshift(`Test control teleported the Wooden Box from ${cellLabel(from)} to ${cellLabel(to)}.`);
  return ok(state);
}
export function revealCardToOpponent(state: GameState, ownerId: PlayerId, instanceId: string): boolean {
  const card = state.players[ownerId].hand.find((entry) => entry.instanceId === instanceId);
  if (!card) return false;
  card.revealedToOpponent = true;
  return true;
}
export function markCharacterMoved(player: PlayerState, cause: 'voluntary' | 'own-card' | 'enemy-ability') {
  player.visualMovementCause = cause;
  if (cause === 'own-card') return;
  player.movedThisTurn = true;
  if (player.character === 'shinobi' && lightsaberStackCount(player) > 0) player.movedWithLightsaber = true;
}
export function effectiveMoveRange(player: PlayerState): number {
  if (player.character === 'john-christ' && player.spiritForm && !player.traitBlocked) return 1;
  return normalEffectiveMoveRange(player);
}
function normalEffectiveMoveRange(player: PlayerState): number {
  const boomerangMovePenalty = [...(player.deck ?? []), ...(player.discard ?? [])].some((card) => card.cardId === 'boomerang' || card.cardId === 'boomerang-draw') ? 1 : 0;
  const lightsaberMoveBonus = player.character === 'shinobi' && player.lightsaberBuff && !player.traitBlocked ? 1 : 0;
  const bannerMoveBonus = (player.hand ?? []).filter((card) => card.cardId === 'banner' || card.cardId === 'banner-draw').length;
  const blessingSwiftnessMoveBonus = (player.hand ?? []).filter((card) => card.cardId === 'blessing-swiftness').length;
  const negativeMovement = player.character === 'merylin' && player.windwalkerUnrestrictedMovement || player.fyrestarter?.stage === 'active' && player.fyrestarter.ignorePenalties ? 0 : pinnedCount(player) + boomerangMovePenalty + (player.spiritSiphonedMovement ?? 0) + (player.hexMovementPenalty ?? 0);
  return Math.max(0, (player.moveRange ?? 0) + lightsaberMoveBonus + bannerMoveBonus + blessingSwiftnessMoveBonus + (player.swiftformMoveBonus ?? 0) + (player.grimoireMoveBonus ?? 0) + (player.hexMovementBonus ?? 0) + (player.brainFreezeMovementBonus ?? 0) + (player.spectreShadowMoveBonus ?? 0) + (player.decayMovementBonus ?? 0) + (player.windwalkerMoveBonus ?? 0) - negativeMovement);
}
function johnCumulativeMoveRange(player: PlayerState): number {
  return normalEffectiveMoveRange(player);
}
function movementRangeForAdjustment(player: PlayerState): number {
  return player.character === 'john-christ' ? johnCumulativeMoveRange(player) : effectiveMoveRange(player);
}
function grantMovement(player: PlayerState, amount: number) {
  const granted = Math.max(0, amount);
  if (player.character !== 'john-christ') {
    player.movementRemaining += granted;
    return;
  }
  player.johnCumulativeMovementRemaining += granted;
  if (player.spiritForm) player.movementRemaining = Math.min(1, Math.max(player.movementRemaining, 1));
  else player.movementRemaining = player.johnCumulativeMovementRemaining;
}
function adjustUnspentMovementForRangeChange(player: PlayerState, previousMoveRange: number) {
  if (!player.freeMoveUsed) return;
  const delta = movementRangeForAdjustment(player) - previousMoveRange;
  if (delta < 0) spendAppleMovement(player, Math.min(player.movementRemaining, -delta));
  if (player.character === 'john-christ') {
    player.johnCumulativeMovementRemaining = Math.max(0, player.johnCumulativeMovementRemaining + delta);
    if (!player.spiritForm) player.movementRemaining = player.johnCumulativeMovementRemaining;
    return;
  }
  player.movementRemaining = Math.max(0, player.movementRemaining + delta);
}
function canDiscardAtHandLimit(card: Card): boolean {
  return !card.cannotBeDiscarded && (card.kind !== 'status' || card.canDiscardForHandLimit === true);
}
export function applyPinned(player: PlayerState, stacks = 1, state?: GameState, sourceId?: PlayerId): number {
  const previousMoveRange = movementRangeForAdjustment(player);
  const requested = Math.max(0, Math.floor(stacks));
  let applied = 0;
  for (let index = 0; index < requested; index++) {
    if (state) applied += Number(addForcedStatusCard(state, player, 'pinned', 'hand', sourceId ?? state.activePlayerId, 'other', true));
    else if (forcedStatusCount(player, 'pinned') < 5) {
      player.hand.push({ instanceId: `${player.id}-status-${++instanceSequence}`, cardId: 'pinned', revealedToOpponent: true });
      applied += 1;
    }
  }
  player.pinnedStacks += applied;
  player.pinnedGainedThisTurn = (player.pinnedGainedThisTurn ?? 0) + applied;
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  return pinnedCount(player);
}
export function pinnedCount(player: PlayerState): number {
  return Math.max(player.pinnedStacks ?? 0, (player.hand ?? []).filter((card) => card.cardId === 'pinned').length);
}
function removePinnedAtTurnEnd(state: GameState, player: PlayerState) {
  const protectedPinned = Math.min(player.pinnedGainedThisTurn ?? 0, pinnedCount(player));
  if (pinnedCount(player) <= protectedPinned) {
    if (protectedPinned > 0) state.log.unshift(`${player.name}'s newly gained Pinned Status cannot be removed during the same turn.`);
    return;
  }
  const pinnedCards = player.hand.filter((card) => card.cardId === 'pinned');
  if (pinnedCards.length > 0) {
    const removed = pinnedCards[Math.floor(rulesRandom() * pinnedCards.length)];
    removeCard(player, removed.instanceId);
  } else if (player.pinnedStacks > 0) player.pinnedStacks -= 1;
  else return;
  state.log.unshift(`${player.name} removed 1 Pinned Status Card (${pinnedCount(player)} remaining).`);
}
export function lightsaberStackCount(player: PlayerState): number {
  if (player.character !== 'shinobi') return 0;
  const stacks = player.lightsaberStacks ?? 0;
  if (player.lightsaberMovementProtection !== undefined) {
    // Older saves stored extra duration separately from the active status.
    const spentOnMovement = player.lightsaberMovementProtection && player.movedThisTurn ? 1 : 0;
    return player.lightsaberBuff ? Math.min(MAX_LIGHTSABER_STACKS, 1 + stacks + spentOnMovement) : 0;
  }
  return Math.min(MAX_LIGHTSABER_STACKS, Math.max(Number(player.lightsaberBuff), stacks));
}

export function lightsaberMovementPending(player: PlayerState): boolean {
  // Saved matches without the new flag cannot recover the order of past moves and grants.
  return player.movedWithLightsaber ?? (player.movedThisTurn && lightsaberStackCount(player) > 0);
}

function migrateLegacyLightsaber(state: GameState) {
  for (const player of Object.values(state.players)) {
    if (player.lightsaberMovementProtection === undefined) continue;
    player.lightsaberStacks = lightsaberStackCount(player);
    player.lightsaberBuff = player.lightsaberStacks > 0;
    delete player.lightsaberMovementProtection;
  }
}

function gainLightsaberStack(state: GameState, player: PlayerState, source: string) {
  if (player.character !== 'shinobi') return;
  const previous = lightsaberStackCount(player);
  const previousMoveRange = effectiveMoveRange(player);
  // Movement before the first stack cannot spend it. A second stack can
  // still cover movement that happened while the first stack was held.
  if (previous === 0) player.movedWithLightsaber = false;
  player.lightsaberStacks = Math.min(previous + 1, MAX_LIGHTSABER_STACKS);
  player.lightsaberBuff = true;
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  if (previous === 0 && !player.traitBlocked) showLightsaberStats(state, player);
  if (player.lightsaberStacks > previous) state.log.unshift(`${source} granted ${player.name} 1 Lightsaber stack (${player.lightsaberStacks}/${MAX_LIGHTSABER_STACKS}).`);
}

function loseLightsaberStack(state: GameState, player: PlayerState, reason: string) {
  const previous = lightsaberStackCount(player);
  if (previous === 0) return;
  const previousMoveRange = effectiveMoveRange(player);
  player.lightsaberStacks = previous - 1;
  player.lightsaberBuff = player.lightsaberStacks > 0;
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  state.log.unshift(`${player.name} lost 1 Lightsaber stack ${reason} (${player.lightsaberStacks}/${MAX_LIGHTSABER_STACKS}).`);
}

export function lightsaberTurnEndStacks(player: PlayerState) {
  if (player.character !== 'shinobi') return { afterMovement: 0, afterSwiftform: 0 };
  const current = lightsaberStackCount(player);
  const afterMovement = lightsaberMovementPending(player) ? Math.max(0, current - 1)
    : player.movedThisTurn || player.traitBlocked ? current : Math.min(MAX_LIGHTSABER_STACKS, current + 1);
  const afterSwiftform = player.swiftformLightsaberAtTurnEnd ? Math.min(MAX_LIGHTSABER_STACKS, afterMovement + 1) : afterMovement;
  return { afterMovement, afterSwiftform };
}

function updateLightsaberAtTurnEnd(state: GameState, player: PlayerState) {
  if (player.character !== 'shinobi') {
    player.lightsaberBuff = false;
    player.lightsaberStacks = 0;
    return;
  }
  const current = lightsaberStackCount(player);
  const { afterMovement, afterSwiftform } = lightsaberTurnEndStacks(player);
  if (afterMovement < current) loseLightsaberStack(state, player, 'because they moved while holding Lightsaber');
  else if (afterMovement > current) gainLightsaberStack(state, player, 'Ending the turn without moving');
  if (afterSwiftform > afterMovement) gainLightsaberStack(state, player, 'Swiftform');
}

function updateLightsaberAtTurnStart(state: GameState, player: PlayerState) {
  if (player.character !== 'shinobi') return;
  // Turn end clears movement. Any movement recorded since then was forced.
  if (lightsaberMovementPending(player)) loseLightsaberStack(state, player, 'because they were forcibly moved between turns');
  else if (lightsaberStackCount(player) === MAX_LIGHTSABER_STACKS) loseLightsaberStack(state, player, 'at the start of their turn');
  player.movedThisTurn = false;
  delete player.movedWithLightsaber;
}

function dispelActiveBuffs(player: PlayerState): boolean {
  const previousMoveRange = movementRangeForAdjustment(player);
  const flags = [
    'fyrestarterBurningProtection', 'lightsaberBuff',
    'highgroundAdvantageBuff', 'swiftformCanPassEnemies', 'swiftformPinsPassedEnemies', 'swiftformLightsaberAtTurnEnd',
    'doubleRageUntilEnemyTurnEnd', 'lensBurningReady', 'stoicShell', 'spectreShadowCloakActive', 'necronomiconTombDefenseActive',
    'carianReturnNextDefend', 'windwalkerActive', 'windwalkerUnrestrictedMovement',
    'barbarianNextAttackHeadache', 'spellsingerSmartPush',
  ] as const;
  const bonuses = [
    'evocationRangeBonus', 'evocationNextAttackDraws', 'lightsaberStacks', 'swiftformMoveBonus', 'grimoireMoveBonus',
    'arcaneBoltAttackBonus', 'manaShieldAbsorption', 'stoicShellStacks', 'spectreAttackBonus', 'spectreAccumulateActive',
    'spectreAccumulateStored', 'spectreShadowMoveBonus', 'hexMovementBonus', 'brainFreezeMovementBonus', 'dakkothRangeBonus',
    'merylinSummonedDefenseBonus', 'windwalkerMoveBonus', 'barbarianNextAttackBonus', 'spellsingerExtraPerkUses',
    'spellsingerExtraAttacks', 'decayMovementBonus', 'onceUponRangeBonus',
  ] as const;
  const appleMovement = player.appleMovementRemaining ?? 0;
  const removed = Boolean(player.fyrestarter || player.flameWard || appleMovement
    || flags.some((flag) => player[flag]) || bonuses.some((bonus) => player[bonus]));
  if (!removed) return false;
  for (const flag of flags) if (player[flag]) player[flag] = false;
  for (const bonus of bonuses) if (player[bonus]) player[bonus] = 0;
  delete player.flameWard;
  if (player.fyrestarter) clearFyrestarterDash(player);
  if (appleMovement > 0) {
    player.movementRemaining = Math.max(0, player.movementRemaining - appleMovement);
    if (player.character === 'john-christ') player.johnCumulativeMovementRemaining = Math.max(0, player.johnCumulativeMovementRemaining - appleMovement);
    delete player.appleMovementRemaining;
  }
  player.swiftformPinnedEnemyIds = [];
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  return true;
}
function removeAllDebuffs(player: PlayerState) {
  const previousMoveRange = movementRangeForAdjustment(player);
  for (const card of player.hand.filter(isNegativeStatusCard)) removeCard(player, card.instanceId);
  player.pinnedStacks = 0;
  player.pinnedGainedThisTurn = 0;
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
}
function removeNegativeHandEffects(player: PlayerState): number {
  const previousMoveRange = movementRangeForAdjustment(player);
  const cards = player.hand.filter(isNegativeStatusCard);
  for (const card of cards) removeCard(player, card.instanceId);
  player.pinnedStacks = player.hand.filter((card) => card.cardId === 'pinned').length;
  player.pinnedGainedThisTurn = Math.min(player.pinnedGainedThisTurn, player.pinnedStacks);
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  return cards.length;
}
function releaseStolenMovement(state: GameState, target: PlayerState): void {
  for (const [sourceId, amount] of Object.entries(target.hexMovementStolenBy ?? {}) as [PlayerId, number][]) {
    const source = state.players[sourceId];
    if (!source || amount <= 0) continue;
    const previousSourceRange = movementRangeForAdjustment(source);
    source.hexMovementBonus = Math.max(0, (source.hexMovementBonus ?? 0) - amount);
    adjustUnspentMovementForRangeChange(source, previousSourceRange);
  }
  target.hexMovementStolenBy = {};
}
function removeShinobiDebuffs(state: GameState, player: PlayerState): number {
  const cards = allNegativeStatusCards(player);
  if (cards.some((card) => player.deck.includes(card))) {
    player.knownTopCardId = null;
    player.knownTopCardIds = [];
  }
  for (const card of cards) removeCard(player, card.instanceId);

  const previousMoveRange = movementRangeForAdjustment(player);
  const activeEffects = negativePlayerEffectFields.filter((key) => player[key]);
  if (activeEffects.includes('hexMovementPenalty')) releaseStolenMovement(state, player);
  for (const key of activeEffects) Object.assign(player, { [key]: NEGATIVE_PLAYER_EFFECT_DEFAULTS[key] });
  player.pinnedGainedThisTurn = 0;
  if (cards.some((card) => card.cardId === 'panic')) delete player.panicAnimationSourceIds;
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
  return cards.length + activeEffects.length;
}
function advanceSpellEchoAtTurnEnd(state: GameState, player: PlayerState) {
  const [positionOne, positionTwo, positionThree] = player.spellEcho;
  if (player.perkUsed || !positionOne || (positionOne && positionTwo && positionThree)) return;
  player.spellEcho = [null, positionOne, positionTwo ?? positionThree];
  state.log.unshift(`${player.name}'s Spell Echo advanced upward, leaving position 1 available.`);
}
function isBlessingCard(instance: CardInstance): boolean {
  return cardDefinition(instance).name.startsWith('Blessing:');
}
function prepareCardForDiscard(card: CardInstance): CardInstance {
  if (card.cardId === 'oracle') delete card.oracleValue;
  card.revealedToOpponent = false;
  delete card.revealedToPlayerIds;
  delete card.soulStrikeForcedUse;
  return card;
}
function challengeCardCounts(tracking: ChallengeTrackedCards, id: CardTypeId) {
  return tracking.totals[id] ??= { used: 0, discarded: 0, focusPicks: 0, focusUsed: 0 };
}

function trackChallengeCard(player: PlayerState, card: CardInstance, field: 'used' | 'discarded') {
  const tracking = player.challengeCards;
  if (!tracking) return;
  const counts = challengeCardCounts(tracking, card.cardId);
  counts[field]++;
  if (field === 'used' && tracking.focusInstanceId === card.instanceId) counts.focusUsed = 1;
}

function discardFromHand(player: PlayerState, instanceId: string, countAs?: 'used' | 'discarded') {
  const index = player.hand.findIndex((card) => card.instanceId === instanceId);
  if (index < 0) return;
  const instance = player.hand[index];
  if (countAs) trackChallengeCard(player, instance, countAs);
  const previousMoveRange = movementRangeForAdjustment(player);
  const [card] = player.hand.splice(index, 1);
  if (card.cardId === 'pinned') player.pinnedStacks = Math.max(0, player.pinnedStacks - 1);
  discardDetachedCard(player, card);
  adjustUnspentMovementForRangeChange(player, previousMoveRange);
}

function discardDetachedCard(player: PlayerState, card: CardInstance): void {
  if (isBurningCard(card)) { (player.removedDeck ??= []).push(card); return; }
  if (card.oneTimeCopy || isBlessingCard(card) || ['feint', 'weak-feint', 'judgement', 'fireball', 'firebolt', 'heated-debate', 'overpower', 'banner', 'banner-draw', 'portal'].includes(card.cardId)) return;
  if (card.cardId === 'boomerang' || card.cardId === 'boomerang-draw') { shuffleBoomerangIntoDeck(player, card); return; }
  player.discard.push(prepareCardForDiscard(card));
}
function returnDiscardedCardToHand(player: PlayerState, instanceId: string): boolean {
  const index = player.discard.findIndex((card) => card.instanceId === instanceId);
  if (index < 0) return false;
  const [card] = player.discard.splice(index, 1);
  card.revealedToOpponent = false;
  delete card.revealedToPlayerIds;
  delete card.soulStrikeForcedUse;
  takeCardIntoHand(player, card);
  return true;
}
function takeCardIntoHand(player: PlayerState, card: CardInstance): void {
  if (player.character === 'john-christ' && isBlessingCard(card)) {
    // Remove only held copies. Atomic replacement preserves unspent MOV for Swiftness;
    // draw/acquisition callers apply any net movement-range change normally.
    player.hand = player.hand.filter((held) => held.cardId !== card.cardId);
  }
  if (card.cardId === 'grave-chill') {
    for (const previous of [...player.hand]) {
      if (previous.cardId === 'grave-chill') discardFromHand(player, previous.instanceId);
    }
    card.revealedToOpponent = true;
  }
  player.hand.push(card);
}
export function removeCard(player: PlayerState, instanceId: string): CardInstance | null {
  const previousMoveRange = movementRangeForAdjustment(player);
  for (const pile of [player.hand, player.deck, player.discard]) {
    const index = pile.findIndex((card) => card.instanceId === instanceId);
    if (index < 0) continue;
    const [removed] = pile.splice(index, 1);
    if (removed.cardId === 'pinned' && pile === player.hand) player.pinnedStacks = Math.max(0, player.pinnedStacks - 1);
    if (isNegativeStatusCard(removed)) (player.removedDeck ??= []).push(removed);
    adjustUnspentMovementForRangeChange(player, previousMoveRange);
    return removed;
  }
  return null;
}
function shuffle<T>(items: T[]): T[] { for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(combatRandom() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; } return items; }
function scorePendingDiscards(state: GameState) {
  const baseline = discardBaselineByCommand.get(state);
  if (!baseline) return;
  const currentQuest = questPhases(state).currentQuest;
  if (currentQuest?.id === 'the-gambler') {
    for (const id of Object.keys(state.players) as PlayerId[]) {
      const prior = baseline[id] ?? new Set<string>();
      const added = state.players[id].discard.filter((card) => !prior.has(card.instanceId)).length;
      if (added > 0) currentQuest.progress[id] = (currentQuest.progress[id] ?? 0) + added;
    }
  }
  discardBaselineByCommand.delete(state);
}
function spendCountaSpellRage(state: GameState, effect: NonNullable<GameState['countaSpell']>): void {
  const player = state.players[effect.playerId];
  const attacker = state.players[effect.attackerId];
  const amount = Math.min(3, player.rageStacks);
  player.rageStacks -= amount;
  const previousAttack = state.pendingAttack;
  state.pendingAttack = effect.combat;
  let added = 0;
  for (let index = 0; index < amount && attacker.hp > 0; index++) {
    if (!blessingShieldBlocksCombatStatus(state, attacker, 'headache') && addForcedStatusCard(state, attacker, 'headache', 'discard', player.id, 'defense', true)) added++;
  }
  state.pendingAttack = previousAttack;
  state.log.unshift(`CountaSpell: ${player.name} spent ${amount} Rage and added ${added} Headache Card${added === 1 ? '' : 's'} to ${attacker.name}'s Discard.`);
}

function bakDoorShields(state: GameState, ownerId: PlayerId): BoardObject[] {
  return state.objects.filter(object => object.kind === 'orkk-shield' && object.ownerId === ownerId && object.hp > 0);
}

export function bakDoorDestinations(state: GameState): Cell[] {
  const combat = state.bakDoor?.combat;
  if (!combat) return [];
  const player = state.players[combat.defenderId];
  if (player.hp <= 0 || defenderCannotMove(player)
    || state.objects.some(object => distance(object.position, player.position) === 0)
    || Object.values(state.players).some(other => other.id !== player.id && distance(other.position, player.position) === 0)) return [];
  const isFreeOfPlayers = (cell: Cell) => !Object.values(state.players).some(other => other.hp > 0 && distance(other.position, cell) === 0);
  if (!player.shieldEquipped) {
    return bakDoorShields(state, player.id).filter(shield => isFreeOfPlayers(shield.position)
      && !state.objects.some(other => other.id !== shield.id && distance(other.position, shield.position) === 0)).map(shield => shield.position);
  }
  const attacker = state.players[combat.attackerId];
  if (attacker.hp <= 0) return [];
  const replica = combat.attackerReplicaId && characterBody(state, 'replica', combat.attackerReplicaId);
  const target = replica ? replica.position : attacker.position;
  const destinations: Cell[] = [];
  for (let x = Math.max(1, target.x - 1); x <= Math.min(boardWidth(state), target.x + 1); x++) {
    for (let y = Math.max(0, target.y - 1); y <= Math.min(boardHeight(state) - 1, target.y + 1); y++) {
      const cell = { x, y };
      if (distance(target, cell) === 1 && isFreeOfPlayers(cell)
        && !state.objects.some(object => distance(object.position, cell) === 0)) destinations.push(cell);
    }
  }
  return destinations;
}

function resolvePendingBakDoor(state: GameState): void {
  const combat = state.bakDoor?.combat;
  if (!combat || state.combatReveal) return;
  const player = state.players[combat.defenderId];
  if (state.phase === 'finished' || player.hp <= 0) { delete state.bakDoor; return; }
  if (state.phase !== 'active' || state.pyrodash || hasPendingPerkChoice(state)) return;
  if (bakDoorDestinations(state).length > 0) {
    state.phase = 'choosing-bak-door';
    return;
  }
  delete state.bakDoor;
  if (!player.shieldEquipped && bakDoorShields(state, player.id).length === 0) {
    player.rageStacks += 1;
    state.log.unshift(`Bak Door gave ${player.name} 1 Rage because no Shield remained.`);
  }
}

function resolveBakDoorChoice(state: GameState, playerId: PlayerId, to: Cell | null): CommandResult {
  const combat = state.bakDoor?.combat;
  if (state.phase !== 'choosing-bak-door' || state.combatReveal || combat?.defenderId !== playerId) return fail(state, 'Bak Door is not waiting for this Player.');
  if (to && !bakDoorDestinations(state).some(cell => distance(cell, to) === 0)) return fail(state, 'Choose a highlighted Bak Door destination.');
  delete state.bakDoor;
  state.phase = 'active';
  if (!to) return ok(state);
  const player = state.players[playerId];
  const from = { ...player.position };
  const switchingWith = player.shieldEquipped ? undefined : bakDoorShields(state, playerId).find(shield => distance(shield.position, to) === 0);
  if (switchingWith) {
    moveBoardObject(state, switchingWith, from);
    state.objectPushAnimations.push({ id: `${state.turn}-bak-door-${++instanceSequence}`, objectId: switchingWith.id,
      from: { ...to }, to: from, dx: 0, dy: 0, collided: false, teleport: true });
  } else if (!unequipOrkkShield(state, playerId, from, true)) {
    return fail(state, 'Bak Door needs room to drop the Shield.');
  }
  recordQuestMovement(state, playerId, 1, true, to);
  moveCharacterTo(state, player, to, [to], true);
  player.visualMovement = { from, path: [{ ...to }], sourceCardId: 'bak-door' };
  markCharacterMoved(player, 'own-card');
  if (switchingWith) {
    player.rageStacks += 1;
    state.log.unshift(`Bak Door swapped ${player.name} with his Shield and granted 1 Rage.`);
  } else {
    state.log.unshift(`Bak Door teleported ${player.name} to ${cellLabel(to)}.`);
    const attacker = state.players[combat.attackerId];
    if (attacker.hp > 0 && player.hp > 0 && state.winner === null) {
      const previousCombat = state.pendingAttack;
      state.pendingAttack = combat;
      if (!blessingShieldBlocksCombatStatus(state, attacker, 'headache')
        && addForcedStatusCard(state, attacker, 'headache', 'hand', playerId, 'defense')) {
        state.log.unshift(`Bak Door added Headache to ${attacker.name}'s Hand.`);
      }
      state.pendingAttack = previousCombat;
    }
  }
  return ok(state);
}

function resolvePendingCountaSpell(state: GameState): void {
  const effect = state.countaSpell;
  if (!effect || state.combatReveal) return;
  if (state.phase === 'finished' || state.players[effect.playerId].hp <= 0 || state.players[effect.attackerId].hp <= 0 || state.players[effect.playerId].rageStacks <= 0) {
    delete state.countaSpell;
    return;
  }
  if (state.phase !== 'active' || state.pyrodash || hasPendingPerkChoice(state)) return;
  delete state.countaSpell;
  spendCountaSpellRage(state, effect);
}

function ok(state: GameState): CommandResult {
  beginQueuedPyrodash(state);
  resolvePendingArcaneBarrier(state);
  resolvePendingCounterflame(state);
  resolvePendingLensBurning(state);
  extinguishFlameSquares(state);
  resolvePendingCountaSpell(state);
  resolvePendingBakDoor(state);
  scorePendingDiscards(state);
  for (const player of Object.values(state.players)) {
    if (player.hp <= 0 && !player.defeatedAnnounced) registerCharacterDefeat(state, player);
  }
  const living = (Object.keys(state.players) as PlayerId[]).filter((id) => state.players[id].hp > 0);
  if (living.length <= 1 && living.length < Object.keys(state.players).length) {
    state.phase = 'finished';
    state.winner = living[0] ?? null;
  }
  if (state.phase !== 'finished' && state.players[state.activePlayerId]?.hp <= 0 && state.phase === 'active') state = finalizeTurn(state);
  if (state.phase === 'finished') state.matchEndedAt ??= Date.now();
  recordSeriesVictory(state);
  return { ok: true, state };
}
function fail(state: GameState, error: string): CommandResult { return { ok: false, state, error }; }
