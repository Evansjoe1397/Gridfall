import { interactionPlayer } from './interaction-player.ts';
import { burningResistance, isBurningCard, type PlayerState, type CardInstance } from '../shared/game.ts';
import { observeMerylinMatch } from './merylin-bot-observation.ts';
import { nagrandDecisionPending as merylinDecisionPending, type NagrandDecision as MerylinDecision } from './nagrand-bot.ts';
import { AppleObjects } from './apple-objects.ts';
import { loadGameArtworkTexture, loadGameModel, prepareGameResources, setAssetPreparationStatus, settleGameAssetPreparations, trackGameAssetPreparation } from './game-assets.ts';
import { initializeSceneTextures } from './material-warmup.ts';
import { STARTUP_CHARACTERS } from './game-asset-catalog.ts';
import { OnlineSessions, trackOnlineSession } from './online-session.ts';
import { clearSweetPotatoEffects, spawnSweetPotatoEffect, updateSweetPotatoEffects } from './sweetPotatoVisuals.ts';
import { clearSwiftness, spawnSwiftness, updateSwiftness } from './swiftnessVisuals.ts';
import { clearThorns, spawnThorns, THORNS_STRIKE_MS, updateThorns } from './thornsVisuals.ts';
import { DashWindTrails } from './dashWindTrails.ts';
import { CounterspellVisual } from './counterspellVisual.ts';
import { SpellblockVisual, SPELLBLOCK_ASSEMBLY_MS } from './spellblockVisual.ts';
import { ArchmageAnimation, ARCHMAGE_SCALE, ARCHMAGE_RAISE_SECONDS, archmageMovementDuration, type ArchmagePower } from './archmageAnimation.ts';
import { OracleVisual } from './oracleVisual.ts';
import { arcaneBarriersActive, spawnArcaneBarrier, updateArcaneBarriers } from './arcaneBarrierVisuals.ts';
import { isLoganSpell, LoganAttackVisual, startLoganBoltSequence, type LoganSpell } from './loganAttackVisuals.ts';
import { ShizzleVisual, shizzleMovementDuration } from './shizzleVisual.ts';
import { applyCharacterHologram } from './characterHologram.ts';
import { SnowballEffectVisual } from './snowballEffectVisual.ts';
import { GrimoireCleanseVisual } from './grimoireCleanseVisual.ts';
import { PreparationVisual } from './preparationVisual.ts';
import { ManaShieldVisual } from './manaShieldVisuals.ts';
import { clearFlurries, FLURRY_DURATION_MS, spawnFlurry, updateFlurries } from './flurryVisuals.ts';
import { clearKamelot, spawnKamelot, updateKamelot } from './kamelotVisuals.ts';
import { clearBarbarian, spawnBarbarian, updateBarbarian } from './barbarianVisuals.ts';
import { clearWindwalker, spawnWindwalker, updateWindwalker } from './windwalkerVisuals.ts';
import { clearCarian, spawnCarian, syncCarianGuard, updateCarian } from './carianVisuals.ts';
import './style.css';
import { mountStatisticsPanel } from './statistics-panel.ts';
import { arenaSelectMarkup } from './arena-select.ts';
import { mainMenuMarkup } from './main-menu.ts';
import { characterStatusCards } from './character-status-cards.ts';
import { combatPortrait } from './combat-portraits.ts';
import { characterProfile } from './character-profiles.ts';
import { createKazka, updateKazkaAnimation } from './kazkaModel.ts';
import { createFyrebanks, updateFyrebanksAnimation } from './fyrebanksModel.ts';
import { createLens, disposeLens, orientLens } from './lens-model.ts';
import { lensAttackTargets, lensSummonSquareEligible, lensPushSquareEligible, rayOfFirePath } from '../shared/game.ts';
import { FOCUS_LENS_DESCRIPTION, PYRO_CHARGES_DESCRIPTION } from '../shared/game.ts';
import { updatePyroChargeVisuals, disposePyroChargeVisuals } from './pyro-charge-visuals.ts';
import { updateFlameWardVisuals, disposeFlameWardVisuals } from './flame-ward-visuals.ts';
import { updatePyrodashVisuals, disposePyrodashVisuals } from './pyrodash-visuals.ts';
import { pyrodashDirectionAt } from '../shared/game.ts';
import { buildCombatSummaryCsv, combatSummaryFilename, type CombatSummaryExport } from './combat-summary-csv.ts';
import { elapsedSummaryDuration, formatSummaryDuration } from './summary-duration.ts';
import { gameIcon, type GameIconName } from './game-icons.ts';
import { HOTKEY_BOT_RESTRICTION, HOTKEY_LOADING_RESTRICTION, HOTKEY_SECTIONS } from './hotkeys.ts';
import { createDeveloperPanel } from './developerPanel.ts';
import { cardNameHtml, cardTextHtml } from './card-typography.ts';
import { cardInfoIconHtml } from './card-references.ts';
import { installCardReferencePopup } from './card-reference-popup.ts';
import { debugRecorder } from './debug-recorder.ts';
import { BotDecisionPacer } from './bot-pacing.ts';
import { intersectBoardTargets } from './board-picking.ts';
import { updateStoicShellAura } from './stoic-shell-aura.ts';
import wrecknaLichIconSource from './assets/icons/skull.png?url';
import * as THREE from 'three';
import { installOrkkRageEyes } from './orkkRageEyes.ts';
import { createQuestFlag, flutterQuestFlag, disposeQuestFlag } from './questFlagVisuals.ts';
import { PortalTeleport, PORTAL_TELEPORT_MS } from './portalTeleport.ts';
import { FireboltVisual } from './fireboltVisuals.ts';
import { JohnRepentFire } from './johnRepentFire.ts';
import { textureTrenchTile } from './trench-tile-textures.ts';
import { textureLordaeronTile } from './lordaeron-tile-textures.ts';
import { textureNagrandTile, textureNagrandPlatform } from './nagrand-floor-textures.ts';
import { fillRampGeometry } from './solid-ramp-geometry.ts';
import { surfaceTileHighlight } from './surface-tile-highlight.ts';
import { stabilizeOrkkHeldProps } from './orkkHeldProps.ts';
import { placeOrkkShieldAtRest } from './orkk-shield-rest.ts';
import { JOHN_BLESSING_RELEASE_SECONDS, JOHN_CLIPS, JOHN_MIND_BLAST_END_SECONDS, JOHN_MIND_BLAST_IMPACT_SECONDS, JOHN_MODEL_SCALE, JOHN_SCEPTER_HEAD_LOCAL, JOHN_SPIRIT_ATTACK_CLIP, JOHN_SPIRIT_ATTACK_DAMAGE_SECONDS, johnAnimationAvailableInForm, johnAttackAnimation, johnAttackReleaseSeconds, johnAttackUsesProjectile, johnCastProjectileDurationMs, johnMovementClip, johnMovementDuration, johnPlaybackRate, johnUsesCastOverhead, type JohnAnimationName, type JohnAttackAnimationName } from './johnChristLocomotion.ts';
import { attachJohnHealthAnchor } from './johnChristVisuals.ts';
import { groundJohnBlessingClip } from './johnChristGrounding.ts';
import { MerylinAnimation, MERYLIN_SCALE, MERYLIN_SWING_IMPACT_SECONDS, MERYLIN_MOONLIGHT_RELEASE_SECONDS, merylinMovementDuration, merylinRouteMotion } from './merylinAnimation.ts';
import { OBI_WAN_ATTACK_FACING_OFFSET_RADIANS, OBI_WAN_ATTACK_HIT_SECONDS, OBI_WAN_DOUBLE_SWING_CLIP, OBI_WAN_CUT_THEM_LEGS_CLIP, OBI_WAN_CUT_THEM_LEGS_DURATION_SECONDS, OBI_WAN_LEG_KICK_CLIP, OBI_WAN_LEG_KICK_DURATION_SECONDS, obiWanAttackClip, obiWanLightsaberFrame, type ObiWanAttackClip } from './obiWanAttackAnimation.ts';
import { OBI_WAN_DANCE_THROUGH_CLIP, OBI_WAN_DANCE_THROUGH_ENTRY_FRAME, OBI_WAN_DANCE_THROUGH_STEP_FRAMES, OBI_WAN_DANCE_THROUGH_TURN_MS, isObiWanDanceThroughMovement, obiWanDanceThroughInputLocked, obiWanDanceThroughFrame, sampleObiWanDanceThroughPose, shouldHoldObiWanDanceThrough, shouldShowObiWanLightsaberDuringDance } from './obiWanDanceThroughAnimation.ts';
import { OBI_WAN_FLIP_CLIP, OBI_WAN_FLIP_FPS, OBI_WAN_FLIP_TURN_MS, isObiWanFlipMovement, obiWanFlipSegment, obiWanFlipFrame, obiWanFlipTravelProgress, prepareObiWanFlipClip, type ObiWanFlipSegment } from './obiWanFlipAnimation.ts';
import { IdleAnimationHold, effectIdleHoldActive, type IdleAnimationState } from './idleAnimationHold.ts';
import { FrostmourneEffects } from './frostmourneEffects.ts';
import { StingEffects } from './stingEffects.ts';
import { MerylinWeapons, merylinWeaponForCard, merylinHitSeconds, merylinObjectSwingDeferredByChoice, shuffledMerylinWeapons, type MerylinWeapon } from './merylinWeapons.ts';
import { merylinHitDirections, merylinAttackYaw } from './merylinAttackFacing.ts';
import { softenMerylinPreviewFace } from './merylinPreview.ts';
import { johnSpiritMovementDuration, johnSpiritPlaybackRate } from './johnChristLocomotion.ts';
import { JOHN_BLESSED_BEAM_FPS, JOHN_BLESSED_BEAM_HOLD_SECONDS, JOHN_BLESSED_BEAM_RECOVERY_SECONDS, JOHN_BLESSED_BEAM_SPEED, johnAttackPlaybackRate } from './johnChristLocomotion.ts';
import { JohnBlessedBeam } from './johnBlessedBeam.ts';
import { CombatVisualPool, withCombatVisualsForWarmup } from './combat-visual-pool.ts';
import { createJohnSpiritIdle, setJohnSpiritTransparency, advanceSpiritBlend, applySpiritBlend, resolveSpiritVisualTarget, spiritVisualDesired } from './johnChristSpirit.ts';
import { prepareJohnSpiritTransition, updateJohnSpiritTransition } from './johnChristTransition.ts';
import { OBI_WAN_MODEL_SCALE, prepareObiWanMeditation, interruptObiWanMeditation, resetObiWanMeditation, updateObiWanMeditation } from './obiWanMeditation.ts';
import {
  createShadowDaggerProjectile,
  makeSpectreReplicaMaterialOpaque,
  updateShadowDaggerProjectile,
  updateSpectreShadowCloak,
  updateSpectreShadowFootMist,
} from './spectreVisuals.ts';
import { createShadowTrail, updateShadowTrail } from './shadowTrail.ts';
import { CHAIN_LIGHTNING_STRIKE_MS, CHAIN_LIGHTNING_TRAVEL_MS, createChainLightning, updateChainLightning } from './chainLightningVisuals.ts';
import { createMindBlast, updateMindBlast } from './mindBlastVisuals.ts';
import { addSpiritGuardianVisuals, updateSpiritGuardianVisuals, disposeSpiritGuardianVisuals } from './spiritGuardianVisuals.ts';
import { createMoonlightWave, updateMoonlightWave, disposeMoonlightWave } from './moonlightVisuals.ts';
import { MoonlightEffects } from './moonlightEffects.ts';
import { LightbringerEffects } from './lightbringerEffects.ts';
import { createArcaneMissile, updateArcaneMissile, spawnArcaneImpact, updateArcaneImpacts } from './arcaneMissileVisuals.ts';
import { clearCutThemLegsBlood, spawnCutThemLegsBlood, updateCutThemLegsBlood } from './cutThemLegsVisuals.ts';
import { addNagrandBrazierFire, updateNagrandBrazierFire } from './nagrand-brazier-fire.ts';
import { PatchOfFlamesVisuals } from './patch-of-flames.ts';
import { createDesertAtmosphere } from './desert-atmosphere.ts';
import { createStormAtmosphere } from './storm-atmosphere.ts';
import { createNagrandMountains, NAGRAND_LANDSCAPE_SCALE } from './nagrand-mountains.ts';
import { ArenaPolishLighting, filmicToneMapping, loadPolishStone, polishedNagrandTiles, polishedTileGeometry, texturePolishedTile, visualPolish } from './visual-polish.ts';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { SmoothCamera, cameraWheelScale } from './smooth-camera.ts';
import { OverlayMeasurements, positionOverlay, type OverlayBounds } from './overlay-layout.ts';
import { isScenePrewarming, prewarmPointLightVariants, visiblePointLightCount } from './shader-warmup.ts';
import { FrameWorkProfiler } from './frame-work.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Client, type Room } from '@colyseus/sdk';
import { assign, createActor, setup } from 'xstate';
import { LORDAERON_ARENA, NAGRAND_ARENA, THE_PIPE_ARENA, THE_TRENCH_ARENA, type ArenaDefinition, type ArenaId } from '../shared/arenas.ts';
import { CARD_RULES_RU, UI_RU_EXACT } from './i18n.ts';
import {
  CARDS,
  ACTION_QUEST_POOL,
  type GameStateWithQuestPhases,
  type ObjectLightbringerState,
  type OrderedPreCombatAttack,
  STARTING_DECKS,
  activeWrecknaPhylactery,
  attackCardTargetInRange,
  applicableCombatCardInstanceIds,
  combatAttackBoostApplicable,
  applyCommand,
  forecastMovement,
  forecastAbility,
  type MovementPreviewCommand,
  baseSquareAt,
  armDaWizPreview,
  arcaneMisslePath,
  chainLightningCanTarget,
  mindBlastCanTarget,
  arkaneArowPath,
  cardBaseValue,
  cardDefinition,
  canAttackTargetSquare,
  canDefendInsideTomb,
  cellLabel,
  BOARD_SIZE,
  magicHandDestinationValid,
  PHASE_LENGTH_ROUNDS,
  MAX_ACTION_QUESTS,
  createHotseatTestState,
  createTrenchTestState,
  createPipeTestState,
  createBestOfThreeState,
  createInitialState,
  distance,
  diagonalMovementBlockedByObject,
  effectiveMoveRange,
  effectiveAttackRange,
  forcePowerActionEventForCommand,
  hasLineOfSight,
  hasReplicaPlacementLineOfSight,
  isNegativeStatusCard,
  narrativeHpChanged,
  narrativeStartSquareAvailable,
  narrativeTargets,
  isShadowCloakedPerkTarget,
  isForbiddenSlideAscent,
  isForbiddenSlideAscentForPlayer,
  isFixedWallObject,
  isShallowWater,
  isSpectreShadowTrailCell,
  isCardRevealedToOpponents,
  kamelotChanges,
  movementPath,
  movementCancellationPath,
  movementCost,
  orkkActionEventForCommand,
  perkUseEventForTransition,
  canUndoLastAction,
  canUndoMovement,
  phaseCardCandidates,
  allowsAnySpellEchoReplacement,
  canTargetSpellEchoSlotForInsertion,
  enablePerkMode,
  drawnPerkCandidates,
  hasPendingPerkChoice,
  kykDirectionAllowed,
  pinnedCount,
  spectreActionEventForCommand,
  spectreReplica,
  spectreReplicas,
  spiritGuardianEnemyPenalty,
  sweetPotatoStatusCount,
  wizardActionEventForCommand,
  wrecknaPerkTargetInRange,
  type CardTypeId,
  type BlessingAnimation,
  type Cell,
  type GameCommand,
  type GameState,
  type GameStateWithKamelotRemoval,
  type GameStateWithNarrative,
  type GameStateWithMockingjay,
  narrativeCardsInHand,
  defenseCardValueBonus,
  type GameStateWithOnceUpon,
  type NarrativeEffect,
  type BestOfThreeMode,
  type MatchStats,
  type SeriesMatchResult,
  type SpellProjectile,
  type ForcePowerActionEvent,
  type OrkkActionEvent,
  type PerkUseEvent,
  type SpectreActionEvent,
  type WizardActionEvent,
  type PlayerId,
} from '../shared/game.ts';

const LORDAERON_TOMB_BASE_Y = 0.105;
const LORDAERON_HIGHGROUND_TOP_Y = 1.08;
const LORDAERON_HIGHGROUND_ENTITY_Y = LORDAERON_HIGHGROUND_TOP_Y;
const STANDARD_HIGHGROUND_HEIGHT = 0.54;
const STANDARD_HIGHGROUND_CENTER_Y = 0.19;
const STANDARD_HIGHGROUND_TOP_Y = STANDARD_HIGHGROUND_CENTER_Y + STANDARD_HIGHGROUND_HEIGHT / 2;
const TRENCH_TILE_DEPTH = 0.32;
const LORDAERON_TOMB_OVERHANG_SCALE = 1.12;
let characterPreviewJohnCycleStartedAt = 0;
let characterPreviewMerylinCycleStartedAt = 0;
let characterPreviewMerylinCycle = 0;
let characterPreviewMerylinWeapons = shuffledMerylinWeapons();

type Selection = { kind: 'none' } | { kind: 'move' } | { kind: 'attack'; cardInstanceId: string } | { kind: 'perk'; cardInstanceId: string };
const selectionMachine = setup({
  types: {} as {
    context: { selection: Selection };
    events: { type: 'SELECT_MOVE' } | { type: 'SELECT_ATTACK'; cardInstanceId: string } | { type: 'SELECT_PERK'; cardInstanceId: string } | { type: 'CLEAR' };
  },
  actions: {
    selectMove: assign({ selection: () => ({ kind: 'move' as const }) }),
    selectAttack: assign({ selection: ({ event }) => event.type === 'SELECT_ATTACK' ? ({ kind: 'attack' as const, cardInstanceId: event.cardInstanceId }) : ({ kind: 'none' as const }) }),
    selectPerk: assign({ selection: ({ event }) => event.type === 'SELECT_PERK' ? ({ kind: 'perk' as const, cardInstanceId: event.cardInstanceId }) : ({ kind: 'none' as const }) }),
    clear: assign({ selection: () => ({ kind: 'none' as const }) }),
  },
}).createMachine({
  context: { selection: { kind: 'none' } },
  on: {
    SELECT_MOVE: { actions: 'selectMove' },
    SELECT_ATTACK: { actions: 'selectAttack' },
    SELECT_PERK: { actions: 'selectPerk' },
    CLEAR: { actions: 'clear' },
  },
});

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <main class="shell">
    <div class="connection" id="connection" role="status"></div>
    <section class="lobby" id="lobby">
      ${mainMenuMarkup()}
      <section class="character-browser hidden" aria-labelledby="characterBrowserTitle">
        <header class="character-browser-heading">
          <h2 id="characterBrowserTitle">Character Archive</h2>
        </header>
        <nav class="character-browser-tabs" id="characterBrowserTabs" aria-label="Available characters"></nav>
        <div class="character-browser-layout">
          <div class="character-preview-stage" id="characterPreviewStage">
            <div class="character-preview-canvas" id="characterPreviewCanvas" aria-label="Rotatable character model"></div>
          </div>
          <article class="character-browser-profile" id="characterBrowserProfile"></article>
          <section class="perk-browser" aria-labelledby="perkBrowserTitle">
            <header><h3 id="perkBrowserTitle">Character Cards</h3><div class="perk-browser-controls"><button id="previousPerk" type="button" aria-label="Previous Card">←</button><span id="perkPosition"></span><button id="nextPerk" type="button" aria-label="Next Card">→</button></div></header>
            <nav class="character-card-categories" id="characterCardCategories" aria-label="Card categories"><button type="button" data-browser-card-kind="attack">Attack</button><button type="button" data-browser-card-kind="defend">Block</button><button type="button" data-browser-card-kind="perk">Perks</button><button type="button" data-browser-card-kind="status">Status cards</button><button type="button" class="hidden" data-browser-card-kind="combat">Combat</button><button type="button" class="hidden" data-browser-card-kind="blessings">Blessings</button></nav>
            <div class="perk-browser-track" id="perkBrowserTrack" tabindex="0"></div>
          </section>
        </div>
        <button class="lobby-back-button character-browser-back" id="closeCharacterBrowser" type="button">Back to Main Menu</button>
      </section>
      <div class="online-waiting hidden" id="onlineWaiting"></div>
    </section>
    <section class="game hidden" id="game">
      <div class="hud">
        <article class="fighter blue" id="p1Stats"></article>
        <div class="turn-core"><span id="turnNumber">ROUND 01</span><button class="activate-consume hidden" id="activateConsumeButton" type="button">Activate Consume</button><strong id="turnLabel">AZURE DUMMY</strong><small id="phaseLabel">SELECT AN ACTION</small></div>
        <article class="fighter red" id="p2Stats"></article>
        <article class="fighter violet hidden" id="p3Stats"></article>
      </div>
      <div class="arena-frame"><div id="board"></div><div class="character-status-panel status-p1" id="statusP1"></div><div class="character-status-panel status-p2" id="statusP2"></div><div class="character-status-panel status-p3" id="statusP3"></div><div class="opponent-hand-panels" id="opponentHandPanels"></div><div class="spell-echo-bars" id="spellEchoBars"></div><div class="arena-actions" id="arenaActions"><button class="direct-perk hidden" id="directPerkButton">Play Directly · Level 1</button><button class="direct-perk hidden" id="mindTricksFinishButton">Use Mind Tricks without revealing</button><button class="direct-perk finish-dance hidden" id="finishDanceButton">Cancel Dance Through</button><button class="cancel-movement hidden" id="cancelMovementButton">Cancel movement (C)</button></div><section class="object-attack-confirm hidden" id="objectAttackConfirm" role="dialog" aria-modal="false" aria-labelledby="objectAttackConfirmTitle"><span>OBJECT ATTACK</span><strong id="objectAttackConfirmTitle"></strong><p id="objectAttackConfirmMessage"></p><div><button class="confirm" id="objectAttackConfirmYes" type="button">ATTACK</button><button class="cancel" id="objectAttackConfirmNo" type="button">CANCEL</button></div></section><section class="quick-attack-popup hidden" id="quickAttackPopup" role="dialog" aria-modal="false" aria-labelledby="quickAttackTitle"><header><span>QUICK ATTACK</span><strong id="quickAttackTitle"></strong><small>CHOOSE A CARD · ATTACKS IMMEDIATELY</small></header><div class="quick-attack-cards" id="quickAttackCards"></div></section></div>
      <div class="command-deck">
        <div class="identity"><span id="activeTitle"></span><strong id="activeName"></strong><div class="active-stats" id="activeStats"></div><div class="piles" id="piles"></div><button id="freeMoveButton">Free Move + Draw Card (F)</button><div class="finishers"><div class="finisher-control"><button id="guardButton">Guard (G)</button><div class="finisher-tooltip">A Finishing move to end the turn. Draw one card, discard one card, then immediately end turn.</div></div><div class="finisher-control"><button id="dashButton">Dash (R)</button><div class="finisher-tooltip">A Finishing move to end the turn. Discard one non-Blessing Card and move again. Can't use Actions during this movement.</div></div></div><button class="hints-button" id="hintsButton">HINTS</button></div>
        <div class="hand" id="hand"></div>
        <div class="turn-actions"><button id="endTurn">END TURN <kbd>SPACE</kbd></button><button class="quiet" id="leaveGame">Leave match</button></div>
      </div>
      <aside class="battle-log"><span>COMBAT FEED</span><div id="log"></div></aside>
      <div class="required-discard-notice hidden" id="requiredDiscardNotice" role="status" aria-live="polite"></div>
    </section>
    <div class="turn-announcement hidden" id="turnAnnouncement"><small>TURN BEGINS</small><strong></strong><span class="turn-heal-message"></span><span class="turn-quest-message"></span></div>
    <div class="choice-modal hidden" id="flurryModal"></div>
    <div class="choice-modal hidden" id="armDaWizModal"></div>
    <div class="choice-modal mana-choice-modal hidden" id="manaModal"></div>
    <div class="choice-modal hidden" id="focusModal"></div>
    <div class="choice-modal hidden" id="weaverChoiceModal" role="dialog" aria-modal="true" aria-labelledby="weaverChoiceTitle"></div>
    <div class="choice-modal hidden" id="narrativeModal" role="dialog" aria-modal="true" aria-labelledby="narrativeTitle"></div>
    <div class="choice-modal hidden" id="mockingjayNarrativeModal" role="dialog" aria-modal="true" aria-labelledby="mockingjayNarrativeTitle"></div>
    <div class="choice-modal hidden" id="spellsingerDiscardModal" role="dialog" aria-modal="true" aria-labelledby="spellsingerDiscardTitle"></div>
    <div class="narrative-target-prompt hidden" id="narrativeTargetPrompt" role="status"></div>
    <div class="choice-modal hidden" id="onceUponReturnModal" role="dialog" aria-modal="true" aria-labelledby="onceUponReturnTitle"></div>
    <button class="narrative-restore hidden" id="narrativeRestore" type="button">Continue Narrative choice</button>
    <div class="choice-modal hidden" id="kamelotRemovalModal" role="dialog" aria-modal="true" aria-labelledby="kamelotRemovalTitle"></div>
    <div class="choice-modal hidden" id="endTurnReminder" role="dialog" aria-modal="true" aria-labelledby="endTurnReminderTitle"></div>
    <div class="choice-modal combat-reveal-modal hidden" id="combatRevealModal"></div>
    <div class="match-results-modal hidden" id="matchResultsModal" role="dialog" aria-modal="true" aria-labelledby="matchResultsTitle"></div>
    <div class="hints-modal hidden" id="hintsModal" role="dialog" aria-modal="true" aria-labelledby="hintsTitle"><section class="hints-window"><button class="hints-language" id="hintsLanguage" type="button">RU</button><nav class="hints-tabs" aria-label="Help sections"><button class="active" id="hintsTab" type="button">Hints</button><button id="characterTab" type="button">Character</button></nav><button class="hints-close" id="hintsClose" type="button" aria-label="Close hints">×</button><div class="hints-content" id="hintsContent"></div></section></div>
    <div class="discard-modal hidden" id="discardModal" role="dialog" aria-modal="true" aria-labelledby="discardTitle"><section class="discard-window"><button class="hints-close" id="discardClose" type="button" aria-label="Close Discard Deck">×</button><div id="discardContent"></div></section></div>
    <div class="card-hover-preview hidden" id="cardHoverPreview"></div>
    <div class="center-notice" id="centerNotice"></div>
    <div class="toast" id="toast"></div>
  </main>`;

let gameState = createInitialState();
let mode: 'hotseat' | 'online' = 'hotseat';
let merylinBotEnabled = false;
let merylinBotWorker: Worker | null = null;
let merylinBotTimer: ReturnType<typeof setTimeout> | undefined;
let merylinBotRevision = 0;
let merylinBotBusy = false;
let merylinBotRequestedState: GameState | null = null;
let merylinBotWaitingForPresentation = false;
const merylinBotPacer = new BotDecisionPacer();
let merylinBotPacingState: GameState | null = null;

function botPresentationBusy(now: number): boolean {
  // Reveal acknowledgements release the attack animation. Waiting for that
  // not-yet-started animation here would deadlock the combat window.
  if (gameState.combatReveal || gameState.phase === 'choosing-frostmourne') return false;
  return botActionPresentationActive(now) || combatAnimationImpactPending() || now < postCombatVisualNotBefore
    || finishingBlowVisualsActive(now) || Boolean(spellblockVisual || manaShieldVisual || oracleBlockVisual)
    || counterspellVisuals.length > 0 || loganAttackVisuals.length > 0
    || pendingDamageVisuals.size > 0 || pendingCombatDamageVisuals.length > 0
    || impactTriggeredCharacterMovements.size > 0 || blessingPresentationQueues.size > 0;
}

function scheduleMerylinBot() {
  if (merylinBotTimer) clearTimeout(merylinBotTimer);
  if (!merylinBotEnabled || mode !== 'hotseat' || !merylinDecisionPending(gameState, 'P2')) return;
  if (merylinBotBusy) return;
  if (merylinBotPacingState !== gameState) { merylinBotPacingState = gameState; merylinBotPacer.stateChanged(); }
  const delay = merylinBotPacer.delay(performance.now(), botPresentationBusy(performance.now()));
  merylinBotTimer = setTimeout(() => {
    if (!merylinBotEnabled || mode !== 'hotseat' || !merylinDecisionPending(gameState, 'P2')) return;
    if (merylinBotPacer.delay(performance.now(), botPresentationBusy(performance.now())) > 0) { scheduleMerylinBot(); return; }
    if (!merylinBotWorker) {
      merylinBotWorker = new Worker(new URL('./merylin-bot-worker.ts', import.meta.url), { type: 'module' });
      merylinBotWorker.onmessage = (event: MessageEvent<{ revision: number; decision?: MerylinDecision; error?: string }>) => {
        if (event.data.revision !== merylinBotRevision) return;
        merylinBotBusy = false;
        if (merylinBotRequestedState !== gameState || !merylinBotEnabled || mode !== 'hotseat') { scheduleMerylinBot(); return; }
        if (merylinBotPacer.delay(performance.now(), botPresentationBusy(performance.now())) > 0) { scheduleMerylinBot(); return; }
        if (event.data.error || !event.data.decision) {
          console.error('Bot decision failed', event.data.error ?? gameState.phase);
          notify('The bot could not complete this decision. Use Retry bot to try again.');
          showMerylinRetry(); return;
        }
        debugRecorder.event('bot.decision', { type: event.data.decision.command.type, evaluated: event.data.decision.evaluated });
        merylinBotPacer.committed(performance.now());
        dispatch(event.data.decision.command, true);
      };
      merylinBotWorker.onerror = () => {
        merylinBotBusy = false; merylinBotWorker?.terminate(); merylinBotWorker = null;
        notify('The bot planner stopped. Use Retry bot to restart it.'); showMerylinRetry();
      };
    }
    merylinBotBusy = true; merylinBotRequestedState = gameState;
    merylinBotWorker.postMessage({ revision: ++merylinBotRevision, observation: observeMerylinMatch(gameState, 'P2') });
  }, delay);
}

function deferMerylinBotForPresentation() {
  merylinBotWaitingForPresentation = botActionPresentationActive(performance.now());
  return merylinBotWaitingForPresentation;
}

function resumeMerylinBotAfterPresentation(time: number) {
  if (merylinBotWaitingForPresentation && !botActionPresentationActive(time)) scheduleMerylinBot();
}

function showMerylinRetry() {
  const actions = byId('arenaActions');
  if (document.getElementById('retryMerylinBot')) return;
  const button = document.createElement('button'); button.id = 'retryMerylinBot'; button.textContent = 'Retry bot';
  button.onclick = () => { button.remove(); scheduleMerylinBot(); }; actions.append(button);
}
let localSeat: PlayerId | null = null;
let room: Room | null = null;
let selectedPerkMode = false;
type GameFormat = 'duel' | 'ffa' | 'bo3';
type OnlineLobbyState = { perkMode?: boolean; playerCount: number; requiredPlayerCount: 2 | 3; selections: Partial<Record<PlayerId, OnlineCharacter>>; characters: Partial<Record<PlayerId, OnlineCharacter>>; seriesCharacters?: Partial<Record<PlayerId, readonly [OnlineCharacter, OnlineCharacter]>>; seriesMode?: BestOfThreeMode | null; arena: string; mode: string; started: boolean };
let onlineLobbyState: OnlineLobbyState | null = null;
let tournamentFirstChoice: OnlineCharacter | null = null;
let roomIdAutoSelected = false;
const ROOM_ID_QUERY_PARAM = 'roomId';
const onlineSessions = new OnlineSessions(() => localStorage, () => sessionStorage);
let onlineConnectionPending = false;
let combatStackSelectionKey = '';
let selectedCombatCardIds = new Set<string>();
let combatStackSubmittedPlayerIds: PlayerId[] = [];
let hiddenQuestRewardId: string | null = null;
let actionQuestCollapsed = false;
let compactHandMode = false;
let turnHintsEnabled = true;
let actionPromptMarkup = '';
try { turnHintsEnabled = localStorage.getItem('gridfall.turnHints') !== 'off'; } catch { /* Storage may be unavailable. */ }
let announcedTurnKey = '';
let turnAnnouncementTimer = 0;
let hintsOpen = false;
let healthBarsVisible = true;
let perkLabelsVisible = true;
let hintsLanguage: 'en' | 'ru' = 'en';
let hintsTab: 'hints' | 'character' | 'damage' | 'hotkeys' = 'hints';
let discardViewerPlayerId: PlayerId | null = null;
let discardViewerKind: 'discard' | 'removed' = 'discard';
let weaverSelectingDiscard = false;
let weaverChoiceKey = '';
let narrativeChoiceKey = '';
let narrativeMinimized = false;
const selection = createActor(selectionMachine).start();
let selectedTestObjectId: string | null = null;
let selectedSpectreAttackOrigin: 'spectre' | 'replica' = 'spectre';
let pendingObjectAttackConfirmation: { confirm: () => void } | null = null;
let pendingQuickAttackTargetId: PlayerId | null = null;
let boardPointerPosition: { clientX: number; clientY: number } | null = null;
let quickAttackEligibilityCache: { state: GameState; targetId: PlayerId; cards: GameState['players'][PlayerId]['hand'] } | null = null;
type WizardPowerVisualIntent =
  | { kind: 'cast'; playerId: PlayerId; target: THREE.Vector3; hold: boolean; targetKind?: 'player' | 'object'; targetId?: string }
  | { kind: 'resolve'; playerId: PlayerId }
  | { kind: 'cancel'; playerId: PlayerId };
let pendingOnlineWizardPowerVisualIntent: WizardPowerVisualIntent | null = null;
type ObiWanPowerVisualIntent =
  | { kind: 'start'; playerId: PlayerId }
  | { kind: 'target'; playerId: PlayerId; target: THREE.Vector3; targetKind: 'player' | 'object'; targetId: string; resolves: boolean }
  | { kind: 'resolve'; playerId: PlayerId }
  | { kind: 'cancel'; playerId: PlayerId };
let pendingOnlineObiWanPowerVisualIntents: ObiWanPowerVisualIntent[] = [];
type OrkkVisualIntent = { playerId: PlayerId; animation: 'Encourage' | 'ShieldThrow'; target?: THREE.Vector3 };
let pendingOnlineOrkkVisualIntent: OrkkVisualIntent | null = null;
type SpectreVisualIntent = { playerId: PlayerId; animation: 'Fear' };
let pendingOnlineSpectreVisualIntent: SpectreVisualIntent | null = null;
let diagnosticSelectionKey = '';
selection.subscribe((snapshot) => {
  const selected = snapshot.context.selection;
  const key = `${selected.kind}:${'cardInstanceId' in selected ? selected.cardInstanceId : ''}`;
  if (key !== diagnosticSelectionKey) {
    diagnosticSelectionKey = key;
    debugRecorder.event('selection', selected);
  }
  if (pendingObjectAttackConfirmation) closeObjectAttackConfirmation();
  if (pendingQuickAttackTargetId) closeQuickAttackPopup();
  renderUI();
});

const lobby = byId('lobby');
const game = byId('game');
const assetLoading = byId('assetLoading');
const actionQuestPanel = document.createElement('aside');
actionQuestPanel.id = 'actionQuestPanel'; actionQuestPanel.className = 'action-quest-panel';
game.querySelector('.arena-frame')?.append(actionQuestPanel);
const mindTricksRevealPanel = document.createElement('section');
mindTricksRevealPanel.className = 'mind-tricks-reveal hidden';
mindTricksRevealPanel.setAttribute('aria-label', 'Mind Tricks revealed cards');
game.querySelector('.arena-frame')?.append(mindTricksRevealPanel);
const phaseRewardModal = document.createElement('div');
phaseRewardModal.id = 'phaseRewardModal'; phaseRewardModal.className = 'choice-modal hidden'; document.body.append(phaseRewardModal);
const boardEl = byId('board');
let nagrandNewTextures = false;
let visualPolishLoading = false;
const nagrandTextureButton = document.createElement('button');
nagrandTextureButton.type = 'button';
nagrandTextureButton.className = 'nagrand-texture-toggle hidden';
nagrandTextureButton.title = 'Switch Nagrand floor and tile textures (Ctrl+L)';
nagrandTextureButton.addEventListener('click', toggleNagrandTextures);
boardEl.parentElement?.append(nagrandTextureButton);
const pipeButtonControls = document.createElement('div');
pipeButtonControls.className = 'pipe-button-controls';
boardEl.parentElement?.append(pipeButtonControls);

function renderPipeButtonControls() {
  pipeButtonControls.replaceChildren();
  if (visualArena().id !== 'pipe') return;
  const actor = gameState.players[gameState.activePlayerId];
  if (mode === 'online' && localSeat !== actor.id) return;
  for (const object of gameState.objects) {
    if (object.kind !== 'pipe-button' || distance(actor.position, object.position) !== 1) continue;
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'pipe-button-control';
    control.textContent = `Use Action - Flood · ${cellLabel(object.position)}`;
    control.disabled = gameState.phase !== 'active' || actor.actionsRemaining <= 0;
    if (control.disabled) control.title = gameState.phase !== 'active' ? 'Finish the current choice before pressing the Flood Button.' : 'Use Action - Flood requires 1 Action.';
    control.addEventListener('click', () => dispatch({ type: 'press-pipe-button', playerId: actor.id, buttonId: object.id }));
    pipeButtonControls.append(control);
  }
}

function toggleNagrandTextures() {
  if (visualArena().id !== 'nagrand') return;
  if (polishedNagrandTiles('nagrand')) {
    notify('Turn off visual polish with Shift+V to compare the older texture options.');
    return;
  }
  nagrandNewTextures = !nagrandNewTextures;
  rebuildBoardGeometry(visualBoardWidth(), visualBoardHeight());
  sizeArenaFloor(visualBoardWidth(), visualBoardHeight());
  highlightCells();
  notify(nagrandNewTextures ? 'Nagrand: new stone tiles.' : 'Nagrand: original tiles.');
}

async function toggleVisualPolish() {
  if (visualPolishLoading) return;
  if (!visualPolish.enabled && polishedTilePreviewNeedsLoading()) {
    visualPolishLoading = true;
    notify('Loading Nagrand stone preview…');
    try {
      await loadPolishStone(renderer.capabilities.getMaxAnisotropy());
    } catch (error) {
      reportDiagnosticError('Visual polish texture failed to load.', error);
      notify('Stone preview could not load. Press Shift+V to retry.');
      return;
    } finally { visualPolishLoading = false; }
  }
  visualPolish.enabled = !visualPolish.enabled;
  applyArenaLightLevel();
  // Other arenas retain their exact tile meshes and materials during comparison.
  if (visualArena().id === 'nagrand') {
    rebuildBoardGeometry(visualBoardWidth(), visualBoardHeight());
    highlightCells();
  }
  notify(`Visual polish: ${visualPolish.enabled ? 'ON' : 'OFF'} · Shift+V${visualArena().id === 'pipe' ? ' (Pipe unchanged)' : ''}`);
}

function polishedTilePreviewNeedsLoading() {
  return visualPolish.tiles && visualArena().id === 'nagrand';
}

function toggleFilmicToneMapping() {
  filmicToneMapping.enabled = !filmicToneMapping.enabled;
  applyArenaLightLevel();
  notify(`Filmic tone mapping: ${filmicToneMapping.enabled ? 'ON' : 'OFF'} · Shift+B`);
}
const toast = byId('toast');
const centerNotice = byId('centerNotice');
const requiredDiscardNotice = byId('requiredDiscardNotice');
let lastPrivateNoticeId = '';
let centerNoticeTimer = 0;
const damageLogTab = document.createElement('button');
damageLogTab.id = 'damageLogTab';
damageLogTab.type = 'button';
damageLogTab.textContent = 'Damage Log';
document.querySelector('.hints-tabs')?.append(damageLogTab);
const hotkeysTab = document.createElement('button');
hotkeysTab.id = 'hotkeysTab';
hotkeysTab.type = 'button';
hotkeysTab.textContent = 'Hotkeys';
document.querySelector('.hints-tabs')?.append(hotkeysTab);
const interfaceObserver = new MutationObserver(() => {
  if (hintsLanguage === 'ru') applyInterfaceLanguage();
});
interfaceObserver.observe(app, { childList: true, subtree: true, characterData: true });

document.querySelector('#hotseat')!.addEventListener('click', () => showFormatSelect('hotseat'));
document.querySelector('#createRoom')!.addEventListener('click', () => showFormatSelect('online'));
document.querySelector('#joinRoom')!.addEventListener('click', () => connectOnline('join'));
document.querySelector('#openCharacterBrowser')!.addEventListener('click', () => {
  document.querySelector('.lobby-copy')?.classList.add('hidden');
  document.querySelector('.mode-grid')?.classList.add('hidden');
  const browser = document.querySelector('.character-browser');
  browser?.classList.remove('hidden');
  if (!characterPreviewRenderer) {
    setupCharacterPreview();
  }
  if (!characterPreviewModel) selectBrowserCharacter(browserCharacter);
  characterPreviewJohnCycleStartedAt = performance.now();
  resetCharacterPreviewMerylinCycle();
  if (characterPreviewModel?.userData.character === 'shinobi') resetObiWanMeditation(characterPreviewModel);
  browser?.scrollIntoView({ block: 'start' });
  // Rebuild render targets after layout has a real size; ResizeObserver callbacks
  // are not consistently delivered for this transition at every browser zoom.
  requestAnimationFrame(() => {
    resizeCharacterPreview();
    characterPreviewComposer?.render();
  });
});
document.querySelector('#closeCharacterBrowser')!.addEventListener('click', () => {
  document.querySelector('.character-browser')?.classList.add('hidden');
  document.querySelector('.lobby-copy')?.classList.remove('hidden');
  document.querySelector('.mode-grid')?.classList.remove('hidden');
  lobby.scrollIntoView({ block: 'start' });
});
mountStatisticsPanel(document.querySelector<HTMLElement>('#openStatistics')!);
document.querySelector('#openStatistics')!.addEventListener('click', () => { cameraKeys.clear(); });
document.querySelector('#freeMoveButton')!.addEventListener('click', () => dispatch({ type: 'free-move', playerId: actingPlayer() }));
document.querySelector('#activateConsumeButton')!.addEventListener('click', () => {
  const playerId = gameState.pendingManaChoice;
  if (!playerId) return;
  gameState.phase = 'choosing-mana-mode';
  renderUI();
});
document.querySelector('#guardButton')!.addEventListener('click', () => dispatch({ type: 'guard', playerId: actingPlayer() }));
document.querySelector('#dashButton')!.addEventListener('click', () => dispatch({ type: 'dash', playerId: actingPlayer() }));
document.querySelector('#hintsButton')!.addEventListener('click', () => { hintsOpen = true; renderHintsModal(); });
document.querySelector('#hintsClose')!.addEventListener('click', () => { hintsOpen = false; renderHintsModal(); });
document.querySelector('#hintsModal')!.addEventListener('click', (event) => { if (event.target === byId('hintsModal')) { hintsOpen = false; renderHintsModal(); } });
document.querySelector('#hintsLanguage')!.addEventListener('click', () => {
  hintsLanguage = hintsLanguage === 'en' ? 'ru' : 'en';
  document.documentElement.lang = hintsLanguage;
  if (!game.classList.contains('hidden')) renderUI();
  renderHintsModal();
  applyInterfaceLanguage();
});
document.querySelector('#hintsTab')!.addEventListener('click', () => { hintsTab = 'hints'; renderHintsModal(); });
document.querySelector('#characterTab')!.addEventListener('click', () => { hintsTab = 'character'; renderHintsModal(); });
damageLogTab.addEventListener('click', () => { hintsTab = 'damage'; renderHintsModal(); });
hotkeysTab.addEventListener('click', () => { hintsTab = 'hotkeys'; renderHintsModal(); });
document.querySelector('#discardClose')!.addEventListener('click', () => { discardViewerPlayerId = null; renderDiscardModal(); });
document.querySelector('#discardModal')!.addEventListener('click', (event) => { if (event.target === byId('discardModal')) { discardViewerPlayerId = null; renderDiscardModal(); } });
document.querySelector('#directPerkButton')!.addEventListener('click', () => {
  const selected = selection.getSnapshot().context.selection;
  if (selected.kind === 'perk') dispatch({ type: 'play-perk', playerId: actingPlayer(), cardInstanceId: selected.cardInstanceId, destination: 'direct' });
});
document.querySelector('#finishDanceButton')!.addEventListener('click', () => {
  if (gameState.phase === 'choosing-ray-of-fire-square') { dispatch({ type: 'cancel-targeting', playerId: actingPlayer() }); return; }
  if (gameState.players[actingPlayer()].fyrestarter?.stage === 'active') { dispatch({ type: 'fyrestarter-dash', playerId: actingPlayer(), use: false }); return; }
  if (gameState.phase === 'choosing-lens-push') dispatch({ type: 'lens-push', playerId: actingPlayer(), to: null });
  else if (gameState.lensPerk || gameState.lensSelection) dispatch({ type: 'cancel-targeting', playerId: actingPlayer() });
  else if ((gameState.phase as string) === 'choosing-yamato-move') dispatch({ type: 'yamato-move', playerId: actingPlayer(), to: null });
  else if (gameState.phase === 'choosing-lichdom-target') dispatch({ type: 'lichdom-decline-phylactery', playerId: actingPlayer() });
  else if ((gameState.phase as string) === 'choosing-dakkoth-phylactery-target' || (gameState.phase as string) === 'choosing-wreckna-phylactery-replace') dispatch({ type: 'wreckna-phylactery-decline', playerId: actingPlayer() });
  else dispatch({ type: 'end-dance', playerId: actingPlayer() });
});
document.querySelector('#cancelMovementButton')!.addEventListener('click', () => dispatch({ type: 'cancel-movement', playerId: actingPlayer() }));
document.querySelector('#mindTricksFinishButton')!.addEventListener('click', () => dispatch({ type: 'mind-tricks-finish', playerId: actingPlayer() }));
document.querySelector('#endTurn')!.addEventListener('click', requestEndTurn);
document.querySelector('#leaveGame')!.addEventListener('click', () => void leaveMatch());
document.querySelector('#objectAttackConfirmYes')!.addEventListener('click', () => {
  const pending = pendingObjectAttackConfirmation;
  closeObjectAttackConfirmation();
  pending?.confirm();
});
document.querySelector('#objectAttackConfirmNo')!.addEventListener('click', closeObjectAttackConfirmation);
document.addEventListener('pointerdown', (event) => {
  if (pendingObjectAttackConfirmation && !byId('objectAttackConfirm').contains(event.target as Node)) closeObjectAttackConfirmation();
  if (pendingQuickAttackTargetId && !byId('quickAttackPopup').contains(event.target as Node)) closeQuickAttackPopup();
});
const handPreviewRegion = byId('hand');
let cardPreviewCloseTimer: ReturnType<typeof setTimeout> | undefined;
byId('cardHoverPreview').addEventListener('pointerenter', () => clearTimeout(cardPreviewCloseTimer));
byId('cardHoverPreview').addEventListener('pointerleave', hideCardPreview);
installCardReferencePopup((id) => {
  const card = CARDS.find((candidate) => candidate.id === id)!;
  return `<article class="card ${cardVisualClass(card)}"><span>${card.kind.toUpperCase()} CARD</span><strong>${cardNameHtml(card, true)}</strong><div><b>${card.value}</b> ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></article>`;
});
handPreviewRegion.addEventListener('pointerover', (event) => {
  if (!compactHandMode || !(event.target instanceof Element)) return;
  const card = event.target.closest<HTMLElement>('.card');
  if (!card || (event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) return;
  showHandCardPreview(card, event);
});
handPreviewRegion.addEventListener('pointermove', (event) => {
  if (compactHandMode && event.target instanceof Element && event.target.closest('.card')) positionCardPreview(event);
});
handPreviewRegion.addEventListener('pointerout', (event) => {
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest<HTMLElement>('.card');
  if (!card || (event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) return;
  hideCardPreview(event);
});
// Keep src/hotkeys.ts in sync when changing these shortcuts.
window.addEventListener('keydown', (event) => {
  if (document.querySelector<HTMLDialogElement>('#statisticsDialog')?.open) return;
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || (event.target instanceof HTMLElement && event.target.isContentEditable)) return;
  // The diagnostics handler below owns these combinations; do not also Dash.
  if (event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && (event.code === 'KeyR' || event.code === 'KeyD')) return;
  if ((event.code === 'AltLeft' || event.code === 'AltRight') && !game.classList.contains('hidden')) {
    event.preventDefault();
    movementPreviewAltKeys.add(event.code);
    updateMovementPathPreview();
    return;
  }
  if (event.code === 'KeyD' && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
    event.preventDefault();
    if (!event.repeat) {
      cameraKeys.delete('KeyD');
      developerPanel.toggle();
    }
    return;
  }
  if (event.code === 'KeyZ' && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !game.classList.contains('hidden')) {
    event.preventDefault();
    if (!event.repeat && canLocalAct(actingPlayer())) {
      if (canUndoLastAction(gameState, actingPlayer())) dispatch({ type: 'undo-last-action', playerId: actingPlayer() });
      else notify('There is no movement or Perk available to undo.');
    }
    return;
  }
  if (event.code === 'KeyT' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !game.classList.contains('hidden')) {
    event.preventDefault();
    if (!event.repeat) {
      movementPreviewEnabled = !movementPreviewEnabled;
      updateMovementPathPreview();
      notify(`Movement path preview ${movementPreviewEnabled ? 'enabled' : 'disabled'}.`);
    }
    return;
  }
  if (event.code === 'KeyI' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !game.classList.contains('hidden')) {
    event.preventDefault();
    if (!event.repeat) toggleTurnHints();
    return;
  }
  if (!byId('endTurnReminder').classList.contains('hidden')) {
    if (event.code === 'Escape') { event.preventDefault(); closeEndTurnReminder(); }
    else if (event.code !== 'Tab' && event.code !== 'Enter' && event.code !== 'Space') event.preventDefault();
    return;
  }
  if (event.code === 'Tab' && !game.classList.contains('hidden') && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
    event.preventDefault();
    if (!event.repeat) {
      if (activeCombatSummary) {
        combatSummaryHidden = !combatSummaryHidden;
        renderCombatReveal();
      } else if (!gameState.combatReveal && lastCombatSummaryHtml) {
        lastCombatSummaryOpen = !lastCombatSummaryOpen;
        renderCombatReveal();
      }
    }
    return;
  }
  if (!event.repeat && !game.classList.contains('hidden') && !event.metaKey) {
    const digitMatch = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    const hotkeyNumber = digitMatch ? Number(digitMatch[1]) : 0;
    if (event.altKey && !event.ctrlKey && !event.shiftKey && hotkeyNumber > 0) {
      const handCard = byId('hand').querySelectorAll<HTMLButtonElement>(':scope > .card')[hotkeyNumber - 1];
      if (handCard && !handCard.disabled) {
        event.preventDefault();
        handCard.click();
        return;
      }
    } else if (!event.altKey && !event.ctrlKey && !event.shiftKey && hotkeyNumber >= 1 && hotkeyNumber <= 3) {
      const viewerId = actingPlayer();
      const echoSlot = document.querySelector<HTMLButtonElement>(`[data-echo-owner="${viewerId}"][data-echo-position="${hotkeyNumber}"]`);
      if (echoSlot && !echoSlot.disabled) {
        event.preventDefault();
        echoSlot.click();
        return;
      }
    }
  }
  if (event.code === 'Escape' && hintsOpen) {
    event.preventDefault(); hintsOpen = false; renderHintsModal(); return;
  }
  if (event.code === 'Escape' && discardViewerPlayerId) {
    event.preventDefault(); discardViewerPlayerId = null; renderDiscardModal(); return;
  }
  if (event.code === 'Escape' && pendingObjectAttackConfirmation) {
    event.preventDefault(); closeObjectAttackConfirmation(); return;
  }
  if (event.code === 'Escape' && pendingQuickAttackTargetId) {
    event.preventDefault(); closeQuickAttackPopup(); return;
  }
  if (event.code === 'Escape' && selectedTestObjectId) {
    event.preventDefault(); selectedTestObjectId = null; renderUI(); notify('Wooden Box movement cancelled.'); return;
  }
  if (event.code === 'Escape' && !canLocalAct(interactionPlayer(gameState))) return;
  if (gameState.combatReveal) {
    if (event.code === 'Space' || event.code === 'Escape') event.preventDefault();
    return;
  }
  const spectrePerkOrigin = (gameState as any).spectrePerkOrigin as { casterId: PlayerId; perkId: 'shadow-dagger' | 'relocate' | 'devour'; origin: 'spectre' | 'replica'; replicaId: string | null } | undefined;
  if (gameState.phase === 'choosing-spectre-perk-origin' && spectrePerkOrigin && canLocalAct(spectrePerkOrigin.casterId)) {
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault();
      const replicas = spectreReplicas(gameState, spectrePerkOrigin.casterId);
      const options: { origin: 'spectre' | 'replica'; replicaId: string | null }[] = [
        ...(spectrePerkOrigin.perkId === 'shadow-dagger' ? [{ origin: 'spectre' as const, replicaId: null }] : []),
        ...replicas.map((replica) => ({ origin: 'replica' as const, replicaId: replica.id })),
      ];
      const currentIndex = options.findIndex((option) => option.origin === spectrePerkOrigin.origin && option.replicaId === spectrePerkOrigin.replicaId);
      const next = options[(currentIndex + (event.code === 'ArrowLeft' ? options.length - 1 : 1)) % options.length];
      if (next) dispatch({ type: 'spectre-perk-origin-select', playerId: spectrePerkOrigin.casterId, origin: next.origin, replicaId: next.replicaId });
      return;
    }
    if (event.code === 'Enter') {
      event.preventDefault();
      dispatch({ type: 'spectre-perk-origin-confirm', playerId: spectrePerkOrigin.casterId });
      return;
    }
  }
  if (event.code === 'Escape' && gameState.phase === 'dance-through') {
    event.preventDefault();
    dispatch({ type: 'end-dance', playerId: gameState.activePlayerId });
    return;
  }
  if (event.code === 'Escape' && gameState.phase === 'mana-blast-offer' && gameState.pendingAttack?.feedSpiritOffered) {
    event.preventDefault();
    dispatch({ type: 'feed-spirit-decision', playerId: gameState.pendingAttack.defenderId, cardInstanceId: null });
    return;
  }
  const spectreStatusChoice = (gameState as any).spectreStatusChoice as { playerId: PlayerId; mode: 'relocate' | 'anguish' } | undefined;
  if (event.code === 'Escape' && gameState.phase === 'choosing-blessed-prayer-discard' && spectreStatusChoice?.mode === 'anguish') {
    event.preventDefault();
    dispatch({ type: 'spectre-status-choice', playerId: spectreStatusChoice.playerId, cardInstanceId: null });
    return;
  }
  if (event.code === 'Escape' && isWaitingForResolvedCardTarget()) {
    event.preventDefault();
    if (gameState.phase === 'choosing-wreckna-phylactery' || (gameState.phase as string) === 'choosing-wreckna-phylactery-replace' || ((gameState.phase as string) === 'choosing-dakkoth-phylactery-target' && (gameState as GameState & { dakkoth?: { replacementTombCost?: boolean } }).dakkoth?.replacementTombCost !== undefined)) {
      dispatch({ type: 'wreckna-phylactery-decline', playerId: actingPlayer() });
      return;
    }
    dispatch({ type: 'cancel-targeting', playerId: actingPlayer() });
    return;
  }
  if (event.code === 'Escape' && isWaitingForSelectedCardTarget()) {
    event.preventDefault();
    selection.send({ type: 'CLEAR' });
    notify('Card use cancelled.');
    return;
  }
  if (event.code === 'Escape' && (gameState.phase === 'choosing-fyrestarter-dash' || gameState.players[actingPlayer()].fyrestarter?.stage === 'active')) {
    event.preventDefault(); dispatch({ type: 'fyrestarter-dash', playerId: actingPlayer(), use: false }); return;
  }
  if (event.code === 'Escape' && ['choosing-dash-discard', 'dashing'].includes(gameState.phase)) {
    event.preventDefault();
    dispatch({ type: 'cancel-dash', playerId: actingPlayer() });
    return;
  }
  if (event.code === 'Space' && !game.classList.contains('hidden')) {
    event.preventDefault();
    if (!event.repeat) requestEndTurn();
  }
  if (event.code === 'KeyF' && !game.classList.contains('hidden')) {
    noteObiWanActivity(actingPlayer());
    const freeMoveButton = byId('freeMoveButton') as HTMLButtonElement;
    if (!freeMoveButton.disabled) {
      event.preventDefault();
      freeMoveButton.click();
    }
  }
  if (event.code === 'KeyG' && !game.classList.contains('hidden')) {
    const guardButton = byId('guardButton') as HTMLButtonElement;
    if (!guardButton.disabled) { event.preventDefault(); guardButton.click(); }
  }
  if (event.code === 'KeyR' && !game.classList.contains('hidden')) {
    const dashButton = byId('dashButton') as HTMLButtonElement;
    if (!dashButton.disabled) { event.preventDefault(); dashButton.click(); }
  }
  if (event.code === 'KeyH' && !game.classList.contains('hidden')) {
    event.preventDefault();
    healthBarsVisible = !healthBarsVisible;
    updateCharacterHealthBars();
    notify(`Character HP bars ${healthBarsVisible ? 'shown' : 'hidden'}.`);
  }
  if (event.code === 'KeyJ' && !game.classList.contains('hidden')) {
    event.preventDefault();
    perkLabelsVisible = !perkLabelsVisible;
    if (!perkLabelsVisible) clearPerkUseLabels();
    notify(`Perk labels ${perkLabelsVisible ? 'enabled' : 'disabled'}.`);
  }
  if (event.code === 'KeyK' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !game.classList.contains('hidden')) {
    event.preventDefault();
    toggleCompactHandMode();
  }
  if (event.code === 'KeyC' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && !game.classList.contains('hidden')) {
  const cancelMovementButton = byId('cancelMovementButton') as HTMLButtonElement;
    if (!cancelMovementButton.classList.contains('hidden') && !cancelMovementButton.disabled) { event.preventDefault(); cancelMovementButton.click(); }
  }
});

function isWaitingForResolvedCardTarget() {
  if (gameState.phase === 'choosing-ray-of-fire-square') return true;
  if (gameState.lensPerk) return true;
  if (gameState.lensSelection && (gameState.phase === 'choosing-lens-target' || gameState.phase === 'confirming-lens-destruction')) return true;
  if (gameState.phase === 'choosing-spectre-perk-origin' && Boolean((gameState as any).spectrePerkOrigin)) return true;
  if (gameState.phase === 'choosing-spirit-guardian-square' && (Boolean((gameState as GameState & { spiritGuardian?: unknown }).spiritGuardian) || Boolean((gameState as any).spectreReplicaPlacement))) return true;
  if (gameState.phase === 'choosing-arkane-arow-target' && Boolean((gameState as any).spectreShadow)) return true;
  if (gameState.phase === 'choosing-boomerang-target' && Boolean(gameState.boomerang)) return true;
  if (gameState.phase === 'choosing-fireball-target' && Boolean((gameState as any).fireball)) return true;
  if (gameState.phase === 'choosing-portal-target' && Boolean((gameState as any).portal)) return true;
  if (gameState.phase === 'wreckna-wisdom-offer' || gameState.phase === 'choosing-shadow-barter-discard' || gameState.phase === 'choosing-shadow-barter-tomb-square' || gameState.phase === 'choosing-test-phylactery-target' || gameState.phase === 'choosing-sacrifice-tomb-square' || gameState.phase === 'choosing-lichdom-target' || gameState.phase === 'choosing-wreckna-phylactery' || (gameState.phase as string) === 'choosing-wreckna-phylactery-replace' || gameState.phase === 'choosing-immortality-phylactery' || (gameState.phase as string).startsWith('choosing-dakkoth-') || (gameState.phase as string) === 'choosing-sap-target' || (gameState.phase as string).startsWith('choosing-necronomicon-') || (gameState.phase as string).startsWith('choosing-decay-')) return true;
  return ((gameState.phase === 'choosing-force-throw-target' || gameState.phase === 'choosing-force-throw-direction' || gameState.phase === 'choosing-kyk-target' || gameState.phase === 'choosing-kyk-direction') && Boolean(gameState.forceThrow)) || ((gameState.phase === 'choosing-magic-hand-target' || gameState.phase === 'choosing-magic-hand-direction') && Boolean(gameState.magicHand)) || ((gameState.phase === 'choosing-shizzle-destination' || (gameState.phase === 'shizzle-move' && gameState.shizzle?.started === false)) && Boolean(gameState.shizzle)) || (gameState.phase === 'choosing-force-pull-target' && Boolean(gameState.forcePull)) || (gameState.phase === 'choosing-arkane-arow-target' && Boolean(gameState.arkaneArow)) || ((gameState.phase === 'choosing-arm-da-wiz-choice' || gameState.phase === 'choosing-arm-da-wiz-create-payment' || gameState.phase === 'choosing-arm-da-wiz-target') && Boolean(gameState.armDaWiz)) || (gameState.phase === 'choosing-preparation-teleport' && Boolean(gameState.preparation)) || (gameState.phase === 'choosing-arcane-missle-target' && Boolean(gameState.arcaneMissle)) || (gameState.phase === 'choosing-chain-lightning-target' && Boolean(gameState.chainLightning)) || (gameState.phase === 'choosing-mind-tricks-discard' && gameState.mindTricks?.discarded === 0);
}

function isWaitingForSelectedCardTarget() {
  const selected = selection.getSnapshot().context.selection;
  return selected.kind === 'attack' || selected.kind === 'perk';
}

let expirationRequestFor = 0;
let combatAckRequestFor = 0;
let combatRevealWasVisible = false;
let pendingCounterspell: { from: THREE.Vector3; to: THREE.Vector3; empowered: boolean } | null = null;
const counterspellVisuals: CounterspellVisual[] = [];
let heldCounterspell: CounterspellVisual | null = null;
let pendingSpellblock: { defenderId: PlayerId; replicaId?: string; position: THREE.Vector3; attacker: THREE.Vector3; blockedDamage: number } | null = null;
let spellblockVisual: { effect: SpellblockVisual; defenderId: PlayerId; replicaId?: string } | null = null;
let pendingOracle: { defenderId: PlayerId; attacker: THREE.Vector3 } | null = null;
let oracleBlockVisual: OracleVisual | null = null;
const oracleRevealVisuals: OracleVisual[] = [];
const oracleCardPulses = new Map<string, { startsAt: number; order: number }>();
let oracleRevealPulseAt = -Infinity;

function syncOraclePresentation(previous: GameState, current: GameState) {
  const before = previous.pendingAttack as (NonNullable<GameState['pendingAttack']> & { oracleRevealedThisCombat?: boolean }) | null;
  const after = current.pendingAttack as typeof before;
  if (after?.oracleRevealedThisCombat && (!before?.oracleRevealedThisCombat || before.cardInstanceId !== after.cardInstanceId)) {
    const character = dummyGroups.get(after.defenderId);
    oracleRevealPulseAt = performance.now();
    if (character) oracleRevealVisuals.push(new OracleVisual(scene, character, oracleRevealPulseAt));
    const oracle = current.players[after.defenderId].hand.find(card => card.cardId === 'oracle');
    if (oracle) oracleCardPulses.set(oracle.instanceId, { startsAt: oracleRevealPulseAt, order: 0 });
  }
  if (previous.combatReveal?.defendCardId !== 'oracle' && current.combatReveal?.defendCardId !== 'oracle' && !pendingOracle && !oracleBlockVisual) return;
  let order = 0;
  for (const player of Object.values(current.players)) {
    const oldPlayer = previous.players[player.id];
    if (!oldPlayer) continue;
    for (const card of player.hand) {
      const oldCard = oldPlayer.hand.find(entry => entry.instanceId === card.instanceId);
      if (oldCard && !oldCard.revealedToOpponent && card.revealedToOpponent) {
        oracleCardPulses.set(card.instanceId, { startsAt: Infinity, order: order++ });
      }
    }
  }
}

function oraclePulseAttributes(instanceId: string) {
  const pulse = oracleCardPulses.get(instanceId);
  const now = performance.now();
  if (!pulse || !Number.isFinite(pulse.startsAt) || now > pulse.startsAt + pulse.order * 120 + 850) return '';
  return ` data-oracle-pulse="true" style="--oracle-delay:${pulse.startsAt + pulse.order * 120 - now}ms"`;
}
let pendingManaShield: { defenderId: PlayerId; replicaId?: string; position: THREE.Vector3 } | null = null;
let manaShieldVisual: { effect: ManaShieldVisual; defenderId: PlayerId; replicaId?: string } | null = null;
const storedManaShieldVisuals = new Map<PlayerId, ManaShieldVisual>();
let blockedCombatTargetId: PlayerId | null = null;
let forfeitedCombatTargetId: PlayerId | null = null;
let flurryCombatPosition: THREE.Vector3 | null = null;
let activeCombatSummary = false;
let combatSummaryHidden = false;
let lastCombatSummaryHtml = '';
let lastCombatSummaryOpen = false;
const POST_COMBAT_VISUAL_DELAY_MS = 500;
let postCombatVisualNotBefore = 0;
let postCombatIdleHoldActive = false;
let activeCombatVisualAttackId: string | null = null;
let completedCombatVisualAttackId: string | null = null;
let merylinCombatAttacker: { attackerId: PlayerId; defenderId: PlayerId; weapon: MerylinWeapon } | null = null;
let merylinCombatImpactPending = false;
type AttackImpactWait = { callbacks: Array<() => void>; fallbackAt: number; deadline: number };
const ATTACK_IMPACT_TIMEOUT_MS = 8000;
const merylinImpactWaits = new Map<PlayerId, AttackImpactWait>();
let obiWanCombatAttacker: { attackerId: PlayerId; defenderId: PlayerId; clip: ObiWanAttackClip } | null = null;
let obiWanCombatImpactPending = false;
const obiWanAttackImpactWaits = new Map<PlayerId, AttackImpactWait>();
type OrkkCombatAttack = { attackerId: PlayerId; defenderId: PlayerId; cardId: CardTypeId; shieldEquippedAtStart: boolean };
let orkkCombatAttacker: OrkkCombatAttack | null = null;
let deferredOrkkCombatAttack: (OrkkCombatAttack & { recallAnimationId: string }) | null = null;
let orkkCombatImpactPending = false;
const orkkAttackImpactWaits = new Map<PlayerId, AttackImpactWait>();
let johnCombatAttacker: { attackerId: PlayerId; defenderId: PlayerId; cardId: CardTypeId; attackerWasInSpiritForm: boolean } | null = null;
let johnCombatImpactPending = false;
let loganCombatAttacker: { attackerId: PlayerId; defenderId: PlayerId; cardId: LoganSpell; consume: boolean; secondBolt: boolean; target: THREE.Vector3 } | null = null;
let loganCombatImpactPending = false;
const loganAttackVisuals: (LoganAttackVisual | GrimoireCleanseVisual | SnowballEffectVisual | PreparationVisual)[] = [];
const loganPowerWaits = new Map<PlayerId, { launch: () => void; fallbackAt: number }>();
const loganCastingPlayers = new Set<PlayerId>();
const shizzleVisuals = new Map<THREE.Group, ShizzleVisual>();
let genericCombatImpactAt = 0;
let pendingFlurryAttack: { startsAt: number; start: () => void } | null = null;
type BlinkCombatPresentation = { defenderId: PlayerId; from: Cell; to: Cell; missed: boolean };
let blinkCombatPresentation: BlinkCombatPresentation | null = null;
let missedCombatCallout: { defenderId: PlayerId; from: Cell } | null = null;
function combatAnimationImpactPending() {
  return Boolean(pendingFlurryAttack) || merylinCombatImpactPending || obiWanCombatImpactPending || orkkCombatImpactPending || johnCombatImpactPending || loganCombatImpactPending || performance.now() < genericCombatImpactAt;
}
function combatImpactUiDeferred() {
  return Boolean(gameState.combatReveal) || combatAnimationImpactPending();
}
function pendingSpiritVisualAttack(playerId: PlayerId) {
  const pending = gameState.pendingAttack;
  // A returned Attack Card can be played again with the same instance id. Once
  // the prior pending combat disappears, allow that id to latch a future combat.
  if (!pending || pending.cardInstanceId !== completedCombatVisualAttackId) completedCombatVisualAttackId = null;
  return pending?.attackerId === playerId && pending.attackerWasInSpiritForm ? pending : undefined;
}
function resetCombatSummary() {
  for (const playerId of loganCastingPlayers) applyWizardPowerVisualIntent({ kind: 'cancel', playerId });
  loganCastingPlayers.clear();
  loganPowerWaits.clear();
  loganCombatAttacker = null;
  loganCombatImpactPending = false;
  for (const visual of loganAttackVisuals.splice(0)) {
    if (visual instanceof PreparationVisual) visual.dispose();
    else visual.stop();
  }
  pendingCounterspell = null;
  heldCounterspell = null;
  for (const visual of counterspellVisuals.splice(0)) visual.dispose();
  pendingSpellblock = null;
  pendingOracle = null;
  oracleBlockVisual?.dispose();
  oracleBlockVisual = null;
  for (const visual of oracleRevealVisuals.splice(0)) visual.dispose();
  oracleCardPulses.clear();
  oracleRevealPulseAt = -Infinity;
  spellblockVisual?.effect.dispose();
  spellblockVisual = null;
  pendingManaShield = null;
  manaShieldVisual?.effect.stop();
  manaShieldVisual = null;
  for (const effect of storedManaShieldVisuals.values()) effect.stop();
  storedManaShieldVisuals.clear();
  activeCombatSummary = false;
  combatSummaryHidden = false;
  lastCombatSummaryHtml = '';
  lastCombatSummaryOpen = false;
  combatRevealWasVisible = false;
  postCombatVisualNotBefore = 0;
  postCombatIdleHoldActive = false;
  activeCombatVisualAttackId = null;
  completedCombatVisualAttackId = null;
  merylinCombatAttacker = null;
  merylinCombatImpactPending = false;
  merylinImpactWaits.clear();
  obiWanCombatAttacker = null;
  obiWanCombatImpactPending = false;
  obiWanAttackImpactWaits.clear();
  clearCutThemLegsBlood();
  orkkCombatAttacker = null;
  deferredOrkkCombatAttack = null;
  orkkCombatImpactPending = false;
  orkkAttackImpactWaits.clear();
  completedObjectMovementAnimationIds.clear();
  johnCombatAttacker = null;
  johnCombatImpactPending = false;
  genericCombatImpactAt = 0;
  pendingFlurryAttack = null;
  blinkCombatPresentation = null;
  missedCombatCallout = null;
  combatDamageEventIds.clear();
  pendingCombatDamageVisuals.length = 0;
  blockedCombatTargetId = null;
  forfeitedCombatTargetId = null;
  flurryCombatPosition = null;
  clearFlurries();
  clearKamelot();
  clearBarbarian();
  clearWindwalker();
  clearCarian();
  johnCastWaits.clear();
  repentFireAnimations.forEach(({ fire }) => fire.dispose());
  repentFireAnimations.length = 0;
  completedAttackEffectAnimations.clear();
  for (const { effect } of johnBlessedBeams) effect.stop();
  johnBlessedBeams.length = 0;
  pendingMindBlastCastEvents.clear();
}
function submitOnlineCombatAcknowledgement(revealExpiresAt: number) {
  if (!localSeat || combatAckRequestFor === revealExpiresAt) return;
  combatAckRequestFor = revealExpiresAt;
  dispatch({ type: 'ack-combat', playerId: localSeat, combatExpiresAt: revealExpiresAt });
}
window.setInterval(() => {
  const reveal = gameState.combatReveal;
  if (!reveal) { expirationRequestFor = 0; combatAckRequestFor = 0; return; }
  const countdown = document.querySelector<HTMLElement>('#combatRevealModal .combat-countdown b');
  if (countdown) countdown.textContent = String(Math.max(0, Math.ceil((reveal.expiresAt - Date.now()) / 1000)));
  if (Date.now() < reveal.expiresAt || expirationRequestFor === reveal.expiresAt) return;
  expirationRequestFor = reveal.expiresAt;
  if (mode === 'online') submitOnlineCombatAcknowledgement(reveal.expiresAt);
  else acknowledgeCombatReveal();
}, 250);

function showFormatSelect(flow: 'hotseat' | 'online') {
  const panel = byId('onlineWaiting');
  panel.classList.remove('hidden');
  document.querySelector('.mode-grid')?.classList.add('hidden');
  panel.innerHTML = `<p class="eyebrow">${flow === 'hotseat' ? 'Hotseat' : 'Multiplayer'}</p><h2>Choose Game Format</h2><div class="character-choices"><button data-format="duel"><strong>1 versus 1</strong><small>One match · 2 Players</small></button><button data-format="bo3"><strong>Best-of-Three</strong><small>1 versus 1 or The Tournament · up to 3 matches</small></button><button data-format="ffa"><strong>Free For All</strong><small>Lordaeron Arena · 3 Players</small></button></div>`;
  panel.querySelectorAll<HTMLButtonElement>('[data-format]').forEach((button) => button.addEventListener('click', () => {
    const format = button.dataset.format as GameFormat;
    if (format === 'bo3') showBestOfThreeModeSelect(flow);
    else if (flow === 'online' && format === 'duel') showOnlineArenaSelect();
    else if (flow === 'online') void connectOnline('create', format);
    else if (format === 'duel') showHotseatArenaSelect();
    else showHotseatCharacterSelect(format, 'nagrand');
  }));
}

type OnlineCharacter = 'shinobi' | 'orkk' | 'magician' | 'john-christ' | 'spectre' | 'wreckna' | 'merylin' | 'fyrebanks';
type SelectableCharacter = OnlineCharacter | 'kazka';
type HotseatCharacter = SelectableCharacter;
type HotseatOpponent = HotseatCharacter | 'dummy';
type HotseatArena = 'nagrand' | 'trench' | 'pipe';
const KAZKA_TRAIT_DESCRIPTION = "Record each Character's Square and HP at the start of their turn. When they leave that Square, a Hologram remains until their next turn, or until they end their turn back there. Narrative effects may target Kazka or a visible enemy within her Attack Range: return a character to their recorded Square, revert their HP, or copy the top Card of an enemy's Removed Deck into that enemy's Hand. Each enemy has a Removed Deck for negative Status Cards Removed during play. Once per Round, at the end of a turn after an enemy has added at least 3 more Cards since their last Choice Event, that enemy chooses: lose 1 HP and draw 1 Card, or discard 1 Card. Kazka gains 1 HP if they draw, or draws 1 Card if they discard.";
const CHARACTER_SELECT_INFO: Record<HotseatCharacter, { name: string; title?: string; hp: number; movement: number; attackRange: number; trait: string; traitIcon: GameIconName; traitDescription: string }> = {
  shinobi: { name: 'Obi Wan Shinobi', hp: 20, movement: 2, attackRange: 1, trait: 'Lightsaber', traitIcon: 'lightsaber', traitDescription: "If Shinobi did not move during his turn, gain +1 ATT, +1 DEF, and +1 MOV until the end of his next turn. Movement caused by Shinobi's own Attack or Defence does not prevent this trait." },
  orkk: { name: 'Da Orkk', hp: 24, movement: 3, attackRange: 1, trait: 'Rage', traitIcon: 'rage', traitDescription: "Gain 1 Rage when Da Orkk takes damage from a card or action, at most once per overall effect. Burning Cards resolved together during Dash or at turn end grant at most 1 Rage in total, even with Double! active. At the start of his turn, gain 1 Rage if his Shield is not equipped, he has 0 Rage, and his trait is not blocked. Attack Cards gain the full bonus from all Rage and consume the applied stacks after combat, except when attacking an Object. Remove 1 Rage at turn end." },
  magician: { name: 'Long Hat Logan', hp: 17, movement: 3, attackRange: 2, trait: 'Classic Wizardry', traitIcon: 'magic', traitDescription: 'Generate 1 Mana after resolving an Attack or Perk spell, up to 3. At 3 Mana, Logan may Consume it at the start of his turn to gain +1 Attack Range and enable advanced spell effects until turn end.' },
  'john-christ': { name: 'John Christ', hp: 14, movement: 3, attackRange: 3, trait: 'Possessed', traitIcon: 'spirit', traitDescription: 'After receiving Damage, enter Spirit Form: +2 ATT, movement Range 1, melee Attack Range 1, and movement through enemies and Objects. Each entry adds the unique, Hand-only Judgement Attack Card if it is not already held; unused Judgement is Removed at turn end. An Attack started in Spirit Form ends the Form only after all combat effects and choices resolve; otherwise, leave at turn end. Leaving restores Attack Range 3. Blessing Cards create Stoic Shell.' },
  spectre: { name: 'Spectre', hp: 16, movement: 3, attackRange: 1, trait: 'Replica', traitIcon: 'replica', traitDescription: 'Create immobile replicas. Spectre and her replicas share Hand, Actions, HP, modifiers, and combat; any body may originate melee Attacks, while positional effects use the body involved.' },
  wreckna: { name: 'Wreckna', hp: 15, movement: 2, attackRange: 2, trait: 'Phylactery · Entombed', traitIcon: 'skull', traitDescription: 'Infuse Objects with Wreckna’s undead Soul to empower Attack, Defend, or Perk Cards. While any Phylactery exists, Damage cannot reduce Wreckna below 1 HP, but the attacker still receives full post-match Damage credit. Spend 2 MOV to enter a Tomb; restore 1 HP when beginning a turn inside it.' },
  merylin: { name: 'Merylin Pendragon', hp: 20, movement: 2, attackRange: 1, trait: 'Swordcraft', traitIcon: 'attack', traitDescription: 'Summon swords from other realms through Card and Perk effects. Summon enables one Attack Card and is consumed when that Attack is used.' },
  kazka: { name: 'Kazka', title: 'The Narrator', hp: 18, movement: 2, attackRange: 3, trait: 'Weaver of Stories', traitIcon: 'weaver', traitDescription: KAZKA_TRAIT_DESCRIPTION },
  fyrebanks: { name: 'Fyrebanks', title: 'Fire Mage', hp: 16, movement: 2, attackRange: 2, trait: 'Focus Lens · Pyro Charges', traitIcon: 'focus-lens', traitDescription: `${FOCUS_LENS_DESCRIPTION} ${PYRO_CHARGES_DESCRIPTION}` },
};
const ONLINE_CHARACTER_ORDER: OnlineCharacter[] = ['shinobi', 'orkk', 'magician', 'john-christ', 'spectre', 'wreckna', 'merylin', 'fyrebanks'];
const CHARACTER_BROWSER_ORDER: SelectableCharacter[] = [...STARTUP_CHARACTERS];
function characterSelectButton(character: HotseatCharacter, dataAttribute: 'data-hotseat-character' | 'data-character', disabled = false, selectionFrames = ''): string {
  const info = CHARACTER_SELECT_INFO[character];
  const portrait = characterProfile(character);
  const portraitMarkup = portrait ? `<img src="${portrait}" alt="" draggable="false">` : '';
  const trait = info.trait ? `<small class="character-trait-stat"><span class="character-select-trait-icon" tabindex="0" aria-label="${info.trait}: ${info.traitDescription}">${gameIcon(info.traitIcon)}<span class="character-select-trait-tooltip"><b>${info.trait}</b>${info.traitDescription}</span></span><span>${info.trait}</span></small>` : '<small class="character-trait-stat">TRAIT COMING LATER</small>';
  return `<button class="character-choice-card" data-profile-character="${character}" ${dataAttribute}="${character}" ${disabled ? 'disabled' : ''}>${selectionFrames}<strong>${info.name}${info.title ? ` · ${info.title}` : ''}</strong><span class="character-choice-layout"><span class="character-choice-portrait" aria-hidden="true">${portraitMarkup}</span><span class="character-core-stats"><small><b>${info.hp}</b> MAX HP</small><small><b>${info.movement}</b> MOV</small><small><b>${info.attackRange}</b> ${character === 'merylin' ? 'MELEE' : 'ATT RANGE'}</small>${trait}</span></span></button>`;
}

function dummySelectButton(): string {
  return `<button class="character-choice-card" data-hotseat-opponent="dummy"><strong>Test Dummy</strong><span class="character-choice-layout"><span class="character-choice-portrait" aria-hidden="true"></span><span class="character-core-stats"><small><b>20</b> MAX HP</small><small><b>2</b> MOV</small><small><b>2</b> ATT RANGE</small><small class="character-trait-stat"><span>TRAINING OPPONENT</span></small></span></span></button>`;
}

function showHotseatArenaSelect() {
  const panel = byId('onlineWaiting');
  panel.innerHTML = arenaSelectMarkup('hotseat');
  panel.querySelectorAll<HTMLButtonElement>('[data-hotseat-arena]').forEach((button) => button.addEventListener('click', () => showHotseatCharacterSelect('duel', button.dataset.hotseatArena as HotseatArena)));
  panel.querySelector<HTMLButtonElement>('#backToFormat')!.addEventListener('click', () => showFormatSelect('hotseat'));
}

function showOnlineArenaSelect() {
  const panel = byId('onlineWaiting');
  panel.innerHTML = arenaSelectMarkup('online');
  panel.querySelectorAll<HTMLButtonElement>('[data-online-arena]').forEach((button) => button.addEventListener('click', () => void connectOnline('create', 'duel', button.dataset.onlineArena as HotseatArena)));
  panel.querySelector<HTMLButtonElement>('#backToOnlineFormat')!.addEventListener('click', () => showFormatSelect('online'));
}

function showHotseatCharacterSelect(format: GameFormat, arena: HotseatArena = 'nagrand', seriesMode?: BestOfThreeMode) {
  const panel = byId('onlineWaiting');
  const arenaName = seriesMode ? 'RANDOM ARENA ORDER' : format === 'ffa' ? 'LORDAERON ARENA' : arena === 'trench' ? 'THE TRENCH' : arena === 'pipe' ? 'THE PIPE' : 'NAGRAND ARENA';
  panel.innerHTML = `<p class="eyebrow">Hotseat · ${arenaName}</p><h2>Choose your Character</h2><p>${format === 'duel' ? 'Step 1 of 2 · Choose Player 1.' : 'Choose Player 1 for the three-player test.'}</p><div class="character-choices">${CHARACTER_BROWSER_ORDER.map((character) => characterSelectButton(character, 'data-hotseat-character')).join('')}</div>`;
  renderPerkModeSwitch(panel);
  panel.querySelectorAll<HTMLButtonElement>('[data-hotseat-character]').forEach((button) => button.addEventListener('click', () => {
    const character = button.dataset.hotseatCharacter as HotseatCharacter;
    if (format === 'duel') showHotseatOpponentSelect(character, arena, seriesMode);
    else startHotseat(character, format, 'dummy', arena);
  }));
}

function showHotseatOpponentSelect(playerCharacter: HotseatCharacter, arena: HotseatArena, seriesMode?: BestOfThreeMode) {
  const panel = byId('onlineWaiting');
  const playerName = CHARACTER_SELECT_INFO[playerCharacter].name;
  const arenaName = seriesMode ? 'RANDOM ARENA ORDER' : arena === 'trench' ? 'THE TRENCH' : arena === 'pipe' ? 'THE PIPE' : 'NAGRAND ARENA';
  panel.innerHTML = `<p class="eyebrow">HOTSEAT DUEL · ${arenaName}</p><h2>Choose the Enemy</h2><p>Step 2 of 2 · ${playerName} will fight a training Dummy or a character controlled by Player 2.</p><div class="character-choices">${dummySelectButton()}${CHARACTER_BROWSER_ORDER.map((character) => characterSelectButton(character, 'data-hotseat-character')).join('')}</div><button class="lobby-back-button" id="backToPlayerCharacter" type="button">Back to Player 1</button>`;
  const dummyButton = panel.querySelector<HTMLButtonElement>('[data-hotseat-opponent="dummy"]')!;
  renderPerkModeSwitch(panel);
  if (seriesMode) {
    dummyButton.remove();
    panel.querySelectorAll('p')[1]!.textContent = `Step 2 of 2 · Choose the Character controlled by Player 2 against ${playerName}.`;
  }
  if (!seriesMode) dummyButton.addEventListener('click', () => startHotseat(playerCharacter, 'duel', 'dummy', arena));
  if (!seriesMode && arena === 'nagrand') {
    for (const character of ['orkk', 'merylin'] as const) {
      const name = character === 'orkk' ? 'Da Orkk' : 'Merylin';
      const bot = document.createElement('button'); bot.className = 'character-choice-card';
      bot.innerHTML = `<strong>${name} · Tactical Bot</strong><small>Single player · Nagrand · Standard mode</small><p>Play against ${name}. The bot cannot see your hidden Hand or unrevealed Attack.</p>`;
      bot.onclick = () => {
        const state = createHotseatTestState(false, playerCharacter, 2, character);
        state.players.P2.name = `${name} · Bot`; startHotseatState(state, true);
      };
      panel.querySelector('.character-choices')!.prepend(bot);
    }
  }
  panel.querySelectorAll<HTMLButtonElement>('[data-hotseat-character]').forEach((button) => button.addEventListener('click', () => {
    const opponent = button.dataset.hotseatCharacter as HotseatCharacter;
    if (seriesMode) startHotseatSeries(seriesMode, { P1: [playerCharacter, playerCharacter], P2: [opponent, opponent] });
    else startHotseat(playerCharacter, 'duel', opponent, arena);
  }));
  panel.querySelector<HTMLButtonElement>('#backToPlayerCharacter')!.addEventListener('click', () => showHotseatCharacterSelect('duel', arena, seriesMode));
}

function showHotseatTournamentSelect(selected: HotseatCharacter[] = []) {
  const panel = byId('onlineWaiting');
  const steps = ['Player 1 · Match 1', 'Player 1 · Match 2', 'Player 2 · Match 1', 'Player 2 · Match 2'];
  const usedThisPlayer = selected.length === 1 ? selected[0] : selected.length === 3 ? selected[2] : null;
  panel.innerHTML = `<p class="eyebrow">BEST-OF-THREE · THE TOURNAMENT</p><h2>Choose ${steps[selected.length]}</h2><p>Each Player chooses two different Characters. The winner of each match keeps that Character for a deciding third match.</p><div class="character-choices">${CHARACTER_BROWSER_ORDER.map((character) => characterSelectButton(character, 'data-hotseat-character', character === usedThisPlayer)).join('')}</div><button class="lobby-back-button" id="backTournament" type="button">Back</button>`;
  renderPerkModeSwitch(panel);
  panel.querySelectorAll<HTMLButtonElement>('[data-hotseat-character]').forEach((button) => button.addEventListener('click', () => {
    const next = [...selected, button.dataset.hotseatCharacter as HotseatCharacter];
    if (next.length < 4) showHotseatTournamentSelect(next);
    else startHotseatSeries('tournament', { P1: [next[0], next[1]], P2: [next[2], next[3]] });
  }));
  panel.querySelector<HTMLButtonElement>('#backTournament')!.addEventListener('click', () => selected.length ? showHotseatTournamentSelect(selected.slice(0, -1)) : showBestOfThreeModeSelect('hotseat'));
}

function startHotseatSeries(seriesMode: BestOfThreeMode, characters: Record<'P1' | 'P2', readonly [HotseatCharacter, HotseatCharacter]>) {
  const state = createBestOfThreeState(seriesMode, characters, true, selectedPerkMode);
  startHotseatState(state);
}

function startHotseat(character: HotseatCharacter, format: GameFormat, opponentCharacter: HotseatOpponent = 'dummy', arena: HotseatArena = 'nagrand') {
  const state = format === 'duel' && arena === 'pipe'
    ? createPipeTestState(false, character, opponentCharacter)
    : format === 'duel' && arena === 'trench'
    ? createTrenchTestState(false, character, opponentCharacter)
    : createHotseatTestState(false, character, format === 'ffa' ? 3 : 2, opponentCharacter);
  if (selectedPerkMode) enablePerkMode(state);
  startHotseatState(state);
}

function startHotseatState(state: GameState, bot = false) {
  void trackGameAssetPreparation(prepareGameResources(
    (state as GameState & { arenaId?: string }).arenaId ?? (Object.keys(state.players).length > 2 ? 'lordaeron' : 'nagrand'),
    Object.values(state.players).map(player => player.character),
  ).then(() => enterHotseatState(state, bot)), true).catch(error => reportDiagnosticError('Could not prepare match resources.', error));
}

function enterHotseatState(state: GameState, bot = false) {
  resetCombatSummary();
  mode = 'hotseat';
  merylinBotEnabled = bot;
  merylinBotPacer.reset(); merylinBotPacingState = null;
  merylinBotBusy = false; merylinBotRequestedState = null; merylinBotRevision++;
  merylinBotWorker?.terminate(); merylinBotWorker = null;
  localSeat = null;
  gameState = state;
  (gameState as GameState & { simultaneousCombatStack?: boolean }).simultaneousCombatStack = true;
  debugRecorder.start({ mode, build: __GRIDFALL_BUILD__, botMatch: bot ? {
    players: Object.values(state.players).map(player => ({ playerId: player.id, character: player.character,
      controller: player.id === 'P2' ? 'bot' : 'human' })),
  } : undefined });
  resetDiagnosticObservations();
  debugRecorder.state(gameState);
  const startedArenaId = visualArena().id;
  lightingArenaId = startedArenaId;
  setArenaLightingDefaults();
  boardVisualKey = '';
  fittedArenaKey = '';
  lobby.classList.add('hidden');
  game.classList.remove('hidden');
  byId('connection').classList.remove('reconnecting', 'disconnected');
  byId('connection').textContent = '';
  renderAll();
  requestAnimationFrame(() => {
    resize();
    fitCameraToArena(visualBoardWidth(), visualBoardHeight(), true);
  });
}

function multiplayerRoomUrl(roomId: string) {
  const url = new URL(location.href);
  url.searchParams.set(ROOM_ID_QUERY_PARAM, roomId);
  return url.toString();
}

function updateRoomUrl(roomId: string | null) {
  const url = new URL(location.href);
  if (roomId) url.searchParams.set(ROOM_ID_QUERY_PARAM, roomId);
  else url.searchParams.delete(ROOM_ID_QUERY_PARAM);
  history.replaceState(null, '', url);
}

async function leaveMatch() {
  disposeLobbyModelPreviews();
  debugRecorder.event('match.leave-requested', { mode });
  debugRecorder.state(gameState);
  debugRecorder.finishBotGame('abandoned');
  if (room) {
    onlineSessions.forget(room.roomId, room.reconnectionToken);
    updateRoomUrl(null);
    // The SDK's leave promise never resolves for an already closed socket.
    // A half-open connection must not trap the player on this screen either.
    if (room.connection.isOpen) {
      let leaveTimeout: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        room.leave().catch(() => undefined),
        new Promise<void>(resolve => { leaveTimeout = setTimeout(resolve, 1500); }),
      ]).finally(() => clearTimeout(leaveTimeout));
    }
  }
  location.reload();
}

async function connectOnline(action: 'create' | 'join', format: GameFormat = 'duel', arena: HotseatArena = 'nagrand', preferSavedSession = false, seriesMode: BestOfThreeMode = 'duel') {
  if (onlineConnectionPending) return;
  onlineConnectionPending = true;
  debugRecorder.start({ mode: 'online', action, format, arena, seriesMode, build: __GRIDFALL_BUILD__ });
  resetDiagnosticObservations();
  debugRecorder.event('network.connect-requested', { action, preferSavedSession });
  try {
    roomIdAutoSelected = false;
    tournamentFirstChoice = null;
    const endpoint = location.port === '5173' ? `ws://${location.hostname}:2567` : `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
    const client = new Client(endpoint);
    const password = (document.querySelector<HTMLInputElement>('#password')!).value;
    if (action === 'create') {
      room = await client.create('duel', { password, format, arena, seriesMode });
      (document.querySelector<HTMLInputElement>('#roomId')!).value = room.roomId;
    } else {
      const roomId = (document.querySelector<HTMLInputElement>('#roomId')!).value.trim();
      if (!roomId) return notify('Enter a room ID first.');
      const savedToken = onlineSessions.read(roomId);
      if (savedToken) {
        try {
          room = await client.reconnect(savedToken);
        } catch (error) {
          debugRecorder.event('network.saved-session-rejected', { error: error instanceof Error ? error.message : String(error) });
          // A transient failure must not destroy the only proof of seat ownership
          // or silently join a different seat. The same link can be retried.
          throw new Error('Could not restore your session. Try the room link again. Your saved session has been kept.', { cause: error });
        }
      } else {
        room = await client.joinById(roomId, { password });
      }
    }
    const connectedRoom = room;
    mode = 'online';
    debugRecorder.event('network.connected', { roomId: room.roomId, sessionId: room.sessionId });
    debugRecorder.attachRoom(room);
    resetCombatSummary();
    updateRoomUrl(room.roomId);
    trackOnlineSession(room, onlineSessions);
    room.onMessage('seat', (seat: PlayerId) => { debugRecorder.event('network.seat', seat); localSeat = seat; renderAll(); });
    room.onMessage('character-activity', (event: { playerId: PlayerId }) => { debugRecorder.event('network.character-activity', event); noteObiWanActivity(event.playerId); });
    room.onMessage('lobby-state', (state: OnlineLobbyState) => {
      debugRecorder.event('network.lobby-state', state);
      const previousState = onlineLobbyState;
      onlineLobbyState = state;
      if (previousState && sameLobbyExceptSelections(previousState, state)) renderOnlineSelectionFrames();
      else renderOnlineLobby();
    });
    room.onMessage('combat-stack-status', (state: { submittedPlayerIds: PlayerId[] }) => { debugRecorder.event('network.combat-stack-status', state); combatStackSubmittedPlayerIds = state.submittedPlayerIds; renderCombatReveal(); });
    room.onMessage('orkk-action', (event: OrkkActionEvent) => {
      debugRecorder.event('network.orkk-action', event);
      pendingOnlineOrkkVisualIntent = orkkVisualIntentForAction(event);
    });
    room.onMessage('wizard-action', (event: WizardActionEvent) => {
      debugRecorder.event('network.wizard-action', event);
      pendingOnlineWizardPowerVisualIntent = wizardPowerVisualIntentForAction(event);
    });
    room.onMessage('force-power-action', (event: ForcePowerActionEvent) => {
      debugRecorder.event('network.force-power-action', event);
      pendingOnlineObiWanPowerVisualIntents.push(obiWanPowerVisualIntentForAction(event));
    });
    room.onMessage('spectre-action', (event: SpectreActionEvent) => {
      debugRecorder.event('network.spectre-action', event);
      pendingOnlineSpectreVisualIntent = spectreVisualIntentForAction(event);
    });
    room.onMessage('perk-used', (event: PerkUseEvent) => { debugRecorder.event('network.perk-used', event); spawnPerkUseLabel(event); });
    let matchLoadToken = 0;
    let acknowledgedLoadToken = 0;
    let releaseMatchWait: (() => void) | undefined;
    room.onMessage('match-loading', (loading: { token: number; pendingSeats: PlayerId[] }) => {
      if (loading.token < matchLoadToken) return;
      matchLoadToken = loading.token;
      if (loading.pendingSeats.length > 0 && !releaseMatchWait) {
        void trackGameAssetPreparation(new Promise<void>(resolve => { releaseMatchWait = resolve; }), true);
      } else if (loading.pendingSeats.length === 0) {
        setAssetPreparationStatus();
        releaseMatchWait?.();
        releaseMatchWait = undefined;
      }
    });
    const applyOnlineState = (state: GameState) => {
      const stateStartedAt = performance.now();
      const enteringBattle = game.classList.contains('hidden');
      if (enteringBattle) disposeLobbyModelPreviews();
      const previousArenaId = visualArena().id;
      const previousBoardSize = gameState.boardSize;
      const previousGameState = gameState;
      gameState = normalizeOnlineState(state);
      for (const [playerId, stepsBefore] of pendingOnlineDanceSteps) {
        if (gameState.phase !== 'dance-through' || gameState.danceThrough?.playerId !== playerId
          || gameState.danceThrough.stepsRemaining !== stepsBefore) pendingOnlineDanceSteps.delete(playerId);
      }
      debugRecorder.state(gameState);
      if (!enteringBattle) syncOraclePresentation(previousGameState, gameState);
      if ((gameState.perkUndoRevision ?? 0) !== (previousGameState.perkUndoRevision ?? 0)) resetPerkUndoVisuals();
      const seriesMatchChanged = Boolean(previousGameState.series && previousGameState.phase === 'finished' && gameState.phase !== 'finished');
      if (seriesMatchChanged) resetSeriesMatchVisuals();
      else startResolvedFireSpell(previousGameState, gameState);
      const arenaChanged = previousArenaId !== visualArena().id || previousBoardSize !== gameState.boardSize;
      const shouldFitCamera = enteringBattle || arenaChanged;
      if (gameState.phase !== 'choosing-combat-stack') { combatStackSelectionKey = ''; selectedCombatCardIds.clear(); combatStackSubmittedPlayerIds = []; }
      const onlineArena = visualArena();
      if (enteringBattle || arenaChanged) {
        lightingArenaId = onlineArena.id;
        setArenaLightingDefaults();
        boardVisualKey = '';
        fittedArenaKey = '';
      }
      selection.send({ type: 'CLEAR' });
      const powerVisualIntent = pendingOnlineWizardPowerVisualIntent;
      pendingOnlineWizardPowerVisualIntent = null;
      const obiWanPowerVisualIntents = pendingOnlineObiWanPowerVisualIntents;
      pendingOnlineObiWanPowerVisualIntents = [];
      const orkkVisualIntent = pendingOnlineOrkkVisualIntent;
      pendingOnlineOrkkVisualIntent = null;
      const spectreVisualIntent = pendingOnlineSpectreVisualIntent;
      pendingOnlineSpectreVisualIntent = null;
      if (orkkVisualIntent) applyOrkkVisualIntent(orkkVisualIntent);
      lobby.classList.add('hidden'); game.classList.remove('hidden'); renderAll();
      if (powerVisualIntent) applyWizardPowerVisualIntent(powerVisualIntent);
      obiWanPowerVisualIntents.forEach(applyObiWanPowerVisualIntent);
      if (spectreVisualIntent) applySpectreVisualIntent(spectreVisualIntent);
      if (shouldFitCamera) requestAnimationFrame(() => {
        resize();
        fitCameraToArena(visualBoardWidth(), visualBoardHeight(), true);
      });
      const totalMs = performance.now() - stateStartedAt;
      if (totalMs >= 12) debugRecorder.event('network.state-work', { totalMs: Math.round(totalMs * 100) / 100 });
    };
    const resourceSelection = (state: GameState) => ({
      arena: (state as GameState & { arenaId?: string }).arenaId ?? (Object.keys(state.players).length > 2 ? 'lordaeron' : 'nagrand'),
      characters: Object.values(state.players).map(player => player.character),
    });
    let queuedState: GameState | undefined;
    let preparingState = false;
    room.onMessage('state', (state: GameState) => {
      if (preparingState) { queuedState = state; return; }
      const resources = resourceSelection(state);
      const previousResources = resourceSelection(gameState);
      const needsPreparation = game.classList.contains('hidden') || matchLoadToken !== acknowledgedLoadToken
        || JSON.stringify(resources) !== JSON.stringify(previousResources);
      if (!needsPreparation) { applyOnlineState(state); return; }
      preparingState = true;
      queuedState = state;
      void trackGameAssetPreparation((async () => {
        while (queuedState) {
          const next = queuedState;
          queuedState = undefined;
          const required = resourceSelection(next);
          await prepareGameResources(required.arena, required.characters);
          if (queuedState) continue;
          if (room !== connectedRoom) return;
          applyOnlineState(next);
          await new Promise(resolve => setTimeout(resolve, 0));
          await prepareVisibleGameGraphics();
        }
        acknowledgedLoadToken = matchLoadToken;
        if (matchLoadToken) connectedRoom.send('assets-ready', { token: matchLoadToken });
        if (releaseMatchWait) setAssetPreparationStatus('Waiting for other Players to finish loading…');
      })(), true).catch(error => reportDiagnosticError('Could not prepare online match resources.', error)).finally(() => { preparingState = false; });
    });
    room.onMessage('error', (message: string) => {
      debugRecorder.event('network.command-rejected', { message });
      pendingOnlineWizardPowerVisualIntent = null;
      pendingOnlineObiWanPowerVisualIntents = [];
      pendingOnlineOrkkVisualIntent = null;
      pendingOnlineSpectreVisualIntent = null;
      if (localSeat) pendingMovementCancellationTargets.delete(localSeat);
      if (localSeat && pendingOnlineDanceSteps.delete(localSeat)) renderUI();
      notify(message);
    });
    room.onMessage('notice', (message: string) => { debugRecorder.event('network.notice', message); notify(message); });
    room.onError((code, message) => debugRecorder.event('network.error', { code, message }));
    room.onDrop((code, reason) => {
      pendingOnlineDanceSteps.clear();
      debugRecorder.event('network.drop', { code, reason });
      byId('connection').classList.add('reconnecting');
      byId('connection').innerHTML = `<span></span> Reconnecting to room ${room?.roomId ?? ''}`;
      notify('Connection lost. Reconnecting automatically…');
    });
    room.onReconnect(() => {
      debugRecorder.event('network.reconnected');
      if (!room) return;
      byId('connection').classList.remove('reconnecting', 'disconnected');
      byId('connection').innerHTML = `<span></span> Room ${room.roomId}`;
      sendRoomMessage('ready');
      notify('Reconnected to the room.');
    });
    room.onLeave((code, reason) => {
      releaseMatchWait?.();
      releaseMatchWait = undefined;
      setAssetPreparationStatus();
      pendingOnlineDanceSteps.clear();
      debugRecorder.event('network.left', { code, reason });
      if (!room) return;
      // Keep credentials after transport failures and session takeover by another
      // tab. Only the explicit Leave action forgets the saved session.
      byId('connection').classList.remove('reconnecting');
      byId('connection').classList.add('disconnected');
      byId('connection').innerHTML = '<span></span> Disconnected';
      notify('Could not reconnect to the room. Use the room link to try again.');
    });
    sendRoomMessage('ready');
    document.querySelector('.mode-grid')?.classList.add('hidden');
    byId('connection').classList.remove('reconnecting', 'disconnected');
    byId('connection').innerHTML = `<span></span> Room ${room.roomId}`;
    renderOnlineLobby();
  } catch (error) {
    debugRecorder.event('network.connect-failed', { error: error instanceof Error ? error.message : String(error) });
    notify(error instanceof Error ? error.message : 'Could not connect to the room.');
  } finally {
    onlineConnectionPending = false;
  }
}

function sendRoomMessage(type: string, data?: unknown) {
  if (!room) {
    debugRecorder.event('network.send-unavailable', { type });
    return;
  }
  debugRecorder.event('network.send', { type, data });
  try {
    room.send(type, data);
  } catch (error) {
    debugRecorder.event('network.send-failed', { type, error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

function reportDiagnosticError(message: string, error: unknown) {
  debugRecorder.event('client.handled-error', { message, error: error instanceof Error ? error.message : String(error) });
  console.error(message, error);
}

function joinRoomFromUrl() {
  const roomId = new URL(location.href).searchParams.get(ROOM_ID_QUERY_PARAM)?.trim();
  if (!roomId) return;
  (document.querySelector<HTMLInputElement>('#roomId')!).value = roomId;
  void connectOnline('join', 'duel', 'nagrand', true);
}

function normalizeOnlineState(state: GameState): GameState {
  state.objects ??= [];
  state.elevations ??= {};
  state.objectPushAnimations ??= [];
  state.spellProjectiles ??= [];
  state.blessingAnimations ??= [];
  state.log ??= [];
  Object.values(state.players).forEach((player) => {
    player.moveRange ??= player.character === 'orkk' ? 3 : 2;
    player.attackRange ??= player.character === 'john-christ' ? 3 : player.character === 'magician' ? 2 : 1;
    player.movementRemaining ??= 0;
    player.actionsRemaining ??= 2;
    player.swiftformMoveBonus ??= 0;
    player.grimoireMoveBonus ??= 0;
    player.movementAnnulledByBlessedSwiftness ??= false;
    player.pinnedStacks ??= 0;
    player.hand ??= [];
    player.deck ??= [];
    player.discard ??= [];
    player.spellEcho ??= [null, null, null];
    player.manaConsumeEventId ??= null;
    player.spiritForm ??= false;
    player.spiritEnemyUnderfoot ??= null;
    player.stoicShell ??= false;
    player.stoicShellStacks ??= 0;
    player.spiritObjectUnderfoot ??= null;
    player.spiritSiphonedEnemyIds ??= [];
    player.spiritSiphonedMovement ??= 0;
    player.johnCumulativeMovementRemaining ??= player.spiritForm ? 0 : player.movementRemaining;
    player.spiritMovementDepleted ??= false;
    player.spiritMovementSpentThisTurn ??= false;
    player.queuedBlessingCardIds ??= [];
    player.stoicShellHealedTurn ??= null;
    player.stoicShellHealEventId ??= null;
    player.stoicShellHealAmount ??= 0;
  });
  return state;
}

function renderPerkModeSwitch(panel: HTMLElement, online = false) {
  const enabled = online ? Boolean(onlineLobbyState?.perkMode) : selectedPerkMode;
  const disabled = online && (localSeat !== 'P1' || Boolean(Object.keys(onlineLobbyState?.characters ?? {}).length));
  panel.querySelector('.character-choices')?.insertAdjacentHTML('beforebegin', `<label class="perk-mode-setting"><span><strong>Perk Mode</strong><small>Start with your Base Perk. Draw PERK Cards to choose new Perks.${online ? ' Host sets this before anyone confirms a Character.' : ''}</small></span><input type="checkbox" role="switch" aria-label="Perk Mode" data-perk-mode ${enabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span class="perk-mode-slider" aria-hidden="true"></span></label>`);
  panel.querySelector<HTMLInputElement>('[data-perk-mode]')?.addEventListener('change', (event) => {
    const enabled = (event.target as HTMLInputElement).checked;
    if (online) sendRoomMessage('set-perk-mode', enabled);
    else selectedPerkMode = enabled;
  });
}

function renderOnlineLobby() {
  if (!room || !localSeat) return;
  const roomId = room.roomId;
  const panel = byId('onlineWaiting');
  panel.classList.remove('hidden');
  const state = onlineLobbyState;
  const requiredPlayerCount = state?.requiredPlayerCount ?? 2;
  const joined = (state?.playerCount ?? 1) >= requiredPlayerCount;
  const mayChoose = !state?.characters[localSeat];
  const tournament = state?.seriesMode === 'tournament';
  const missingPlayers = Math.max(0, requiredPlayerCount - (state?.playerCount ?? 1));
  const selectedTournamentPair = state?.seriesCharacters?.[localSeat];
  const orderMessage = !joined ? `Share the Room ID and wait for ${missingPlayers} more Player${missingPlayers === 1 ? '' : 's'}.`
    : state?.characters[localSeat] ? selectedTournamentPair ? `Match 1: ${CHARACTER_SELECT_INFO[selectedTournamentPair[0]].name}; Match 2: ${CHARACTER_SELECT_INFO[selectedTournamentPair[1]].name}. Waiting for the other Player.` : 'Character confirmed. Waiting for the other Players.'
      : 'Choose your Character. Everyone may select at the same time.';
  const roomLink = multiplayerRoomUrl(roomId);
  panel.innerHTML = `<div class="room-id-copy"><label for="displayedRoomId">ROOM LINK · CTRL+C TO COPY</label><input id="displayedRoomId" value="${escapeHtml(roomLink)}" readonly spellcheck="false" aria-label="Multiplayer Room link"><button id="copyRoomId" type="button">COPY LINK</button></div><h2>${tournament ? `The Tournament · ${tournamentFirstChoice ? 'Match 2 Character' : 'Match 1 Character'}` : 'Character Select'}</h2>
    <div class="match-rules"><span>ARENA<strong>${escapeHtml(state?.arena ?? 'Nagrand Arena')}</strong></span><span>MODE<strong>${escapeHtml(state?.mode ?? '1 versus 1')}</strong></span><span>PLAYERS<strong>${state?.playerCount ?? 1} / ${requiredPlayerCount}</strong></span></div>
    <p>${orderMessage}${tournament && mayChoose ? tournamentFirstChoice ? ` Match 1: ${CHARACTER_SELECT_INFO[tournamentFirstChoice].name}. Choose a different Match 2 Character.` : ' Choose your Match 1 Character, then your Match 2 Character.' : ''}</p><div class="character-choices">
      ${ONLINE_CHARACTER_ORDER.filter((character) => character !== 'spectre').map((character) => characterSelectButton(character, 'data-character', !mayChoose || tournament && tournamentFirstChoice === character, characterSelectionFrames(character, state))).join('')}
    </div>${tournament && tournamentFirstChoice && mayChoose ? '<button class="lobby-back-button" id="backTournamentFirst" type="button">Change Match 1 Character</button>' : ''}`;
  renderPerkModeSwitch(panel, true);
  panel.querySelector<HTMLButtonElement>('#backTournamentFirst')?.addEventListener('click', () => { tournamentFirstChoice = null; renderOnlineLobby(); });
  const roomIdField = panel.querySelector<HTMLInputElement>('#displayedRoomId')!;
  roomIdField.addEventListener('click', () => roomIdField.select());
  roomIdField.addEventListener('focus', () => roomIdField.select());
  panel.querySelector<HTMLButtonElement>('#copyRoomId')!.addEventListener('click', async () => {
    roomIdField.focus();
    roomIdField.select();
    try {
      await navigator.clipboard.writeText(roomLink);
      notify('Room link copied to clipboard.');
    } catch {
      notify('Room ID selected. Press Ctrl+C to copy.');
    }
  });
  if (localSeat === 'P1' && !roomIdAutoSelected) {
    roomIdAutoSelected = true;
    requestAnimationFrame(() => { roomIdField.focus(); roomIdField.select(); });
  }
  panel.querySelectorAll<HTMLButtonElement>('[data-character]').forEach((button) => {
    const highlight = () => {
      if (!localSeat || !onlineLobbyState || onlineLobbyState.characters[localSeat]) return;
      const character = button.dataset.character as OnlineCharacter;
      onlineLobbyState.selections ??= {};
      onlineLobbyState.selections[localSeat] = character;
      renderOnlineSelectionFrames();
      sendRoomMessage('hover-character', character);
    };
    button.addEventListener('pointerenter', highlight);
    button.addEventListener('focus', highlight);
    button.addEventListener('click', () => {
      if (tournament) {
        if (!joined) return;
        const character = button.dataset.character as OnlineCharacter;
        if (!tournamentFirstChoice) { tournamentFirstChoice = character; renderOnlineLobby(); }
        else sendRoomMessage('select-character', [tournamentFirstChoice, character]);
        return;
      }
      highlight();
      if (joined) sendRoomMessage('select-character', button.dataset.character);
    });
  });
  renderLobbyModelPreviews();
}

function characterSelectionFrames(character: OnlineCharacter, state: OnlineLobbyState | null) {
  if (!state) return '';
  return (['P1', 'P2', 'P3'] as PlayerId[]).flatMap((playerId) => {
    const confirmed = state.characters[playerId] === character;
    const selected = state.selections?.[playerId] === character;
    return confirmed || selected
      ? [`<span class="character-selection-frame ${playerId.toLowerCase()} ${confirmed ? 'confirmed' : ''}" data-player="${playerId}" aria-label="${playerId} ${confirmed ? 'is ready with' : 'selected'} ${CHARACTER_SELECT_INFO[character].name}"></span>`]
      : [];
  }).join('');
}

function sameLobbyExceptSelections(previous: OnlineLobbyState, next: OnlineLobbyState) {
  return previous.playerCount === next.playerCount
    && previous.requiredPlayerCount === next.requiredPlayerCount
    && previous.arena === next.arena
    && previous.mode === next.mode
    && previous.perkMode === next.perkMode
    && previous.started === next.started
    && (['P1', 'P2', 'P3'] as PlayerId[]).every((playerId) => previous.characters[playerId] === next.characters[playerId]);
}

function renderOnlineSelectionFrames() {
  const panel = byId('onlineWaiting');
  panel.querySelectorAll('.character-selection-frame').forEach((frame) => frame.remove());
  panel.querySelectorAll<HTMLButtonElement>('[data-character]').forEach((button) => {
    const character = button.dataset.character as OnlineCharacter;
    button.insertAdjacentHTML('afterbegin', characterSelectionFrames(character, onlineLobbyState));
  });
  renderLobbyModelPreviews();
}

function actingPlayer(): PlayerId {
  return mode === 'online' ? localSeat ?? 'P1' : merylinBotEnabled ? 'P1' : interactionPlayer(gameState);
}

function hudSeatPlayerIds(): PlayerId[] {
  const playerIds = (Object.keys(gameState.players) as PlayerId[]).filter((id) => Boolean(gameState.players[id]));
  // A local two-player test keeps physical seats stable while control passes
  // between players: P1 remains left and P2 remains right.
  if (mode === 'hotseat' && playerIds.length === 2) {
    return (['P1', 'P2'] as PlayerId[]).filter((id) => Boolean(gameState.players[id]));
  }
  const perspectivePlayerId = actingPlayer();
  return [perspectivePlayerId, ...playerIds.filter((id) => id !== perspectivePlayerId)];
}

function wizardPowerVisualIntentForCommand(state: GameState, command: GameCommand): WizardPowerVisualIntent | null {
  const event = wizardActionEventForCommand(state, command);
  return event ? wizardPowerVisualIntentForAction(event) : null;
}

function wizardPowerVisualIntentForAction(event: WizardActionEvent): WizardPowerVisualIntent {
  if (event.action === 'spell-resolved') return { kind: 'resolve', playerId: event.playerId };
  if (event.action === 'targeting-cancelled') return { kind: 'cancel', playerId: event.playerId };
  return { kind: 'cast', playerId: event.playerId, target: worldPosition(event.target), hold: event.hold, targetKind: event.targetKind, targetId: event.targetId };
}

function obiWanPowerVisualIntentForCommand(state: GameState, command: GameCommand): ObiWanPowerVisualIntent | null {
  const event = forcePowerActionEventForCommand(state, command);
  return event ? obiWanPowerVisualIntentForAction(event) : null;
}

function obiWanPowerVisualIntentForAction(event: ForcePowerActionEvent): ObiWanPowerVisualIntent {
  if (event.action === 'power-started') return { kind: 'start', playerId: event.playerId };
  if (event.action === 'power-resolved') return { kind: 'resolve', playerId: event.playerId };
  if (event.action === 'targeting-cancelled') return { kind: 'cancel', playerId: event.playerId };
  return {
    kind: 'target',
    playerId: event.playerId,
    target: worldPosition(event.target),
    targetKind: event.targetKind,
    targetId: event.targetId,
    resolves: event.resolves,
  };
}

function orkkVisualIntentForCommand(state: GameState, command: GameCommand): OrkkVisualIntent | null {
  const event = orkkActionEventForCommand(state, command);
  return event ? orkkVisualIntentForAction(event) : null;
}

function orkkVisualIntentForAction(event: OrkkActionEvent): OrkkVisualIntent {
  return event.action === 'shield-thrown'
    ? { playerId: event.playerId, animation: 'ShieldThrow', target: worldPosition(event.target) }
    : { playerId: event.playerId, animation: 'Encourage' };
}

function spectreVisualIntentForCommand(state: GameState, command: GameCommand): SpectreVisualIntent | null {
  const event = spectreActionEventForCommand(state, command);
  return event ? spectreVisualIntentForAction(event) : null;
}

function spectreVisualIntentForAction(event: SpectreActionEvent): SpectreVisualIntent {
  return { playerId: event.playerId, animation: 'Fear' };
}

function closeEndTurnReminder() {
  byId('endTurnReminder').classList.add('hidden');
  byId('endTurnReminder').innerHTML = '';
  byId('endTurn').focus();
}

function requestEndTurn() {
  if ((byId('endTurn') as HTMLButtonElement).disabled) return;
  const playerId = actingPlayer();
  const actor = gameState.players[playerId];
  const canDash = !(byId('dashButton') as HTMLButtonElement).disabled;
  const canGuard = !(byId('guardButton') as HTMLButtonElement).disabled;
  if (gameState.phase !== 'active' || actor.hand.length <= 5 || (!canDash && !canGuard)) {
    dispatch({ type: 'end-turn', playerId });
    return;
  }
  const finisher = canDash ? 'dash' : 'guard';
  const modal = byId('endTurnReminder');
  modal.innerHTML = `<div class="choice-dialog"><span>BEFORE ENDING YOUR TURN</span><h2 id="endTurnReminderTitle">You have ${actor.hand.length} cards in your hand. Want to ${finisher} first?</h2><p>You can also use Guard before ending your turn.</p><div class="choice-cards"><button id="endTurnReminderYes" type="button"><strong>Yes</strong><small>Use ${canDash ? 'Dash' : 'Guard'}</small></button><button id="endTurnReminderNo" type="button"><strong>No</strong><small>Continue to discard</small></button></div></div>`;
  modal.classList.remove('hidden');
  byId('endTurnReminderYes').addEventListener('click', () => {
    closeEndTurnReminder();
    if (gameState.phase === 'active' && actingPlayer() === playerId && canLocalAct(playerId)) dispatch({ type: finisher, playerId });
  });
  byId('endTurnReminderNo').addEventListener('click', () => {
    closeEndTurnReminder();
    if (gameState.phase === 'active' && actingPlayer() === playerId && canLocalAct(playerId)) dispatch({ type: 'end-turn', playerId });
  });
  byId('endTurnReminderYes').focus();
}

function noteObiWanActivity(playerId: PlayerId) {
  const group = dummyGroups.get(playerId);
  if (group?.userData.character === 'shinobi') interruptObiWanMeditation(group);
}

game.addEventListener('pointerdown', event => {
  if (event.target instanceof Element && event.target.closest('button, .card')) noteObiWanActivity(actingPlayer());
});

function dispatch(command: GameCommand, fromBot = false) {
  if (merylinBotEnabled && mode === 'hotseat' && command.playerId === 'P2' && !fromBot) return;
  if (mode === 'online' && command.playerId !== localSeat) return;
  // Ignore stale turn-action clicks after control passes to another Player.
  // Reactions still work because interactionPlayer follows the pending choice.
  if (mode === 'online' && ['attack', 'play-perk', 'use-echo-perk', 'play-free-action', 'remove-status', 'move', 'free-move', 'guard', 'dash', 'end-turn', 'cancel-movement', 'undo-last-action', 'cancel-targeting', 'cancel-dash'].includes(command.type)
    && !canLocalAct(interactionPlayer(gameState))) return;
  if (command.type !== 'ack-combat' && obiWanDanceStepInputLocked(command.playerId)) {
    return notify('Wait for Dance Through to finish this step.');
  }
  noteObiWanActivity(command.playerId);
  const powerVisualIntent = wizardPowerVisualIntentForCommand(gameState, command);
  const obiWanPowerVisualIntent = obiWanPowerVisualIntentForCommand(gameState, command);
  const orkkVisualIntent = orkkVisualIntentForCommand(gameState, command);
  const spectreVisualIntent = spectreVisualIntentForCommand(gameState, command);
  const movementCancellationTarget = command.type === 'cancel-movement' || command.type === 'undo-last-action' && canUndoMovement(gameState, command.playerId) ? obiWanMovementCancellationTarget(gameState, command.playerId) : null;
  if (mode === 'online') {
    if (!room || !localSeat) {
      debugRecorder.event('command.rejected', { command, error: 'Waiting for seat assignment' });
      return notify('Waiting for your seat assignment.');
    }
    if (movementCancellationTarget) {
      const path = movementCancellationPath(gameState, command.playerId, movementCancellationTarget);
      beginObiWanCancellationReturn(command.playerId, movementCancellationTarget,
        movementCancellationVisualPath(command.playerId, gameState.players[command.playerId].position, path));
    }
    if (command.type === 'move' && gameState.phase === 'dance-through'
      && gameState.players[command.playerId]?.character === 'shinobi') {
      pendingOnlineDanceSteps.set(command.playerId, gameState.danceThrough?.stepsRemaining ?? 0);
    }
    try {
      sendRoomMessage('command', command);
    } catch (error) {
      pendingOnlineDanceSteps.delete(command.playerId);
      throw error;
    }
    return;
  }
  const previousGameState = gameState;
  const result = applyRecordedCommand(gameState, command);
  if (!result.ok) { if (fromBot) showMerylinRetry(); return notify(result.error); }
  gameState = result.state;
  debugRecorder.state(gameState);
  syncOraclePresentation(previousGameState, gameState);
  if ((gameState.perkUndoRevision ?? 0) !== (previousGameState.perkUndoRevision ?? 0)) resetPerkUndoVisuals();
  const seriesMatchChanged = Boolean(previousGameState.series && previousGameState.phase === 'finished' && gameState.phase !== 'finished');
  if (seriesMatchChanged) resetSeriesMatchVisuals();
  else startResolvedFireSpell(previousGameState, gameState);
  const perkUseEvent = perkUseEventForTransition(previousGameState, command, gameState);
  selection.send({ type: 'CLEAR' });
  if (command.type === 'cancel-targeting' && previousGameState.lensSelection && gameState.phase === 'active') selection.send({ type: 'SELECT_ATTACK', cardInstanceId: previousGameState.lensSelection.cardInstanceId });
  if (orkkVisualIntent) applyOrkkVisualIntent(orkkVisualIntent);
  renderAll();
  if (perkUseEvent) spawnPerkUseLabel(perkUseEvent);
  if (spectreVisualIntent) applySpectreVisualIntent(spectreVisualIntent);
  if (powerVisualIntent) applyWizardPowerVisualIntent(powerVisualIntent);
  if (obiWanPowerVisualIntent && (obiWanPowerVisualIntent.kind !== 'start' || gameState.forceThrow || gameState.forcePull)) {
    applyObiWanPowerVisualIntent(obiWanPowerVisualIntent);
  }
}

function applyRecordedCommand(state: GameState, command: GameCommand) {
  debugRecorder.event('command.submitted', command);
  const startedAt = performance.now();
  try {
    const result = applyCommand(state, command);
    debugRecorder.event('command.result', { type: command.type, ok: result.ok, error: result.ok ? undefined : result.error, workMs: Math.round((performance.now() - startedAt) * 100) / 100 });
    return result;
  } catch (error) {
    debugRecorder.event('command.exception', { command, error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

function renderAll() {
  const started = performance.now();
  if (!byId('endTurnReminder').classList.contains('hidden')) closeEndTurnReminder();
  // Latch a closing Merylin summary before syncBoard consumes damage events.
  renderCombatReveal();
  quickAttackEligibilityCache = null;
  if (pendingQuickAttackTargetId) closeQuickAttackPopup();
  const boardStarted = performance.now();
  syncBoard();
  const boardMs = performance.now() - boardStarted;
  updateCharacterHealthBars(true);
  const uiStarted = performance.now();
  renderUI();
  scheduleMerylinBot();
  renderPipeButtonControls();
  const totalMs = performance.now() - started;
  if (totalMs >= 12) debugRecorder.event('render.state-work', {
    totalMs: Math.round(totalMs * 100) / 100, boardMs: Math.round(boardMs * 100) / 100,
    uiMs: Math.round((performance.now() - uiStarted) * 100) / 100,
  });
}

function renderRequiredDiscardNotice() {
  const state = gameState as GameState & {
    decay?: { targetId: PlayerId; remaining: number };
    wrecknaWisdom?: { playerId: PlayerId };
    shadowBarter?: { defenderId: PlayerId };
  };
  let playerId: PlayerId | undefined;
  let count = 1;
  let cardType = 'card';

  switch (state.phase as string) {
    case 'choosing-end-discard':
      playerId = state.activePlayerId;
      count = Math.max(0, state.players[playerId].hand.length - 5);
      break;
    case 'choosing-force-disarm-discard':
      playerId = state.forceDisarm?.targetId;
      if (state.forceDisarm && !('mindBlastLevel' in state.forceDisarm)) {
        cardType = `${state.forceDisarm.cardKind === 'defend' ? 'Defend' : 'Attack'} card`;
      }
      break;
    case 'choosing-flurry-enemy-discard':
      playerId = state.flurry?.attackerId;
      count = state.flurry?.remainingEnemyDiscards ?? 0;
      break;
    case 'choosing-grimoire-discard':
      playerId = state.pendingAttack?.defenderId;
      count = state.pendingAttack?.grimoireDiscardsRemaining ?? 0;
      break;
    case 'choosing-decay-discard':
      playerId = state.decay?.targetId;
      count = state.decay?.remaining ?? 0;
      break;
    case 'choosing-dash-discard':
      playerId = state.activePlayerId;
      cardType = 'non-Blessing card';
      break;
    case 'choosing-blink-discard':
      playerId = state.pendingAttack?.defenderId;
      cardType = 'other card';
      break;
    case 'choosing-preparation-discard':
      playerId = state.preparation?.casterId;
      break;
    case 'choosing-shadow-barter-discard':
      playerId = state.shadowBarter?.defenderId;
      break;
    case 'wreckna-wisdom-discard':
      playerId = state.wrecknaWisdom?.playerId;
      break;
    case 'choosing-guard-discard':
    case 'choosing-hot-potato-discard':
    case 'choosing-snowball-discard':
      playerId = state.activePlayerId;
      break;
  }

  const viewerId = mode === 'online' ? localSeat : actingPlayer();
  const visible = Boolean(playerId && count > 0 && viewerId === playerId && canLocalAct(playerId));
  requiredDiscardNotice.classList.toggle('hidden', !visible);
  requiredDiscardNotice.textContent = visible ? `Discard ${count} ${cardType}${count === 1 ? '' : 's'} from your Hand` : '';
}

function renderUI() {
  if (game.classList.contains('hidden')) return;
  renderPrivateNotice();
  renderRequiredDiscardNotice();
  const actor = gameState.players[gameState.activePlayerId];
  byId('turnNumber').textContent = `ROUND ${String(gameState.turn).padStart(2, '0')}`;
  const consumeButton = byId('activateConsumeButton') as HTMLButtonElement;
  const pendingConsumePlayer = gameState.pendingManaChoice ? gameState.players[gameState.pendingManaChoice] : null;
  const mayRestoreConsume = gameState.phase === 'active' && Boolean(pendingConsumePlayer) && pendingConsumePlayer!.actionsRemaining === 2 && !pendingConsumePlayer!.freeMoveUsed && canLocalAct(pendingConsumePlayer!.id);
  consumeButton.classList.toggle('hidden', !mayRestoreConsume);
  byId('turnLabel').textContent = gameState.phase === 'finished' ? `${gameState.players[gameState.winner!].name} wins` : `${actor.name}'s turn`;
  const activeColor = playerUiColor(actor.id);
  byId('turnLabel').style.color = activeColor;
  byId('turnLabel').style.textShadow = `0 0 12px ${activeColor}`;
  byId('phaseLabel').textContent = gameState.phase === 'defending' ? 'DEFENCE RESPONSE' : gameState.phase === 'finished' ? 'MATCH COMPLETE' : 'SELECT AN ACTION';
  if (merylinBotEnabled && merylinDecisionPending(gameState, 'P2')) byId('phaseLabel').textContent = `${gameState.players.P2.character === 'orkk' ? 'DA ORKK' : 'MERYLIN'} BOT · CHOOSING`;
  if (gameState.phase !== 'finished' && !canLocalAct(interactionPlayer(gameState))) byId('phaseLabel').textContent = 'WAITING FOR OPPONENT';
  showTurnAnnouncement(actor);
  byId('activeTitle').textContent = actor.character === 'magician' ? 'THE MAGICIAN' : actor.character === 'orkk' ? 'WIZARD OF STRENGTH' : actor.character === 'shinobi' ? 'LIGHTSABER WIZARD' : actor.character === 'john-christ' ? 'UNDUYING WIZARD' : actor.character === 'spectre' ? 'THE LIVING SHADOW' : actor.character === 'wreckna' ? 'THE LICH' : actor.character === 'merylin' ? 'KNIGHTRESS WIZARD' : actor.character === 'kazka' ? 'THE NARRATOR' : actor.character === 'fyrebanks' ? 'FIRE MAGE' : 'TRAINING DUMMY';
  byId('activeName').textContent = actor.name;
  byId('activeStats').innerHTML = `<span>MOV <b>${actor.movementRemaining}/${effectiveMoveRange(actor)}</b></span><span>ACTIONS <b>${actor.actionsRemaining}/2</b></span><span>ATT. RANGE <b>${effectiveAttackRange(gameState, actor)}</b></span>`;
  const privatelyKnownTopIds = (actor.knownTopCardIds ?? []).filter((cardId, index) => actor.deck.at(-1 - index)?.cardId === cardId);
  const knownTopIds = privatelyKnownTopIds.length > 0 ? privatelyKnownTopIds : actor.knownTopCardId ? [actor.knownTopCardId] : [];
  const knownDeckMarkup = knownTopIds.length > 0 ? `<span>DECK <b>${actor.deck.length}</b></span>${knownTopIds.map((cardId, index) => { const card = cardDefinition({ instanceId: '', cardId }); return `<button class="pile-button pile-clickable known-deck" data-known-top-card="${card.id}" title="Known Deck Card ${index + 1}: ${escapeHtml(card.name)}">TOP ${index + 1}</button>`; }).join('')}` : `<span>DECK <b>${actor.deck.length}</b></span>`;
  const weaverMatch = Object.values(gameState.players).some((player) => player.character === 'kazka');
  const removedSinceChoice = Math.max(0, (actor.removedDeck?.length ?? 0) - (actor.weaverRemovedAtLastChoice ?? 0));
  byId('piles').innerHTML = `${knownDeckMarkup}<span>HAND <b>${actor.hand.length}</b></span>${actor.discard.length > 0 ? `<button class="pile-button pile-clickable" id="discardPileButton" title="Open Discard Deck">DISCARD <b>${actor.discard.length}</b></button>` : `<span>DISCARD <b>0</b></span>`}${weaverMatch ? `<button class="pile-button pile-clickable" id="removedPileButton" title="Open Removed Deck · ${removedSinceChoice} added since the last Choice Event">REMOVE <b>${actor.removedDeck?.length ?? 0}</b></button>` : ''}`;
  byId('discardPileButton')?.addEventListener('click', () => { discardViewerPlayerId = actor.id; discardViewerKind = 'discard'; renderDiscardModal(); });
  byId('removedPileButton')?.addEventListener('click', () => { discardViewerPlayerId = actor.id; discardViewerKind = 'removed'; renderDiscardModal(); });
  document.querySelectorAll<HTMLElement>('[data-known-top-card]').forEach((button) => {
    button.addEventListener('pointerenter', (event) => showCardPreview((event.currentTarget as HTMLElement).dataset.knownTopCard!, event));
    button.addEventListener('pointermove', positionCardPreview);
    button.addEventListener('pointerleave', hideCardPreview);
  });
  const hudPlayerIds = hudSeatPlayerIds();
  document.querySelector<HTMLElement>('.hud')?.classList.toggle('three-player', hudPlayerIds.length > 2);
  renderFighter(hudPlayerIds[0], 'p1Stats', 'left');
  renderFighter(hudPlayerIds[1], 'p2Stats', 'right');
  byId('p3Stats').classList.toggle('hidden', !hudPlayerIds[2]);
  if (hudPlayerIds[2]) renderFighter(hudPlayerIds[2], 'p3Stats', 'right');
  renderOpponentHand();
  renderMindTricksReveal();
  renderSpellEchoBars();
  const selectingDiscard = gameState.phase.endsWith('-discard') && gameState.phase !== 'choosing-mind-tricks-discard';
  byId('hand').classList.toggle('discard-selection', selectingDiscard);
  renderHand();
  renderFlurryModal();
  renderArmDaWizModal();
  renderManaModal();
  renderFocusModal();
  renderWeaverChoiceModal();
  renderNarrativeModal();
  renderMockingjayNarrativeModal();
  renderSpellsingerDiscardModal();
  renderOnceUponReturnModal();
  renderKamelotRemovalModal();
  renderActionQuestPanel();
  renderPhaseRewardModal();
  renderCombatReveal();
  renderMatchResults();
  renderDrawnPerkModal();
  renderDiscardModal();
  byId('log').innerHTML = gameState.log.slice(0, 7).map((line) => `<p>${cardTextHtml(line)}</p>`).join('');
  const select = selection.getSnapshot().context.selection;
  // Compose the current instruction offscreen, then publish it in the shared
  // turn-hint row instead of rendering a second message above the buttons.
  const prompt = document.createElement('div');
  prompt.textContent = gameState.phase === 'choosing-once-upon-return' ? 'Choose one newly drawn Card to return to the top of your Deck' : gameState.phase === 'defending' ? `${gameState.players[gameState.pendingAttack!.defenderId].name}: defend or take the hit` : gameState.phase === 'flurry-offer' ? `${gameState.players[gameState.flurry!.defenderId].name}: resolve Flurry` : gameState.phase === 'choosing-flurry-enemy-discard' ? `${gameState.players[gameState.flurry!.attackerId].name}: discard ${gameState.flurry!.remainingEnemyDiscards} card${gameState.flurry!.remainingEnemyDiscards === 1 ? '' : 's'}` : gameState.phase === 'choosing-force-disarm-discard' ? `${gameState.players[gameState.forceDisarm!.targetId].name}: choose ${'mindBlastLevel' in gameState.forceDisarm! ? '1 Card' : `a ${(gameState.forceDisarm!.cardKind ?? 'attack') === 'attack' ? 'Attack' : 'Defend'} Card`} to discard` : gameState.phase === 'choosing-end-discard' ? `Hand limit: discard ${actor.hand.length - 5} more card${actor.hand.length - 5 === 1 ? '' : 's'}` : gameState.phase === 'choosing-dash-discard' ? 'Select a card to discard · Escape to cancel Dash' : selectingDiscard && canLocalAct(actor.id) ? 'Select one card from your hand to discard' : gameState.phase === 'dance-through' ? `Dance Through: ${gameState.danceThrough?.stepsRemaining ?? 0} one-square steps remain · pass through enemies, Objects, and Walls · finish unoccupied` : gameState.phase === 'dashing' ? `Dash: spend ${actor.movementRemaining} movement · Escape to cancel before moving` : select.kind === 'move' ? '' : select.kind === 'attack' ? 'Select the enemy dummy · Escape to cancel' : select.kind === 'perk' ? 'Choose Spell Echo or Play Directly · Esc to cancel' : '';
  if (gameState.phase === 'defending' && !canLocalAct(gameState.pendingAttack!.defenderId)) {
    prompt.textContent = `Waiting for ${gameState.players[gameState.pendingAttack!.defenderId].name} to choose a Defend Card or take the hit`;
  }
  if (gameState.phase === 'choosing-fyrestarter-dash') prompt.textContent = 'Fyrestarter: Dash or keep only the absorption';
  if (actor.fyrestarter?.stage === 'active') prompt.textContent = `Fyrestarter Dash: ${actor.movementRemaining} MOV · another Action or Escape ends this Dash`;
  const spectreStatusChoice = (gameState as any).spectreStatusChoice as { mode: 'relocate' | 'anguish' } | undefined;
  if (gameState.phase === 'choosing-blessed-prayer-discard' && spectreStatusChoice?.mode === 'anguish') prompt.textContent = 'ANGUISH: choose a negative Status Card to transfer · Escape to decline';
  if (gameState.phase === 'choosing-weaver-story') prompt.textContent = 'Weaver of Stories: choose to spend 1 HP and draw, or discard a Card';
  if (gameState.phase === 'choosing-narrative') prompt.textContent = 'Narrative: choose an effect or refuse · minimize to inspect the battlefield';
  if (gameState.phase === 'choosing-mockingjay-defense') prompt.textContent = 'Mockingjay: discard your chosen Defend Card or let Kazka draw after combat';
  if (gameState.phase === 'choosing-mockingjay-narrative') prompt.textContent = 'Mockingjay: discard a Narrative Card to trigger its special effect, or decline';
  if (gameState.phase === 'choosing-narrative-target') prompt.textContent = 'Narrative: click a highlighted enemy on the battlefield, or cancel the effect';
  if (gameState.phase === 'choosing-kamelot-removal') prompt.textContent = 'Kamelot Stance: Remove negative Cards from Hand, Deck or Discard, or gain Overpower';
  if (gameState.phase === 'choosing-spellsinger-discard') prompt.textContent = 'Spellsinger Stance: choose a Card from Discard, then gain Summon';
  const spectrePerkOrigin = (gameState as any).spectrePerkOrigin as { perkId: 'shadow-dagger' | 'relocate' | 'devour'; origin: 'spectre' | 'replica'; replicaId: string | null } | undefined;
  if (gameState.phase === 'choosing-spectre-perk-origin' && spectrePerkOrigin) {
    const selectedReplica = gameState.objects.find((object) => object.id === spectrePerkOrigin.replicaId);
    const selectedBody = spectrePerkOrigin.origin === 'replica' ? `REPLICA${selectedReplica ? ` AT ${cellLabel(selectedReplica.position)}` : ''}` : 'SPECTRE';
    const choiceLabel = spectrePerkOrigin.perkId === 'devour' ? 'DEVOUR TARGET' : spectrePerkOrigin.perkId === 'relocate' ? 'RELOCATE TARGET' : 'SHADOW DAGGER ORIGIN';
    prompt.textContent = `${choiceLabel}: ${selectedBody} · Left/Right or click to switch · Enter to confirm${spectrePerkOrigin.perkId === 'devour' ? '' : ' · Escape to cancel'}`;
  }
  if (select.kind === 'attack' && actor.character === 'spectre') prompt.textContent = `Preferred attack origin: ${selectedSpectreAttackOrigin === 'replica' ? 'Replica' : 'Spectre'} · targets available to either body are highlighted`;
  if (gameState.phase === 'double-jump') prompt.textContent = `Double Jump: ${gameState.doubleJump?.stepsRemaining ?? 0} one-square steps remain`;
  if (gameState.phase === 'wreckna-wisdom-discard') prompt.textContent = 'Phylactery of Wisdom: select 1 Card from Hand to discard before choosing a Defend Card';
  if (gameState.phase === 'choosing-end-discard' && actor.hand.length <= 5) prompt.textContent = 'Hand limit satisfied · discard more eligible cards or select End Turn';
  if (gameState.phase === 'choosing-force-throw-target') prompt.textContent = 'Force Throw: select a valid target · Escape to cancel';
  if (gameState.phase === 'choosing-force-throw-direction') prompt.textContent = 'Force Throw: select the linear push direction · Escape to cancel';
  if (gameState.phase === 'choosing-force-pull-target') prompt.textContent = 'Force Pull: select an enemy or Object · Escape to cancel';
  if (gameState.phase === 'choosing-kyk-target') prompt.textContent = 'KYK: select an adjacent Object or enemy · Escape to cancel';
  if (gameState.phase === 'choosing-kyk-direction') prompt.textContent = 'KYK: select a highlighted legal push direction · Escape to cancel';
  if (gameState.phase === 'choosing-arkane-arow-target') {
    const shadow = (gameState as any).spectreShadow as { casterId: PlayerId; origin?: 'spectre' | 'replica' } | undefined;
    prompt.textContent = shadow
      ? `SHADOW DAGGER FROM ${shadow.origin === 'replica' ? 'REPLICA' : 'SPECTRE'}: select a highlighted horizontal, vertical, or diagonal direction · Escape to cancel`
      : `ARKANE AROW: select a highlighted Square within Range ${gameState.arkaneArow!.range} · Escape to cancel`;
  }
  if (gameState.phase === 'choosing-arm-da-wiz-choice') prompt.textContent = 'Arm da Wiz: choose Recall or Create Shield · Escape to cancel';
  if (gameState.phase === 'choosing-arm-da-wiz-create-payment') prompt.textContent = 'Arm da Wiz: spend 1 HP or 1 Rage Stack to create Shield · Escape to cancel';
  if (gameState.phase === 'choosing-arm-da-wiz-target') prompt.textContent = 'Arm da Wiz: hover a highlighted Shield to preview its path · click to recall · Escape to cancel';
  if (gameState.phase === 'choosing-test-phylactery-target') {
    const immortalityCreation = (gameState as GameState & { testPhylactery?: { source?: string } }).testPhylactery?.source === 'immortality';
    prompt.textContent = immortalityCreation
      ? `Immortality: select an uninfused Object within Range ${effectiveAttackRange(gameState, actor)} and line of sight to create a Phylactery`
      : 'Test Phylactery: select any Object except a Column · Escape to cancel';
  }
  if (gameState.phase === 'choosing-sacrifice-tomb-square') prompt.textContent = `Sacrifice: create a Tomb within Range ${effectiveAttackRange(gameState, actor)}`;
  if (gameState.phase === 'choosing-immortality-phylactery') prompt.textContent = 'Immortality: choose the protecting Phylactery to sacrifice';
  if (gameState.phase === 'choosing-lichdom-target') prompt.textContent = `Lichdom: select an Object within Range ${effectiveAttackRange(gameState, actor)} except a Column, or skip the HP sacrifice`;
  if (gameState.phase === 'choosing-lichdom-copy') prompt.textContent = 'Lichdom: choose a Card in Hand to create a one-time copy';
  if ((gameState.phase as string) === 'choosing-dakkoth-tomb-square') prompt.textContent = `Dakkoth: create a Tomb within Range ${effectiveAttackRange(gameState, actor)}`;
  if ((gameState.phase as string) === 'choosing-dakkoth-tomb-sacrifice') prompt.textContent = `Dakkoth: select one of your Tombs within Range ${effectiveAttackRange(gameState, actor)} to sacrifice`;
  if ((gameState.phase as string) === 'choosing-wreckna-phylactery-replace') prompt.textContent = 'Select one of your active Phylacteries anywhere on the board to destroy, or cancel';
  if ((gameState.phase as string) === 'choosing-dakkoth-phylactery-target') prompt.textContent = `Dakkoth: select an uninfused Object within Range ${effectiveAttackRange(gameState, actor)} except a Column${(gameState as GameState & { dakkoth?: { replacementTombCost?: boolean } }).dakkoth?.replacementTombCost !== undefined ? ', or cancel creation' : ''}`;
  if ((gameState.phase as string) === 'choosing-sap-target') prompt.textContent = `Sap: select an enemy within Range ${effectiveAttackRange(gameState, actor)} · Escape to cancel`;
  if ((gameState.phase as string) === 'choosing-necronomicon-tomb') prompt.textContent = `Necronomicon: select a Tomb within Range ${effectiveAttackRange(gameState, actor)} · Escape to cancel`;
  if ((gameState.phase as string) === 'choosing-decay-target') prompt.textContent = `Curse: select an enemy within Range ${effectiveAttackRange(gameState, actor)} · Escape to cancel`;
  if ((gameState.phase as string) === 'choosing-sap-target') prompt.textContent = `Sap: select an enemy within Range ${(gameState as GameState & { sap?: { range: number } }).sap?.range ?? effectiveAttackRange(gameState, actor)} · Escape to cancel`;
  if (gameState.phase === 'choosing-sap-defend') prompt.textContent = `${gameState.players[actingPlayer()].name}: choose a Defend Card to reveal for Sap`;
  if ((gameState.phase as string) === 'choosing-decay-discard') {
    const decay = (gameState as GameState & { decay?: { targetId?: PlayerId; remaining: number } }).decay;
    if (decay?.targetId) prompt.textContent = `${gameState.players[decay.targetId].name}: resolve Curse`;
  }
  if (gameState.phase === 'choosing-mind-tricks-discard') prompt.textContent = `Mind Tricks: reveal up to ${gameState.mindTricks!.maxDiscards} card${gameState.mindTricks!.maxDiscards === 1 ? '' : 's'} · Escape cancels before the first reveal`;
  if (gameState.phase === 'choosing-mind-tricks-enemy-discard') prompt.textContent = `Mind Tricks: discard ${gameState.mindTricks!.enemyDiscardsRemaining} card${gameState.mindTricks!.enemyDiscardsRemaining === 1 ? '' : 's'}`;
  if (gameState.phase === 'choosing-preparation-teleport') prompt.textContent = 'Preparation: select a visible Object to swap places with · Escape to cancel';
  if (gameState.phase === 'choosing-blink-teleport') prompt.textContent = 'Blink: choose a visible empty Square before combat';
  if (gameState.phase === 'choosing-blink-discard') prompt.textContent = 'Blink: discard another Card from Hand as an extra cost';
  if (gameState.phase === 'choosing-base-placement') prompt.textContent = `${gameState.players[gameState.activePlayerId].name}: choose a Square on a bright red unclaimed base`;
  if (gameState.phase === 'choosing-preparation-discard') prompt.textContent = 'Preparation: select any eligible Card from your Hand to discard';
  if (gameState.phase === 'choosing-lens-target') prompt.textContent = 'Lens: select a highlighted enemy within Range 2 of the Lens · Esc or Cancel Lens to restore your selections';
  if (gameState.phase === 'choosing-lens-square') prompt.textContent = 'Summon Lens: choose an adjacent Square · The existing Lens will be replaced · Esc to cancel';
  if (gameState.phase === 'choosing-ray-of-fire-square') prompt.textContent = `Ray of Fire: choose a Square within Range ${effectiveAttackRange(gameState, actor)} · Fire includes your Square and the target · Esc to cancel`;
  if (gameState.phase === 'choosing-lens-push') prompt.textContent = 'Summon Lens: choose a highlighted push direction, or Keep Lens here · Esc cancels the entire Perk';
  if (gameState.phase === 'confirming-lens-destruction') prompt.textContent = 'Lens: this Attack is not in a straight line. Confirm destruction or cancel.';
  if (gameState.phase === 'choosing-pyrodash-direction') prompt.textContent = `Pyrodash: click a highlighted lane ${gameState.pyrodash?.lens ? 'from the Lens ' : ''}toward the target · ${(gameState.pyrodash?.fp ?? 0) + (gameState.pyrodash?.burningDiscarded ?? 0)} Squares (FP+X; X = ${gameState.pyrodash?.burningDiscarded ?? 0} Burning Cards spent) · Reflections are automatic`;
  if (gameState.phase === 'choosing-snowball-discard') prompt.textContent = 'Snowball Effect: select any eligible Card from your Hand to discard';
  if (gameState.phase === 'choosing-grimoire-discard') prompt.textContent = `Grimoire Cleanse: discard ${gameState.pendingAttack?.grimoireDiscardsRemaining ?? 0} more Card(s)`;
  if (gameState.phase === 'choosing-shadow-barter-discard') prompt.textContent = 'Shadow Barter: the target must discard 1 Card';
  if (gameState.phase === 'choosing-shadow-barter-tomb-square') prompt.textContent = `Shadow Barter: create a Tomb within Range ${effectiveAttackRange(gameState, actor)}`;
  if (gameState.phase === 'choosing-arcane-missle-target') prompt.textContent = 'Arcane Missile: select a valid enemy · Escape to cancel';
  if (gameState.phase === 'choosing-fireball-target') {
    const fireSpell = (gameState as any).fireball as { casterId: PlayerId; source?: 'fireball' | 'firebolt' };
    const range = 3;
    prompt.textContent = `${fireSpell.source === 'firebolt' ? 'Firebolt' : 'Fireball'}: select an enemy within Range ${range} · Escape to cancel`;
  }
  if (gameState.phase === 'choosing-boomerang-target') prompt.textContent = 'Boomerang: select an enemy within Range 3 · Range 1 automatically uses an Action for 2 Damage · Range 2-3 is a Free Action for 1 Damage · Escape to cancel';
  if (gameState.phase === 'choosing-portal-target') prompt.textContent = 'Portal: select a visible empty Square · Escape to cancel';
  if (gameState.phase === 'choosing-spirit-guardian-square') prompt.textContent = 'Spirit Guardian: select an empty highlighted Square within Range · Escape to cancel';
  if (gameState.phase === 'choosing-chain-lightning-target') prompt.textContent = 'Chain Lightning: select an enemy or Object in range and line of sight. Columns and Flood Buttons remain intact · Escape to cancel';
  if (gameState.phase === 'choosing-magic-hand-target') prompt.textContent = `Magic Hand: select any visible Object${gameState.magicHand?.level === 3 ? ' or enemy' : ''} · Escape to cancel`;
  if (gameState.phase === 'choosing-magic-hand-direction') prompt.textContent = gameState.magicHand?.targetKind === 'object' || gameState.players[gameState.magicHand!.targetId as PlayerId]?.wrecknaInsideTombId
    ? 'Magic Hand: click the destination Square in a straight line within the movement limit · Heavy Objects move up to 1 Square · Escape to cancel'
    : 'Magic Hand: click the destination Square in a straight line · Escape to cancel';
  if (gameState.phase === 'choosing-shizzle-destination') prompt.textContent = `Shizzle: select an empty Square in a direct line up to ${gameState.shizzle!.stepsRemaining} Squares away · Escape to cancel`;
  if (gameState.phase === 'shizzle-move') prompt.textContent = `Shizzle Consume: ${gameState.shizzle!.stepsRemaining} one-Square moves remain${gameState.shizzle!.started ? '' : ' · Escape to cancel before moving'}`;
  if (selectedTestObjectId) prompt.textContent = 'WOODEN BOX SELECTED · click an empty highlighted Square · Escape to cancel';
  if ((gameState.phase as string) === 'choosing-yamato-move') prompt.textContent = 'Yamato: select an empty adjacent Square, or choose Stay in Place';
  if (visualArena().id === 'pipe' && gameState.phase === 'active' && (select.kind === 'none' || select.kind === 'move') && canLocalAct(actor.id)) {
    const adjacentButton = gameState.objects.find((object) => object.kind === 'pipe-button' && distance(actor.position, object.position) === 1);
    if (adjacentButton) prompt.textContent = actor.actionsRemaining > 0
      ? `Use Action - Flood (1 Action) · Button Square ${cellLabel(adjacentButton.position)}`
      : 'Use Action - Flood requires 1 Action';
  }
  const selectedHandPerk = select.kind === 'perk' ? actor.hand.find((card) => card.instanceId === select.cardInstanceId) : undefined;
  const selectingPerkDestination = gameState.phase === 'active' && Boolean(selectedHandPerk) && canLocalAct(actor.id);
  byId('directPerkButton').classList.toggle('hidden', !selectingPerkDestination);
  byId('directPerkButton').textContent = selectedHandPerk && cardDefinition(selectedHandPerk).levelEffects?.length ? 'Play Directly · Level 1' : 'Play Directly';
  if (selectingPerkDestination) {
    prompt.innerHTML = cardDefinition(selectedHandPerk!).levelEffects?.length
      ? `Choose ${turnHintTerm('Spell Echo', 'Store this Perk to reuse it on future turns, potentially every turn. If you use no Perk this turn, stored Perks move down to higher Levels when Level 1 is occupied and the slots are not full.')} or Play ${turnHintTerm('Directly', 'Use this Perk once, then send it to your Discard Deck instead of storing it. Single-use copies are Removed.')} · Esc to cancel`
      : 'Confirm Perk · Esc to cancel';
  }
  const choosingMindTricks = gameState.phase === 'choosing-mind-tricks-discard';
  byId('mindTricksFinishButton').classList.toggle('hidden', !choosingMindTricks);
  byId('mindTricksFinishButton').textContent = choosingMindTricks && (gameState.mindTricks?.discarded ?? 0) > 0 ? 'Finish Mind Tricks selection' : 'Use Mind Tricks without revealing';
  const cancelDanceButton = byId('finishDanceButton') as HTMLButtonElement;
  const choosingYamatoMove = (gameState.phase as string) === 'choosing-yamato-move';
  const canDeclineLichdom = gameState.phase === 'choosing-lichdom-target';
  const canDeclineReplacement = (gameState.phase as string) === 'choosing-wreckna-phylactery-replace' || ((gameState.phase as string) === 'choosing-dakkoth-phylactery-target' && (gameState as GameState & { dakkoth?: { replacementTombCost?: boolean } }).dakkoth?.replacementTombCost !== undefined);
  cancelDanceButton.classList.toggle('hidden', gameState.phase !== 'dance-through' && !choosingYamatoMove && !canDeclineLichdom);
  cancelDanceButton.textContent = canDeclineLichdom ? 'Skip Phylactery · Keep HP' : choosingYamatoMove ? 'Stay in Place' : 'Cancel Dance Through';
  const danceOccupied = Boolean(gameState.danceThrough?.enemyUnderfoot || (gameState.danceThrough as typeof gameState.danceThrough & { objectUnderfoot?: string | null } | null)?.objectUnderfoot);
  cancelDanceButton.disabled = (!choosingYamatoMove && !canDeclineLichdom && (danceOccupied || obiWanDanceStepInputLocked(actingPlayer()))) || !canLocalAct(actingPlayer());
  if (canDeclineReplacement) {
    cancelDanceButton.classList.remove('hidden');
    cancelDanceButton.textContent = 'Cancel Phylactery creation';
    cancelDanceButton.disabled = !canLocalAct(actingPlayer());
  }
  cancelDanceButton.title = canDeclineLichdom ? 'Keep your HP, draw Lichdom\'s Card, and continue with its Level 3 effect if available.' : choosingYamatoMove ? 'Resolve Yamato without moving.' : danceOccupied ? 'Shinobi must leave the occupied Square before cancelling.' : 'End Dance Through movement early.';
  if (gameState.lensSelection) {
    cancelDanceButton.classList.remove('hidden'); cancelDanceButton.textContent = 'Cancel Lens';
    cancelDanceButton.disabled = !canLocalAct(gameState.lensSelection.playerId);
    cancelDanceButton.title = 'Restore the Card, Action and selections from before targeting the Lens.';
  }
  if (gameState.lensPerk) {
    cancelDanceButton.classList.remove('hidden');
    cancelDanceButton.textContent = gameState.phase === 'choosing-lens-push' ? 'Keep Lens here' : 'Cancel Summon Lens';
    cancelDanceButton.disabled = !canLocalAct(gameState.lensPerk.casterId);
    cancelDanceButton.title = gameState.phase === 'choosing-lens-push' ? 'Finish the Perk without pushing the summoned Lens.' : 'Cancel this Perk and restore the previous Lens.';
  }
  const cancelMovementButton = byId('cancelMovementButton') as HTMLButtonElement;
  if (gameState.phase === 'choosing-ray-of-fire-square') {
    cancelDanceButton.classList.remove('hidden'); cancelDanceButton.textContent = 'Cancel Ray of Fire';
    cancelDanceButton.disabled = !canLocalAct(actor.id); cancelDanceButton.title = 'Restore the Perk, Action and Spell Echo before choosing a Square.';
  }
  if (actor.fyrestarter?.stage === 'active') {
    cancelDanceButton.classList.remove('hidden'); cancelDanceButton.textContent = 'Finish Fyrestarter Dash (Esc)';
    cancelDanceButton.disabled = !canLocalAct(actor.id); cancelDanceButton.title = 'End this Dash and its penalty immunity, keeping your turn and any unused pre-Dash MOV.';
  }
  const canCancelMovement = select.kind !== 'perk' && !hasPendingPerkChoice(gameState)
    && canUndoMovement(gameState, actor.id) && canLocalAct(actor.id);
  cancelMovementButton.textContent = 'Cancel movement (C / Ctrl+Z)';
  cancelMovementButton.classList.toggle('hidden', !canCancelMovement);
  cancelMovementButton.disabled = !canCancelMovement;
  (byId('freeMoveButton') as HTMLButtonElement).disabled = gameState.phase !== 'active' || actor.freeMoveUsed || !canLocalAct(actor.id);
  (byId('guardButton') as HTMLButtonElement).disabled = gameState.phase !== 'active' || !actor.freeMoveUsed || !canLocalAct(actor.id);
  const canPayForDash = actor.hand.some((card) => isBurningCard(card) || (!cardDefinition(card).cannotBeDiscarded && !cardDefinition(card).name.startsWith('Blessing:') && card.cardId !== 'judgement'));
  (byId('dashButton') as HTMLButtonElement).disabled = gameState.phase !== 'active' || !actor.freeMoveUsed || !canPayForDash || !canLocalAct(actor.id);
  const shadow = (gameState as GameState & { spectreShadow?: { casterId: PlayerId; trail: Cell[] } | null }).spectreShadow;
  const spectreInsideShadowTransit = actor.character === 'spectre' && shadow?.casterId === actor.id && isSpectreShadowTrailCell(gameState, actor, actor.position) && (
    Object.values(gameState.players).some((candidate) => candidate.id !== actor.id && candidate.hp > 0 && candidate.position.x === actor.position.x && candidate.position.y === actor.position.y)
    || gameState.objects.some((object) => object.kind !== 'wooden-box' && object.position.x === actor.position.x && object.position.y === actor.position.y)
  );
  const hasFreeShadowExit = Boolean(spectreInsideShadowTransit && shadow?.trail.some((cell) => {
    const path = movementPath(gameState, actor, cell);
    return path.length > 0 && movementCost(gameState, actor, path) === 0;
  }));
  if (spectreInsideShadowTransit) {
    prompt.textContent = hasFreeShadowExit ? 'Shadow Trail: leave the occupied Square for 0 MOV before ending the turn' : 'Shadow Trail: leave the occupied Square before ending the turn';
  }
  (byId('endTurn') as HTMLButtonElement).disabled = !['active', 'dashing', 'choosing-end-discard'].includes(gameState.phase) || Boolean(actor.spiritEnemyUnderfoot) || spectreInsideShadowTransit || (gameState.phase === 'choosing-end-discard' && actor.hand.length > 5) || !canLocalAct(actor.id);
  const ownsDecision = canLocalAct(interactionPlayer(gameState));
  if (!ownsDecision) {
    byId('arenaActions').querySelectorAll<HTMLButtonElement>(':scope > button').forEach((button) => {
      button.disabled = true;
      button.classList.add('hidden');
    });
  } else {
    // Most controls restore their disabled state above; these two only toggle
    // visibility, so explicitly release the waiting lock when control returns.
    (byId('directPerkButton') as HTMLButtonElement).disabled = false;
    (byId('mindTricksFinishButton') as HTMLButtonElement).disabled = false;
  }
  actionPromptMarkup = ownsDecision ? prompt.innerHTML : '';
  renderTurnHints();
  const currentTomb = actor.wrecknaInsideTombId ? gameState.objects.find((object) => object.id === actor.wrecknaInsideTombId && object.kind === 'tomb') : null;
  const hasFreeAdjacentTombMove = Boolean(currentTomb && gameState.objects.some((object) => object.kind === 'tomb' && object.id !== currentTomb.id && distance(object.position, currentTomb.position) === 1));
  if (((gameState.phase === 'active' && (actor.movementRemaining > 0 || hasFreeAdjacentTombMove || hasFreeShadowExit)) || gameState.phase === 'dashing' || gameState.phase === 'dance-through' || gameState.phase === 'double-jump' || gameState.phase === 'shizzle-move') && select.kind === 'none') selection.send({ type: 'SELECT_MOVE' });
  highlightCells();
  applyInterfaceLanguage();
}

function matchStatsTable(players: Partial<Record<PlayerId, { name: string; matchStats?: MatchStats }>>) {
  const rows = (Object.keys(players) as PlayerId[]).map((playerId) => {
    const player = players[playerId]!;
    const stats = player.matchStats ?? { squaresMoved: 0, attackDamage: 0, perkDamage: 0, defensiveRetaliationDamage: 0, totalDamage: 0, hitPointsHealed: 0, combatDamageBlocked: 0, objectsDestroyed: 0 };
    const totalDamage = stats.attackDamage + stats.perkDamage + stats.defensiveRetaliationDamage;
    return `<tr style="--player-color:${playerUiColor(playerId)}"><th><i></i>${escapeHtml(player.name)}</th><td>${stats.squaresMoved}</td><td>${stats.attackDamage}</td><td>${stats.perkDamage}</td><td>${stats.defensiveRetaliationDamage}</td><td>${totalDamage}</td><td>${stats.objectsDestroyed}</td><td>${stats.hitPointsHealed}</td><td>${stats.combatDamageBlocked}</td></tr>`;
  }).join('');
  return `<div class="match-results-scroll"><table><thead><tr><th>Character</th><th>Squares<br>Moved</th><th>Attack<br>Damage</th><th>Perk<br>Damage</th><th>Retaliation<br>Damage</th><th>Total<br>Damage</th><th>Objects<br>Destroyed</th><th>HP<br>Healed</th><th>Combat Damage<br>Blocked</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function seriesMatchResults(result: SeriesMatchResult) {
  const arenaName = result.arenaId === 'nagrand' ? 'Nagrand Arena' : result.arenaId === 'trench' ? 'The Trench' : 'The Pipe';
  const winner = result.players[result.winnerId];
  return `<section class="series-match-result"><h3>Match ${result.match} · ${arenaName}</h3><p>Player ${result.winnerId.slice(1)} · ${escapeHtml(winner.name)} wins · Round ${result.round} · Match duration: ${formatSummaryDuration(result.durationMs)}</p>${matchStatsTable(result.players)}</section>`;
}

function renderMatchResults() {
  const modal = byId('matchResultsModal');
  if (gameState.phase !== 'finished') {
    resetMatchEndPresentation();
    modal.classList.add('hidden');
    modal.innerHTML = '';
    return;
  }
  ensureMatchEndPresentation();
  if (matchEndPresentation?.phase !== 'ready') {
    modal.classList.add('hidden');
    modal.innerHTML = '';
    return;
  }
  const winner = gameState.winner ? gameState.players[gameState.winner] : null;
  const series = gameState.series;
  const seriesDraw = Boolean(series && series.results.length < series.match);
  const seriesContinuing = Boolean(series && (seriesDraw || series.match === 1 || series.match === 2 && series.wins.P1 === 1 && series.wins.P2 === 1));
  const readyLabel = series ? seriesDraw ? `Replay Match ${series.match}` : `Ready for Match ${series.match + 1}` : '';
  const readyControls = seriesContinuing && series
    ? mode === 'hotseat'
      ? (['P1', 'P2'] as const).map((id) => `<button type="button" data-series-ready="${id}" ${series.ready.includes(id) ? 'disabled' : ''}>${series.ready.includes(id) ? `Player ${id.slice(1)} ready` : `${readyLabel} · Player ${id.slice(1)}`}</button>`).join('')
      : `<button type="button" data-series-ready="${localSeat ?? ''}" ${!localSeat || series.ready.includes(localSeat) ? 'disabled' : ''}>${localSeat && series.ready.includes(localSeat) ? 'Waiting for other Player' : readyLabel}</button>`
    : '';
  const seriesHeading = series ? `<p>BEST-OF-THREE · MATCH ${series.match} · SERIES ${series.wins.P1}-${series.wins.P2}</p>` : '<p>MATCH COMPLETE</p>';
  const matchDuration = formatSummaryDuration(elapsedSummaryDuration(gameState.matchStartedAt, gameState.matchEndedAt));
  const durationSummary = `<p class="match-results-duration">Match duration: <strong>${matchDuration}</strong>${series ? ` · ${series.mode === 'tournament' ? 'Tournament' : 'Series'} total duration: <strong>${formatSummaryDuration(elapsedSummaryDuration(series.startedAt, series.endedAt ?? gameState.matchEndedAt))}</strong>` : ''}</p>`;
  const resultTables = series && !seriesContinuing
    ? `<div class="series-results-list">${series.results.map(seriesMatchResults).join('')}</div>`
    : matchStatsTable(gameState.players);
  modal.innerHTML = `<section class="match-results-window">${seriesHeading}<h2 id="matchResultsTitle">${winner ? `${escapeHtml(winner.name)} wins${series && !seriesContinuing ? ' the series' : ''}` : 'Match results'}</h2>${durationSummary}${resultTables}<div class="match-results-actions">${readyControls}<button type="button" id="downloadCombatSummary">Download CSV summary</button>${seriesContinuing ? '' : '<button type="button" id="closeMatchResults">Review battlefield</button>'}</div></section>`;
  modal.classList.remove('hidden');
  byId('downloadCombatSummary').addEventListener('click', downloadCombatSummary);
  modal.querySelectorAll<HTMLButtonElement>('[data-series-ready]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'ready-series-match', playerId: button.dataset.seriesReady as PlayerId })));
  modal.querySelector<HTMLButtonElement>('#closeMatchResults')?.addEventListener('click', () => modal.classList.add('hidden'));
}

async function downloadCombatSummary() {
  if (gameState.phase !== 'finished') return;
  const button = byId('downloadCombatSummary') as HTMLButtonElement;
  button.disabled = true;
  button.textContent = 'Preparing CSV summary…';
  const summary: CombatSummaryExport = {
    winner: gameState.winner ? gameState.players[gameState.winner].name : null,
    turnsPlayed: gameState.turn,
    rows: (Object.keys(gameState.players) as PlayerId[]).map((playerId) => {
      const player = gameState.players[playerId];
      const stats = player.matchStats ?? { squaresMoved: 0, attackDamage: 0, perkDamage: 0, defensiveRetaliationDamage: 0, totalDamage: 0, hitPointsHealed: 0, combatDamageBlocked: 0, objectsDestroyed: 0 };
      return {
        player: playerId,
        character: player.name,
        result: playerId === gameState.winner ? 'Winner' : player.hp <= 0 ? 'Defeated' : 'Finished',
        finalHp: player.hp,
        maxHp: player.maxHp,
        squaresMoved: stats.squaresMoved,
        attackDamage: stats.attackDamage,
        perkDamage: stats.perkDamage,
        retaliationDamage: stats.defensiveRetaliationDamage ?? 0,
        totalDamage: stats.attackDamage + stats.perkDamage + (stats.defensiveRetaliationDamage ?? 0),
        objectsDestroyed: stats.objectsDestroyed ?? 0,
        hpHealed: stats.hitPointsHealed,
        combatDamageBlocked: stats.combatDamageBlocked,
      };
    }),
  };
  try {
    const csv = buildCombatSummaryCsv(summary);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = combatSummaryFilename();
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    button.textContent = 'CSV summary downloaded';
  } catch (error) {
    reportDiagnosticError('Could not export the combat summary.', error);
    button.textContent = 'CSV export failed — retry';
  } finally {
    button.disabled = false;
    setTimeout(() => { if (button.isConnected) button.textContent = 'Download CSV summary'; }, 2_500);
  }
}

function renderHintsModal() {
  const modal = byId('hintsModal');
  byId('hintsButton').textContent = hintsLanguage === 'ru' ? 'ПОДСКАЗКИ' : 'HINTS';
  modal.classList.toggle('hidden', !hintsOpen);
  if (!hintsOpen) return;
  const ru = hintsLanguage === 'ru';
  byId('hintsLanguage').textContent = ru ? 'EN' : 'RU';
  byId('hintsLanguage').title = ru ? 'Switch to English' : 'Переключить на русский';
  byId('hintsTab').textContent = ru ? 'Подсказки' : 'Hints';
  byId('characterTab').textContent = ru ? 'Персонаж' : 'Character';
  byId('hintsTab').classList.toggle('active', hintsTab === 'hints');
  byId('characterTab').classList.toggle('active', hintsTab === 'character');
  byId('damageLogTab').textContent = ru ? 'Журнал урона' : 'Damage Log';
  byId('damageLogTab').classList.toggle('active', hintsTab === 'damage');
  hotkeysTab.classList.toggle('active', hintsTab === 'hotkeys');
  byId('hintsClose').setAttribute('aria-label', ru ? 'Закрыть подсказки' : 'Close hints');
  const content = byId('hintsContent');
  content.innerHTML = hintsTab === 'hints' ? hintsRulesHtml(ru) : hintsTab === 'character' ? characterTraitHtml(ru) : hintsTab === 'hotkeys' ? hotkeysHtml() : damageLogHtml(ru);
  if (hintsTab === 'damage') {
    const intro = content.querySelector<HTMLElement>('.damage-log-intro');
    if (intro) intro.textContent = ru ? 'Все отдельные случаи урона и восстановления HP в этом матче. Потеря HP не считается уроном.' : 'Every separate instance of damage and restored HP in this match. Effects that explicitly lose HP are not damage.';
  }
  applyInterfaceLanguage();
}

function hotkeysHtml() {
  return `<h2 id="hintsTitle">Hotkeys &amp; Shortcuts</h2><p class="hotkeys-intro">Keyboard shortcuts use the shown key positions and are ignored while typing in input fields. Turn actions and Card shortcuts require an available action or enabled control. Open this tab from the HINTS button. ${escapeHtml(HOTKEY_LOADING_RESTRICTION)}</p>${HOTKEY_SECTIONS.map((section) => `<section class="hotkeys-group"><h3>${escapeHtml(section.title)}</h3><table><thead><tr><th scope="col">Keys / gesture</th><th scope="col">Action</th></tr></thead><tbody>${section.shortcuts.map((shortcut) => `<tr><td>${shortcut.keys.map((key) => `<kbd>${escapeHtml(key)}</kbd>`).join(' + ')}</td><td>${escapeHtml(shortcut.action)}${shortcut.detail ? `<small>${escapeHtml(shortcut.detail)}</small>` : ''}</td></tr>`).join('')}</tbody></table></section>`).join('')}`;
}

function characterTraitHtml(ru: boolean) {
  const player = gameState.players[actingPlayer()];
  if (!(player.character in CHARACTER_SELECT_INFO)) {
    return `<h2 id="hintsTitle">${escapeHtml(player.name)} · ${ru ? 'Персонаж' : 'Character'}</h2><p class="empty-advice">${ru ? 'У этого тестового персонажа нет особенности персонажа.' : 'This test character has no Character Trait.'}</p>`;
  }
  const character = player.character as HotseatCharacter;
  const info = CHARACTER_SELECT_INFO[character];
  if (character === 'fyrebanks') return `<h2 id="hintsTitle">Fyrebanks · Fire Mage</h2><article class="character-hint-card" style="--character-color:${playerUiColor(player.id)}"><header><span>${gameIcon('focus-lens')}</span><div><small>CHARACTER TRAIT</small><h3>Focus Lens</h3></div></header><p>${escapeHtml(FOCUS_LENS_DESCRIPTION)}</p><p>Arch Beam has base Value 0. Its before-combat effect adds this Attack's FP; its after-combat effect gives the target Burning. Cancelling the Attack Card effects prevents the corresponding effects. Dragon Claws has base Value 2, requires melee, deals 1 before-combat Damage to a Burning target, then Absorbs flames within this Attack's FP Range after combat. FP is never stored between Attacks.</p><header><span>${gameIcon('pyro-charges')}</span><div><small>CHARACTER TRAIT</small><h3>Pyro Charges</h3></div></header><p>${escapeHtml(PYRO_CHARGES_DESCRIPTION)}</p><footer><span>HP <b>${player.maxHp}</b></span><span>MOV <b>${player.moveRange}</b></span><span>ATTACK RANGE <b>${effectiveAttackRange(gameState, player)}</b></span></footer></article>`;
  if (!info.trait) return `<h2 id="hintsTitle">${escapeHtml(player.name)} · ${ru ? 'Персонаж' : 'Character'}</h2><p class="empty-advice">${ru ? 'Черты и карты этого персонажа будут добавлены позже.' : 'Traits and Cards for this character will be added later.'}</p>`;
  if (character === 'kazka') return `<h2 id="hintsTitle">${escapeHtml(info.name)} · ${ru ? 'Персонаж' : 'Character'}</h2><article class="character-hint-card" style="--character-color:${playerUiColor(player.id)}"><header><span>${gameIcon(info.traitIcon)}</span><div><small>CHARACTER TRAIT</small><h3>${escapeHtml(info.trait)}</h3></div></header><p>${escapeHtml(info.traitDescription)}</p><strong>Turn records, Removed Deck choices, and Narrative effect rules are active. No Narrative Cards have been added yet.</strong><footer><span>HP <b>${player.maxHp}</b></span><span>MOV <b>${player.moveRange}</b></span><span>ATTACK RANGE <b>${player.attackRange}</b></span></footer></article>`;
  if (character === 'merylin') return `<h2 id="hintsTitle">${escapeHtml(info.name)} · ${ru ? 'Персонаж' : 'Character'}</h2><article class="character-hint-card" style="--character-color:${playerUiColor(player.id)}"><header><span>${gameIcon(info.traitIcon)}</span><div><small>${ru ? 'ОСОБЕННОСТЬ ПЕРСОНАЖА' : 'CHARACTER TRAIT'}</small><h3>Swordcraft</h3></div></header><p>${escapeHtml(info.traitDescription)}</p><p class="character-hint-detail">Attack Cards require an active Summon. Using an Attack consumes the current Summon. If that Attack grants Summon, the new Summon is applied after the spent one and can enable another Attack during the same turn.</p><strong>Current state: ${player.merylinSummonActive ? 'Summon active · Attack enabled' : 'no Summon · Attacks disabled'}.</strong><footer><span>HP <b>${player.maxHp}</b></span><span>MOV <b>${player.moveRange}</b></span><span>ATTACK RANGE <b>MELEE</b></span></footer></article>`;
  const traitCharacter = character as Exclude<SelectableCharacter, 'merylin' | 'kazka' | 'fyrebanks'>;
  const copy = {
    shinobi: {
      trait: 'Lightsaber',
      description: ru
        ? 'Если Оби Ван Шиноби завершает свой ход, не перемещаясь, Lightsaber активируется и до конца его следующего хода даёт +1 к значениям ATT и DEF карт, а также +1 MOV. Перемещение от собственных карт Атаки или Защиты не мешает активации; обычное или вызванное врагом перемещение мешает. Некоторые эффекты могут активировать или продлить Lightsaber отдельно.'
        : 'If Obi Wan Shinobi ends his turn without moving, Lightsaber activates until the end of his next turn, adding +1 to Attack and Defend Card Values and +1 MOV. Movement from his own Attack or Defend Cards does not prevent activation; normal movement or enemy-forced movement does. Some Card effects can activate or extend Lightsaber separately.',
      detail: ru
        ? '-MOV Stacks: карты статуса Pinned, создаваемые Атаками и Перками Оби Вана. Каждая карта Pinned в Руке уменьшает MOV персонажа на 1. Одна из этих карт удаляется в конце следующего последовательного хода этого персонажа; новая карта Pinned не может быть удалена в тот же ход, в котором она была получена.'
        : "-MOV Stacks: Pinned Status Cards generated by Obi Wan's Attacks and Perks. Each Pinned Card decreases a character's MOV stat by 1 while it is in Hand. One of these Cards is removed at the end of that character's next consecutive turn; newly gained Pinned cannot be removed during the same turn it was gained.",
      status: ru
        ? `Сейчас: ${player.lightsaberBuff ? 'активен' : 'неактивен'}${player.lightsaberStacks ? ` · продление: ${player.lightsaberStacks}` : ''}.`
        : `Current state: ${player.lightsaberBuff ? 'active' : 'inactive'}${player.lightsaberStacks ? ` · duration stacks: ${player.lightsaberStacks}` : ''}.`,
    },
    orkk: {
      trait: 'Rage',
      description: ru
        ? 'Да Оркк получает 1 Rage, когда получает урон от карты или Действия, не более одного раза за общий эффект; отдельный последующий эффект может дать Rage снова. При Атаке все накопленные стаки добавляются к ATT, затем все добавленные к карте стаки Rage удаляются. В конце хода также снимается 1 стак. Если Оркк начинает ход без Щита и без Rage, он получает 1 Rage.'
        : 'Da Orkk gains 1 Rage when damaged by a Card or Action, at most once per overall effect; a separate later effect may grant Rage again. Burning Cards resolved together during Dash or at turn end grant at most 1 Rage in total, even with Double! active. Every stored stack adds +1 ATT to an Attack, then every Rage Stack applied to that Attack is consumed unless the target was an Object. One Rage Stack is also removed at turn end. If Orkk starts his turn with no Shield and no Rage, he gains 1 Rage.',
      detail: ru
        ? 'Shield: метаемый Объект, который Да Оркк может экипировать. Щит наносит урон при броске или притягивании, если проходит через клетку, занятую врагом. В начале своего хода Да Оркк получает стак Rage, если Щит не экипирован и у него нет Rage; экипированный Щит вместо этого даёт +1 к значению DEF его карт Защиты.'
        : 'Shield: A throwable Object that can be equipped by Da Orkk. The Shield deals damage when thrown or pulled through a Square occupied by an enemy. At the beginning of his turn, Da Orkk gains 1 Rage if the Shield is not equipped and he has no Rage; while equipped, the Shield instead adds +1 to the Defend Value of his Cards.',
      status: ru
        ? `Сейчас: ${player.rageStacks} Rage · Щит ${player.shieldEquipped ? 'экипирован (+1 DEF картам Защиты)' : 'снят и находится на поле как Стенной Объект'}.`
        : `Current state: ${player.rageStacks} Rage · Shield ${player.shieldEquipped ? 'equipped (+1 to Defend Card Values)' : 'unequipped on the Board as a Wall Object'}.`,
    },
    magician: {
      trait: 'Classic Wizardry',
      description: ru
        ? 'После разрешения своей карты Атаки или Перка-заклинания Лонг Хэт Логан создаёт 1 Mana, максимум 3, пока действует режим Generate. Если ход начинается с 3 Mana, он выбирает: сохранить Mana и продолжить Generate либо потратить все 3, включив Consume на этот ход. Consume даёт +1 к дальности Атаки и активирует указанные на картах усиленные эффекты, но обычное разрешение заклинаний в этот ход Mana не создаёт.'
        : 'After resolving his own Attack Card or Perk spell, Long Hat Logan generates 1 Mana, up to 3, while in Generate mode. If he starts a turn with 3 Mana, he may keep it and continue Generating or spend all 3 to enter Consume for that turn. Consume grants +1 Attack Range and enables the advanced effects printed on his Cards, but normal spell resolution does not generate Mana that turn.',
      detail: '',
      status: ru
        ? `Сейчас: ${player.manaPoints}/3 Mana · режим ${player.manaMode === 'consume' ? 'Consume' : 'Generate'}.`
        : `Current state: ${player.manaPoints}/3 Mana · ${player.manaMode === 'consume' ? 'Consume' : 'Generate'} mode.`,
    },
    spectre: {
      trait: 'Replica',
      description: ru
        ? 'Spectre создаёт одну неподвижную Реплику. Spectre и Реплика используют общие HP, Руку, Колоду, Сброс, Действия, модификаторы и ограничения хода. Любое тело может быть источником ближней Атаки, а урон по Реплике снимает HP Spectre.'
        : 'Spectre creates one immobile Replica. Spectre and the Replica share HP, Hand, Deck, Discard, Actions, modifiers, and turn limits. Either body may originate a melee Attack, and Damage dealt through combat against the Replica reduces Spectre’s HP.',
      detail: ru
        ? 'Позиционные правила используют участвующее тело: дальность, линия видимости и Высота берутся от атакующего тела; бонус Базы и эффекты вокруг защищающегося — от атакованного тела. Реплика блокирует движение и линию видимости, считается Объектом и может быть перемещена толчком или притягиванием.'
        : 'Positional rules use the involved body: Range, line of sight, and High Ground come from the attacking body; Base DEF and centered defensive effects come from the attacked body. The Replica blocks movement and line of sight, counts as an Object, and can be pushed or pulled.',
      status: ru
        ? `Сейчас: ${gameState.objects.some((object) => object.kind === 'spectre-replica' && object.ownerId === player.id) ? 'Реплика находится на поле' : 'Реплики нет'}.`
        : `Current state: ${gameState.objects.some((object) => object.kind === 'spectre-replica' && object.ownerId === player.id) ? 'Replica on the Board' : 'no Replica'}.`,
    },
    wreckna: {
      trait: 'Phylactery · Entombed',
      description: ru ? 'Наполняйте Объекты бессмертной душой Врекны и усиливайте карты в зависимости от типа Филактерии. Пока существует хотя бы одна Филактерия, урон не может снизить HP Врекны ниже 1, но атакующий получает полную статистику урона.' : 'Infuse Objects with Wreckna’s undead Soul and increase Card power depending on the Phylactery type. While at least one Phylactery exists, Damage cannot reduce Wreckna below 1 HP, but the attacker receives full post-match Damage credit.',
      detail: ru ? 'Entombed: потратьте 2 MOV, чтобы войти в Гробницу. Восстановите 1 HP, если начинаете ход внутри Гробницы.' : 'Entombed: Spend 2 MOV to enter a Tomb. Restore 1 Hit Point when beginning a turn inside a Tomb.',
      status: player.wrecknaInsideTombId ? (ru ? 'Текущий статус: внутри Гробницы.' : 'Current state: inside a Tomb.') : (ru ? 'Текущий статус: левитирует на поле.' : 'Current state: levitating on the Board.'),
    },
    'john-christ': {
      trait: 'Possessed',
      description: ru
        ? 'После получения любого урона John Christ входит в Spirit Form. В этой форме все его карты Атаки получают +2 ATT, дальность Атаки становится ближней (1 клетка), а Form получает 1 MOV независимо от отрицательных эффектов движения. Он может проходить через клетки с врагами. Каждая занятая врагом клетка возвращает потраченный на вход 1 MOV и один раз за ход отнимает 1 MOV у пересечённого врага до конца его хода. Он не может завершить движение или ход на одной клетке с врагом. После выхода из Spirit Form дальность Атаки снова становится 3.'
        : 'After receiving any Damage, John Christ enters Spirit Form and adds Judgement to his Hand unless it is already there. Judgement is unique, exists only in Hand, and is Removed whenever it leaves Hand. In Spirit Form, all of his Attack Cards gain +2 ATT, his Attack Range becomes melee Range 1, and the Form receives 1 MOV regardless of negative movement effects. He may move through enemy-occupied Squares. Each enemy-occupied Square refunds the 1 MOV spent to enter it and siphons 1 MOV from that enemy until the end of their turn, once per enemy per John turn. He cannot finish movement or end his turn on the same Square as an enemy. An Attack initiated in Spirit Form keeps the Form active through all post-combat effects and choices, then exits it. Leaving Spirit Form restores Attack Range 3.',
      detail: ru
        ? 'Spirit Form запрещает использовать карты, в названии которых есть “Bless”. Негативные модификаторы MOV применяются к общему запасу John и не уменьшают собственный 1 MOV формы. Исключение: если John в одном ходу вошёл в Form, потратил её MOV, вышел, затем потратил весь оставшийся общий MOV и вошёл снова, повторный вход даёт 0 MOV. Если общий MOV ещё остался, повторный вход даёт 1 MOV. Полностью потраченный MOV формы уменьшает общий запас на 1 при выходе; возвраты за занятые клетки его не увеличивают. Форма проходит сквозь врагов, Объекты, Щиты и Стены. Blessing создаёт Stoic Shell: восстанавливает 1 HP в начале хода, без накопления. Урон снимает Stoic Shell.'
        : 'Spirit Form prevents Cards containing “Bless” in their name from being used. Judgement cannot pay for Guard or Dash and is automatically Removed during overstacking or at the end of John’s turn. Negative MOV modifiers affect John’s cumulative pool and never reduce the Form’s own 1 MOV. Exception: if John enters the Form, spends its MOV, exits, spends all remaining cumulative MOV, and enters again during the same turn, that second entry has 0 MOV. If cumulative MOV remains, re-entry still grants 1 MOV. Fully spending the Form’s MOV subtracts 1 from the cumulative pool on exit; occupied-Square refunds do not increase it. The Form crosses enemies, Objects, Shields, and Walls. Blessings create Stoic Shell: restore 1 HP at turn start, without stacking. HP Damage removes Stoic Shell.',
      status: ru
        ? `Сейчас: ${player.spiritForm ? 'Spirit Form активна' : 'обычная форма'} · Stoic Shell ${player.stoicShell ? 'активна' : 'неактивна'} · отложено Blessing: ${player.queuedBlessingCardIds.length}.`
        : `Current state: ${player.spiritForm ? 'Spirit Form active' : 'normal form'} · Stoic Shell ${player.stoicShell ? 'active' : 'inactive'} · queued Blessings: ${player.queuedBlessingCardIds.length}.`,
    },
  }[traitCharacter];
  return `<h2 id="hintsTitle">${escapeHtml(info.name)} · ${ru ? 'Персонаж' : 'Character'}</h2><article class="character-hint-card" style="--character-color:${playerUiColor(player.id)}"><header><span>${gameIcon(info.traitIcon)}</span><div><small>${ru ? 'ОСОБЕННОСТЬ ПЕРСОНАЖА' : 'CHARACTER TRAIT'}</small><h3>${escapeHtml(copy.trait)}</h3></div></header><p>${escapeHtml(copy.description)}</p>${copy.detail ? `<p class="character-hint-detail">${escapeHtml(copy.detail)}</p>` : ''}<strong>${escapeHtml(copy.status)}</strong><footer><span>HP <b>${player.maxHp}</b></span><span>MOV <b>${player.moveRange}</b></span><span>${ru ? 'ДАЛЬНОСТЬ АТАКИ' : 'ATTACK RANGE'} <b>${player.attackRange}</b></span></footer></article>`;
}

function damageLogHtml(ru: boolean) {
  type DamageEntry = { eventType?: 'damage' | 'healing'; turn: number; targetId: PlayerId; sourceId: PlayerId; sourceKind: 'attack' | 'perk' | 'defense' | 'other'; amount: number; hpAfter: number; collision: boolean };
  const entries = ((gameState as GameState & { damageLog?: DamageEntry[] }).damageLog ?? []);
  const combatRows = gameState.log.map((line, index) => `<li><i>#${gameState.log.length - index}</i><span>${cardTextHtml(line)}</span></li>`).join('');
  const combatLog = `<section class="damage-log-combat"><header><div><h3>${ru ? 'Журнал боя' : 'Combat Log'}</h3><p>${ru ? `Все записи: ${gameState.log.length}` : `All entries: ${gameState.log.length}`}</p></div></header>${combatRows ? `<ol>${combatRows}</ol>` : `<div class="damage-log-empty">${ru ? 'Записей боя пока нет.' : 'There are no combat entries yet.'}</div>`}</section>`;
  const sections = (Object.keys(gameState.players) as PlayerId[]).map((playerId) => {
    const player = gameState.players[playerId];
    const received = entries.map((entry, index) => ({ entry, index })).filter(({ entry }) => entry.targetId === playerId).reverse();
    const total = received.reduce((sum, { entry }) => entry.eventType === 'healing' ? sum : sum + entry.amount, 0);
    const rows = received.map(({ entry, index }) => {
      const source = gameState.players[entry.sourceId];
      if (entry.eventType === 'healing') return `<li class="healing-entry"><b>+${entry.amount}</b><span>${ru ? `Ход ${entry.turn}` : `Turn ${entry.turn}`} · ${escapeHtml(source?.name ?? entry.sourceId)} · ${ru ? 'исцеление' : 'Healing'}</span><small>${ru ? 'HP после исцеления' : 'HP after healing'}: ${entry.hpAfter}</small><i>#${index + 1}</i></li>`;
      const kind = entry.sourceKind === 'defense' ? (ru ? 'эффект защиты' : 'Defence effect') : entry.sourceKind === 'attack' ? (ru ? 'атака' : 'Attack') : entry.sourceKind === 'perk' ? (ru ? 'перк' : 'Perk') : (ru ? 'другой эффект' : 'Other effect');
      return `<li><b>${entry.amount}</b><span>${ru ? `Ход ${entry.turn}` : `Turn ${entry.turn}`} · ${escapeHtml(source?.name ?? entry.sourceId)} · ${kind}${entry.collision ? ` · ${ru ? 'столкновение' : 'collision'}` : ''}</span><small>${ru ? 'HP после урона' : 'HP after damage'}: ${entry.hpAfter}</small><i>#${index + 1}</i></li>`;
    }).join('');
    return `<article class="damage-log-player" style="--player-color:${playerUiColor(playerId)}"><header><span></span><div><h3>${escapeHtml(player.name)}</h3><p>${ru ? `Всего получено урона: ${total}` : `Total damage received: ${total}`}</p></div></header>${rows ? `<ol>${rows}</ol>` : `<div class="damage-log-empty">${ru ? 'Этот персонаж ещё не получал урон.' : 'This character has not received any damage yet.'}</div>`}</article>`;
  }).join('');
  return `<h2 id="hintsTitle">${ru ? 'Журнал урона' : 'Damage Log'}</h2><p class="damage-log-intro">${ru ? 'Каждая отдельная запись урона, полученного персонажами в этом матче. Потеря HP не считается уроном.' : 'Every separate instance of damage received by a character in this match. Effects that explicitly lose HP are not damage.'}</p><div class="damage-log-grid">${sections}</div>${combatLog}`;
}

function renderWeaverChoiceModal() {
  const modal = byId('weaverChoiceModal');
  const choice = gameState.weaverChoice;
  const visible = gameState.phase === 'choosing-weaver-story' && Boolean(choice) && canLocalAct(choice!.targetId);
  modal.classList.toggle('hidden', !visible);
  if (!visible || !choice) { modal.innerHTML = ''; weaverChoiceKey = ''; return; }
  const target = gameState.players[choice.targetId];
  const kazka = gameState.players[choice.kazkaId];
  const key = `${gameState.turn}:${choice.targetId}:${target.weaverRemovedAtLastChoice}`;
  if (key !== weaverChoiceKey) { weaverChoiceKey = key; weaverSelectingDiscard = false; }
  const discardable = target.hand.some((card) => !cardDefinition(card).cannotBeDiscarded);
  const hand = target.hand.map((instance) => {
    const card = cardDefinition(instance);
    const unavailable = card.cannotBeDiscarded || !weaverSelectingDiscard;
    return `<button type="button" class="weaver-hand-card card ${cardVisualClass(card)}" data-weaver-discard="${escapeHtml(instance.instanceId)}" ${unavailable ? 'disabled' : ''}><span>${card.cannotBeDiscarded ? 'CANNOT DISCARD' : weaverSelectingDiscard ? 'SELECT TO DISCARD' : 'IN HAND'}</span><strong>${cardNameHtml(card, true)}</strong><div><b>${card.value}</b> ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></button>`;
  }).join('');
  modal.innerHTML = `<div class="choice-dialog weaver-choice-dialog"><span>KAZKA · WEAVER OF STORIES</span><h2 id="weaverChoiceTitle">${escapeHtml(target.name)}: Choose</h2><p>${escapeHtml(target.name)} has ${target.removedDeck?.length ?? 0} negative Status Cards in the Removed Deck. Choose how to answer Kazka's story.</p><div class="choice-cards"><button id="weaverDrawChoice" type="button" ${target.hp < 1 ? 'disabled' : ''}><strong>Draw 1 Card for 1 HP</strong><small>Lose 1 HP, then draw 1 Card.</small></button><button id="weaverDiscardChoice" type="button" ${!discardable ? 'disabled' : ''}><strong>Discard a Card</strong><small>Choose one discardable Card from your Hand.</small></button></div><section class="weaver-hand"><h3>Your Hand · ${target.hand.length} Card${target.hand.length === 1 ? '' : 's'}</h3>${hand || '<p>Your Hand is empty.</p>'}</section><p class="weaver-choice-outcome" id="weaverChoiceOutcome" aria-live="polite">${weaverSelectingDiscard ? 'Select a Card from your Hand to discard.' : 'Hover over an option to see what Kazka receives.'}</p></div>`;
  const outcome = modal.querySelector<HTMLElement>('#weaverChoiceOutcome')!;
  const drawButton = modal.querySelector<HTMLButtonElement>('#weaverDrawChoice')!;
  const discardButton = modal.querySelector<HTMLButtonElement>('#weaverDiscardChoice')!;
  const baseMessage = outcome.textContent ?? '';
  const describe = (button: HTMLButtonElement, message: string) => {
    button.addEventListener('pointerenter', () => { outcome.textContent = message; });
    button.addEventListener('focus', () => { outcome.textContent = message; });
    button.addEventListener('pointerleave', () => { outcome.textContent = baseMessage; });
    button.addEventListener('blur', () => { outcome.textContent = baseMessage; });
  };
  describe(drawButton, `${kazka.name} will restore 1 HP, up to her maximum.`);
  describe(discardButton, `${kazka.name} will draw 1 Card.`);
  drawButton.addEventListener('click', () => dispatch({ type: 'weaver-choice', playerId: target.id, choice: 'draw' }));
  discardButton.addEventListener('click', () => {
    const automatic = target.hand.find((card) => card.cardId === 'overpower');
    if (automatic) dispatch({ type: 'weaver-choice', playerId: target.id, choice: 'discard', cardInstanceId: automatic.instanceId });
    else { weaverSelectingDiscard = true; renderWeaverChoiceModal(); }
  });
  modal.querySelectorAll<HTMLButtonElement>('[data-weaver-discard]:not(:disabled)').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'weaver-choice', playerId: target.id, choice: 'discard', cardInstanceId: button.dataset.weaverDiscard! })));
}

function renderDrawnPerkModal() {
  let modal = document.getElementById('drawnPerkModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'drawnPerkModal';
    modal.className = 'choice-modal hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'drawnPerkTitle');
    document.body.append(modal);
  }
  const pending = Object.values(gameState.players).filter((player) => player.hp > 0 && (player.perkMode?.pendingChoices ?? 0) > 0);
  const visible = hasPendingPerkChoice(gameState);
  modal.classList.toggle('hidden', !visible);
  if (!visible) { modal.innerHTML = ''; return; }
  const player = mode === 'online' ? pending.find((player) => player.id === localSeat) : pending[0];
  if (!player) {
    modal.innerHTML = '<div class="choice-dialog"><span>PERK MODE</span><h2 id="drawnPerkTitle">Waiting for a Perk choice</h2><p>Play resumes once the drawn PERK Cards are exchanged.</p></div>';
    return;
  }
  modal.innerHTML = `<div class="choice-dialog focus-choice-dialog"><span>PERK MODE · ${player.perkMode!.pendingChoices} CHOICE(S)</span><h2 id="drawnPerkTitle">${escapeHtml(player.name)}: choose a Perk</h2><p>Your PERK Card is Removed. Choose one remaining Perk to add to your Hand.</p><div class="choice-cards">${drawnPerkCandidates(player).map((cardId) => focusSelectionCardHtml(cardId, 'data-drawn-perk')).join('')}</div></div>`;
  modal.querySelectorAll<HTMLButtonElement>('[data-drawn-perk]').forEach((button) => button.onclick = () => dispatch({ type: 'choose-drawn-perk', playerId: player.id, cardId: button.dataset.drawnPerk as Extract<GameCommand, { type: 'choose-drawn-perk' }>['cardId'] }));
}

function renderSpellsingerDiscardModal() {
  const modal = byId('spellsingerDiscardModal');
  const player = gameState.players[gameState.activePlayerId];
  const visible = gameState.phase === 'choosing-spellsinger-discard' && canLocalAct(player.id);
  modal.classList.toggle('hidden', !visible);
  if (!visible) { modal.innerHTML = ''; return; }
  modal.innerHTML = `<div class="choice-dialog spellsinger-discard-dialog"><span>SPELLSINGER STANCE · LEVEL 3</span><h2 id="spellsingerDiscardTitle">Draw a Card from Discard</h2><p>Choose one Card to return to your Hand. Then gain Summon.</p><div class="discard-card-grid">${[...player.discard].reverse().map((instance) => {
    const card = cardDefinition(instance);
    return `<button type="button" class="card ${cardVisualClass(card)}" data-spellsinger-draw="${escapeHtml(instance.instanceId)}"><span>DRAW FROM DISCARD</span><strong>${cardNameHtml(card, true)}</strong><small>${cardRulesHtml(card)}</small></button>`;
  }).join('')}</div></div>`;
  modal.querySelectorAll<HTMLButtonElement>('[data-spellsinger-draw]').forEach((button) => button.onclick = () => dispatch({ type: 'spellsinger-discard', playerId: player.id, cardInstanceId: button.dataset.spellsingerDraw! }));
}

function renderMockingjayNarrativeModal() {
  const modal = byId('mockingjayNarrativeModal');
  const pending = (gameState as GameStateWithMockingjay).mockingjayNarrativeSpend;
  const visible = gameState.phase === 'choosing-mockingjay-narrative' && Boolean(pending) && canLocalAct(pending!.playerId);
  modal.classList.toggle('hidden', !visible);
  if (!visible || !pending) { modal.innerHTML = ''; return; }
  const cards = narrativeCardsInHand(gameState, pending.playerId);
  modal.innerHTML = `<div class="choice-dialog mockingjay-narrative-dialog"><span>MOCKINGJAY · AFTER COMBAT</span><h2 id="mockingjayNarrativeTitle">Spend a Narrative Card?</h2><p>Discard one Narrative Card from your Hand to trigger a Narrative effect. Its own printed effect is not played. ${cardTextHtml('Heated Debate is Removed when discarded.')}</p><div class="discard-card-grid">${cards.map((instance) => {
    const card = cardDefinition(instance);
    return `<button type="button" class="card ${cardVisualClass(card)}" data-mockingjay-spend="${escapeHtml(instance.instanceId)}"><span>DISCARD TO TRIGGER NARRATIVE</span><strong>${cardNameHtml(card, true)}</strong><small>${cardRulesHtml(card)}</small></button>`;
  }).join('')}</div><button type="button" class="choice-decline" id="mockingjayDecline">Decline</button></div>`;
  modal.querySelectorAll<HTMLButtonElement>('[data-mockingjay-spend]').forEach((button) => {
    button.onclick = () => dispatch({ type: 'mockingjay-narrative-choice', playerId: pending.playerId, cardInstanceId: button.dataset.mockingjaySpend! });
  });
  modal.querySelector<HTMLButtonElement>('#mockingjayDecline')!.onclick = () => dispatch({ type: 'mockingjay-narrative-choice', playerId: pending.playerId, cardInstanceId: null });
}

function renderNarrativeModal() {
  const modal = byId('narrativeModal');
  const restore = byId('narrativeRestore');
  const targetPrompt = byId('narrativeTargetPrompt');
  const pending = (gameState as GameStateWithNarrative).narrativeChoice;
  const visible = gameState.phase === 'choosing-narrative' && Boolean(pending) && canLocalAct(pending!.kazkaId);
  const targeting = gameState.phase === 'choosing-narrative-target' && Boolean(pending?.selectedEffect) && canLocalAct(pending!.kazkaId);
  targetPrompt.classList.toggle('hidden', !targeting);
  if (targeting && pending?.selectedEffect) {
    const label = pending.selectedEffect === 'enemy-position' ? 'return to their starting Square'
      : pending.selectedEffect === 'enemy-hp' ? 'revert their HP' : 'copy their Removed Status Card';
    targetPrompt.innerHTML = `<span>Click a highlighted enemy to ${label}.</span><button type="button">Cancel effect</button>`;
    targetPrompt.querySelector('button')!.onclick = () => dispatch({ type: 'narrative-choice', playerId: pending.kazkaId, effect: 'refuse' });
  } else targetPrompt.innerHTML = '';
  if (!visible || !pending) {
    modal.classList.add('hidden');
    restore.classList.add('hidden');
    modal.innerHTML = '';
    narrativeChoiceKey = '';
    narrativeMinimized = false;
    return;
  }
  if (narrativeChoiceKey !== pending.id) {
    narrativeChoiceKey = pending.id;
    narrativeMinimized = false;
  }
  modal.classList.toggle('hidden', narrativeMinimized);
  restore.classList.toggle('hidden', !narrativeMinimized);
  restore.onclick = () => { narrativeMinimized = false; renderNarrativeModal(); };
  if (narrativeMinimized) return;
  const kazka = gameState.players[pending.kazkaId];
  const effects: Array<{ id: NarrativeEffect; label: string; detail: string; enabled: boolean }> = [
    { id: 'enemy-position', label: 'Return an enemy', detail: 'Move a visible enemy in range to their turn-start Square.', enabled: narrativeTargets(gameState, kazka.id, 'enemy-position').length > 0 },
    { id: 'enemy-hp', label: 'Revert enemy HP', detail: 'Set a visible enemy’s HP to its turn-start value.', enabled: narrativeTargets(gameState, kazka.id, 'enemy-hp').length > 0 },
    { id: 'copy-status', label: 'Copy Removed Status', detail: 'Copy the top Status Card of an enemy’s Removed Deck into that enemy’s Hand.', enabled: narrativeTargets(gameState, kazka.id, 'copy-status').length > 0 },
    { id: 'self-position', label: 'Return Kazka', detail: `Move Kazka to her turn-start Square${kazka.turnStartRecord ? ` (${cellLabel(kazka.turnStartRecord.position)})` : ''}.`, enabled: narrativeStartSquareAvailable(gameState, kazka.id) },
    { id: 'self-hp', label: 'Revert Kazka HP', detail: `Set Kazka’s HP to her turn-start value${kazka.turnStartRecord ? ` (${kazka.turnStartRecord.hp})` : ''}.`, enabled: narrativeHpChanged(gameState, kazka.id) },
  ];
  modal.innerHTML = `<div class="choice-dialog narrative-dialog"><span>KAZKA · NARRATIVE EFFECT</span><h2 id="narrativeTitle">Choose how the story changes</h2><p>Select one effect. For enemy effects, click a highlighted character on the battlefield. Enemy effects require a visible enemy within Kazka’s Range ${effectiveAttackRange(gameState, kazka)}. HP reversion sets the recorded value directly; a return requires an unoccupied starting Square.</p><div class="narrative-options">${effects.map((effect) => `<button type="button" data-narrative-effect="${effect.id}" ${effect.enabled ? '' : 'disabled'}><strong>${escapeHtml(effect.label)}</strong><small>${escapeHtml(effect.detail)}</small></button>`).join('')}</div><div class="narrative-actions"><button type="button" id="narrativeRefuse">Refuse effect</button><button type="button" id="narrativeMinimize">Minimize · review battlefield</button></div></div>`;
  modal.querySelectorAll<HTMLButtonElement>('[data-narrative-effect]:not(:disabled)').forEach((button) => button.addEventListener('click', () => {
    const effect = button.dataset.narrativeEffect as NarrativeEffect;
    dispatch({ type: 'narrative-choice', playerId: kazka.id, effect });
  }));
  modal.querySelector<HTMLButtonElement>('#narrativeRefuse')!.addEventListener('click', () => dispatch({ type: 'narrative-choice', playerId: kazka.id, effect: 'refuse' }));
  modal.querySelector<HTMLButtonElement>('#narrativeMinimize')!.addEventListener('click', () => { narrativeMinimized = true; renderNarrativeModal(); });
}

function renderOnceUponReturnModal() {
  const modal = byId('onceUponReturnModal');
  const pending = (gameState as GameStateWithOnceUpon).onceUponReturn;
  const visible = gameState.phase === 'choosing-once-upon-return' && Boolean(pending) && canLocalAct(pending!.playerId);
  modal.classList.toggle('hidden', !visible);
  if (!visible || !pending) { modal.innerHTML = ''; return; }
  const player = gameState.players[pending.playerId];
  const choices = pending.drawnInstanceIds.flatMap((id) => {
    const instance = player.hand.find((card) => card.instanceId === id);
    if (!instance) return [];
    const card = cardDefinition(instance);
    return [`<button type="button" class="card ${cardVisualClass(card)}" data-once-upon-return="${escapeHtml(id)}"><span>RETURN TO TOP OF DECK</span><strong>${cardNameHtml(card, true)}</strong><div><b>${card.value}</b> ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></button>`];
  }).join('');
  modal.innerHTML = `<div class="choice-dialog once-upon-return-dialog"><span>KAZKA · ${cardNameHtml(cardDefinition({ instanceId: '', cardId: 'once-upon-a-time' }), true)} · LEVEL ${pending.level}</span><h2 id="onceUponReturnTitle">Choose a Card to return</h2><p>Choose one of the two Cards you just drew. It will be placed on top of your Deck.${pending.level >= 2 ? ' Then choose a Narrative effect.' : ''}</p><div class="once-upon-return-cards">${choices}</div></div>`;
  modal.querySelectorAll<HTMLButtonElement>('[data-once-upon-return]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'once-upon-return', playerId: pending.playerId, cardInstanceId: button.dataset.onceUponReturn! })));
}

function renderKamelotRemovalModal() {
  const modal = byId('kamelotRemovalModal');
  const pending = (gameState as GameStateWithKamelotRemoval).kamelotRemoval;
  const visible = gameState.phase === 'choosing-kamelot-removal' && Boolean(pending) && canLocalAct(pending!.playerId);
  modal.classList.toggle('hidden', !visible);
  if (!visible || !pending) { modal.innerHTML = ''; return; }
  const player = gameState.players[pending.playerId];
  const options = [
    ...player.hand.map((card, index) => ({ card, pile: 'Hand', position: index + 1 })),
    ...player.deck.map((card, index) => ({ card, pile: 'Deck', position: player.deck.length - index })),
    ...player.discard.map((card, index) => ({ card, pile: 'Discard', position: player.discard.length - index })),
  ].filter(({ card }) => isNegativeStatusCard(card));
  const cards = options.map(({ card: instance, pile, position }) => {
    const card = cardDefinition(instance);
    return `<button type="button" class="kamelot-removal-card card ${cardVisualClass(card)}" data-kamelot-remove="${escapeHtml(instance.instanceId)}"><span>${pile.toUpperCase()} · ${position} FROM TOP</span><strong>${cardNameHtml(card, true)}</strong><div><b>${card.value}</b> STATUS VALUE</div><small>${cardRulesHtml(card)}</small></button>`;
  }).join('');
  modal.innerHTML = `<div class="choice-dialog kamelot-removal-dialog"><span>KAMELOT STANCE · LEVEL 3</span><h2 id="kamelotRemovalTitle">Remove Cards or gain Overpower</h2><p>Remove up to ${pending.remaining} more negative Card${pending.remaining === 1 ? '' : 's'} from Hand, Deck or Discard. Finish now to gain ${pending.remaining} Overpower Card${pending.remaining === 1 ? '' : 's'} instead.</p><div class="kamelot-removal-grid">${cards}</div><button type="button" class="choice-decline" id="kamelotRemovalFinish">Finish · gain ${pending.remaining} Overpower</button></div>`;
  modal.querySelectorAll<HTMLButtonElement>('[data-kamelot-remove]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'kamelot-remove', playerId: pending.playerId, cardInstanceId: button.dataset.kamelotRemove! })));
  modal.querySelector<HTMLButtonElement>('#kamelotRemovalFinish')!.addEventListener('click', () => dispatch({ type: 'kamelot-remove', playerId: pending.playerId, cardInstanceId: null }));
}

function renderDiscardModal() {
  const modal = byId('discardModal');
  const player = discardViewerPlayerId ? gameState.players[discardViewerPlayerId] : null;
  modal.classList.toggle('hidden', !player);
  if (!player) return;
  const removed = discardViewerKind === 'removed';
  const cards = [...(removed ? player.removedDeck ?? [] : player.discard)].reverse();
  const pileName = removed ? 'Removed Deck' : 'Discard Deck';
  const choiceProgress = removed ? ` · ${Math.max(0, cards.length - (player.weaverRemovedAtLastChoice ?? 0))} added since the last Choice Event` : '';
  byId('discardContent').innerHTML = `<span class="discard-eyebrow">PUBLIC CARD INFORMATION</span><h2 id="discardTitle">${escapeHtml(player.name)} · ${pileName}</h2><p>${cards.length} Card${cards.length === 1 ? '' : 's'}${choiceProgress} · newest ${removed ? 'Removed' : 'discarded'} Card shown first</p>${cards.length === 0 ? `<div class="discard-empty">This ${pileName} is empty.</div>` : `<div class="discard-card-grid">${cards.map((instance, index) => { const card = cardDefinition(instance); return `<article class="card ${cardVisualClass(card)}"><span>${index === 0 ? `TOP OF ${removed ? 'REMOVED' : 'DISCARD'} · ` : ''}${card.kind.toUpperCase()}</span><strong>${cardNameHtml(card, true)}</strong><div><b>${card.value}</b> ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></article>`; }).join('')}</div>`}`;
}

function hintsRulesHtml(ru: boolean) {
  if (ru) return `<h2 id="hintsTitle">Правила хода</h2><div class="rules-grid">
    <article><h3>Доступные действия</h3><p><b>Свободное движение + карта:</b> возьмите карту и получите очки движения. Можно двигаться до и после других действий.</p><p><b>Атака:</b> выберите карту Атаки и допустимую цель. Обычно доступно до двух Действий за ход.</p><p><b>Перк:</b> разыграйте один Перк напрямую на 1-м уровне или поместите его в Spell Echo. За ход можно использовать только один Перк.</p><p><b>Защита:</b> когда вас атакуют, сыграйте карту Защиты или примите удар.</p><p><b>Завершающие приёмы:</b> Guard — взять и сбросить карту; Dash — сбросить карту, не являющуюся Blessing, и снова двигаться. Оба немедленно завершают ход.</p></article>
    <article><h3>Правила боя</h3><p>Сравните итоговую Силу Атаки и Защиты после всех бонусов и штрафов. Если Атака выше, цель получает урон, равный разнице. При равенстве или меньшей Атаке боевой урон не наносится.</p><p>Эффекты карт срабатывают в указанное время: до боя, во время сравнения или после боя. Эффект, отменяющий карту Атаки, не отменяет внешние бонусы к её Силе.</p><h3>Статусные карты</h3><p>Статусные карты занимают место в Руке и действуют, пока находятся там. Их оранжевая рамка отличает их от обычных карт. Правила конкретного Статуса определяют, можно ли его сбросить или удалить. При лимите Руки в 5 карт несбрасываемые Статусы нельзя выбрать для обычного сброса.</p></article></div>`;
  return `<h2 id="hintsTitle">Turn Rules</h2><div class="rules-grid">
    <article><h3>Available Player Actions</h3><p><b>Free Move + Draw Card:</b> draw a Card and gain movement. Movement may be split before and after other Actions.</p><p><b>Action: Attack:</b> select an Attack Card and a valid target. A Player normally has up to two Actions per turn.</p><p><b>Action: Perk:</b> play one Perk directly at Level 1 or place it in Spell Echo. Only one Perk may be used each turn.</p><p><b>Action: Defend:</b> when attacked, play a Defend Card or take the hit.</p><p><b>Finishing Moves:</b> Guard draws and discards a Card; Dash discards one non-Blessing Card and grants another movement. Either immediately ends the turn when resolved.</p></article>
    <article><h3>Combat Stack</h3><ol><li><b>Before combat:</b> resolve the Defender's pre-combat Card effect first, then the Attacker's pre-combat Card effect.</li><li><b>Reveal:</b> reveal the selected Attack and Defend Cards. The combat screen lists every pre-combat Value change, Damage instance, and cancelled effect.</li><li><b>Combat Cards:</b> a Combat Card is any separate Card from Hand that can optionally be applied after the Attack and Defend Cards have been selected and played. Each Player privately selects no more than one applicable Combat Card, or selects “Use no Combat Cards.” Neither Player's selection or effect is shown until both have submitted.</li><li><b>Combat Card reveal:</b> reveal both selections together, apply their effects, update Attack and Defend Values, and list every newly applied effect.</li><li><b>Result and confirmation:</b> compare the final Values. Attack above Defend deals the difference as combat Damage; a tie or lower Attack deals none. After both Players confirm and close the combat screen, resolve and animate the Attacker's post-combat effects first, followed by the Defender's post-combat effects.</li></ol><p>Cancelling a played Card's effect does not cancel external modifiers unless their own rules say so. Choices intrinsic to the already played Attack or Defend Card are combat effects, but are not additional Combat Cards from Hand.</p><h3>Status Cards</h3><p>Status Cards occupy Hand space and apply their effects while held. Their orange highlight distinguishes them from regular Cards. Each Status specifies whether it may be discarded or Removed. At the five-Card end-of-turn Hand limit, non-discardable Status Cards cannot be chosen for a normal discard. By default, a Blessing is Removed from its holder's Deck whenever that holder uses or discards it, unless the Blessing explicitly states otherwise.</p></article></div>`;
}

function renderFighter(id: PlayerId, elementId: string, side: 'left' | 'right') {
  const player = gameState.players[id];
  const element = byId(elementId);
  element.className = `fighter ${side}${elementId === 'p3Stats' ? ' violet' : ''}`;
  element.style.setProperty('--fighter-color', playerUiColor(id));
  // Combat is resolved in state before its authored attack animation reaches
  // the victim. Preserve the last presented HP/statuses until that hit frame.
  if (combatImpactUiDeferred() && element.querySelector('.hp-copy')) return;
  const hpPercent = player.hp / player.maxHp * 100;
  const manaMode = player.manaMode === 'consume' ? '<small>CONSUME</small>' : '';
  const mana = player.character === 'magician' ? `<div class="mana-storage" title="Classic Wizardry Mana: ${player.manaPoints}/3">${[1, 2, 3].map((point) => `<i class="${point <= player.manaPoints ? 'filled' : ''}"></i>`).join('')}${manaMode}</div>` : '';
  const pyro = player.character === 'fyrebanks' ? `<div class="mana-storage pyro-storage" title="Pyro Charges: ${player.pyroCharges ?? 0}/3" aria-label="Pyro Charges: ${player.pyroCharges ?? 0} of 3">${[1, 2, 3].map((charge) => `<i class="${charge <= (player.pyroCharges ?? 0) ? 'filled' : ''}"></i>`).join('')}<small>PYRO CHARGES</small></div>` : '';
  const title = player.character === 'magician' ? ' · THE MAGICIAN' : player.character === 'fyrebanks' ? ' · FIRE MAGE' : '';
  const abilityIcon = playerAbilityIcon(player);
  const statusIcons = playerStatusIcons(player);
  const totalDamage = player.matchStats?.totalDamage ?? 0;
  const removedCount = Object.values(gameState.players).some((candidate) => candidate.character === 'kazka')
    ? `<small class="fighter-removed-count" title="Negative Status Cards in Removed Deck · ${Math.max(0, (player.removedDeck?.length ?? 0) - (player.weaverRemovedAtLastChoice ?? 0))} since the last Choice Event">REMOVE ${player.removedDeck?.length ?? 0}</small>` : '';
  element.innerHTML = `<div><span>${id === 'P1' ? 'PLAYER 01' : id === 'P2' ? 'PLAYER 02' : 'PLAYER 03'}${title}</span><strong>${player.name}</strong>${removedCount}</div><div class="fighter-vitals"><div class="fighter-damage" aria-label="${escapeHtml(player.name)} total damage dealt: ${totalDamage}"><span>TOTAL DAMAGE</span><b>${totalDamage}</b></div><div class="hp-copy"><b>${player.hp}</b> / ${player.maxHp} HP</div></div><div class="hp-track"><i style="width:${hpPercent}%"></i>${abilityIcon || statusIcons ? `<div class="hud-status-strip" aria-label="${escapeHtml(player.name)} ability and statuses">${abilityIcon}${statusIcons}</div>` : ''}</div>${mana}${pyro}`;
}

function playerUiColor(playerId: PlayerId) {
  return playerId === 'P1' ? '#5e54ff' : playerId === 'P2' ? '#d11f4f' : '#50c878';
}

function turnHintTerm(label: string, explanation: string) {
  return `<button type="button" class="turn-hint-term" aria-label="${escapeHtml(`${label}: ${explanation}`)}">${escapeHtml(label)}<span class="turn-hint-tooltip" role="tooltip">${escapeHtml(explanation)}</span></button>`;
}

function toggleTurnHints() {
  turnHintsEnabled = !turnHintsEnabled;
  try { localStorage.setItem('gridfall.turnHints', turnHintsEnabled ? 'on' : 'off'); } catch { /* Keep the session preference. */ }
  renderTurnHints();
}

function renderTurnHints() {
  let panel = document.getElementById('turnHints');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'turnHints';
    panel.className = 'turn-hints';
    panel.innerHTML = '<div id="turnHintsText" role="status" aria-live="polite"></div>';
    byId('arenaActions').append(panel);
  }
  const actor = gameState.players[gameState.activePlayerId];
  const visible = !actionPromptMarkup && turnHintsEnabled && gameState.phase === 'active' && canLocalAct(actor.id) && !hasPendingPerkChoice(gameState);
  const viewer = gameState.players[actingPlayer()];
  const overHandLimit = viewer.hand.length > 5;
  const showHandLimit = turnHintsEnabled && overHandLimit && gameState.phase !== 'finished' && canLocalAct(interactionPlayer(gameState));
  // Reuse the rendered Hand's availability checks, including Prayer's MOV cost,
  // Spirit Form restrictions and bonus Attacks that do not need an Action.
  const hasPlayableHandCard = Boolean(byId('hand').querySelector('[data-instance]:not(:disabled)'));
  const finishingSuggested = visible && actor.actionsRemaining <= 0 && !hasPlayableHandCard
    && !isWaitingForSelectedCardTarget() && !isWaitingForResolvedCardTarget();
  const endTurn = byId('endTurn') as HTMLButtonElement;
  const dash = byId('dashButton') as HTMLButtonElement;
  endTurn.classList.toggle('finishing-suggested', finishingSuggested && !endTurn.disabled);
  dash.classList.toggle('finishing-suggested', finishingSuggested && overHandLimit && !dash.disabled);
  const actions = Math.max(0, actor.actionsRemaining);
  const uses = (actor.perkUsed ? 0 : 1) + (actor.spellsingerExtraPerkUses ?? 0);
  const actionCount = actions === 2 ? 'two' : actions === 1 ? 'one' : actions === 0 ? 'no' : String(actions);
  const actionText = `You have ${actionCount} ${turnHintTerm(actions === 1 ? 'action' : 'actions', 'An Action lets you attack or use a Perk. Each normally costs 1 Action. Free Move + Draw Card does not spend an Action. Card effects and character rules may change what is available.')} left.`;
  const perkText = actions === 0 ? 'No Actions left to use a Perk.'
    : uses === 0 ? 'Perk already used · no second use this turn.'
    : actor.hand.some((card) => card.cardId === 'panic') ? 'Panic blocks Perks · use Free Move to remove it.'
    : `${uses === 1 ? 'One Perk use' : `${uses} Perk uses`} left.`;
  const moveText = !(byId('freeMoveButton') as HTMLButtonElement).disabled ? 'Press F to draw a Card and move.' : '';
  const turnMarkup = visible ? `${actionText} <span>${escapeHtml(perkText)}</span>${moveText ? ` <span>${moveText}</span>` : ''}` : '';
  const handMarkup = showHandLimit ? `<span class="hand-limit-tip">You have ${turnHintTerm('more than 5 cards', 'The hand limit is 5 Cards at the end of your turn. You may hold more during play, but must discard down to 5 when ending your turn. Dash can discard an eligible Card before you finish. Some Status Cards cannot be discarded.') }.</span>` : '';
  const positionTips: string[] = [];
  if (turnHintsEnabled && viewer.hp > 0 && gameState.phase !== 'finished' && canLocalAct(interactionPlayer(gameState))) {
    const label = cellLabel(viewer.position);
    const base = baseSquareAt(gameState, label);
    if (base?.ownerId === viewer.id) {
      const upgradeHint = viewer.character === 'merylin' ? ' Kamelot Stance can upgrade the bonus to +3.' : '';
      positionTips.push(`You're standing on ${turnHintTerm('your base', `Your Defend Card gains +${base.value} DEF while you defend on this Base Square.${upgradeHint}`)} · +${base.value} DEF when defending.`);
    }
    const drawSquare = visualArena().drawSquares.includes(label) && !kamelotChanges(gameState).some((change) => change.label === label);
    if (drawSquare) {
      const replacementHint = viewer.character === 'merylin' ? ' A Kamelot Base painted over it replaces this effect.' : '';
      positionTips.push(`You're standing on a ${turnHintTerm('yellow Draw Square', `Start your turn on this Square to draw 1 extra Card. Entering the Square does not draw a Card immediately.${replacementHint}`)} · stay here to draw 1 extra Card next turn.`);
    }
    if ((gameState.elevations[label] ?? 0) > 0 || viewer.spectreOnBoxId) {
      positionTips.push(`You're standing on ${turnHintTerm('High Ground', 'Your Attack Cards gain +1 Attack Value against targets on Low Ground, including protected Squares. This bonus does not apply against another High Ground target. Lightbringer doubles this bonus. High Ground alone does not give a general DEF bonus.')} · +1 ATT against Low Ground targets.`);
    }
  }
  const positionMarkup = positionTips.map((tip) => `<span class="position-tip">${tip}</span>`).join('');
  const markup = actionPromptMarkup || `${turnMarkup}${handMarkup}${positionMarkup}`;
  const text = byId('turnHintsText');
  if (text.innerHTML !== markup) text.innerHTML = markup;
  text.classList.toggle('hidden', !markup);
}

function showTurnAnnouncement(player: GameState['players'][PlayerId]) {
  if (gameState.phase === 'finished' || ['choosing-focus', 'choosing-focus-card', 'choosing-base-placement'].includes(gameState.phase)) return;
  const turnKey = `${gameState.turn}:${player.id}`;
  if (announcedTurnKey === turnKey) return;
  announcedTurnKey = turnKey;
  const announcement = byId('turnAnnouncement');
  const color = playerUiColor(player.id);
  announcement.style.setProperty('--turn-color', color);
  announcement.querySelector('strong')!.textContent = `${player.name}'s turn`;
  const healMessage = announcement.querySelector<HTMLElement>('.turn-heal-message')!;
  const stoicShellHealed = player.character === 'john-christ' && player.stoicShellHealedTurn === gameState.turn;
  healMessage.textContent = stoicShellHealed ? `Stoic Shell has restored John's ${player.stoicShellHealAmount} HP` : '';
  healMessage.classList.toggle('visible', stoicShellHealed);
  const questMessage = announcement.querySelector<HTMLElement>('.turn-quest-message')!;
  const result = (gameState as GameStateWithQuestPhases).questPhases?.lastQuestResult;
  const showQuestResult = result?.turn === gameState.turn && result.activePlayerId === player.id && result.winners.length > 0;
  if (showQuestResult) {
    const questName = ACTION_QUEST_POOL.find((quest) => quest.id === result.questId)?.name ?? result.questId;
    const names = result.winners.map((id) => gameState.players[id].name).join(' and ');
    questMessage.textContent = result.winners.length > 1 ? `${questName}: Draw — ${names}` : `${names} won the Quest: ${questName}`;
  } else questMessage.textContent = '';
  const currentQuest = (gameState as GameStateWithQuestPhases).questPhases?.currentQuest;
  const finalQuestRound = currentQuest?.endsAfterRound === gameState.turn;
  if (finalQuestRound) {
    const name = ACTION_QUEST_POOL.find((quest) => quest.id === currentQuest.id)?.name ?? currentQuest.id;
    questMessage.textContent += `${showQuestResult ? ' · ' : ''}${name}: one round remaining — final round!`;
  }
  questMessage.classList.toggle('visible', Boolean(showQuestResult || finalQuestRound));
  announcement.classList.remove('hidden', 'visible');
  void announcement.offsetWidth;
  announcement.classList.add('visible');
  window.clearTimeout(turnAnnouncementTimer);
  turnAnnouncementTimer = window.setTimeout(() => announcement.classList.add('hidden'), 2200);
}

function playerAbilityIcon(player: GameState['players'][PlayerId]) {
  if (!(player.character in CHARACTER_SELECT_INFO)) return '';
  const info = CHARACTER_SELECT_INFO[player.character as HotseatCharacter];
  if (player.character === 'fyrebanks') {
    const pending = gameState.pendingAttack;
    const points = pending?.attackerId === player.id ? pending.fyrePoints ?? 0 : 0;
    const label = player.traitBlocked ? 'Focus Lens · Trait Blocked' : `Focus Lens · ${points} FP`;
    const lens = `<div class="trait-icon hud-ability-icon focus-lens-trait" tabindex="0" aria-label="${label}">${gameIcon('focus-lens')}<span class="trait-tooltip"><b>${label}</b>${escapeHtml(FOCUS_LENS_DESCRIPTION)}${points ? ` This Attack: ${points} FP.` : ' No FP is stored.'}</span></div>`;
    return lens + `<div class="trait-icon hud-ability-icon" tabindex="0" aria-label="Pyro Charges: ${player.pyroCharges ?? 0}">${gameIcon('pyro-charges')}<em>${player.pyroCharges ?? 0}</em><span class="trait-tooltip"><b>Pyro Charges</b>${escapeHtml(PYRO_CHARGES_DESCRIPTION)}</span></div>`;
  }
  return `<div class="trait-icon hud-ability-icon" tabindex="0" aria-label="${escapeHtml(info.trait)}">${gameIcon(info.traitIcon)}<span class="trait-tooltip"><b>${escapeHtml(info.trait)}</b>${escapeHtml(info.traitDescription)}</span></div>`;
}

function playerStatusIcons(player: GameState['players'][PlayerId]) {
    const fyrestarterIcon = player.hp > 0 && (player.fyrestarter || player.fyrestarterBurningProtection) ? `<div class="status-icon" tabindex="0">${gameIcon('burning')}<span class="status-tooltip"><strong>Fyrestarter</strong>${player.fyrestarter?.stage === 'active' ? `Dash ends when you take another Action. ${player.fyrestarter.ignorePenalties ? 'MOV penalties are ignored during this Dash. ' : ''}${player.fyrestarter.level >= 3 ? `${3 - player.fyrestarter.patchesCreated} Patches of Flames remaining. ` : ''}` : ''}${player.fyrestarterBurningProtection ? 'Burning Damage is prevented through the end of this turn.' : ''}</span></div>` : '';
    const ward = player.flameWard;
    const wardIcon = player.hp > 0 && ward && (!ward.triggered || ward.level >= 3) ? `<div class="status-icon flame-ward-status${ward.level >= 3 && !ward.triggered ? ' flame-ward-charged' : ''}" tabindex="0" aria-label="Flame Ward${ward.triggered ? ': Range bonus' : ': enemy movement triggers Burning'}">${gameIcon('flame-ward')}<span class="status-tooltip"><strong>Flame Ward · Level ${ward.level}</strong>${ward.triggered ? 'Shield already fired. ' : `The first enemy that moves onto or through a Square within your current Attack Range and line of sight receives Burning${ward.level >= 2 ? ' and takes 1 Damage' : ''}. The shield then fires and is consumed. `}${ward.level >= 3 ? `+1 Attack Range during enemy turns until the start of your next turn. ${ward.triggered ? 'No unused-Ward reward.' : 'If the Ward remains untriggered, gain 1 Pyro Charge and restore 1 HP at the start of your next turn.'}` : 'Expires at the start of your next turn.'}</span></div>` : '';
    const evocationRange = Math.max(0, player.evocationRangeBonus ?? 0);
    const evocationDraws = Math.max(0, player.evocationNextAttackDraws ?? 0);
    const evocationIcon = player.hp > 0 && (evocationRange > 0 || evocationDraws > 0) ? `<div class="status-icon" tabindex="0" aria-label="Evocation: +${evocationRange} Range, ${evocationDraws} queued draw${evocationDraws === 1 ? '' : 's'}">${gameIcon('spellbook')}${evocationDraws > 0 ? `<b>${evocationDraws}</b>` : ''}<span class="status-tooltip"><strong>Evocation</strong>${evocationRange > 0 ? `+${evocationRange} Attack Range until the end of this turn. ` : ''}${evocationDraws > 0 ? `Draw ${evocationDraws} Card${evocationDraws === 1 ? '' : 's'} after your next Attack. This draw remains pending across turns until used.` : ''}</span></div>` : '';
    const reserve = Math.max(0, player.manaShieldAbsorption ?? 0);
    const manaShieldReserveIcon = reserve > 0 && player.hp > 0 ? `<div class="status-icon mana-shield-reserve-status" tabindex="0" aria-label="Mana Shield: ${reserve} absorption remaining">${gameIcon('mana-shield-reserve')}<b>${reserve}</b><span class="status-tooltip"><strong>Mana Shield</strong>Absorbs up to ${reserve} more combat or Perk Damage. The first Perk hit breaks the shield after absorption. Using Shizzle or Dash removes the shield.</span></div>` : '';
    const stacks = pinnedCount(player);
    const headacheInHand = player.hand.filter((card) => card.cardId === 'headache').length;
    const headacheInDiscard = player.discard.filter((card) => card.cardId === 'headache').length;
    const exhaustInHand = player.hand.filter((card) => card.cardId === 'exhaust').length;
    const exhaustStored = player.deck.concat(player.discard).filter((card) => card.cardId === 'exhaust').length;
    const burning = player.hand.filter(isBurningCard).length;
    const panic = player.hand.filter((card) => card.cardId === 'panic').length;
    const boomerangAway = player.deck.concat(player.discard).some((card) => card.cardId === 'boomerang' || card.cardId === 'boomerang-draw');
    const phylacteryIcons = player.character === 'wreckna' ? ([
      ['might', 'might', 'Phylactery of Might', 'Spend 1 MOV during Combat Stack selection for +1 Attack Value instead of using a Combat Card.'],
      ['wisdom', 'wisdom', 'Phylactery of Wisdom', 'Before choosing a Defend Card, draw 1 Card and then discard 1 Card.'],
      ['ritual', 'ritual', 'Phylactery of Ritual', 'Creating a Phylactery ignores its HP or Tomb sacrifice. Replacing one still destroys an active Phylactery.'],
    ] as const).map(([type, icon, name, description]) => `<div class="status-icon phylactery-status ${activeWrecknaPhylactery(gameState, player.id, type) ? 'active' : 'inactive'}" tabindex="0">${gameIcon(icon)}<span class="status-tooltip"><strong>${name} · ${activeWrecknaPhylactery(gameState, player.id, type) ? 'ACTIVE' : 'INACTIVE'}</strong>${description}</span></div>`).join('') : '';
    const orkkShieldIcon = player.character === 'orkk' ? `<div class="status-icon orkk-shield-status ${player.shieldEquipped ? 'highground-active' : 'inactive'}" tabindex="0" aria-label="Iron Shield · ${player.shieldEquipped ? 'Equipped' : 'Unequipped'}">${gameIcon('shield')}<span class="status-tooltip"><strong>Iron Shield · ${player.shieldEquipped ? 'Equipped' : 'Unequipped'}</strong>${player.shieldEquipped ? 'Defend Cards gain +1 Defence Value.' : 'The Shield is currently on the Board as an obstacle.'}</span></div>` : '';
    const rageIcon = player.character === 'orkk' && player.rageStacks > 0 ? `<div class="status-icon rage-status" tabindex="0" aria-label="Rage · ${player.rageStacks} stacks">${gameIcon('rage')}<b>${player.rageStacks}</b><span class="status-tooltip"><strong>Rage Stacks</strong>Attack Cards gain +1 Attack Value from every stack, then consume every applied stack unless the target was an Object. At the start of his turn, gain 1 Rage if his Shield is not equipped, he has 0 Rage, and his trait is not blocked. Remove 1 stack at turn end.</span></div>` : '';
    const doubleRageIcon = player.doubleRageUntilEnemyTurnEnd ? `<div class="status-icon double-rage-status" tabindex="0">${gameIcon('double')}<b>×2</b><span class="status-tooltip"><strong>Double! · Rage</strong>Da Orkk receives doubled Rage Stacks until the end of the attacking Player's turn.</span></div>` : '';
    const pinnedIcon = stacks > 0 ? `<div class="status-icon pinned-status" tabindex="0">${gameIcon('pinned')}<b>${stacks}</b><span class="status-tooltip"><strong>Pinned</strong>Movement decreased by 1 per Pinned Card (current: ${stacks}). Remove 1 Pinned Card from Hand at the end of turn.</span></div>` : '';
    const graveChillIcon = graveChillStatusIcon(player);
    const handHeadacheIcon = headacheInHand > 0 ? `<div class="status-icon headache-status in-hand" tabindex="0">${gameIcon('headache')}${headacheInHand > 1 ? `<b>${headacheInHand}</b>` : ''}<span class="status-tooltip"><strong>Headache · Hand</strong>${headacheInHand} Headache Card${headacheInHand === 1 ? '' : 's'} currently filling this player's Hand. Filled red while active in Hand.</span></div>` : '';
    const discardHeadacheIcon = headacheInDiscard > 0 ? `<div class="status-icon headache-status in-discard" tabindex="0">${gameIcon('headache')}${headacheInDiscard > 1 ? `<b>${headacheInDiscard}</b>` : ''}<span class="status-tooltip"><strong>Headache · Discard</strong>${headacheInDiscard} Headache Card${headacheInDiscard === 1 ? '' : 's'} currently in this player's Discard. Filled orange while discarded.</span></div>` : '';
    const handExhaustIcon = exhaustInHand > 0 ? `<div class="status-icon exhaust-status in-hand" tabindex="0">${gameIcon('exhaust')}${exhaustInHand > 1 ? `<b>${exhaustInHand}</b>` : ''}<span class="status-tooltip"><strong>Exhaust · Hand</strong>Cards have -1 Attack and Defend Value while Exhaust is held. During combat, one may be Removed for a -2 modifier instead.</span></div>` : '';
    const storedExhaustIcon = exhaustStored > 0 ? `<div class="status-icon exhaust-status in-discard" tabindex="0">${gameIcon('exhaust')}${exhaustStored > 1 ? `<b>${exhaustStored}</b>` : ''}<span class="status-tooltip"><strong>Exhaust · Stored</strong>${exhaustStored} Exhaust Card${exhaustStored === 1 ? '' : 's'} in this player's Deck or Discard.</span></div>` : '';
    const consumeIcon = player.character === 'magician' && player.manaMode === 'consume' ? `<div class="status-icon arcane-attack-status" tabindex="0" aria-label="Consume: +1 Attack Range until end of turn">${gameIcon('magic')}<b>+1</b><span class="status-tooltip"><strong>Classic Wizardry · Consume</strong>+1 Attack Range until the end of this turn. Attack and Perk spells gain their Consume effects. Normal spell resolution does not generate Mana while Consume is active.</span></div>` : '';
    const arcaneAttackIcon = player.character === 'magician' && player.arcaneBoltAttackBonus > 0 ? `<div class="status-icon arcane-attack-status" tabindex="0">${gameIcon('magic')}<b>+${player.arcaneBoltAttackBonus}</b><span class="status-tooltip"><strong>Arcane Bolt · Empowered</strong>Attack Cards have +${player.arcaneBoltAttackBonus} ATT until the end of this turn.</span></div>` : '';
    const spectreTemporaryAttack = player.character === 'spectre' ? player.spectreAttackBonus ?? 0 : 0;
    const spectreShadowCloak = player.character === 'spectre' && Boolean(player.spectreShadowCloakActive);
    const spectreAccumulateActive = player.character === 'spectre' ? player.spectreAccumulateActive ?? 0 : 0;
    const spectreAccumulateStored = player.character === 'spectre' ? player.spectreAccumulateStored ?? 0 : 0;
    const spectreTemporaryAttackIcon = spectreTemporaryAttack > 0 ? `<div class="status-icon spectre-attack-status" tabindex="0">${gameIcon('attack')}<b>+${spectreTemporaryAttack}</b><span class="status-tooltip"><strong>Spectre · Temporary ATT</strong>Shadow Cloak and Haunt currently grant +${spectreTemporaryAttack} ATT to Attacks from either body. The bonus expires at turn end.</span></div>` : '';
    const spectreShadowCloakIcon = spectreShadowCloak ? `<div class="status-icon spectre-shield-status" tabindex="0">${gameIcon('shield')}<span class="status-tooltip"><strong>Shadow Cloak · Spell Immunity</strong>Cannot be targeted or affected by enemy Perks, including Perk AOE Damage and negative Perk effects, until the beginning of Spectre's next turn. Attack Cards still affect Spectre normally.</span></div>` : '';
    const spectreAccumulateActiveIcon = spectreAccumulateActive > 0 ? `<div class="status-icon spectre-accumulate-status active" tabindex="0">${gameIcon('accumulate')}<b>+${spectreAccumulateActive}</b><span class="status-tooltip"><strong>Accumulate · Active</strong>Every Attack from Spectre or the replica gains +${spectreAccumulateActive} ATT during this turn. The bonus expires at turn end.</span></div>` : '';
    const spectreAccumulateStoredIcon = spectreAccumulateStored > 0 ? `<div class="status-icon spectre-accumulate-status stored" tabindex="0">${gameIcon('accumulate')}<b>+${spectreAccumulateStored}</b><span class="status-tooltip"><strong>Accumulate · Stored</strong>+${spectreAccumulateStored} ATT is stored for every Attack during Spectre's next turn. Multiple Accumulate uses stack before activation.</span></div>` : '';
    const movementBonus = (player.grimoireMoveBonus ?? 0) + (player.swiftformMoveBonus ?? 0);
    const appleMovementIcon = (player.appleMovementRemaining ?? 0) > 0 ? `<div class="status-icon movement-bonus-status" tabindex="0">${gameIcon('movement')}<b>+${player.appleMovementRemaining}</b><span class="status-tooltip"><strong>Apple · Temporary MOV</strong>${player.appleMovementRemaining} unspent bonus MOV. Expires when the currently active player's turn fully ends, even if this character picked it up during another player's turn.</span></div>` : '';
    const annulledMovementIcon = player.movementAnnulledByBlessedSwiftness ? `<div class="status-icon movement-annulled-status" tabindex="0">${gameIcon('movement-blocked')}<span class="status-tooltip"><strong>MOV Annulled</strong>This Player's unspent movement was reduced to 0 by a Defend Card effect. The marker expires when their end-turn process begins.</span></div>` : '';
    const movementIcon = movementBonus > 0 ? `<div class="status-icon movement-bonus-status" tabindex="0">${gameIcon('movement')}<b>+${movementBonus}</b><span class="status-tooltip"><strong>Movement empowered</strong>This character has +${movementBonus} MOV until the end of this turn.</span></div>` : '';
    const hexBonus = (player.hexMovementBonus ?? 0) + (player.decayMovementBonus ?? 0);
    const hexPenalty = player.hexMovementPenalty ?? 0;
    const shadowMoveBonus = player.spectreShadowMoveBonus ?? 0;
    const shadowDefensePenalty = player.spectreShadowDefensePenalty ?? 0;
    const shadowMoveBonusIcon = shadowMoveBonus > 0 ? `<div class="status-icon movement-bonus-status" tabindex="0">${gameIcon('dagger')}<b>+${shadowMoveBonus}</b><span class="status-tooltip"><strong>Shadow Dagger · Trail Movement</strong>Spectre gains ${shadowMoveBonus} MOV until the end of this turn.</span></div>` : '';
    const shadowDefensePenaltyIcon = shadowDefensePenalty > 0 ? `<div class="status-icon movement-annulled-status" tabindex="0">${gameIcon('dagger')}<b>-${shadowDefensePenalty}</b><span class="status-tooltip"><strong>Shadow Dagger · Weakened</strong>Your chosen Defend Card has -${shadowDefensePenalty} DEF until the end of Spectre's turn. Taking the hit is unaffected.</span></div>` : '';
    const brainFreezeIcon = player.brainFreezeCombatBlocked ? `<div class="status-icon movement-annulled-status" tabindex="0">${gameIcon('ice')}<span class="status-tooltip"><strong>Brain Freeze</strong>This character cannot use Combat Cards or Combat Effects for the rest of this turn.</span></div>` : '';
    const brainFreezeMovementBonusIcon = (player.brainFreezeMovementBonus ?? 0) > 0 ? `<div class="status-icon movement-bonus-status" tabindex="0">${gameIcon('ice')}<b>+${player.brainFreezeMovementBonus}</b><span class="status-tooltip"><strong>Brain Freeze · Stolen MOV</strong>Wreckna has +${player.brainFreezeMovementBonus} MOV stolen with Brain Freeze. The bonus lasts through Wreckna's next turn.</span></div>` : '';
    const dakkothRangeIcon = (player.dakkothRangeBonus ?? 0) > 0 ? `<div class="status-icon highground-active" tabindex="0" aria-label="Dakkoth: +${player.dakkothRangeBonus} Attack Range until the start of Wreckna's next turn">${gameIcon('range')}<b>+${player.dakkothRangeBonus}</b><span class="status-tooltip"><strong>Dakkoth · +${player.dakkothRangeBonus} Attack Range</strong>Attack Range is increased by ${player.dakkothRangeBonus} until the start of Wreckna's next turn. Level 3 grants an additional +1 Attack Range for the same duration.</span></div>` : '';
    const necronomiconDefenseIcon = player.character === 'wreckna' && player.necronomiconTombDefenseActive ? `<div class="status-icon highground-active necronomicon-tomb-defense-status" tabindex="0" aria-label="Necronomicon: any Defend Card inside a Tomb">${gameIcon('shield')}<span class="status-tooltip"><strong>Necronomicon · Tomb Defense</strong>Wreckna may use any Defend Card while inside a Tomb. Expires at the start of Wreckna's next turn, after each opponent has had their next turn.</span></div>` : '';
    const summonIcon = player.character === 'merylin' && player.merylinSummonActive ? `<div class="status-icon merylin-summon-status" tabindex="0">${gameIcon('attack')}<span class="status-tooltip"><strong>Summon · ${player.traitBlocked ? 'Suppressed by Curse' : 'Attack Ready'}</strong>Swordcraft has summoned a sword from another realm.${player.traitBlocked ? ' Curse blocks Swordcraft, so Summon cannot enable Attack Cards until the end of this turn.' : ' Merylin may use one Attack Card; doing so consumes this Summon. An Attack that grants Summon applies a fresh charge after consuming this one.'}</span></div>` : '';
    const carianStanceIcon = player.character === 'merylin' && player.merylinSummonActive && (player.merylinSummonedDefenseBonus ?? 0) > 0 ? `<div class="status-icon merylin-summon-status" tabindex="0">${gameIcon('shield')}<b>+${player.merylinSummonedDefenseBonus}</b><span class="status-tooltip"><strong>Carian Stance · Summoned Guard</strong>Defend Cards gain +${player.merylinSummonedDefenseBonus} DEF while Summon remains active. Using an Attack consumes Summon and removes this bonus.</span></div>` : '';
    const carianReturnIcon = player.character === 'merylin' && player.carianReturnNextDefend ? `<div class="status-icon highground-active" tabindex="0">${gameIcon('shield')}<b>↩</b><span class="status-tooltip"><strong>Carian Stance · Returning Defense</strong>The next Defend Card Merylin plays returns to her Hand after combat. Blocking or cancelling combat effects cannot cancel this benefit.</span></div>` : '';
    const windwalkerIcon = player.character === 'merylin' && (player.windwalkerMoveBonus ?? 0) > 0 ? `<div class="status-icon movement-bonus-status" tabindex="0">${gameIcon('movement')}<b>+${player.windwalkerMoveBonus}</b><span class="status-tooltip"><strong>Windwalker Stance · +${player.windwalkerMoveBonus} MOV</strong>This movement bonus lasts until turn end.${player.windwalkerUnrestrictedMovement ? ' Each adjacent step costs 1 MOV, including entering or leaving Shallow Water. Merylin may pass through enemies and Objects, but not Wall Objects, must finish on an unoccupied Square, and ignores negative movement effects and Slide effects. A Slide Square that is also a Trench Square cannot be used to climb onto High Ground.' : ''}</span></div>` : '';
    const barbarianAttackIcon = player.character === 'merylin' && (player.barbarianNextAttackBonus ?? 0) > 0 ? `<div class="status-icon highground-active" tabindex="0">${gameIcon('attack')}<b>+${player.barbarianNextAttackBonus}</b><span class="status-tooltip"><strong>Barbarian Stance · Next Attack</strong>The next Attack Card gains +${player.barbarianNextAttackBonus} ATT. This does not expire, repeated uses keep only the higher bonus, and using any Attack consumes it regardless of the combat result.</span></div>` : '';
    const barbarianHeadacheIcon = player.character === 'merylin' && player.barbarianNextAttackHeadache ? `<div class="status-icon highground-active" tabindex="0">${gameIcon('headache')}<span class="status-tooltip"><strong>Barbarian Stance · Next Attack</strong>Merylin's next Attack adds Headache to the target's Hand after combat. Attacking an Object consumes this effect without applying Headache.</span></div>` : '';
    const spellsingerPerkIcon = player.character === 'merylin' && (player.spellsingerExtraPerkUses ?? 0) > 0 ? `<div class="status-icon highground-active" tabindex="0">${gameIcon('magic')}<b>+${player.spellsingerExtraPerkUses}</b><span class="status-tooltip"><strong>Extra Perk</strong>Spellsinger Stance allows ${player.spellsingerExtraPerkUses} additional Perk use${player.spellsingerExtraPerkUses === 1 ? '' : 's'} this turn. The allowance expires at turn end.</span></div>` : '';
    const smartPushIcon = player.character === 'merylin' && player.spellsingerSmartPush ? `<div class="status-icon highground-active" tabindex="0">${gameIcon('smart-push')}<b>1</b><span class="status-tooltip"><strong>Smart Push · next successful hit</strong>After your next Attack deals combat Damage to an enemy, push that target 1 Square into an adjacent destructible Object, destroying it and dealing 1 collision Damage. Otherwise, push from High Ground to an empty non-High Ground Square for 1 fall Damage. A fall during an Object collision also deals 1 fall Damage. If neither is possible, the target stays in place. Consumed on that hit. Columns, Flood Buttons and character-occupied Squares are ineligible.</span></div>` : '';
    const spellsingerAttackIcon = (player.spellsingerExtraAttacks ?? 0) > 0 ? `<div class="status-icon highground-active" tabindex="0">${gameIcon('attack')}<b>+${player.spellsingerExtraAttacks}</b><span class="status-tooltip"><strong>Extra Attack</strong>Dakkoth or Spellsinger Stance grants ${player.spellsingerExtraAttacks} Attack-only Action${player.spellsingerExtraAttacks === 1 ? '' : 's'}. This character may use ${player.spellsingerExtraAttacks === 1 ? 'it' : 'them'} after their normal Actions are exhausted. The allowance expires at turn end.</span></div>` : '';
    const hexBonusIcon = hexBonus > 0 ? `<div class="status-icon movement-bonus-status" tabindex="0">${gameIcon('movement')}<b>+${hexBonus}</b><span class="status-tooltip"><strong>Stolen Movement</strong>Wreckna has +${hexBonus} maximum MOV stolen by Drain Strength or Curse. Curse's gain expires at Wreckna's turn end; other matching gains expire with their target. Stolen MOV is immediately usable for Phylactery of Might.</span></div>` : '';
    const hexPenaltyIcon = hexPenalty > 0 ? `<div class="status-icon movement-annulled-status" tabindex="0">${gameIcon('movement-blocked')}<b>-${hexPenalty}</b><span class="status-tooltip"><strong>Movement Stolen</strong>Drain Strength, Curse, or Brain Freeze reduced maximum MOV by ${hexPenalty}. The penalty expires at the end of this character's turn.</span></div>` : '';
    const passThroughIcon = player.swiftformCanPassEnemies ? `<div class="status-icon pass-through-status" tabindex="0">${gameIcon('pass-through')}<span class="status-tooltip"><strong>Swiftform</strong>This character can move through enemies this turn, but cannot finish movement on an occupied Square.</span></div>` : '';
    const lightsaberIcon = player.character === 'shinobi' && player.lightsaberBuff ? `<div class="status-icon lightsaber-active" tabindex="0">${gameIcon('lightsaber')}<span class="status-tooltip"><strong>Lightsaber empowered</strong>+1 ATT / DEF / MOV. Duration stacks: ${player.lightsaberStacks}.</span></div>` : '';
    const highgroundIcon = player.highgroundAdvantageBuff ? `<div class="status-icon highground-active" tabindex="0">${gameIcon('highground')}<span class="status-tooltip"><strong>Highground Advantage</strong>The next Attack Card returns to this player's Hand.</span></div>` : '';
    const flagState = (gameState as GameState & { questPhases?: { captureTheFlag?: { flags: { carrierId: PlayerId | null; status: string }[] } | null } }).questPhases?.captureTheFlag;
    const flagCarrier = Boolean(flagState?.flags.some((flag) => flag.status === 'carried' && flag.carrierId === player.id));
    const flagIcon = flagCarrier ? `<div class="status-icon flag-carrier-status" tabindex="0">${gameIcon('flag')}<span class="status-tooltip"><strong>Carried Flag</strong>Carry an enemy Flag to either Square of your Base and begin a turn there to complete The Conqueror.</span></div>` : '';
    const burningIcon = burning > 0 ? `<div class="status-icon burning-status" tabindex="0">${gameIcon('burning')}${burning > 1 ? `<b>${burning}</b>` : ''}<span class="status-tooltip"><strong>Burning</strong>${player.character === 'fyrebanks' ? `Current Pyro Charge resistance: ${burningResistance(player)} Damage per resolution. ` : ''}Receive 1 Damage per Burning Card at the end of your turn. Ending on Shallow Water then Removes Burning. Dash deals existing Burning Damage first. Fyrebanks prevents up to his current Pyro Charges (maximum 2) of the total Burning Damage at turn end or Dash, without spending Charges; Trait blocking disables resistance. Fyrebanks with an active Trait and at least 1 accumulated Pyro Charge Removes those Cards, gains +1 MOV each and controls his route; otherwise they are Removed and ordinary Dash movement is random. Fyrestarter Dash is optional and player-controlled at any Charge count. Burning from Patch of Flames during Dash arrives after turn completion and deals no Damage that turn.</span></div>` : '';
    const panicIcon = panic > 0 ? `<div class="status-icon panic-status" tabindex="0">${gameIcon('panic')}${panic > 1 ? `<b>${panic}</b>` : ''}<span class="status-tooltip"><strong>Panic</strong>Attack and Perk Cards cannot be used. Free Move Removes Panic and spends all currently available movement randomly.</span></div>` : '';
    const spiritIcon = player.spiritForm ? `<div class="status-icon holy-spirit-trait" tabindex="0">${gameIcon('spirit')}<span class="status-tooltip"><strong>Spirit Form</strong>${cardTextHtml("On entry, add Judgement to Hand unless already held. Judgement is Removed when it leaves Hand or at turn end.")} +2 to Attack Cards and 1 MOV immune to negative movement Status effects. May pass through enemies, Objects, Shields, and Wall Objects. Regain 1 MOV on every occupied Square and siphon 1 MOV from each crossed enemy once per turn. Attack or end the turn to exit.</span></div>` : '';
    const shellIcon = displayedStoicShell(player.id, player.stoicShell) ? `<div class="status-icon highground-active" tabindex="0">${gameIcon('shell')}<span class="status-tooltip"><strong>Stoic Shell</strong>Restore 1 HP at the beginning of your turn, up to maximum HP. Healing does not stack. HP Damage removes Stoic Shell.</span></div>` : '';
    const spiritSiphonIcon = player.spiritSiphonedMovement > 0 ? `<div class="status-icon movement-annulled-status" tabindex="0">${gameIcon('movement-blocked')}<b>-${player.spiritSiphonedMovement}</b><span class="status-tooltip"><strong>Spirit Movement Siphoned</strong>John Christ's Spirit Form crossed this character. Their MOV is reduced by ${player.spiritSiphonedMovement} until their end-turn process begins.</span></div>` : '';
    const guardianPenaltyIcon = spiritGuardianEnemyPenalty(gameState, player) ? `<div class="status-icon guardian-penalty-status" tabindex="0">${gameIcon('spirit')}<b>-1</b><span class="status-tooltip"><strong>Spirit Guardian's Judgment</strong>While adjacent to an enemy level 3 Spirit Guardian, this Player's Attack and Defend Cards have -1 Value.</span></div>` : '';
    const boomerangPenaltyIcon = boomerangAway ? `<div class="status-icon boomerang-penalty-status" tabindex="0">${gameIcon('boomerang')}<b>-1</b><span class="status-tooltip"><strong>Boomerang Away · -1 MOV</strong>Boomerang is outside this Player's Hand, decreasing MOV by 1. Drawing it removes this penalty; a Boomerang Removed from the game causes no penalty.</span></div>` : '';
    const curseIcon = player.traitBlocked ? `<div class="status-icon movement-annulled-status" tabindex="0">CURSE<span class="status-tooltip"><strong>Curse · Trait Blocked</strong>This character's unique passive Trait and its stat bonuses are disabled until the end of this character's turn. Card effects may still create associated statuses or resources where specified.</span></div>` : '';
    const lensBurningIcon = player.hp > 0 && player.lensBurningReady ? `<div class="status-icon" tabindex="0" aria-label="Summon Lens: next magnified Attack applies Burning">${gameIcon('lens-burning')}<span class="status-tooltip"><strong>Summon Lens · Burning Attack</strong>Your next Attack through Lens applies Burning to its target after both Cards’ post-combat effects finish. Independent of Attack Card effect cancellation. Remains until used.</span></div>` : '';
    return appleMovementIcon + fyrestarterIcon + lensBurningIcon + wardIcon + evocationIcon + manaShieldReserveIcon + `${phylacteryIcons}${curseIcon}${summonIcon}${carianStanceIcon}${carianReturnIcon}${windwalkerIcon}${barbarianAttackIcon}${barbarianHeadacheIcon}${smartPushIcon}${spellsingerPerkIcon}${spellsingerAttackIcon}${dakkothRangeIcon}${necronomiconDefenseIcon}${flagIcon}${spiritIcon}${spiritSiphonIcon}${hexBonusIcon}${brainFreezeMovementBonusIcon}${hexPenaltyIcon}${brainFreezeIcon}${shadowMoveBonusIcon}${shadowDefensePenaltyIcon}${shellIcon}${guardianPenaltyIcon}${orkkShieldIcon}${rageIcon}${doubleRageIcon}${lightsaberIcon}${highgroundIcon}${consumeIcon}${arcaneAttackIcon}${spectreTemporaryAttackIcon}${spectreShadowCloakIcon}${spectreAccumulateActiveIcon}${spectreAccumulateStoredIcon}${movementIcon}${annulledMovementIcon}${boomerangPenaltyIcon}${passThroughIcon}${panicIcon}${burningIcon}${pinnedIcon}${graveChillIcon}${handHeadacheIcon}${discardHeadacheIcon}${handExhaustIcon}${storedExhaustIcon}`;
}

function renderHand() {
  const viewerId = actingPlayer();
  const actualViewer = gameState.players[viewerId];
  const viewer = { ...actualViewer, hand: actualViewer.hand.filter((card) => !unreleasedBlessingForCard(card.instanceId)) };
  const hasHeldExhaust = actualViewer.hand.some((instance) => instance.cardId === 'exhaust');
  const handValueHtml = (instance: typeof viewer.hand[number]) => {
    const card = cardDefinition(instance);
    const baseValue = cardBaseValue(instance) + defenseCardValueBonus(viewer, instance.cardId, false, gameState);
    if (card.id === 'immolate-improved') return `<b title="Base Value + FP from this Attack + Pyro Charges gained this turn; pre-combat absorption can increase this total">${card.value} + FP + ${viewer.pyroChargesGainedThisTurn ?? 0}${hasHeldExhaust ? ' − 1' : ''}</b>`;
    const reduced = hasHeldExhaust && (card.kind === 'attack' || card.kind === 'defend');
    return reduced
      ? `<b class="exhaust-reduced-value" title="${baseValue} − 1 from Exhaust in Hand">${Math.max(0, baseValue - 1)}</b>`
      : `<b>${baseValue}</b>`;
  };
  const handElement = byId('hand');
  handElement.classList.toggle('compact-hand', compactHandMode);
  handElement.classList.toggle('hand-overflow', viewer.hand.length > 5);
  handElement.style.setProperty('--hand-count', String(Math.max(1, viewer.hand.length)));
  const currentSelection = selection.getSnapshot().context.selection;
  if (!canLocalAct(interactionPlayer(gameState)) || hasPendingPerkChoice(gameState)) {
    // Keep Cards readable, but do not reuse the opponent's selection/discard UI.
    handElement.classList.remove('discard-selection');
    handElement.innerHTML = viewer.hand.map((instance) => {
      const card = cardDefinition(instance);
      return `<button class="card ${cardVisualClass(card)}" disabled><span>${card.kind.toUpperCase()} · WAITING</span><strong>${cardNameHtml(card, true)}</strong>${card.kind === 'combat' ? '' : `<div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div>`}<small>${cardRulesHtml(card)}</small></button>`;
    }).join('');
    return;
  }
  if (gameState.phase === 'defending') {
    const defender = gameState.players[gameState.pendingAttack!.defenderId];
    if (viewerId !== defender.id) {
      handElement.classList.remove('hand-overflow');
      handElement.style.removeProperty('--hand-count');
      handElement.innerHTML = `<div class="hand-waiting"><span>DEFENCE RESPONSE</span><strong>Waiting for ${escapeHtml(defender.name)}</strong><small>They are choosing a Defend Card or taking the hit.</small></div>`;
      return;
    }
    const defenses = viewer.hand.filter((instance) => cardDefinition(instance).kind === 'defend');
    const oraclePending = gameState.pendingAttack as typeof gameState.pendingAttack & { oracleInstanceId?: string; oracleValueAtCombatStart?: number; oracleRevealedThisCombat?: boolean };
    const oracle = oraclePending?.oracleInstanceId ? viewer.hand.find((card) => card.instanceId === oraclePending.oracleInstanceId) : undefined;
    const oracleForced = oraclePending?.oracleValueAtCombatStart === 1;
    const oracleRevealed = Boolean(oraclePending?.oracleRevealedThisCombat);
    const attack = gameState.pendingAttack ? cardDefinition({ instanceId: '', cardId: gameState.pendingAttack.cardId }) : null;
    const oracleControl = oracle && !oracleForced
      ? oracleRevealed && attack
        ? `<article class="card attack oracle-revealed-card" ${performance.now() - oracleRevealPulseAt < 850 ? `data-oracle-pulse="true" style="--oracle-delay:${oracleRevealPulseAt - performance.now()}ms"` : ''}><span>ORACLE · ATTACK REVEALED</span><strong>${escapeHtml(attack.name.toUpperCase())}</strong><div><b>${gameState.pendingAttack!.attackValue}</b> ATTACK VALUE</div><small>${escapeHtml(attack.effectText ?? '')}</small></article>`
        : `<button class="card attack" id="oracleReveal" ${!canLocalAct(viewerId) ? 'disabled' : ''}><span>ORACLE · WHILE IN HAND</span><strong>REVEAL ATTACK CARD</strong><div><b>${cardBaseValue(oracle)} → ${Math.max(1, cardBaseValue(oracle) - 1)}</b> ORACLE VALUE</div><small>Reveal the played Attack Card. Oracle cannot Defend this combat.</small></button>`
      : '';
    const soulStrikeForcedBlocks = defenses.filter((instance) => instance.soulStrikeForcedUse === 'defend');
    const entombedWreckna = viewer.character === 'wreckna' && Boolean(viewer.wrecknaInsideTombId && gameState.objects.some((object) => object.id === viewer.wrecknaInsideTombId && object.kind === 'tomb'));
    byId('hand').innerHTML = `${oracleControl}${defenses.map((instance) => { const card = cardDefinition(instance); const soulStrikeUnavailable = soulStrikeForcedBlocks.length > 0 && instance.soulStrikeForcedUse !== 'defend'; const unavailable = !canLocalAct(viewerId) || soulStrikeUnavailable || (entombedWreckna && !canDefendInsideTomb(viewer, instance)) || (oracleForced && instance.instanceId !== oraclePending?.oracleInstanceId) || (oracleRevealed && instance.instanceId === oraclePending?.oracleInstanceId); const value = cardBaseValue(instance); const rules = (card.effectText ?? `Reduce incoming combat value by ${value}.`).replace(/reveal \d+ Cards/, `reveal ${value} Cards`); const label = instance.soulStrikeForcedUse === 'defend' ? 'SOUL STRIKE · MUST USE FIRST' : unavailable ? 'UNAVAILABLE THIS COMBAT' : 'REACTION · DISCARD ON USE'; return `<button class="card defend ${instance.soulStrikeForcedUse === 'defend' ? 'soul-strike-marked' : ''}" data-defend="${instance.instanceId}"${oraclePulseAttributes(instance.instanceId)} ${unavailable ? 'disabled' : ''}><span>${label}</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} DEFEND VALUE</div><small>${escapeHtml(rules)}</small></button>`; }).join('')}<button class="decline" id="passDefense" ${!canLocalAct(viewerId) || oracleForced ? 'disabled' : ''}>${oracleForced ? 'ORACLE MUST DEFEND' : 'TAKE THE HIT'}</button>`;
    document.querySelector('#oracleReveal')?.addEventListener('click', () => dispatch({ type: 'oracle-reveal', playerId: viewerId }));
    document.querySelectorAll<HTMLButtonElement>('[data-defend]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'defend', playerId: viewerId, cardInstanceId: button.dataset.defend! })));
    document.querySelector('#passDefense')?.addEventListener('click', () => dispatch({ type: 'pass-defense', playerId: viewerId }));
    return;
  }
  if ((gameState.phase as string) === 'choosing-decay-discard') {
    const decay = (gameState as GameState & { decay?: { targetId?: PlayerId; remaining: number } }).decay;
    if (!decay?.targetId || viewerId !== decay.targetId) { handElement.innerHTML = '<div class="drone-placeholder">Waiting for Curse to resolve.</div>'; return; }
    handElement.innerHTML = viewer.hand.map((instance) => { const card = cardDefinition(instance); return `<button class="card ${cardVisualClass(card)}" data-decay-discard="${instance.instanceId}" ${card.cannotBeDiscarded || !canLocalAct(viewerId) ? 'disabled' : ''}><span>${card.cannotBeDiscarded ? 'CANNOT BE DISCARDED' : `DECAY · DISCARD ${decay.remaining} MORE`}</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></button>`; }).join('');
    handElement.querySelectorAll<HTMLButtonElement>('[data-decay-discard]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'decay-discard', playerId: viewerId, cardInstanceId: button.dataset.decayDiscard! })));
    return;
  }
  if (gameState.phase === 'choosing-sap-defend') {
    const sap = (gameState as GameState & { sap?: { casterId: PlayerId; targetId?: PlayerId } | null }).sap;
    if (!sap?.targetId || viewerId !== sap.targetId) { handElement.innerHTML = `<div class="drone-placeholder">Waiting for ${escapeHtml(gameState.players[sap?.targetId ?? gameState.activePlayerId].name)} to reveal a Defend Card for Sap.</div>`; return; }
    handElement.innerHTML = viewer.hand.map((instance) => {
      const card = cardDefinition(instance);
      const eligible = card.kind === 'defend';
      return `<button class="card ${cardVisualClass(card)}" data-sap-defend="${instance.instanceId}" ${!eligible || !canLocalAct(viewerId) ? 'disabled' : ''}><span>${eligible ? 'SAP · SELECT TO REVEAL' : 'SAP · DEFEND CARD REQUIRED'}</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}${eligible ? '<span class="card-interaction">Reveal this Card to Wreckna and keep it in Hand.</span>' : ''}</small></button>`;
    }).join('');
    handElement.querySelectorAll<HTMLButtonElement>('[data-sap-defend]:not(:disabled)').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'sap-defend-reveal', playerId: viewerId, cardInstanceId: button.dataset.sapDefend! })));
    return;
  }
  if (gameState.phase === 'wreckna-wisdom-discard') {
    const wisdom = (gameState as GameState & { wrecknaWisdom?: { playerId: PlayerId } | null }).wrecknaWisdom;
    if (!wisdom || viewerId !== wisdom.playerId) { handElement.innerHTML = '<div class="drone-placeholder">Waiting for Wreckna to discard for Phylactery of Wisdom.</div>'; return; }
    handElement.innerHTML = viewer.hand.map((instance) => {
      const card = cardDefinition(instance);
      return `<button class="card ${cardVisualClass(card)}" data-wisdom-hand-discard="${instance.instanceId}" ${card.cannotBeDiscarded || !canLocalAct(viewerId) ? 'disabled' : ''}><span>${card.cannotBeDiscarded ? 'CANNOT BE DISCARDED' : 'PHYLACTERY OF WISDOM · SELECT TO DISCARD'}</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></button>`;
    }).join('');
    document.querySelectorAll<HTMLButtonElement>('[data-wisdom-hand-discard]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'wreckna-wisdom-discard', playerId: viewerId, cardInstanceId: button.dataset.wisdomHandDiscard! })));
    return;
  }
  if (gameState.phase === 'choosing-lichdom-copy') {
    const lichdom = (gameState as GameState & { lichdom?: { casterId: PlayerId } | null }).lichdom;
    if (!lichdom || viewerId !== lichdom.casterId) { handElement.innerHTML = '<div class="drone-placeholder">Waiting for Wreckna to choose a Card for Lichdom.</div>'; return; }
    handElement.innerHTML = viewer.hand.map((instance) => { const card = cardDefinition(instance); return `<button class="card ${cardVisualClass(card)}" data-lichdom-copy="${instance.instanceId}" ${!canLocalAct(viewerId) ? 'disabled' : ''}><span>LICHDOM · CREATE ONE-TIME COPY</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></button>`; }).join('');
    handElement.querySelectorAll<HTMLButtonElement>('[data-lichdom-copy]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'lichdom-copy-choice', playerId: viewerId, cardInstanceId: button.dataset.lichdomCopy! })));
    return;
  }
  if (gameState.phase === 'choosing-shadow-barter-discard') {
    const shadowBarter = (gameState as GameState & { shadowBarter?: { defenderId: PlayerId } | null }).shadowBarter;
    if (!shadowBarter || viewerId !== shadowBarter.defenderId) { handElement.innerHTML = '<div class="drone-placeholder">Waiting for the target to discard for Shadow Barter.</div>'; return; }
    handElement.innerHTML = viewer.hand.map((instance) => { const card = cardDefinition(instance); return `<button class="card ${cardVisualClass(card)}" data-shadow-barter-discard="${instance.instanceId}" ${card.cannotBeDiscarded ? 'disabled' : ''}><span>${card.cannotBeDiscarded ? 'CANNOT BE DISCARDED' : 'SHADOW BARTER · SELECT TO DISCARD'}</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></button>`; }).join('');
    document.querySelectorAll<HTMLButtonElement>('[data-shadow-barter-discard]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'shadow-barter-discard', playerId: viewerId, cardInstanceId: button.dataset.shadowBarterDiscard! })));
    return;
  }
  if (gameState.phase === 'choosing-force-disarm-discard') {
    const requiredTarget = gameState.forceDisarm!.targetId;
    const requiredKind = gameState.forceDisarm!.cardKind ?? 'attack';
    const mindBlast = 'mindBlastLevel' in gameState.forceDisarm!;
    if (viewerId !== requiredTarget) {
      byId('hand').innerHTML = `<div class="drone-placeholder">Waiting for ${escapeHtml(gameState.players[requiredTarget].name)} to discard a ${requiredKind === 'defend' ? 'Defend' : 'Attack'} card.</div>`;
      return;
    }
    if (mindBlast) {
      const eligible = viewer.hand.filter((instance) => !cardDefinition(instance).cannotBeDiscarded);
      byId('hand').innerHTML = eligible.map((instance) => {
        const card = cardDefinition(instance);
        return `<button class="card ${cardVisualClass(card)}" data-force-disarm="${instance.instanceId}" ${!canLocalAct(viewerId) ? 'disabled' : ''}><span>MIND BLAST &middot; SELECT TO DISCARD</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></button>`;
      }).join('');
      document.querySelectorAll<HTMLButtonElement>('[data-force-disarm]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'force-disarm-discard', playerId: viewerId, cardInstanceId: button.dataset.forceDisarm! })));
      return;
    }
    if ((gameState.forceDisarm as unknown as { source?: string }).source === 'drain-strength') {
      const locked = (gameState.pendingAttack as OrderedPreCombatAttack | null)?.preCombatDefenseCommand;
      const defenses = viewer.hand.filter((instance) => !(locked?.type === 'defend' && locked.cardInstanceId === instance.instanceId) && !cardDefinition(instance).cannotBeDiscarded && cardDefinition(instance).kind === 'defend');
      byId('hand').innerHTML = defenses.map((instance) => {
        const card = cardDefinition(instance);
        return `<button class="card ${cardVisualClass(card)}" data-force-disarm="${instance.instanceId}" ${!canLocalAct(viewerId) ? 'disabled' : ''}><span>DRAIN STRENGTH &middot; SELECT TO DISCARD</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} DEFEND VALUE</div><small>${cardRulesHtml(card)}</small></button>`;
      }).join('');
      document.querySelectorAll<HTMLButtonElement>('[data-force-disarm]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'force-disarm-discard', playerId: viewerId, cardInstanceId: button.dataset.forceDisarm! })));
      return;
    }
    const attacks = viewer.hand.filter((instance) => !cardDefinition(instance).cannotBeDiscarded && (mindBlast || cardDefinition(instance).kind === requiredKind));
    byId('hand').innerHTML = attacks.map((instance) => {
      const card = cardDefinition(instance);
      return `<button class="card attack" data-force-disarm="${instance.instanceId}" ${!canLocalAct(viewerId) ? 'disabled' : ''}><span>FORCE DISARM · SELECT TO DISCARD</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ATTACK VALUE</div><small>${escapeHtml(card.effectText ?? 'Click to discard this Attack card.')}</small></button>`;
    }).join('');
    document.querySelectorAll<HTMLButtonElement>('[data-force-disarm]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'force-disarm-discard', playerId: viewerId, cardInstanceId: button.dataset.forceDisarm! })));
    return;
  }
  if (gameState.phase === 'choosing-grimoire-discard') {
    const pending = gameState.pendingAttack!;
    if (viewerId !== pending.defenderId) { handElement.innerHTML = `<div class="drone-placeholder">Waiting for the target to discard for Grimoire Cleanse.</div>`; return; }
    handElement.innerHTML = viewer.hand.map((instance) => { const card = cardDefinition(instance); return `<button class="card ${cardVisualClass(card)}" data-grimoire-discard="${instance.instanceId}" ${card.cannotBeDiscarded ? 'disabled' : ''}><span>${card.cannotBeDiscarded ? 'CANNOT BE DISCARDED' : 'GRIMOIRE CLEANSE · SELECT TO DISCARD'}</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></button>`; }).join('');
    document.querySelectorAll<HTMLButtonElement>('[data-grimoire-discard]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'grimoire-discard', playerId: viewerId, cardInstanceId: button.dataset.grimoireDiscard! })));
    return;
  }
  if (gameState.phase === 'choosing-flurry-enemy-discard') {
    const requiredPlayer = gameState.flurry!.attackerId;
    if (viewerId !== requiredPlayer) {
      byId('hand').innerHTML = `<div class="drone-placeholder">Waiting for ${escapeHtml(gameState.players[requiredPlayer].name)} to discard cards.</div>`;
      return;
    }
    byId('hand').innerHTML = viewer.hand.map((instance) => { const card = cardDefinition(instance); return `<button class="card ${cardVisualClass(card)}" data-flurry-discard="${instance.instanceId}" ${card.cannotBeDiscarded ? 'disabled' : ''}><span>${card.cannotBeDiscarded ? 'CANNOT BE DISCARDED' : 'FLURRY · SELECT TO DISCARD'}</span><strong>${cardNameHtml(card, true)}</strong><div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div><small>${escapeHtml(card.effectText ?? 'Click to discard this card.')}</small></button>`; }).join('');
    document.querySelectorAll<HTMLButtonElement>('[data-flurry-discard]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'flurry-enemy-discard', playerId: viewerId, cardInstanceId: button.dataset.flurryDiscard! })));
    return;
  }
  const choosingDiscard = (gameState.phase as string) === 'choosing-hot-potato-discard' || gameState.phase === 'choosing-guard-discard' || gameState.phase === 'choosing-dash-discard' || gameState.phase === 'choosing-end-discard' || gameState.phase === 'choosing-preparation-discard' || gameState.phase === 'choosing-blink-discard' || gameState.phase === 'choosing-snowball-discard' || gameState.phase === 'choosing-mind-tricks-discard' || gameState.phase === 'choosing-mind-tricks-enemy-discard';
  const soulStrikeForcedAttacks = viewer.hand.filter((instance) => instance.soulStrikeForcedUse === 'attack');
  byId('hand').innerHTML = viewer.hand.map((instance) => {
    const card = cardDefinition(instance);
    const panicked = viewer.hand.some((entry) => entry.cardId === 'panic');
    const entombedWreckna = viewer.character === 'wreckna' && Boolean(viewer.wrecknaInsideTombId && gameState.objects.some((object) => object.id === viewer.wrecknaInsideTombId && object.kind === 'tomb'));
    const selected = (currentSelection.kind === 'attack' || currentSelection.kind === 'perk') && currentSelection.cardInstanceId === instance.instanceId;
    const rewardAction = instance.cardId === 'fireball' || instance.cardId === 'sweet-potato';
    const soulStrikeAttackUnavailable = card.kind === 'attack' && soulStrikeForcedAttacks.length > 0 && instance.soulStrikeForcedUse !== 'attack';
    const playableAction = instance.cardId === 'blessing-prayer' ? viewer.movementRemaining > 0 : rewardAction ? viewer.actionsRemaining > 0 : card.kind === 'attack' ? !soulStrikeAttackUnavailable && (viewer.actionsRemaining > 0 || (viewer.spellsingerExtraAttacks ?? 0) > 0) && !panicked && !entombedWreckna && (viewer.character !== 'merylin' || (Boolean(viewer.merylinSummonActive) && !viewer.traitBlocked)) : card.kind === 'perk' ? viewer.actionsRemaining > 0 && (!viewer.perkUsed || (viewer.spellsingerExtraPerkUses ?? 0) > 0) && !panicked && instance.cardId !== 'vicious-mockery' && instance.cardId !== 'vicious-mockery-1' : card.kind === 'free-action' ? true : card.kind === 'status' ? (instance.cardId === 'grave-chill' ? viewer.movementRemaining >= 1 : viewer.actionsRemaining > 0 && card.canRemoveAsAction === true) : false;
    const mindTricksReveal = gameState.phase === 'choosing-mind-tricks-discard';
    const unavailableMindTricksReveal = mindTricksReveal && (Boolean(instance.revealedToOpponent) || Boolean(gameState.mindTricks?.revealedInstanceIds.includes(instance.instanceId)));
    const cannotOverstackDiscard = !mindTricksReveal && choosingDiscard && (card.cannotBeDiscarded || ((gameState.phase === 'choosing-guard-discard' || gameState.phase === 'choosing-dash-discard') && instance.cardId === 'judgement') || (gameState.phase === 'choosing-dash-discard' && card.name.startsWith('Blessing:')) || (gameState.phase === 'choosing-blink-discard' && (instance.cardId === 'pinned' || instance.instanceId === (gameState.pendingAttack as typeof gameState.pendingAttack & { blinkDefenseCommand?: { cardInstanceId: string } })?.blinkDefenseCommand?.cardInstanceId)) || (gameState.phase === 'choosing-end-discard' && card.kind === 'status' && card.canDiscardForHandLimit !== true));
    const spiritBlocked = !choosingDiscard && viewer.character === 'john-christ' && viewer.spiritForm && /bless/i.test(card.name);
    const disabled = !canLocalAct(viewerId) || gameState.phase === 'finished' || Boolean(cannotOverstackDiscard) || unavailableMindTricksReveal || spiritBlocked || (!choosingDiscard && (!playableAction || gameState.phase !== 'active'));
    const removeOnUseOrDiscard = instance.cardId === 'feint' || instance.cardId === 'weak-feint' || instance.cardId === 'judgement';
    const interactionCopy = instance.oneTimeCopy ? ' One-time Lichdom copy: Removed when used or discarded.' : removeOnUseOrDiscard ? ' Removed when used or discarded.' : mindTricksReveal ? ' Click to reveal this card and keep it in Hand.' : choosingDiscard ? ' Click to confirm this discard.' : '';
    const typeLabel = instance.soulStrikeForcedUse === 'attack' ? 'SOUL STRIKE · MUST ATTACK WITH THIS FIRST' : soulStrikeAttackUnavailable ? 'SOUL STRIKE · ANOTHER ATTACK IS MARKED' : instance.oneTimeCopy ? 'ONE-TIME COPY · REMOVE ON USE OR DISCARD' : removeOnUseOrDiscard ? 'ATTACK · REMOVE ON USE OR DISCARD' : instance.cardId === 'blessing-prayer' ? 'BLESSING · FREE ACTION · LOSE 1 MOV' : rewardAction ? 'ACTION · REWARD CARD · REMOVE ON USE' : card.kind === 'combat' ? (card.narrative ? 'NARRATION · COMBAT CARD · REMOVE WHEN DISCARDED' : 'COMBAT CARD · REMOVE WHEN DISCARDED') : card.kind === 'status' ? (instance.cardId === 'grave-chill' ? 'STATUS · DOUBLE-CLICK TO REMOVE FOR 1 MOV' : card.canRemoveAsAction ? 'STATUS · CLICK TO REMOVE FOR 1 ACTION' : 'STATUS · ACTIVE IN HAND') : card.kind === 'attack' ? (card.narrative ? 'ACTION · NARRATION ATTACK · DISCARD ON USE' : 'ACTION · DISCARD ON USE') : card.kind === 'perk' ? (card.narrative ? 'ACTION: NARRATIVE PERK · ONCE PER TURN' : 'ACTION: PERK · ONCE PER TURN') : card.kind === 'free-action' ? 'FREE ACTION · CLICK TO TARGET' : 'REACTION · DISCARD ON USE';
    const discardLabel = mindTricksReveal ? (unavailableMindTricksReveal ? 'ALREADY REVEALED' : 'SELECT TO REVEAL') : cannotOverstackDiscard ? 'CANNOT BE DISCARDED' : 'SELECT TO DISCARD';
    return `<button class="card ${cardVisualClass(card)} ${selected ? 'selected' : ''} ${instance.soulStrikeForcedUse ? 'soul-strike-marked' : ''}" data-instance="${instance.instanceId}" ${disabled ? 'disabled' : ''}><span>${choosingDiscard ? discardLabel : typeLabel}</span><strong>${cardNameHtml(card, true)}</strong>${card.kind === 'combat' ? '' : `<div>${handValueHtml(instance)} ${card.kind.toUpperCase()} VALUE</div>`}<small>${cardRulesHtml(card).replace(/reveal \d+ Cards/, `reveal ${cardBaseValue(instance)} Cards`)}${interactionCopy ? `<span class="card-interaction">${escapeHtml(interactionCopy)}</span>` : ''}</small></button>`;
  }).join('');
  document.querySelectorAll<HTMLButtonElement>('[data-instance]:not(:disabled)').forEach((button) => button.addEventListener('click', () => {
    if (gameState.phase === 'choosing-preparation-discard') dispatch({ type: 'preparation-discard', playerId: viewerId, cardInstanceId: button.dataset.instance! });
    else if (gameState.phase === 'choosing-blink-discard') dispatch({ type: 'blink-discard', playerId: viewerId, cardInstanceId: button.dataset.instance! });
    else if (gameState.phase === 'choosing-snowball-discard') dispatch({ type: 'snowball-discard', playerId: viewerId, cardInstanceId: button.dataset.instance! });
    else if (gameState.phase === 'choosing-mind-tricks-discard') dispatch({ type: 'mind-tricks-discard', playerId: viewerId, cardInstanceId: button.dataset.instance! });
    else if (gameState.phase === 'choosing-mind-tricks-enemy-discard') dispatch({ type: 'mind-tricks-enemy-discard', playerId: viewerId, cardInstanceId: button.dataset.instance! });
    else if (choosingDiscard) dispatch({ type: 'discard-card', playerId: viewerId, cardInstanceId: button.dataset.instance! });
    else {
      const instance = viewer.hand.find((card) => card.instanceId === button.dataset.instance)!;
      const definition = cardDefinition(instance);
      if (instance.cardId === 'grave-chill') return; // Removal requires an explicit double-click.
      if (instance.cardId === 'blessing-prayer') dispatch({ type: 'play-free-action', playerId: viewerId, cardInstanceId: instance.instanceId });
      else if (definition.kind === 'status' && definition.canRemoveAsAction) dispatch({ type: 'remove-status', playerId: viewerId, cardInstanceId: instance.instanceId });
      else if (definition.kind === 'free-action') dispatch({ type: 'play-free-action', playerId: viewerId, cardInstanceId: instance.instanceId });
      else if (definition.kind === 'perk' && !definition.levelEffects?.length) dispatch({ type: 'play-perk', playerId: viewerId, cardInstanceId: instance.instanceId, destination: 'direct' });

      else {
        if (definition.kind === 'attack') selectedSpectreAttackOrigin = 'spectre';
        selection.send(definition.kind === 'perk' ? { type: 'SELECT_PERK', cardInstanceId: instance.instanceId } : { type: 'SELECT_ATTACK', cardInstanceId: instance.instanceId });
      }
    }
  }));
  if (!choosingDiscard) document.querySelectorAll<HTMLButtonElement>('[data-instance]:not(:disabled)').forEach((button) => {
    if (viewer.hand.some((card) => card.instanceId === button.dataset.instance && card.cardId === 'grave-chill')) {
      button.addEventListener('dblclick', () => removeGraveChillOnDoubleClick(viewerId, button.dataset.instance!));
    }
  });
}

function removeGraveChillOnDoubleClick(playerId: PlayerId, cardInstanceId: string) {
  const player = gameState.players[playerId];
  if (!canLocalAct(playerId) || gameState.activePlayerId !== playerId || gameState.phase !== 'active'
    || player.movementRemaining < 1 || !player.hand.some((card) => card.instanceId === cardInstanceId && card.cardId === 'grave-chill')) return;
  dispatch({ type: 'remove-status', playerId, cardInstanceId });
}

function graveChillStatusIcon(player: PlayerState): string {
  const count = (pile: CardInstance[]) => pile.filter((card) => card.cardId === 'grave-chill').length;
  const hand = count(player.hand), discard = count(player.discard), deck = count(player.deck);
  const total = hand + discard + deck;
  if (total === 0) return '';
  return `<div class="status-icon grave-chill-status ${hand > 0 ? 'in-hand' : 'inactive'}" tabindex="0" aria-label="Grave Chill: ${hand > 0 ? 'in Hand' : 'stored'}, ${total} total"><span class="grave-chill-glyph">${gameIcon('grave-chill')}</span><b>${total}</b><span class="status-tooltip"><strong>Grave Chill</strong>${hand} in Hand, ${discard} in Discard, ${deck} in Deck. ${total} total, excluding Removed Cards. Bright blue while in Hand: this character is Chilled. Grey while stored: Grave Chill in Discard or Deck does not make this character Chilled. On your active turn, double-click the Card to Remove it by losing 1 unspent MOV, without spending an Action. Taking another Grave Chill Discards the previous copy from Hand.</span></div>`;
}

function renderFlurryModal() {
  const modal = byId('flurryModal');
  if (gameState.phase === 'choosing-fyrestarter-dash') {
    const playerId = gameState.activePlayerId;
    modal.classList.toggle('hidden', !canLocalAct(playerId));
    if (!canLocalAct(playerId)) { modal.innerHTML = ''; return; }
    const canPay = gameState.players[playerId].hand.some((card) => isBurningCard(card) || (!cardDefinition(card).cannotBeDiscarded && !cardDefinition(card).name.startsWith('Blessing:') && card.cardId !== 'judgement'));
    modal.innerHTML = `<div class="choice-dialog"><span>FYRESTARTER</span><h2>Dash without ending your turn?</h2><p>Absorption has resolved. Dash is optional, and you choose its route regardless of Pyro Charges. If you choose Dash, Burning pays automatically; otherwise discard one eligible Card. Another Action ends this Dash.</p><div class="choice-cards"><button id="fyrestarterDash" ${canPay ? '' : 'disabled'}><strong>Dash</strong></button><button id="fyrestarterSkip"><strong>Skip Dash</strong></button></div></div>`;
    modal.querySelector('#fyrestarterDash')?.addEventListener('click', () => dispatch({ type: 'fyrestarter-dash', playerId, use: true }));
    modal.querySelector('#fyrestarterSkip')?.addEventListener('click', () => dispatch({ type: 'fyrestarter-dash', playerId, use: false }));
    return;
  }
  if (gameState.phase === 'confirming-lens-destruction' && gameState.lensSelection) {
    const playerId = gameState.lensSelection.playerId;
    modal.classList.toggle('hidden', !canLocalAct(playerId));
    if (!canLocalAct(playerId)) { modal.innerHTML = ''; return; }
    modal.innerHTML = '<div class="choice-dialog"><span>LENS</span><h2>Destroy the Lens?</h2><p>This Attack is not in a straight line, so it cannot be magnified. Continuing destroys the Lens and resolves the usual Object Attack effects.</p><div class="choice-cards"><button id="lensDestroy"><strong>Destroy Lens</strong></button><button id="lensCancel"><strong>Cancel</strong></button></div></div>';
    modal.querySelector('#lensDestroy')?.addEventListener('click', () => dispatch({ type: 'lens-destroy', playerId }));
    modal.querySelector('#lensCancel')?.addEventListener('click', () => dispatch({ type: 'cancel-targeting', playerId }));
    return;
  }
  if (gameState.phase === 'choosing-pyrodash-direction') {
    modal.classList.add('hidden');
    modal.innerHTML = '';
    return;
  }
  const flurry = gameState.flurry;
  const viewerId = actingPlayer();
  const objectLightbringer = (gameState as ObjectLightbringerState).objectLightbringer;
  if ((gameState.phase as string) === 'choosing-lightbringer-swap' && objectLightbringer) {
    const visible = viewerId === objectLightbringer.playerId && canLocalAct(objectLightbringer.playerId);
    modal.classList.toggle('hidden', !visible);
    if (!visible) { modal.innerHTML = ''; return; }
    const target = gameState.objects.find((object) => object.id === objectLightbringer.objectId);
    modal.innerHTML = `<div class="choice-dialog"><span>LIGHTBRINGER · BEFORE COMBAT</span><h2>Change Positions?</h2><p>Swap places with ${escapeHtml(target?.name ?? 'the Object')} before attacking it?</p><div class="choice-cards"><button id="lightbringerSwap"><strong>Swap places</strong><small>Exchange Squares with the target</small></button></div><button class="choice-decline" id="lightbringerStay">Keep positions</button></div>`;
    modal.querySelector('#lightbringerSwap')?.addEventListener('click', () => dispatch({ type: 'lightbringer-swap-decision', playerId: objectLightbringer.playerId, swap: true }));
    modal.querySelector('#lightbringerStay')?.addEventListener('click', () => dispatch({ type: 'lightbringer-swap-decision', playerId: objectLightbringer.playerId, swap: false }));
    return;
  }
  if ((gameState.phase as string) === 'choosing-lightbringer-swap' && gameState.pendingAttack) {
    const attacker = gameState.players[gameState.pendingAttack.attackerId];
    const defender = gameState.players[gameState.pendingAttack.defenderId];
    const visible = viewerId === attacker.id && canLocalAct(attacker.id);
    modal.classList.toggle('hidden', !visible);
    if (!visible) { modal.innerHTML = ''; return; }
    modal.innerHTML = `<div class="choice-dialog"><span>LIGHTBRINGER · BEFORE COMBAT</span><h2>Change Positions?</h2><p>${escapeHtml(defender.name)}'s pre-combat effects have resolved. Decide whether to swap places.</p><div class="choice-cards"><button id="lightbringerSwap"><strong>Swap places</strong><small>Exchange Squares with the target</small></button></div><button class="choice-decline" id="lightbringerStay">Keep positions</button></div>`;
    modal.querySelector('#lightbringerSwap')?.addEventListener('click', () => dispatch({ type: 'lightbringer-swap-decision', playerId: attacker.id, swap: true }));
    modal.querySelector('#lightbringerStay')?.addEventListener('click', () => dispatch({ type: 'lightbringer-swap-decision', playerId: attacker.id, swap: false }));
    return;
  }
  const frostmourne = (gameState as GameState & { frostmourne?: { playerId: PlayerId } | null }).frostmourne;
  if (gameState.phase === 'choosing-frostmourne' && frostmourne) {
    const player = gameState.players[frostmourne.playerId];
    const visible = viewerId === player.id && canLocalAct(player.id);
    modal.classList.toggle('hidden', !visible);
    if (!visible) { modal.innerHTML = ''; return; }
    modal.innerHTML = `<div class="choice-dialog"><span>FROSTMOURNE · AFTER COMBAT</span><h2>Feed the Blade?</h2><p>Sacrifice 1 Hit Point to put Frostmourne on top of your Deck, gain 1 Action, and Summon.</p><div class="choice-cards"><button id="frostmourneUse"><strong>Sacrifice 1 HP</strong><small>Frostmourne to top of Deck · Gain 1 Action · Summon</small></button></div><button class="choice-decline" id="frostmourneDecline">Leave Frostmourne in Discard</button></div>`;
    modal.querySelector('#frostmourneUse')?.addEventListener('click', () => dispatch({ type: 'frostmourne-decision', playerId: player.id, use: true }));
    modal.querySelector('#frostmourneDecline')?.addEventListener('click', () => dispatch({ type: 'frostmourne-decision', playerId: player.id, use: false }));
    return;
  }
  const innerPeace = (gameState as GameState & { innerPeace?: { playerId: PlayerId; level: number } | null }).innerPeace;
  const spectreChoice = (gameState as any).spectreStatusChoice as { playerId: PlayerId; mode: 'relocate' | 'anguish' } | undefined;
  if (gameState.phase === 'choosing-blessed-prayer-discard' && spectreChoice) {
    const player = gameState.players[spectreChoice.playerId];
    const visible = viewerId === player.id && canLocalAct(player.id);
    modal.classList.toggle('hidden', !visible);
    if (!visible) { modal.innerHTML = ''; return; }
    const statuses = player.hand.filter(isNegativeStatusCard);
    const title = spectreChoice.mode === 'relocate' ? 'Relocate' : 'Anguish';
    const verb = spectreChoice.mode === 'relocate' ? 'Remove from Hand' : 'Transfer to attacker';
    modal.innerHTML = `<div class="choice-dialog"><span>SPECTRE · ${spectreChoice.mode.toUpperCase()}</span><h2>${title}</h2><p>Choose one negative Status Card from Spectre's shared Hand.</p><div class="choice-cards">${statuses.map((instance) => `<button data-spectre-status="${instance.instanceId}"><strong>${escapeHtml(cardDefinition(instance).name)}</strong><small>${verb}</small></button>`).join('')}</div>${spectreChoice.mode === 'anguish' ? '<button class="choice-decline" id="spectreStatusDecline">Continue without transferring · Esc</button>' : ''}</div>`;
    modal.querySelectorAll<HTMLButtonElement>('[data-spectre-status]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'spectre-status-choice', playerId: player.id, cardInstanceId: button.dataset.spectreStatus! })));
    modal.querySelector('#spectreStatusDecline')?.addEventListener('click', () => dispatch({ type: 'spectre-status-choice', playerId: player.id, cardInstanceId: null }));
    return;
  }
  if (gameState.phase === 'choosing-blessed-prayer-discard' && innerPeace) {
    const player = gameState.players[innerPeace.playerId];
    const visible = viewerId === player.id && canLocalAct(player.id);
    modal.classList.toggle('hidden', !visible);
    if (!visible) { modal.innerHTML = ''; return; }
    const statuses = player.hand.filter(isNegativeStatusCard);
    modal.innerHTML = `<div class="choice-dialog"><span>INNER PEACE · LEVEL 1</span><h2>Remove a Negative Status</h2><p>Choose one negative Status Card from Hand to Remove. Blessings and positive Status Cards are protected.</p><div class="choice-cards">${statuses.map((instance) => `<button data-inner-peace-status="${instance.instanceId}"><strong>${escapeHtml(cardDefinition(instance).name)}</strong><small>Remove from Hand</small></button>`).join('')}</div></div>`;
    modal.querySelectorAll<HTMLButtonElement>('[data-inner-peace-status]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'inner-peace-status-choice', playerId: player.id, cardInstanceId: button.dataset.innerPeaceStatus! })));
    return;
  }
  if (gameState.phase === 'mana-blast-offer' && gameState.pendingAttack?.feedSpiritOffered) {
    const john = gameState.players[gameState.pendingAttack.defenderId];
    const visible = viewerId === john.id && canLocalAct(john.id);
    modal.classList.toggle('hidden', !visible);
    if (!visible) { modal.innerHTML = ''; return; }
    const blessings = john.hand.filter((instance) => cardDefinition(instance).name.startsWith('Blessing:'));
    const combatHealing = gameState.pendingAttack.feedSpiritCombatDamage ?? 0;
    modal.innerHTML = `<div class="choice-dialog"><span>DEFENCE FOLLOW-UP</span><h2>Feed the Spirit</h2><p>You may Remove one Blessing Card to restore ${combatHealing} Hit Point${combatHealing === 1 ? '' : 's'} lost from combat Damage in this combat.</p><div class="choice-cards">${blessings.map((instance) => `<button data-feed-blessing="${instance.instanceId}"><strong>${escapeHtml(cardDefinition(instance).name)}</strong><small>Remove · Restore up to ${combatHealing} HP</small></button>`).join('')}</div><button class="choice-decline" id="feedSpiritDecline">Do not remove · Esc</button></div>`;
    modal.querySelectorAll<HTMLButtonElement>('[data-feed-blessing]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'feed-spirit-decision', playerId: john.id, cardInstanceId: button.dataset.feedBlessing! })));
    modal.querySelector('#feedSpiritDecline')?.addEventListener('click', () => dispatch({ type: 'feed-spirit-decision', playerId: john.id, cardInstanceId: null }));
    return;
  }
  if (gameState.phase === 'choosing-blessed-prayer-discard') {
    const player = gameState.players[gameState.activePlayerId];
    const visible = viewerId === player.id && canLocalAct(player.id);
    modal.classList.toggle('hidden', !visible);
    if (!visible) { modal.innerHTML = ''; return; }
    modal.innerHTML = `<div class="choice-dialog"><span>BLESSED PRAYER · LEVEL 3</span><h2>Choose a Card from Discard</h2><p>Move the selected Card from your Discard into your Hand.</p><div class="choice-cards">${[...player.discard].reverse().map((instance) => { const card = cardDefinition(instance); return `<button data-prayer-discard="${instance.instanceId}"><strong>${cardNameHtml(card)}</strong><small>${escapeHtml(card.effectText ?? card.levelEffects?.join(' · ') ?? `${card.kind} ${card.value}`)}</small></button>`; }).join('')}</div></div>`;
    modal.querySelectorAll<HTMLButtonElement>('[data-prayer-discard]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'blessed-prayer-discard', playerId: player.id, cardInstanceId: button.dataset.prayerDiscard! })));
    return;
  }
  if (gameState.phase === 'mana-blast-offer' && gameState.pendingAttack) {
    const defender = gameState.players[gameState.pendingAttack.defenderId];
    const attacker = gameState.players[gameState.pendingAttack.attackerId];
    const refusedMana = attacker.manaMode === 'consume' ? 3 : 1;
    const canChooseManaBlast = viewerId === defender.id && canLocalAct(defender.id);
    modal.classList.toggle('hidden', !canChooseManaBlast);
    if (!canChooseManaBlast) { modal.innerHTML = ''; return; }
    modal.innerHTML = `<div class="choice-dialog"><span>ATTACK FOLLOW-UP</span><h2>Mana Blast</h2><p>Discard one eligible Card to prevent the attacking Logan from gaining Mana, or refuse to discard.</p><div class="choice-cards">${defender.hand.map((instance) => { const card = cardDefinition(instance); return `<button data-mana-blast-discard="${instance.instanceId}" ${card.cannotBeDiscarded ? 'disabled' : ''}><strong>${cardNameHtml(card)}</strong><small>${card.cannotBeDiscarded ? 'Cannot be discarded' : 'Discard this Card · No Mana gained'}</small></button>`; }).join('')}</div><button class="choice-decline" id="manaBlastRefuse">Refuse to discard · Grant ${refusedMana} Mana Point${refusedMana === 1 ? '' : 's'} to ${escapeHtml(attacker.name)}</button></div>`;
    modal.querySelectorAll<HTMLButtonElement>('[data-mana-blast-discard]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'mana-blast-discard', playerId: defender.id, cardInstanceId: button.dataset.manaBlastDiscard! })));
    modal.querySelector('#manaBlastRefuse')?.addEventListener('click', () => dispatch({ type: 'mana-blast-refuse', playerId: defender.id }));
    return;
  }
  const canChoose = gameState.phase === 'flurry-offer' && flurry && viewerId === flurry.defenderId && canLocalAct(viewerId);
  modal.classList.toggle('hidden', !canChoose);
  if (!canChoose || !flurry) { modal.innerHTML = ''; return; }
  modal.innerHTML = `<div class="choice-dialog"><span>BEFORE COMBAT</span><h2>Flurry</h2><p>Lose 1 HP to force ${escapeHtml(gameState.players[flurry.attackerId].name)} to discard 1 Card before combat.</p><div class="choice-cards"><button id="flurryPayHp"><strong>Lose 1 HP</strong><small>Force the Attacker to discard 1 Card</small></button></div><button class="choice-decline" id="flurryDecline">Do not activate</button></div>`;
  document.querySelector('#flurryPayHp')?.addEventListener('click', () => dispatch({ type: 'flurry-pay', playerId: viewerId, cardInstanceId: '' }));
  document.querySelector('#flurryDecline')!.addEventListener('click', () => dispatch({ type: 'flurry-decline', playerId: viewerId }));
}

function renderArmDaWizModal() {
  const modal = byId('armDaWizModal');
  const immortality = (gameState as GameState & { immortality?: { playerId: PlayerId; objectIds: string[] } | null }).immortality;
  if (gameState.phase === 'choosing-immortality-phylactery' && immortality && canLocalAct(immortality.playerId)) {
    const choices = immortality.objectIds.map((objectId) => gameState.objects.find((object) => object.id === objectId)).filter((object): object is NonNullable<typeof object> => Boolean(object?.phylacteryType));
    modal.classList.remove('hidden');
    modal.innerHTML = `<div class="choice-dialog"><span>AFTER COMBAT</span><h2>Immortality</h2><p>Choose the Phylactery to sacrifice for preventing combat and effect Damage.</p><div class="choice-cards">${choices.map((object) => `<button data-immortality-phylactery="${object.id}"><strong>Of ${object.phylacteryType![0].toUpperCase()}${object.phylacteryType!.slice(1)}</strong><small>Sacrifice ${escapeHtml(object.name)} at ${cellLabel(object.position)}</small></button>`).join('')}</div></div>`;
    modal.querySelectorAll<HTMLButtonElement>('[data-immortality-phylactery]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'immortality-phylactery-choice', playerId: immortality.playerId, objectId: button.dataset.immortalityPhylactery! })));
    return;
  }
  const wrecknaState = gameState as GameState & { wrecknaWisdom?: { playerId: PlayerId } | null; wrecknaPhylacteryChoice?: { casterId: PlayerId; availableTypes: ('might' | 'wisdom' | 'ritual')[]; replacementRequired?: boolean } | null };
  if (gameState.phase === 'wreckna-wisdom-offer' && wrecknaState.wrecknaWisdom && canLocalAct(wrecknaState.wrecknaWisdom.playerId)) {
    const player = gameState.players[wrecknaState.wrecknaWisdom.playerId];
    modal.classList.remove('hidden');
    modal.innerHTML = `<div class="choice-dialog"><span>PHYLACTERY POWER</span><h2>Of Wisdom</h2><p>Draw 1 Card, then discard 1 Card before choosing a Defend Card.</p><div class="choice-cards"><button id="useWrecknaWisdom"><strong>Use Of Wisdom</strong><small>Draw 1, then discard 1</small></button></div><button class="choice-decline" id="declineWrecknaWisdom">Continue without using</button></div>`;
    modal.querySelector('#useWrecknaWisdom')?.addEventListener('click', () => dispatch({ type: 'wreckna-wisdom-choice', playerId: player.id, use: true }));
    modal.querySelector('#declineWrecknaWisdom')?.addEventListener('click', () => dispatch({ type: 'wreckna-wisdom-choice', playerId: player.id, use: false }));
    return;
  }
  if (gameState.phase === 'choosing-wreckna-phylactery' && wrecknaState.wrecknaPhylacteryChoice && canLocalAct(wrecknaState.wrecknaPhylacteryChoice.casterId)) {
    const choice = wrecknaState.wrecknaPhylacteryChoice;
    const copy = { might: ['Of Might', 'Spend 1 MOV for +1 Attack Value as a Combat Power.'], wisdom: ['Of Wisdom', 'Draw 1 Card and discard 1 before choosing a Defend Card.'], ritual: ['Of Ritual', 'Ignore HP or Tomb sacrifices when creating future Phylacteries. Replacing one still destroys an active Phylactery.'] } as const;
    modal.classList.remove('hidden');
    modal.innerHTML = `<div class="choice-dialog"><span>INFUSE OBJECT</span><h2>Choose Phylactery Type</h2><p>${choice.replacementRequired ? 'Choose an inactive type, then destroy one of your active Phylacteries anywhere on the board. The original creation cost is paid afterward.' : 'Only currently inactive types are available. Wreckna can maintain no more than 2 active Phylacteries.'}</p><div class="choice-cards">${choice.availableTypes.map((type) => `<button data-phylactery-type="${type}"><strong>${choice.replacementRequired ? 'Create ' : ''}${copy[type][0]}</strong><small>${copy[type][1]}</small></button>`).join('')}</div></div>`;
    modal.querySelectorAll<HTMLButtonElement>('[data-phylactery-type]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'wreckna-phylactery-choice', playerId: choice.casterId, phylacteryType: button.dataset.phylacteryType as 'might' | 'wisdom' | 'ritual' })));
    if (choice.replacementRequired) {
      const cancel = document.createElement('button');
      cancel.className = 'choice-decline';
      cancel.textContent = 'Cancel Phylactery creation';
      cancel.addEventListener('click', () => dispatch({ type: 'wreckna-phylactery-decline', playerId: choice.casterId }));
      modal.querySelector('.choice-dialog')?.append(cancel);
    }
    return;
  }
  const arm = gameState.armDaWiz;
  const visible = (gameState.phase === 'choosing-arm-da-wiz-choice' || gameState.phase === 'choosing-arm-da-wiz-create-payment') && Boolean(arm) && canLocalAct(arm!.casterId);
  modal.classList.toggle('hidden', !visible);
  if (!visible || !arm) { modal.innerHTML = ''; return; }
  if (gameState.phase === 'choosing-arm-da-wiz-create-payment') {
    const player = gameState.players[arm.casterId];
    modal.innerHTML = `<div class="choice-dialog"><span>SHIELD CREATION</span><h2>Choose Payment</h2><p>Spend 1 HP or 1 Rage Stack to create and instantly equip a new Iron Shield.</p><div class="choice-cards"><button id="armWizPayHp" ${player.hp < 1 ? 'disabled' : ''}><strong>Use 1 HP</strong><small>${player.hp} HP available</small></button><button id="armWizPayRage" ${player.rageStacks < 1 ? 'disabled' : ''}><strong>Use 1 Rage Stack</strong><small>${player.rageStacks} Rage Stack${player.rageStacks === 1 ? '' : 's'} available</small></button></div><button class="choice-decline" id="armWizCancel">Cancel Perk</button></div>`;
    modal.querySelector<HTMLButtonElement>('#armWizPayHp')?.addEventListener('click', () => dispatch({ type: 'arm-da-wiz-create-payment', playerId: arm.casterId, payment: 'hp' }));
    modal.querySelector<HTMLButtonElement>('#armWizPayRage')?.addEventListener('click', () => dispatch({ type: 'arm-da-wiz-create-payment', playerId: arm.casterId, payment: 'rage' }));
    modal.querySelector<HTMLButtonElement>('#armWizCancel')!.addEventListener('click', () => dispatch({ type: 'cancel-targeting', playerId: arm.casterId }));
    return;
  }
  modal.innerHTML = `<div class="choice-dialog"><span>PERK TARGETING</span><h2>Arm da Wiz</h2><p>Recall an Iron Shield within Range ${arm.range}, or create and instantly equip a replacement when the old Shield is destroyed or outside Range.</p><div class="choice-cards"><button id="armWizRecall" ${arm.canRecall ? '' : 'disabled'}><strong>Recall Shield</strong><small>${arm.canRecall ? 'Select an in-range Shield on the Board' : 'No Shield is within recall Range'}</small></button><button id="armWizCreate" ${arm.canCreate ? '' : 'disabled'}><strong>Create Shield</strong><small>${arm.canCreate ? 'Create and equip a new Iron Shield' : 'Your existing Shield can be recalled'}</small></button></div><button class="choice-decline" id="armWizCancel">Cancel Perk</button></div>`;
  modal.innerHTML = `<div class="choice-dialog"><span>PERK TARGETING</span><h2>Arm da Wiz</h2><p>Recall an Iron Shield from anywhere on the Board, or create and instantly equip a new one without removing existing Shields.</p><div class="choice-cards"><button id="armWizRecall" ${arm.canRecall ? '' : 'disabled'}><strong>Recall Shield</strong><small>${arm.canRecall ? 'Select any reachable Shield on the Board' : 'No Shield has a valid recall path'}</small></button><button id="armWizCreate"><strong>Create Shield</strong><small>Create and equip a new Iron Shield; keep existing Shields</small></button></div><button class="choice-decline" id="armWizCancel">Cancel Perk</button></div>`;
  document.querySelector('#armWizRecall')?.addEventListener('click', () => dispatch({ type: 'arm-da-wiz-choice', playerId: arm.casterId, choice: 'recall' }));
  document.querySelector('#armWizCreate')?.addEventListener('click', () => dispatch({ type: 'arm-da-wiz-choice', playerId: arm.casterId, choice: 'create' }));
  document.querySelector('#armWizCancel')?.addEventListener('click', () => dispatch({ type: 'cancel-targeting', playerId: arm.casterId }));
}

function renderManaModal() {
  const modal = byId('manaModal');
  const sweet = (gameState as GameState & { sweetPotato?: { casterId: PlayerId } | null }).sweetPotato;
  if ((gameState.phase as string) === 'choosing-sweet-potato' && sweet && canLocalAct(sweet.casterId)) {
    const player = gameState.players[sweet.casterId];
    const statusCount = sweetPotatoStatusCount(player);
    const deckStatus = statusCount === 0
      ? 'No negative Status Cards in your Hand, Deck and Discard'
      : `${statusCount} negative Status Card${statusCount === 1 ? '' : 's'} in your Hand, Deck and Discard`;
    modal.classList.remove('hidden');
    modal.innerHTML = `
      <div class="choice-dialog sweet-potato-dialog" role="dialog" aria-modal="true" aria-labelledby="sweetPotatoTitle" aria-describedby="sweetPotatoPrompt">
        <h2 id="sweetPotatoTitle">Sweet Potato</h2>
        <p id="sweetPotatoPrompt">Choose an effect</p>
        <div class="choice-cards">
          <button type="button" class="sweet-potato-heal" id="sweetPotatoHeal">
            <strong>Restore 2 HP</strong>
            <small>Current HP: ${player.hp} / ${player.maxHp}</small>
          </button>
          <button type="button" class="sweet-potato-cleanse" id="sweetPotatoCleanse">
            <strong>Remove all negative statuses</strong>
            <small>${deckStatus}</small>
          </button>
        </div>
        <footer>
          <button type="button" id="sweetPotatoCancel">Return Card to Hand</button>
        </footer>
      </div>`;
    modal.querySelector('#sweetPotatoHeal')?.addEventListener('click', () => dispatch({ type: 'sweet-potato-choice', playerId: sweet.casterId, choice: 'heal' }));
    modal.querySelector('#sweetPotatoCleanse')?.addEventListener('click', () => dispatch({ type: 'sweet-potato-choice', playerId: sweet.casterId, choice: 'cleanse' }));
    modal.querySelector('#sweetPotatoCancel')?.addEventListener('click', () => dispatch({ type: 'sweet-potato-choice', playerId: sweet.casterId, choice: 'cancel' }));
    return;
  }
  const playerId = gameState.pendingManaChoice;
  if (gameState.phase !== 'choosing-mana-mode' || !playerId || !canLocalAct(playerId)) { modal.classList.add('hidden'); modal.innerHTML = ''; return; }
  const player = gameState.players[playerId];
  modal.classList.remove('hidden');
  modal.innerHTML = `<div class="choice-panel mana-choice-panel"><span>CLASSIC WIZARDRY · START OF TURN</span><strong>${player.name} has 3 Mana</strong><p>Consume all 3 Mana to gain +1 Attack Range and enable advanced Attack and Perk spell effects this turn? Normal spell resolution will not generate Mana while Consume is active.</p><div><button id="consumeMana">Consume · Advanced Spells</button><button id="generateMana">Reject · Keep Generating</button></div><button class="minimize-mana-choice" id="minimizeManaChoice">Minimize · Review Hand and Battlefield</button></div>`;
  document.querySelector('#consumeMana')?.addEventListener('click', () => dispatch({ type: 'mana-choice', playerId, consume: true }));
  document.querySelector('#generateMana')?.addEventListener('click', () => dispatch({ type: 'mana-choice', playerId, consume: false }));
  document.querySelector('#minimizeManaChoice')?.addEventListener('click', () => dispatch({ type: 'minimize-mana-choice', playerId }));
}

function focusSelectionCardHtml(cardId: CardTypeId, attribute: 'data-opening-focus-card' | 'data-focus-card' | 'data-phase-card' | 'data-drawn-perk') {
  const card = cardDefinition({ instanceId: '', cardId });
  if (cardId === 'perk-draw') return `<button type="button" class="card perk focus-selection-card" ${attribute}="${cardId}"><span>DRAW TO CHOOSE A PERK · SHUFFLE ONLY</span><strong>PERK</strong><small>${cardRulesHtml(card)}</small></button>`;
  const typeLabel = card.kind === 'attack' ? (card.narrative ? 'ACTION · NARRATION ATTACK · DISCARD ON USE' : 'ACTION · DISCARD ON USE') : card.kind === 'combat' ? (card.narrative ? 'NARRATION · COMBAT CARD · REMOVE WHEN DISCARDED' : 'COMBAT CARD · REMOVE WHEN DISCARDED') : card.kind === 'defend' ? 'REACTION · DISCARD ON USE' : 'ACTION: PERK · ONCE PER TURN';
  const valueLabel = card.kind === 'attack' ? 'ATTACK VALUE' : card.kind === 'combat' ? '' : card.kind === 'defend' ? 'DEFEND VALUE' : 'PERK VALUE';
  return `<button type="button" class="card ${cardVisualClass(card)} focus-selection-card" ${attribute}="${cardId}"><span>${typeLabel}</span><strong>${cardNameHtml(card)}</strong>${card.kind === 'combat' ? '' : `<div><b>${card.value}</b> ${valueLabel}</div>`}<small>${cardRulesHtml(card)}</small></button>`;
}

function renderFocusModal() {
  const modal = byId('focusModal');
  const setupState = gameState as GameState & { openingSetup?: { pendingPlayerIds: PlayerId[]; focusByPlayer: Partial<Record<PlayerId, 'attack' | 'defend'>> } };
  const opening = setupState.openingSetup;
  const simultaneousFfaSetup = gameState.boardSize === LORDAERON_ARENA.height;
  const playerId = simultaneousFfaSetup && mode === 'online' && localSeat && opening?.pendingPlayerIds.includes(localSeat)
    ? localSeat
    : opening?.pendingPlayerIds[0];
  const visible = Boolean(playerId) && (gameState.phase === 'choosing-focus' || gameState.phase === 'choosing-focus-card') && canLocalAct(playerId!);
  modal.classList.toggle('hidden', !visible);
  if (!visible || !playerId || !opening) { modal.innerHTML = ''; return; }
  const player = gameState.players[playerId];
  if (!opening.focusByPlayer[playerId]) {
    const definition = STARTING_DECKS[player.character as keyof typeof STARTING_DECKS];
    modal.innerHTML = `<div class="choice-dialog focus-choice-dialog"><span>STARTING DECK · CHOOSE FOCUS CARD</span><h2>${escapeHtml(player.name)}</h2><p>Choose one of all four available Focus Cards. Its type becomes your initial Focus.</p><div class="focus-choice-groups"><section class="focus-choice-group attack-focus-group"><h3>Attack Focus</h3><div class="focus-card-pair">${definition.attackFocus.map((cardId) => focusSelectionCardHtml(cardId, 'data-opening-focus-card')).join('')}</div></section><section class="focus-choice-group defend-focus-group"><h3>Defend Focus</h3><div class="focus-card-pair">${definition.defendFocus.map((cardId) => focusSelectionCardHtml(cardId, 'data-opening-focus-card')).join('')}</div></section></div></div>`;
    modal.querySelectorAll<HTMLButtonElement>('[data-opening-focus-card]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'choose-focus-card', playerId, cardId: button.dataset.openingFocusCard as any })));
    return;
  }
  const focus = opening.focusByPlayer[playerId]!;
  const definition = STARTING_DECKS[player.character as keyof typeof STARTING_DECKS];
  const choices = focus === 'attack' ? definition.attackFocus : definition.defendFocus;
  modal.innerHTML = `<div class="choice-dialog focus-choice-dialog focus-choice-dialog-single"><span>${focus.toUpperCase()} FOCUS · CHOOSE TENTH CARD</span><h2>${escapeHtml(player.name)}</h2><section class="focus-choice-group ${focus}-focus-group"><h3>${focus === 'attack' ? 'Attack' : 'Defend'} Focus</h3><div class="focus-card-pair">${choices.map((cardId) => focusSelectionCardHtml(cardId, 'data-focus-card')).join('')}</div></section><button class="focus-back-button" id="backToFocusChoice" type="button">Back</button></div>`;
  modal.querySelectorAll<HTMLButtonElement>('[data-focus-card]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'choose-focus-card', playerId, cardId: button.dataset.focusCard as any })));
  modal.querySelector<HTMLButtonElement>('#backToFocusChoice')!.addEventListener('click', () => dispatch({ type: 'back-focus-choice', playerId }));
}

function toggleCompactHandMode() {
  compactHandMode = !compactHandMode;
  if (!compactHandMode && pendingQuickAttackTargetId) closeQuickAttackPopup();
  hideCardPreview();
  renderHand();
  renderActionQuestPanel();
  notify(`Compact Hand ${compactHandMode ? 'enabled' : 'disabled'}.`);
}

function actionQuestControlsMarkup(questName?: string) {
  return `<div class="action-quest-controls"><button class="compact-hand-toggle ${compactHandMode ? 'active' : ''}" id="compactHandToggle" type="button" aria-label="Toggle Compact Hand" aria-pressed="${compactHandMode}" title="Compact Hand (K)">▦</button><button class="action-quest-collapse" id="actionQuestCollapse" type="button" aria-label="${actionQuestCollapsed ? 'Show' : 'Hide'} Action Quest" title="${actionQuestCollapsed ? 'Show' : 'Hide'} Action Quest">${actionQuestCollapsed ? 'QUEST +' : '−'}</button>${actionQuestCollapsed && questName ? `<span class="action-quest-current-name" title="${escapeHtml(questName)}">${escapeHtml(questName)}</span>` : ''}</div>`;
}

function bindActionQuestControls(panel: HTMLElement) {
  panel.querySelector<HTMLButtonElement>('#compactHandToggle')?.addEventListener('click', toggleCompactHandMode);
  panel.querySelector<HTMLButtonElement>('#actionQuestCollapse')?.addEventListener('click', () => {
    actionQuestCollapsed = !actionQuestCollapsed;
    hideCardPreview();
    renderActionQuestPanel();
  });
}

function renderActionQuestPanel() {
  const state = gameState as GameState & { questPhases?: { actionDamageByPlayer: Partial<Record<PlayerId, number>>; currentQuest: { id: string; announcedRound: number; endsAfterRound: number; progress: Partial<Record<PlayerId, number>> } | null; usedQuestIds: string[] } };
  const questState = state.questPhases;
  const current = questState?.currentQuest;
  const panel = byId('actionQuestPanel');
  panel.classList.toggle('collapsed', actionQuestCollapsed);
  const definition = current ? ACTION_QUEST_POOL.find((quest) => quest.id === current.id) : undefined;
  const controls = actionQuestControlsMarkup(current ? definition?.name ?? current.id : undefined);
  if (actionQuestCollapsed) {
    panel.innerHTML = controls;
    bindActionQuestControls(panel);
    return;
  }
  if (!current) {
    const completed = questState?.usedQuestIds.length ?? 0;
    const nextRound = gameState.turn <= 1 ? 1 : (Math.floor((gameState.turn - 1) / PHASE_LENGTH_ROUNDS) + 1) * PHASE_LENGTH_ROUNDS + 1;
    const status = gameState.series?.catchupQueue ? 'Match 3 starts after catch-up rewards' : completed >= MAX_ACTION_QUESTS ? 'All Action Quests complete' : `Next Quest: Round ${nextRound}`;
    panel.innerHTML = `${controls}<span>ACTION QUEST</span><strong>${status}</strong><small>${completed} of ${MAX_ACTION_QUESTS} Quests completed</small>`;
    bindActionQuestControls(panel);
    return;
  }
  const remaining = Math.max(0, current.endsAfterRound - gameState.turn + 1);
  const condition = actionQuestConditionWithEndRound(current.id, definition?.condition ?? '', current.endsAfterRound);
  const rewardCardId = current.id === 'damage-contest' ? 'fireball' : current.id === 'rabbit-run' ? 'portal' : current.id === 'provocateur' ? 'vicious-mockery' : current.id === 'capture-the-flag' ? 'banner' : current.id === 'tank-junior' ? 'mythril-helmet' : current.id === 'the-elephant' ? 'boomerang' : current.id === 'the-gambler' ? 'monarch-flush' : current.id === 'the-spy' ? 'feint' : current.id === 'hot-potato' ? 'sweet-potato' : null;
  const rewardCard = rewardCardId ? cardDefinition({ instanceId: '', cardId: rewardCardId as any }) : null;
  const rewardHidden = hiddenQuestRewardId === current.id;
  const highest = Math.max(1, ...Object.values(gameState.players).map((player) => current.progress[player.id] ?? 0));
  const rewardMarkup = rewardCard
    ? rewardHidden
      ? `<button class="quest-reward-toggle" id="questRewardToggle">SHOW REWARD</button>`
      : `<div class="quest-reward-card ${rewardCard.kind}" data-quest-reward-preview="${rewardCard.id}" tabindex="0"><span>REWARD</span><strong>${escapeHtml(rewardCard.name)}</strong><small>${escapeHtml(rewardCard.effectText ?? '')}</small><button class="quest-reward-hide" id="questRewardHide" type="button">HIDE</button></div>`
    : `<small>Reward: ${escapeHtml(definition?.reward ?? 'None')}</small>`;
  panel.innerHTML = `${controls}<span>ACTION QUEST ${questState!.usedQuestIds.length} OF ${MAX_ACTION_QUESTS} · ROUND ${gameState.turn}</span><strong>${escapeHtml(definition?.name ?? current.id)}</strong><small>${escapeHtml(condition)}</small>${rewardMarkup}<small>${remaining} Round${remaining === 1 ? '' : 's'} remaining</small><div>${Object.values(gameState.players).map((player) => { const score = current.progress[player.id] ?? 0; const color = playerUiColor(player.id); return `<p><i style="background:${color}"></i><span>${escapeHtml(player.name)}<u><em style="width:${score / highest * 100}%;background:${color}"></em></u></span><b>${score}</b></p>`; }).join('')}</div>`;
  bindActionQuestControls(panel);
  panel.querySelector<HTMLButtonElement>('#questRewardToggle, #questRewardHide')?.addEventListener('click', () => {
    hiddenQuestRewardId = rewardHidden ? null : current.id;
    hideCardPreview();
    renderActionQuestPanel();
  });
  panel.querySelector<HTMLElement>('[data-quest-reward-preview]')?.addEventListener('pointerenter', (event) => showCardPreview((event.currentTarget as HTMLElement).dataset.questRewardPreview!));
  panel.querySelector<HTMLElement>('[data-quest-reward-preview]')?.addEventListener('pointerleave', hideCardPreview);
}

function actionQuestConditionWithEndRound(questId: string, fallback: string, endRound: number) {
  if (questId === 'damage-contest') return `Deal the most Damage until Round ${endRound}.`;
  if (questId === 'tank-junior') return `Block the most combat Damage until Round ${endRound}. Defend Value and damage prevented by Defend Card effects both count.`;
  if (questId === 'rabbit-run') return `Move the greatest distance until Round ${endRound}. Teleports count as 1.`;
  if (questId === 'provocateur') return `Spend the most Rounds starting and ending the same turn on High Ground until Round ${endRound}.`;
  if (questId === 'capture-the-flag') return `Each player's Flag begins between their two painted Base Squares. Occupy either enemy Base Square to grab its Flag, then begin a turn on either Square of your own Base while carrying it. If reciprocal enemy Flag carriers are both on their own Bases at that turn-start check, the Quest is a Draw. A defeated carrier drops the Flag on their death Square, where another character can grab it. Each Flag can leave its Base only once. Complete this Quest by Round ${endRound}.`;
  if (questId === 'the-elephant') return `Destroy the most Objects until Round ${endRound}.`;
  if (questId === 'the-gambler') return `Add the most Cards to your Discard Deck until Round ${endRound}. Removed Cards do not count.`;
  const withoutRelativeDuration = fallback.replace(/(?:in|during) the next \d+ Rounds?/i, `until Round ${endRound}`);
  return withoutRelativeDuration === fallback ? `${fallback.replace(/\s*\.\s*$/, '')}. Until Round ${endRound}.` : withoutRelativeDuration;
}

function renderPhaseRewardModal() {
  type PhasePlayerProgress = { selectedCardId?: CardTypeId; selectedCardInstanceId?: string; phaseThreeDuplicated?: boolean; phaseThreeRemoved?: boolean };
  const extended = gameState as GameState & { questPhases?: { lastQuestWinners: PlayerId[]; progression: Partial<Record<PlayerId, { initialFocus: 'attack' | 'defend' }>>; phaseReward: { phase: 1 | 2 | 3; pendingPlayerIds: PlayerId[]; completedPlayerIds?: PlayerId[]; playerProgress?: Partial<Record<PlayerId, PhasePlayerProgress>> } | null } };
  const reward = extended.questPhases?.phaseReward;
  const playerId = mode === 'online' ? localSeat : merylinBotEnabled ? reward?.pendingPlayerIds[0] === 'P1' ? 'P1' : null : reward?.pendingPlayerIds[0];
  const visible = Boolean(reward && playerId && ['choosing-phase-card', 'choosing-phase-three-card'].includes(gameState.phase));
  phaseRewardModal.classList.toggle('hidden', !visible);
  if (!visible || !reward || !playerId) { phaseRewardModal.innerHTML = ''; return; }
  const player = gameState.players[playerId];
  const progress = reward.playerProgress?.[playerId] ?? {};
  const winner = extended.questPhases!.lastQuestWinners.includes(playerId);
  const status = Object.values(gameState.players)
    .filter((candidate) => candidate.character !== 'dummy' && candidate.hp > 0)
    .map((candidate) => `<span>${escapeHtml(candidate.name)}: ${(reward.completedPlayerIds ?? []).includes(candidate.id) ? 'READY' : 'CHOOSING'}</span>`)
    .join('');
  if (!reward.pendingPlayerIds.includes(playerId)) {
    phaseRewardModal.innerHTML = `<div class="choice-dialog phase-reward-waiting"><span>PHASE ${reward.phase} REWARD · LIVE</span><h2>Your choice is complete</h2><p>Waiting for the other Players. Their choices update here as they finish.</p><div class="phase-reward-status">${status}</div></div>`;
    return;
  }
  if (progress.selectedCardId) {
    phaseRewardModal.innerHTML = `<div class="choice-dialog"><span>PHASE ${reward.phase} · ADDING RULES</span><h2>Choose Card destination</h2><p>As an Action Quest Winner, ${escapeHtml(player.name)} may choose where the new Card is added.</p><div class="choice-cards compact-choice-buttons">${progress.selectedCardId === 'perk-draw' ? '' : '<button data-phase-destination="hand"><strong>Hand</strong></button>'}<button data-phase-destination="shuffle"><strong>Shuffle</strong></button></div><div class="phase-reward-status">${status}</div></div>`;
    phaseRewardModal.querySelectorAll<HTMLButtonElement>('[data-phase-destination]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'phase-card-destination', playerId, destination: button.dataset.phaseDestination as any })));
    return;
  }
  if (reward.phase === 3) {
    const duplicated = Boolean(progress.phaseThreeDuplicated);
    const removed = Boolean(progress.phaseThreeRemoved);
    const phaseThreeCards = ([['HAND', player.hand], ['DECK', player.deck], ['DISCARD', player.discard]] as const).flatMap(([pile, cards]) => cards.map((instance) => ({ pile, instance })));
    phaseRewardModal.innerHTML = `<div class="choice-dialog"><span>PHASE THREE · CARD REFINEMENT · LIVE</span><h2>${escapeHtml(player.name)}</h2><p>Duplicate up to 1 Card and Remove up to 1 Card from your Hand, Deck, or Discard. Each action can be used once.${winner ? ' You may choose the destination of a duplicate.' : ' A duplicate is shuffled into your Deck.'} Hover a Card for its complete rules.</p><div class="phase-three-progress"><span class="${duplicated ? 'used' : ''}">Duplicate: ${duplicated ? 'used' : 'available'}</span><span class="${removed ? 'used' : ''}">Remove: ${removed ? 'used' : 'available'}</span></div><div class="choice-cards phase-three-grid">${phaseThreeCards.map(({ pile, instance }) => { const card = cardDefinition(instance); const valueLabel = card.kind === 'attack' ? 'ATTACK VALUE' : card.kind === 'defend' ? 'DEFEND VALUE' : card.kind === 'perk' ? 'PERK VALUE' : 'STATUS VALUE'; return `<article class="phase-three-card" data-phase-preview="${card.id}"><span>${pile}</span><strong>${cardNameHtml(card)}</strong><b>${card.value} ${valueLabel}</b><div class="phase-three-actions"><button type="button" class="phase-duplicate" data-phase-op="duplicate" data-instance="${instance.instanceId}" ${duplicated ? 'disabled' : ''}>Duplicate</button><button type="button" class="phase-remove" data-phase-op="remove" data-instance="${instance.instanceId}" ${removed ? 'disabled' : ''}>Remove</button></div></article>`; }).join('')}</div><button type="button" class="choice-decline" id="finishPhaseThree">${duplicated || removed ? 'Finish' : 'Use neither'}</button><div class="phase-reward-status">${status}</div></div>`;
    phaseRewardModal.querySelectorAll<HTMLElement>('[data-phase-op]').forEach((button) => button.addEventListener('click', (event) => { event.stopPropagation(); dispatch({ type: 'phase-three-operation', playerId, cardInstanceId: button.dataset.instance!, operation: button.dataset.phaseOp as any }); }));
    byId('finishPhaseThree').addEventListener('click', () => dispatch({ type: 'phase-three-finish', playerId }));
    phaseRewardModal.querySelectorAll<HTMLElement>('[data-phase-preview]').forEach((card) => {
      card.addEventListener('pointerenter', (event) => showCardPreview(card.dataset.phasePreview!, event));
      card.addEventListener('pointermove', positionCardPreview);
      card.addEventListener('pointerleave', hideCardPreview);
    });
    return;
  }
  const choices = phaseCardCandidates(gameState, playerId);
  phaseRewardModal.innerHTML = `<div class="choice-dialog focus-choice-dialog phase-reward-focus-dialog"><span>PHASE ${reward.phase} REWARD · LIVE</span><h2>${escapeHtml(player.name)}</h2><p>${winner ? 'Choose one Card. Because you won the previous Action Quest, you will choose its destination next.' : 'Choose one Card to shuffle into your Deck.'}${gameState.perkMode && reward.phase === 1 ? ' PERK is always shuffled into your Deck, including for the Action Quest Winner.' : ''}</p><section class="focus-choice-group"><h3>Available Cards</h3><div class="focus-card-pair phase-reward-card-grid">${choices.map((cardId) => focusSelectionCardHtml(cardId, 'data-phase-card')).join('')}</div></section><div class="phase-reward-status">${status}</div></div>`;
  phaseRewardModal.querySelectorAll<HTMLButtonElement>('[data-phase-card]').forEach((button) => button.addEventListener('click', () => dispatch({ type: 'phase-card-choice', playerId, cardId: button.dataset.phaseCard as any })));
}

function startOrkkCombatAttack(attack: OrkkCombatAttack, targetOverride?: THREE.Vector3) {
  const attacker = dummyGroups.get(attack.attackerId);
  const target = targetOverride ?? dummyGroups.get(attack.defenderId)?.position ?? worldPosition(gameState.players[attack.defenderId].position);
  if (attacker) attacker.rotation.y = characterFacingRotation(attacker, target.x - attacker.position.x, target.z - attacker.position.z);
  playOrkkCharacterAttack(attack.attackerId, () => {
    showMissedCombatCallout();
    orkkCombatImpactPending = false;
    genericCombatImpactAt = 0;
    postCombatVisualNotBefore = performance.now();
    syncBoard();
    releaseCombatDamageVisuals();
    refreshCombatImpactUi();
  });
}

function renderCombatReveal() {
  const modal = byId('combatRevealModal');
  const reveal = gameState.combatReveal;
  activeCombatSummary = false;
  modal.classList.toggle('hidden', !reveal);
  if (!reveal) {
    modal.style.removeProperty('--combat-attack-portrait');
    modal.style.removeProperty('--combat-defend-portrait');
    modal.classList.remove('has-attack-portrait', 'has-defend-portrait');
    let flurryAttackNotBefore = 0;
    if (combatRevealWasVisible) {
      postCombatIdleHoldActive = true;
      if (pendingOracle) {
        oracleBlockVisual?.dispose();
        const target = dummyGroups.get(pendingOracle.defenderId);
        oracleBlockVisual = target ? new OracleVisual(scene, target, performance.now(), pendingOracle.attacker) : null;
        pendingOracle = null;
      }
      if (pendingCounterspell) {
        const { from, to, empowered } = pendingCounterspell;
        heldCounterspell = new CounterspellVisual(scene, from, to, empowered, performance.now());
        counterspellVisuals.push(heldCounterspell);
        pendingCounterspell = null;
      }
      if (pendingManaShield) {
        manaShieldVisual?.effect.stop();
        const { defenderId, replicaId, position } = pendingManaShield;
        const target = replicaId ? objectGroups.get(replicaId) : dummyGroups.get(defenderId);
        const height = target ? Math.max(2.2, visibleCharacterTop(target) - target.position.y + 0.2) : 2.8;
        manaShieldVisual = { effect: startManaShieldVisual(target?.position ?? position, performance.now(), height), defenderId, replicaId };
        pendingManaShield = null;
      }
      if (pendingSpellblock) {
        spellblockVisual?.effect.dispose();
        const { defenderId, replicaId, position, attacker, blockedDamage } = pendingSpellblock;
        const target = replicaId ? objectGroups.get(replicaId) : dummyGroups.get(defenderId);
        const height = target ? Math.max(2.2, visibleCharacterTop(target) - target.position.y + 0.2) : 2.8;
        spellblockVisual = { effect: new SpellblockVisual(scene, target?.position ?? position, attacker, performance.now(), blockedDamage, height), defenderId, replicaId };
        if (target?.userData.character === 'magician') {
          const direction = attacker.clone().sub(target.position);
          if (direction.lengthSq() > .0001) target.rotation.y = Math.atan2(direction.x, direction.z);
        }
        pendingSpellblock = null;
      }
      postCombatVisualNotBefore = performance.now() + POST_COMBAT_VISUAL_DELAY_MS;
      if (flurryCombatPosition) {
        spawnFlurry(scene, flurryCombatPosition);
        flurryAttackNotBefore = performance.now() + FLURRY_DURATION_MS;
      }
      flurryCombatPosition = null;
      playPendingSwiftness();
      if (playPendingThorns()) flurryAttackNotBefore = Math.max(flurryAttackNotBefore, performance.now() + THORNS_STRIKE_MS);
      const combatForfeited = Boolean(forfeitedCombatTargetId);
      if (forfeitedCombatTargetId) spawnCharacterCalloutBubble(forfeitedCombatTargetId, 'Combat forfeited');
      forfeitedCombatTargetId = null;
      if (blinkCombatPresentation?.missed) missedCombatCallout = { defenderId: blinkCombatPresentation.defenderId, from: blinkCombatPresentation.from };
      const swing = merylinCombatAttacker;
      const obiWanAttack = obiWanCombatAttacker;
      const orkkAttack = orkkCombatAttacker;
      const johnAttack = johnCombatAttacker;
      if (swing || obiWanAttack || orkkAttack || johnAttack || loganCombatAttacker) {
        // Character attack animations begin after the reveal closes. Keep
        // damage/destruction presentation queued until the authored hit frame.
        if (swing) merylinCombatImpactPending = true;
        if (obiWanAttack) obiWanCombatImpactPending = true;
        if (orkkAttack) orkkCombatImpactPending = true;
        if (johnAttack) johnCombatImpactPending = true;
        if (loganCombatAttacker) loganCombatImpactPending = true;
        postCombatVisualNotBefore = Number.POSITIVE_INFINITY;
      }
      // Hold damage until the authored impact callback, or for characters
      // without one, until their short attack presentation has played.
      genericCombatImpactAt = activeCombatVisualAttackId && !combatForfeited ? Math.max(performance.now(), flurryAttackNotBefore) + 420 : 0;
      if (genericCombatImpactAt) {
        for (const event of gameState.objectPushAnimations) {
          if (event.damage && !event.thorns && !event.afterBarrierAnimationId && event.damage.presentationTiming !== 'flurry' && !event.damage.triggerAnimationId && !processedObjectPushAnimations.has(event.id)) combatDamageEventIds.add(event.id);
        }
      }
      completedCombatVisualAttackId = gameState.pendingAttack?.cardInstanceId ?? activeCombatVisualAttackId;
      activeCombatVisualAttackId = null;
    }
    combatRevealWasVisible = false;
    combatSummaryHidden = false;
    modal.innerHTML = lastCombatSummaryOpen ? lastCombatSummaryHtml : '';
    modal.classList.toggle('hidden', !lastCombatSummaryOpen || !lastCombatSummaryHtml);
    modal.querySelector('#closeCombatSummary')?.addEventListener('click', () => {
      lastCombatSummaryOpen = false;
      renderCombatReveal();
    });
    if (pendingFlurryAttack) return;
    const blink = blinkCombatPresentation;
    const targetFor = (defenderId: PlayerId) => blink ? worldPosition(blink.from) : dummyGroups.get(defenderId)?.position ?? worldPosition(gameState.players[defenderId].position);
    const startAttackPresentation = () => {
    const loganAttack = loganCombatAttacker;
    if (loganAttack) {
      loganCombatAttacker = null;
      playLoganSpell(loganAttack.attackerId, loganAttack.cardId,
        blink ? worldPosition(blink.from) : loganAttack.target, loganAttack.consume, (index, last) => {
          showMissedCombatCallout();
          if (loganAttack.cardId === 'mana-barrage') {
            // Keep the second hit and all defensive follow-ups queued at hit one.
            syncBoard();
            const timing = index === 0 ? 'mana-barrage-combat' : 'mana-barrage-bonus';
            const shown = releaseCombatDamageVisuals(timing, !last);
            if (!shown && !blink?.missed) spawnDamageVisual(loganAttack.defenderId, 0, false, false, index === 1);
          }
          if (!last) return;
          loganCombatImpactPending = false;
          genericCombatImpactAt = 0;
          postCombatVisualNotBefore = performance.now();
          syncBoard();
          releaseCombatDamageVisuals();
          refreshCombatImpactUi();
        }, loganAttack.secondBolt);
    }
    const swing = merylinCombatAttacker;
    if (swing && gameState.phase !== 'choosing-frostmourne') {
      merylinCombatAttacker = null;
      const attacker = dummyGroups.get(swing.attackerId);
      const target = targetFor(swing.defenderId);
      if (attacker) attacker.rotation.y = characterFacingRotation(attacker, target.x-attacker.position.x, target.z-attacker.position.z);
      playMerylinSwing(swing.attackerId, () => {
        showMissedCombatCallout();
        merylinCombatImpactPending = false;
        genericCombatImpactAt = 0;
        postCombatVisualNotBefore = performance.now();
        syncBoard();
        releaseCombatDamageVisuals();
        refreshCombatImpactUi();
      }, swing.weapon, target);
    }
    const obiWanAttack = obiWanCombatAttacker;
    if (obiWanAttack) {
      obiWanCombatAttacker = null;
      const attacker = dummyGroups.get(obiWanAttack.attackerId);
      const target = targetFor(obiWanAttack.defenderId);
      if (attacker) attacker.rotation.y = obiWanAttackFacingRotation(attacker, target.x-attacker.position.x, target.z-attacker.position.z, obiWanAttack.clip);
      playObiWanAttack(obiWanAttack.attackerId, obiWanAttack.clip, () => {
        if (obiWanAttack.clip === OBI_WAN_CUT_THEM_LEGS_CLIP && !blink?.missed && attacker) {
          const hitPosition = dummyGroups.get(obiWanAttack.defenderId)?.position ?? target;
          spawnCutThemLegsBlood(scene, attacker.position, hitPosition);
        }
        showMissedCombatCallout();
        obiWanCombatImpactPending = false;
        genericCombatImpactAt = 0;
        postCombatVisualNotBefore = performance.now();
        syncBoard();
        releaseCombatDamageVisuals();
        refreshCombatImpactUi();
      });
    }
    const orkkAttack = orkkCombatAttacker;
    if (orkkAttack) {
      orkkCombatAttacker = null;
      const recall = orkkAttack.cardId === 'shield-bash' && !orkkAttack.shieldEquippedAtStart
        ? [...gameState.objectPushAnimations].reverse().find((event) => event.id.includes('-shield-bash-')
          && event.equipPlayerId === orkkAttack.attackerId
          && !completedObjectMovementAnimationIds.has(event.id))
        : undefined;
      if (recall) deferredOrkkCombatAttack = { ...orkkAttack, recallAnimationId: recall.id };
      else startOrkkCombatAttack(orkkAttack, targetFor(orkkAttack.defenderId));
    }
    const johnAttack = johnCombatAttacker;
    if (johnAttack) {
      johnCombatAttacker = null;
      const attacker = dummyGroups.get(johnAttack.attackerId);
      const target = targetFor(johnAttack.defenderId).clone().add(new THREE.Vector3(0, 1.25, 0));
      if (attacker) attacker.rotation.y = characterFacingRotation(attacker, target.x - attacker.position.x, target.z - attacker.position.z);
      playJohnCast(johnAttack.attackerId, target, () => {
        showMissedCombatCallout();
        johnCombatImpactPending = false;
        genericCombatImpactAt = 0;
        postCombatVisualNotBefore = performance.now();
        syncBoard();
        releaseCombatDamageVisuals();
        refreshCombatImpactUi();
      }, johnAttack.attackerWasInSpiritForm, johnAttack.cardId, { targetId: blink?.missed ? undefined : johnAttack.defenderId });
    }
    };
    const startAfterFlurry = () => {
      if (performance.now() < flurryAttackNotBefore) {
        pendingFlurryAttack = { startsAt: flurryAttackNotBefore, start: startAttackPresentation };
      } else startAttackPresentation();
    };
    startAfterFlurry();
    blinkCombatPresentation = null;
    return;
  }
  const portraitPending = gameState.pendingAttack;
  const portraitAttacker = portraitPending ? gameState.players[portraitPending.attackerId] : undefined;
  const portraitDefender = portraitPending ? gameState.players[portraitPending.defenderId] : undefined;
  const attackPortraitVariant = portraitAttacker?.character === 'john-christ' && portraitPending?.attackerWasInSpiritForm
    ? 'spirit'
    : portraitAttacker?.character === 'spectre' && portraitPending?.attackerBody === 'replica'
    ? 'replica'
    : portraitAttacker?.character === 'orkk' && portraitAttacker.shieldEquipped
    ? 'shield'
    : reveal.attackCardId === 'lightbringer'
    && reveal.attackModifiers?.some((modifier) => modifier.value > 0 && modifier.source.includes('High Ground'))
    ? 'highground'
    : undefined;
  const defendPortraitVariant = portraitDefender?.character === 'john-christ'
    && (portraitPending?.defenderWasInSpiritForm ?? portraitDefender.spiritForm)
    ? 'spirit'
    : portraitDefender?.character === 'spectre' && portraitPending?.defenderBody === 'replica'
    ? 'replica'
    : portraitDefender?.character === 'orkk' && portraitDefender.shieldEquipped
    ? 'shield'
    : undefined;
  const portraitAttack = portraitAttacker
    ? combatPortrait(portraitAttacker.character, 'attack', reveal.attackCardId, attackPortraitVariant)
    : undefined;
  const portraitDefend = portraitDefender
    ? combatPortrait(portraitDefender.character, 'defend', reveal.defendCardId ?? undefined, defendPortraitVariant)
    : undefined;
  modal.style.setProperty('--combat-attack-portrait', portraitAttack ? `url("${portraitAttack}")` : 'none');
  modal.style.setProperty('--combat-defend-portrait', portraitDefend ? `url("${portraitDefend}")` : 'none');
  modal.classList.toggle('has-attack-portrait', Boolean(portraitAttack));
  modal.classList.toggle('has-defend-portrait', Boolean(portraitDefend));
  lastCombatSummaryOpen = false;
  if (!combatRevealWasVisible) combatSummaryHidden = false;
  postCombatVisualNotBefore = Number.POSITIVE_INFINITY;
  activeCombatVisualAttackId = gameState.pendingAttack?.cardInstanceId ?? activeCombatVisualAttackId;
  const combatForfeited = Boolean((reveal as typeof reveal & { forfeitReason?: string }).forfeitReason);
  const pendingSwing = combatForfeited ? null : gameState.pendingAttack;
  pendingOracle = pendingSwing && reveal.defendCardId === 'oracle'
    ? { defenderId: pendingSwing.defenderId, attacker: worldPosition(gameState.players[pendingSwing.attackerId].position) }
    : null;
  pendingCounterspell = pendingSwing && reveal.counterspell
    ? { from: worldPosition(pendingSwing.defenderPosition ?? gameState.players[pendingSwing.defenderId].position).add(new THREE.Vector3(0, 1.4, 0)),
      to: worldPosition(gameState.players[pendingSwing.attackerId].position).add(new THREE.Vector3(0, 1.6, 0)),
      empowered: reveal.counterspell.empowered }
    : null;
  pendingManaShield = pendingSwing?.manaShieldCreated && reveal.defendCardId === 'mana-shield'
    ? { defenderId: pendingSwing.defenderId, replicaId: pendingSwing.defenderReplicaId,
      position: worldPosition(pendingSwing.defenderPosition ?? gameState.players[pendingSwing.defenderId].position) }
    : null;
  pendingSpellblock = pendingSwing && reveal.defendCardId === 'spellblock'
    ? { defenderId: pendingSwing.defenderId, replicaId: pendingSwing.defenderReplicaId,
      position: worldPosition(pendingSwing.defenderPosition ?? gameState.players[pendingSwing.defenderId].position),
      attacker: worldPosition(gameState.players[pendingSwing.attackerId].position),
      blockedDamage: Math.max(0, Math.min(reveal.attackTotal, reveal.defendTotal)) }
    : null;
  flurryCombatPosition = pendingSwing && reveal.defendCardId === 'flurry-defensive-strikes'
    ? worldPosition(pendingSwing.defenderPosition ?? gameState.players[pendingSwing.defenderId].position)
    : null;
  blinkCombatPresentation = (reveal as typeof reveal & { blinkTeleport?: BlinkCombatPresentation }).blinkTeleport ?? null;
  const resolvedAttackDamage = (reveal.combatDamage ?? 0) + (reveal.afterCombatAttackDamage ?? 0);
  forfeitedCombatTargetId = combatForfeited ? gameState.pendingAttack?.defenderId ?? null : null;
  blockedCombatTargetId = pendingSwing && !combatForfeited && !blinkCombatPresentation?.missed && resolvedAttackDamage === 0 ? pendingSwing.defenderId : null;
  // Forfeited combat queues no attack presentation. Resolved combat still
  // plays its attack even when damage is blocked.
  merylinCombatAttacker = pendingSwing && gameState.players[pendingSwing.attackerId].character === 'merylin'
    ? { attackerId: pendingSwing.attackerId, defenderId: pendingSwing.defenderId, weapon: merylinWeaponForCard(pendingSwing.cardId) } : null;
  const obiWanClip = pendingSwing ? obiWanAttackClip(
    gameState.players[pendingSwing.attackerId].character,
    gameState.players[pendingSwing.attackerId].lightsaberBuff,
    pendingSwing.cardId,
  ) : null;
  obiWanCombatAttacker = pendingSwing && obiWanClip
    ? { attackerId: pendingSwing.attackerId, defenderId: pendingSwing.defenderId, clip: obiWanClip } : null;
  orkkCombatAttacker = pendingSwing && gameState.players[pendingSwing.attackerId].character === 'orkk'
    ? { attackerId: pendingSwing.attackerId, defenderId: pendingSwing.defenderId, cardId: pendingSwing.cardId, shieldEquippedAtStart: Boolean(pendingSwing.shieldEquippedAtStart) } : null;
  johnCombatAttacker = pendingSwing
    && gameState.players[pendingSwing.attackerId].character === 'john-christ'
    ? {
      attackerId: pendingSwing.attackerId,
      defenderId: pendingSwing.defenderId,
      cardId: pendingSwing.cardId,
      attackerWasInSpiritForm: Boolean(pendingSwing.attackerWasInSpiritForm),
    }
    : null;
  loganCombatAttacker = pendingSwing && isLoganSpell(pendingSwing.cardId)
    ? { attackerId: pendingSwing.attackerId, defenderId: pendingSwing.defenderId,
      cardId: pendingSwing.cardId, consume: Boolean(pendingSwing.attackerUsedManaConsume),
      secondBolt: pendingSwing.cardId === 'mana-barrage' && Boolean(pendingSwing.attackerUsedManaConsume || pendingSwing.manaBarrageManaApplied),
      target: worldPosition(pendingSwing.defenderPosition ?? gameState.players[pendingSwing.defenderId].position) }
    : null;
  combatRevealWasVisible = true;
  const attackDefinition = cardDefinition({ instanceId: '', cardId: reveal.attackCardId });
  const attack = attackDefinition;
  const attackRulesHtml = cardRulesHtml(attack, false);
  const defend = reveal.defendCardId ? cardDefinition({ instanceId: '', cardId: reveal.defendCardId }) : null;
  const seconds = Math.max(0, Math.ceil((reveal.expiresAt - Date.now()) / 1000));
  const modifier = (base: number, total: number) => total === base ? `${total}` : `${base} ${total > base ? '+' : '−'} ${Math.abs(total - base)} = ${total}`;
  const viewer = mode === 'online' ? localSeat : merylinBotEnabled ? 'P1' : null;
  const viewerParticipates = !viewer || !gameState.pendingAttack || [gameState.pendingAttack.attackerId, gameState.pendingAttack.defenderId].includes(viewer);
  const acknowledged = viewer ? !viewerParticipates || reveal.acknowledged.includes(viewer) || combatAckRequestFor === reveal.expiresAt : false;
  const modifierLines = (items: typeof reveal.attackModifiers) => items?.length
    ? items.map((item) => `<li class="${item.value < 0 ? 'penalty' : 'bonus'}"><b>${item.value > 0 ? '+' : '−'}${Math.abs(item.value)}${item.kind === 'extra-damage' ? ' DAMAGE' : ''}</b> from ${escapeHtml(item.source)}${item.timing ? ` · ${escapeHtml(item.timing)}` : ''}</li>`).join('')
    : '<li class="neutral">No bonus values applied</li>';
  const defendCard = defend ? `<article class="combat-card defend"><label>DEFEND VALUE <strong>${modifier(reveal.defendBase, reveal.defendTotal)}</strong></label><div><span>DEFENCE</span><h3>${cardNameHtml(defend)}</h3><b>${reveal.defendTotal}</b><small>${cardRulesHtml(defend, false)}</small></div></article>` : `<article class="combat-card defend"><label>NO DEFENCE</label><div><span>DEFENCE</span><h3>Take the hit</h3><b>0</b><small>No Defend Card was played.</small></div></article>`;
  if (gameState.phase === 'choosing-mockingjay-defense' && gameState.pendingAttack) {
    const pending = gameState.pendingAttack;
    const canChoose = canLocalAct(pending.defenderId);
    const nominated = gameState.players[pending.defenderId].hand.find((card) => card.instanceId === pending.mockingjayDefenseCommand?.cardInstanceId);
    const cannotDiscard = !nominated || cardDefinition(nominated).cannotBeDiscarded;
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>MOCKINGJAY · BEFORE COMBAT</span><h2>${escapeHtml(gameState.players[pending.defenderId].name)} chooses</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><p>Discard the shown Defend Card and take the hit, preventing the Attacker from applying Combat Cards, or keep it and let Kazka draw 1 Card after combat.</p><div class="choice-cards"><button type="button" id="mockingjayDiscardDefense" ${!canChoose || cannotDiscard ? 'disabled' : ''}>Discard Defend Card · take the hit</button><button type="button" id="mockingjayKeepDefense" ${!canChoose ? 'disabled' : ''}>Keep Defend Card · Kazka draws after combat</button></div>${!canChoose ? '<p>Waiting for the Defender’s choice.</p>' : ''}</div>`;
    modal.querySelector<HTMLButtonElement>('#mockingjayDiscardDefense')!.onclick = () => dispatch({ type: 'mockingjay-defense-choice', playerId: pending.defenderId, choice: 'discard' });
    modal.querySelector<HTMLButtonElement>('#mockingjayKeepDefense')!.onclick = () => dispatch({ type: 'mockingjay-defense-choice', playerId: pending.defenderId, choice: 'draw' });
    return;
  }
  if (gameState.phase === 'choosing-combat-stack' && gameState.pendingAttack && (localSeat || mode === 'hotseat')) {
    const pending = gameState.pendingAttack;
    const combatants = [pending.attackerId, pending.defenderId];
    const localCombatSelections = (gameState as GameState & { combatStackSelections?: Partial<Record<PlayerId, string[]>> }).combatStackSelections ?? {};
    const submittedIds = [...new Set([...(mode === 'online' ? combatStackSubmittedPlayerIds : []), ...combatants.filter((id) => localCombatSelections[id] !== undefined)])];
    if (mode === 'online' && localSeat && !combatants.includes(localSeat)) {
      const submissionStatus = combatants
        .map((id) => `${escapeHtml(gameState.players[id].name)}: ${submittedIds.includes(id) ? 'SUBMITTED' : 'CHOOSING'}`)
        .join(' · ');
      modal.innerHTML = `<div class="combat-reveal-dialog"><span>COMBAT STACK · SPECTATOR VIEW</span><h2>Attack and Defence Revealed</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">${submissionStatus}</div><p class="combat-spectator-note">You are observing this combat. Combat Card choices remain private until both participants submit.</p></div>`;
      return;
    }
    const combatSeat = localSeat ?? (merylinBotEnabled ? 'P1' : combatants.find((id) => localCombatSelections[id] === undefined));
    if (!combatSeat) return;
    const key = `${pending.cardInstanceId}:${pending.defenderId}`;
    if (combatStackSelectionKey !== key) { combatStackSelectionKey = key; selectedCombatCardIds.clear(); combatStackSubmittedPlayerIds = []; }
    if (mode === 'hotseat') combatStackSubmittedPlayerIds = submittedIds;
    const player = gameState.players[combatSeat];
    const attacker = combatSeat === pending.attackerId;
    const applicableIds = new Set(applicableCombatCardInstanceIds(gameState, combatSeat));
    const applicable = player.hand.filter((instance) => applicableIds.has(instance.instanceId));
    const mightAvailable = !pending.heatedDebateStackOnly && combatSeat === pending.attackerId && combatAttackBoostApplicable(gameState) && player.character === 'wreckna' && player.movementRemaining > 0 && Boolean(activeWrecknaPhylactery(gameState, player.id, 'might'));
    const submitted = submittedIds.includes(combatSeat);
    const opponentId = combatSeat === pending.attackerId ? pending.defenderId : pending.attackerId;
    const heldExhaust = player.hand.filter((card) => card.cardId === 'exhaust').length;
    const heldBanner = player.hand.some((card) => card.cardId === 'banner');
    const unchangedEffects = [
      heldExhaust ? `${heldExhaust} held Exhaust: -${heldExhaust} ${attacker ? 'ATT' : 'DEF'} already included` : '',
      heldBanner ? `held Banner: no bonus unless selected as the Combat Card` : '',
    ].filter(Boolean).join(' · ') || 'No held Combat Card modifier changes the current value';
    const preCombatEffects = [
      ...((pending as OrderedPreCombatAttack).preCombatLog ?? []),
      pending.blessedBlockResolved ? 'Defender pre-combat: the Attack Card effect was cancelled by Blessed Block.' : '',
      pending.blessedSwiftnessResolved ? 'Defender pre-combat: Blessed Swiftness annulled the Attacker’s unspent MOV.' : '',
      ...(pending.attackModifiers ?? []).filter((entry) => entry.source.includes('pre-combat')).map((entry) => `Attacker pre-combat: ${entry.source} changed ATT by ${entry.value > 0 ? '+' : ''}${entry.value}.`),
    ].filter(Boolean);
    const ownResolvedValue = attacker ? reveal.attackTotal : reveal.defendTotal;
    const zeroValueExhaustNote = heldExhaust && ownResolvedValue <= 0
      ? `Exhaust cannot be attached: your played ${attacker ? 'Attack' : 'Defend'} Card resolved to 0 Value or less.`
      : '';
    if (applicable.length === 0 && localCombatSelections[combatSeat] !== undefined) {
      modal.innerHTML = `<div class="combat-reveal-dialog"><span>COMBAT STACK · LIVE</span><h2>Attack and Defence Revealed</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-stack-private combat-stack-waiting"><h3>No applicable Combat Card</h3>${zeroValueExhaustNote ? `<p class="combat-stack-rule-note">${escapeHtml(zeroValueExhaustNote)}</p>` : '<p>Your no-card choice was submitted automatically.</p>'}<div class="combat-ack-status">Waiting for ${escapeHtml(gameState.players[opponentId].name)} to finish their private choice.</div></div></div>`;
      return;
    }
    const optionResult = (instance: (typeof player.hand)[number]) => {
      if (instance.cardId === 'heated-debate') return 'ATT and DEF unchanged · cancel enemy post-combat effects';
      const definition = cardDefinition(instance);
      const ownValue = attacker ? reveal.attackTotal : reveal.defendTotal;
      if (instance.cardId === 'vicious-mockery' || instance.cardId === 'vicious-mockery-1') return `${attacker ? 'ATT' : 'DEF'} ${ownValue} → ${ownValue + definition.value}`;
      if (instance.cardId === 'exhaust') return `${attacker ? 'ATT' : 'DEF'} ${ownValue} → ${ownValue - 1} · attached Exhaust replaces its held -1 with -2`;
      if (instance.cardId === 'blessing-might') return `ATT ${reveal.attackTotal} → ${reveal.attackTotal + 2}`;
      if (instance.cardId === 'blessing-light') return `Enemy DEF ${reveal.defendTotal} → ${reveal.defendTotal - 1}`;
      if (instance.cardId === 'banner' || instance.cardId === 'overpower') return `${attacker ? 'ATT' : 'DEF'} ${ownValue} → ${ownValue + 1}`;
      return `ATT ${reveal.attackTotal} · DEF ${reveal.defendTotal} · ${definition.effectText ?? 'apply this Combat Card effect'}`;
    };
    const cardButtons = applicable.map((instance) => {
      const card = cardDefinition(instance);
      const shortEffect: Partial<Record<CardTypeId, string>> = { overpower: '+1 ATT against a diagonal enemy: adjacent, or Range 2 with Excalibur. Remove when Discarded.', 'heated-debate': 'Cancel the enemy Card’s post-combat effects. Remove when Discarded.', exhaust: 'Attach for -2 to your played Card.', 'vicious-mockery': '+2 to your played Card.', 'vicious-mockery-1': '+1 to your played Card.', banner: '+1 to your played Card.', 'mythril-helmet': 'Negate all Damage.', 'blessing-light': '-1 to enemy Defend.', 'blessing-might': '+2 to your Attack.', 'blessing-shield': 'Block 1 combat or effect Damage and 1 Status.', 'blessing-faith': 'Negate all Damage to both sides.' };
      return `<button class="combat-stack-card" data-combat-stack-card="${instance.instanceId}" data-combat-preview="${card.id}" ${submitted ? 'disabled' : ''}><strong>${cardNameHtml(card)}</strong><small>${escapeHtml(shortEffect[card.id] ?? 'Apply this Combat Card.')}</small><span>${escapeHtml(optionResult(instance))}</span></button>`;
    }).join('');
    const mightButton = mightAvailable ? `<button class="combat-stack-card" id="usePhylacteryMight" ${submitted ? 'disabled' : ''}><strong>USE PHYLACTERY OF MIGHT</strong><small>Combat Power · Spend 1 MOV instead of using a Combat Card.</small><span>ATT ${reveal.attackTotal} → ${reveal.attackTotal + 1}</span></button>` : '';
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>COMBAT STACK · PRIVATE SELECTION · LIVE</span><h2>Attack and Defence Revealed</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-modifier-breakdown"><section><h4>PRE-COMBAT STACK</h4><ul>${preCombatEffects.length ? preCombatEffects.map((line) => `<li>${cardTextHtml(line)}</li>`).join('') : '<li class="neutral">No pre-combat effects changed this combat.</li>'}</ul></section></div><div class="combat-stack-private"><h3>Use one extra card, or none</h3>${zeroValueExhaustNote ? `<p class="combat-stack-rule-note">${escapeHtml(zeroValueExhaustNote)}</p>` : ''}${mightButton}${cardButtons}<button class="combat-stack-card combat-stack-none" id="refuseCombatStack" ${submitted ? 'disabled' : ''}><strong>None</strong><small>Keep all Combat Cards. ${escapeHtml(unchangedEffects)}.</small><span>ATT ${reveal.attackTotal} · DEF ${reveal.defendTotal}</span></button></div><div class="combat-ack-status">${submitted ? 'Your selection is locked.' : 'Your choice remains hidden until both Players submit.'} · ${escapeHtml(gameState.players[opponentId].name)}: ${combatStackSubmittedPlayerIds.includes(opponentId) ? 'SUBMITTED' : 'CHOOSING'}</div></div>`;
    modal.querySelector<HTMLButtonElement>('#usePhylacteryMight:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'wreckna-might-choice', playerId: combatSeat, use: true }));
    modal.querySelectorAll<HTMLButtonElement>('[data-combat-stack-card]:not(:disabled)').forEach((button) => button.addEventListener('click', () => {
      if (mode === 'online') sendRoomMessage('command', { type: 'combat-stack-submit', cardInstanceIds: [button.dataset.combatStackCard!] });
      else dispatch({ type: 'combat-stack-choice', playerId: combatSeat, cardInstanceId: button.dataset.combatStackCard! });
    }));
    modal.querySelectorAll<HTMLElement>('[data-combat-preview]').forEach((button) => {
      button.addEventListener('pointerenter', (event) => showCardPreview(button.dataset.combatPreview!, event));
      button.addEventListener('pointermove', positionCardPreview);
      button.addEventListener('pointerleave', hideCardPreview);
    });
    modal.querySelector<HTMLButtonElement>('#refuseCombatStack:not(:disabled)')?.addEventListener('click', () => {
      if (mode === 'online') sendRoomMessage('command', { type: 'combat-stack-submit', cardInstanceIds: [] });
      else dispatch({ type: 'combat-stack-choice', playerId: combatSeat, cardInstanceId: null });
    });
    return;
  }
  if (reveal.manaBarrage) {
    const decisionPlayer = reveal.manaBarrage.playerId;
    const mayDecide = canLocalAct(decisionPlayer);
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>MANA BARRAGE · COMBAT EFFECT</span><h2>${escapeHtml(gameState.players[decisionPlayer].name)}: apply 1 Mana Point?</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">Spend exactly 1 stored Mana Point to deal 1 Damage to the target during combat, or keep the Mana.</div><div class="combat-choice-buttons"><button id="useManaBarrage" ${mayDecide ? '' : 'disabled'}>SPEND · +1 DAMAGE</button><button id="keepManaBarrage" ${mayDecide ? '' : 'disabled'}>KEEP</button></div></div>`;
    document.querySelector('#useManaBarrage:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'mana-barrage-decision', playerId: decisionPlayer, use: true }));
    document.querySelector('#keepManaBarrage:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'mana-barrage-decision', playerId: decisionPlayer, use: false }));
    return;
  }
  if (reveal.viciousMockery) {
    const decisionPlayer = actingPlayer();
    const mayDecide = reveal.viciousMockery.eligible.includes(decisionPlayer) && !reveal.viciousMockery.decided.includes(decisionPlayer) && canLocalAct(decisionPlayer);
    const side = gameState.pendingAttack?.attackerId === decisionPlayer ? 'ATT' : 'DEF';
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>SPECIAL COMBAT CARD</span><h2>${escapeHtml(gameState.players[decisionPlayer].name)}: use Vicious Mockery?</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">Remove Vicious Mockery from the game to give the played Card +2 ${side}, or keep it for another combat.</div><div class="combat-choice-buttons"><button id="useViciousMockery" ${mayDecide ? '' : 'disabled'}>USE · +2 ${side}</button><button id="keepViciousMockery" ${mayDecide ? '' : 'disabled'}>KEEP CARD</button></div></div>`;
    document.querySelector('#useViciousMockery:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'vicious-mockery-decision', playerId: decisionPlayer, use: true }));
    document.querySelector('#keepViciousMockery:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'vicious-mockery-decision', playerId: decisionPlayer, use: false }));
    return;
  }
  if (reveal.blessingLight) {
    const decisionPlayer = reveal.blessingLight.playerId;
    const mayDecide = canLocalAct(decisionPlayer);
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>BLESSING · COMBAT MODIFIER</span><h2>${escapeHtml(gameState.players[decisionPlayer].name)}: apply Blessing: Light?</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">Remove Blessing: Light to decrease the enemy's played Defend Card Value by 1, or keep it for another combat.</div><div class="combat-choice-buttons"><button id="useBlessingLight" ${mayDecide ? '' : 'disabled'}>USE · -1 ENEMY DEF</button><button id="keepBlessingLight" ${mayDecide ? '' : 'disabled'}>KEEP CARD</button></div></div>`;
    document.querySelector('#useBlessingLight:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'blessing-light-decision', playerId: decisionPlayer, use: true }));
    document.querySelector('#keepBlessingLight:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'blessing-light-decision', playerId: decisionPlayer, use: false }));
    return;
  }
  if (reveal.blessingMight) {
    const decisionPlayer = reveal.blessingMight.playerId;
    const mayDecide = canLocalAct(decisionPlayer);
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>BLESSING · COMBAT MODIFIER</span><h2>${escapeHtml(gameState.players[decisionPlayer].name)}: apply Blessing: Might?</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">Remove Blessing: Might to increase the played Attack Card by +2 ATT, or keep it for another combat. It cannot be used during Spirit Form.</div><div class="combat-choice-buttons"><button id="useBlessingMight" ${mayDecide ? '' : 'disabled'}>USE · +2 ATT</button><button id="keepBlessingMight" ${mayDecide ? '' : 'disabled'}>KEEP CARD</button></div></div>`;
    document.querySelector('#useBlessingMight:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'blessing-might-decision', playerId: decisionPlayer, use: true }));
    document.querySelector('#keepBlessingMight:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'blessing-might-decision', playerId: decisionPlayer, use: false }));
    return;
  }
  if (reveal.blessingFaith) {
    const decisionPlayer = reveal.blessingFaith.playerId;
    const mayDecide = canLocalAct(decisionPlayer);
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>BLESSING · COMBAT SANCTUARY</span><h2>${escapeHtml(gameState.players[decisionPlayer].name)}: apply Blessing: Faith?</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">Remove Blessing: Faith to negate all combat-value and Card-effect Damage dealt to both attacker and defender in this combat.</div><div class="combat-choice-buttons"><button id="useBlessingFaith" ${mayDecide ? '' : 'disabled'}>USE · NEGATE DAMAGE</button><button id="keepBlessingFaith" ${mayDecide ? '' : 'disabled'}>KEEP</button></div></div>`;
    document.querySelector('#useBlessingFaith:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'blessing-faith-decision', playerId: decisionPlayer, use: true }));
    document.querySelector('#keepBlessingFaith:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'blessing-faith-decision', playerId: decisionPlayer, use: false }));
    return;
  }
  if (reveal.mythrilHelmet && gameState.pendingAttack?.blessingShieldApplied === undefined) {
    const decisionPlayer = reveal.mythrilHelmet.playerId;
    const mayDecide = canLocalAct(decisionPlayer);
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>BLESSING · COMBAT DEFENCE</span><h2>${escapeHtml(gameState.players[decisionPlayer].name)}: apply Blessing: Shield?</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">Apply Blessing: Shield to absorb 1 Damage from combat or Attack/Defend Card effects (including Repent! self-damage), and independently block the first negative Status applied to you during the rest of this combat. Pre-combat effects have already resolved.</div><div class="combat-choice-buttons"><button id="useBlessingShield" ${mayDecide ? '' : 'disabled'}>USE · ABSORB 1</button><button id="keepBlessingShield" ${mayDecide ? '' : 'disabled'}>KEEP</button></div></div>`;
    modal.innerHTML = modal.innerHTML.replace("this Attack Card's effects", 'an enemy Attack or Defend Card');
    document.querySelector('#useBlessingShield:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'blessing-shield-decision', playerId: decisionPlayer, use: true }));
    document.querySelector('#keepBlessingShield:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'blessing-shield-decision', playerId: decisionPlayer, use: false }));
    return;
  }
  if (reveal.mythrilHelmet) {
    const decisionPlayer = reveal.mythrilHelmet.playerId;
    const mayDecide = canLocalAct(decisionPlayer);
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>REWARD · COMBAT DEFENCE</span><h2>${escapeHtml(gameState.players[decisionPlayer].name)}: apply Mythril Helmet?</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">Remove Mythril Helmet from the Deck to negate all Damage in this combat, or keep it for later.</div><div class="combat-choice-buttons"><button id="useMythrilHelmet" ${mayDecide ? '' : 'disabled'}>USE · NEGATE DAMAGE</button><button id="keepMythrilHelmet" ${mayDecide ? '' : 'disabled'}>KEEP</button></div></div>`;
    document.querySelector('#useMythrilHelmet:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'mythril-helmet-decision', playerId: decisionPlayer, use: true }));
    document.querySelector('#keepMythrilHelmet:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'mythril-helmet-decision', playerId: decisionPlayer, use: false }));
    return;
  }
  if (reveal.exhaust) {
    const decisionPlayer = actingPlayer();
    const mayDecide = reveal.exhaust.eligible.includes(decisionPlayer) && !reveal.exhaust.decided.includes(decisionPlayer) && canLocalAct(decisionPlayer);
    modal.innerHTML = `<div class="combat-reveal-dialog"><span>COMBAT MODIFIER</span><h2>${escapeHtml(gameState.players[decisionPlayer].name)}: attach Exhaust?</h2><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div><div class="combat-ack-status">Remove one Exhaust from Hand and apply -2 Value to your played card, or keep its normal -1 penalty.</div><div class="combat-choice-buttons"><button id="attachExhaust" ${mayDecide ? '' : 'disabled'}>ATTACH · -2</button><button id="keepExhaust" ${mayDecide ? '' : 'disabled'}>KEEP · -1</button></div></div>`;
    document.querySelector('#attachExhaust:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'exhaust-decision', playerId: decisionPlayer, use: true }));
    document.querySelector('#keepExhaust:not(:disabled)')?.addEventListener('click', () => dispatch({ type: 'exhaust-decision', playerId: decisionPlayer, use: false }));
    return;
  }
  const combatPlayers = gameState.pendingAttack ? [gameState.pendingAttack.attackerId, gameState.pendingAttack.defenderId] : (Object.keys(gameState.players) as PlayerId[]).slice(0, 2);
  const confirmationStatus = mode === 'online'
    ? combatPlayers.map((id) => `${escapeHtml(gameState.players[id].name)}: ${reveal.acknowledged.includes(id) ? 'READY' : 'WAITING'}`).join(' · ')
    : 'Confirm to continue immediately';
  const readyLabel = viewer && viewerParticipates ? `${escapeHtml(gameState.players[viewer].name)}: READY` : viewer ? 'SPECTATING COMBAT' : 'OK';
  const combatWinner = reveal.combatWinnerId ? gameState.players[reveal.combatWinnerId] : null;
  const combatDamage = reveal.combatDamage ?? Math.max(0, reveal.attackTotal - reveal.defendTotal);
  const forfeitReason = (reveal as typeof reveal & { forfeitReason?: string }).forfeitReason;
  const forfeitDefenseReturned = (reveal as typeof reveal & { defendCardReturnedToHand?: boolean }).defendCardReturnedToHand;
  const blinkMissed = Boolean((reveal as typeof reveal & { blinkTeleport?: BlinkCombatPresentation }).blinkTeleport?.missed);
  const resultSummary = forfeitReason
    ? `<div class="combat-result-summary"><strong>${escapeHtml(forfeitReason)}</strong><span>${forfeitDefenseReturned ? 'The Attack Card is discarded. Carian Stance returns Yamato to Hand.' : 'Both Cards are discarded.'}${reveal.defendCardId === 'yamato' ? ' Yamato grants Summon.' : ''}</span></div>`
    : blinkMissed
      ? '<div class="combat-result-summary"><strong>ATTACK MISSED</strong><span>Damage and negative effects on Logan were prevented. Other after-combat effects still resolve.</span></div>'
    : combatWinner
      ? `<div class="combat-result-summary"><strong>${escapeHtml(combatWinner.name)} WON THE COMBAT</strong><span>${combatDamage} COMBAT DAMAGE WILL BE DEALT</span></div>`
      : '';
  const soulStrikeSummary = reveal.soulStrikeResult
    ? reveal.soulStrikeResult.cardId
      ? viewer && !combatPlayers.includes(viewer)
        ? `<div class="combat-result-summary"><strong>SOUL STRIKE REVEALED A PRIVATE CARD</strong><span>VISIBLE ONLY TO THE COMBATANTS</span></div>`
        : (() => {
        const revealedCard = cardDefinition({ instanceId: '', cardId: reveal.soulStrikeResult!.cardId! });
        const outcome = reveal.soulStrikeResult!.outcome === 'discarded-perk'
          ? 'PERK REVEALED · DISCARDED'
          : reveal.soulStrikeResult!.outcome === 'forced-attack'
            ? 'ATTACK REVEALED · MUST ATTACK WITH THIS FIRST'
            : 'BLOCK REVEALED · MUST BLOCK WITH THIS FIRST';
        return `<div class="combat-result-summary"><strong>SOUL STRIKE REVEALED: ${escapeHtml(revealedCard.name.toUpperCase())}</strong><span>${outcome}</span></div>`;
        })()
      : reveal.soulStrikeResult.outcome === 'prevented'
        ? `<div class="combat-result-summary"><strong>SOUL STRIKE</strong><span>DEVOUR PREVENTED THE ADDITIONAL EFFECT</span></div>`
        : reveal.soulStrikeResult.outcome === 'damage'
        ? `<div class="combat-result-summary"><strong>SOUL STRIKE: EMPTY HAND</strong><span>${reveal.soulStrikeResult.damage ?? 0} ADDITIONAL DAMAGE DEALT</span></div>`
        : `<div class="combat-result-summary"><strong>SOUL STRIKE</strong><span>NO PERK, ATTACK, OR BLOCK CARD TO REVEAL</span></div>`
    : '';
  const breakdown = `<div class="combat-modifier-breakdown"><section><h4>ATTACK VALUE SOURCES</h4><ul>${modifierLines(reveal.attackModifiers)}</ul></section><section><h4>DEFEND VALUE SOURCES</h4><ul>${modifierLines(reveal.defendModifiers)}</ul></section></div>`;
  const appliedCombatCards = reveal.combatStackApplied
    ? `<div class="combat-modifier-breakdown combat-stack-reveal">${combatPlayers.map((id) => `<section><h4>${escapeHtml(gameState.players[id].name)} · COMBAT CARDS</h4><ul>${(reveal.combatStackApplied?.[id] ?? []).length ? reveal.combatStackApplied![id]!.map((cardId) => `<li class="bonus"><b>APPLIED</b> ${cardNameHtml(cardDefinition({ instanceId: '', cardId }))}</li>`).join('') : '<li class="neutral">No Combat Cards applied</li>'}</ul></section>`).join('')}</div>`
    : '';
  modal.innerHTML = `<div class="combat-reveal-dialog"><span>COMBAT RESOLUTION</span><h2>Attack vs Defence</h2>${resultSummary}${soulStrikeSummary}<div class="combat-countdown"><b>${seconds}</b> seconds</div><div class="combat-reveal-cards"><article class="combat-card attack"><label>ATTACK VALUE <strong>${modifier(reveal.attackBase, reveal.attackTotal)}</strong></label><div><span>ATTACK</span><h3>${cardNameHtml(attack)}</h3><b>${reveal.attackTotal}</b><small>${attackRulesHtml}</small></div></article>${defendCard}</div>${appliedCombatCards}${breakdown}<div class="combat-ack-status">${confirmationStatus}</div><button id="combatRevealOk" ${acknowledged ? 'disabled' : ''}>${acknowledged ? 'WAITING FOR OPPONENT' : readyLabel}</button></div>`;
  document.querySelector('#combatRevealOk:not(:disabled)')?.addEventListener('click', acknowledgeCombatReveal);
  activeCombatSummary = true;
  modal.classList.toggle('hidden', combatSummaryHidden);
  // Retain the viewer's rendered summary, without live combat controls or timers.
  const summary = modal.firstElementChild!.cloneNode(true) as HTMLElement;
  summary.querySelectorAll('.combat-countdown, .combat-ack-status, #combatRevealOk').forEach((element) => element.remove());
  const closeButton = document.createElement('button');
  closeButton.id = 'closeCombatSummary';
  closeButton.textContent = 'CLOSE · TAB';
  summary.append(closeButton);
  lastCombatSummaryHtml = summary.outerHTML;
}

function acknowledgeCombatReveal() {
  if (!gameState.combatReveal) return;
  if (mode === 'online') {
    submitOnlineCombatAcknowledgement(gameState.combatReveal.expiresAt);
    return;
  }
  const combatPlayers = gameState.pendingAttack ? [gameState.pendingAttack.attackerId, gameState.pendingAttack.defenderId] : (Object.keys(gameState.players) as PlayerId[]).slice(0, 2);
  const combatExpiresAt = gameState.combatReveal.expiresAt;
  const first = applyRecordedCommand(gameState, { type: 'ack-combat', playerId: combatPlayers[0], combatExpiresAt });
  if (!first.ok) return notify(first.error);
  debugRecorder.state(first.state);
  const second = applyRecordedCommand(first.state, { type: 'ack-combat', playerId: combatPlayers[1], combatExpiresAt });
  if (!second.ok) {
    debugRecorder.event('command.transaction-discarded', { reason: second.error });
    debugRecorder.state(gameState);
    return notify(second.error);
  }
  debugRecorder.state(second.state);
  syncOraclePresentation(gameState, second.state);
  gameState = second.state;
  renderAll();
}

function renderSpellEchoBars() {
  hideCardPreview();
  const viewerId = actingPlayer();
  const playerIds = (Object.keys(gameState.players) as PlayerId[]).filter((id) => Boolean(gameState.players[id]));
  const opponentIds = playerIds.filter((id) => id !== viewerId);
  const selected = selection.getSnapshot().context.selection;
  const fixedHotseatDuel = mode === 'hotseat' && playerIds.length === 2;
  const echoOwners = fixedHotseatDuel ? playerIds : [viewerId, ...opponentIds];
  byId('spellEchoBars').classList.toggle('three-player', playerIds.length === 3);
  byId('spellEchoBars').innerHTML = echoOwners.map((ownerId) => {
    const owner = gameState.players[ownerId];
    const slots = owner.spellEcho.map((instance, index) => {
      const position = index + 1;
      const perk = instance ? cardDefinition(instance) : null;
      const selectedPerk = selected.kind === 'perk' ? owner.hand.find((card) => card.instanceId === selected.cardInstanceId) : undefined;
      const canPlace = ownerId === viewerId && ownerId === gameState.activePlayerId && selectedPerk !== undefined && Boolean(cardDefinition(selectedPerk).levelEffects?.length) && canTargetSpellEchoSlotForInsertion(gameState, ownerId, position) && owner.actionsRemaining > 0 && (!owner.perkUsed || (owner.spellsingerExtraPerkUses ?? 0) > 0) && gameState.phase === 'active' && canLocalAct(ownerId) && !hasPendingPerkChoice(gameState);
      const canUse = ownerId === viewerId && ownerId === gameState.activePlayerId && !hasPendingPerkChoice(gameState) && selected.kind !== 'perk' && Boolean(instance) && owner.actionsRemaining > 0 && (!owner.perkUsed || (owner.spellsingerExtraPerkUses ?? 0) > 0) && gameState.phase === 'active' && canLocalAct(ownerId);
      const cardTooltip = perk ? [perk.levelEffects?.slice(0, position).map((effect, index) => `Level ${index + 1}: ${effect}`).join('\n'), perk.effectText].filter(Boolean).join('\n') : `Empty Spell Echo position ${position}`;
      const tooltip = canPlace ? `Place the selected Perk at Level 1.${perk ? ` Discard ${perk.name} from Level ${position}.` : ''}${position > 1 ? ' Lower Perks move up one level; higher Perks stay.' : ''}\n${cardTooltip}` : cardTooltip;
      return `<button class="echo-slot ${instance ? 'filled' : ''} ${canPlace ? 'can-place' : ''}" ${perk ? `aria-label="${escapeHtml(`${perk.name}. ${tooltip ?? ''}`)}"` : `title="${escapeHtml(tooltip ?? '')}"`} data-echo-owner="${ownerId}" data-echo-position="${position}" ${perk ? `data-echo-preview="${perk.id}"` : ''} ${(canPlace || canUse) ? '' : 'disabled'}><b>${position}</b>${perk ? `<span>${cardNameHtml(perk)}</span><small>LV ${position}</small>` : '<span>EMPTY</span>'}</button>`;
    }).join('');
    const leftEcho = fixedHotseatDuel ? ownerId === 'P1' : ownerId === viewerId;
    // Opponent lanes are relative to the viewer, not the owner's player ID.
    const seatClass = leftEcho ? 'own-echo' : `opponent-echo opponent-lane-${opponentIds.indexOf(ownerId) + 1}`;
    const colorClass = ownerId === 'P1' ? 'blue' : ownerId === 'P2' ? 'red' : 'violet';
    return `<section class="spell-echo ${colorClass} ${seatClass}"><label>${owner.name.toUpperCase()}<br>${cardTextHtml('SPELL ECHO')}</label><div>${slots}</div></section>`;
  }).join('');
  document.querySelectorAll<HTMLButtonElement>('[data-echo-owner]:not(:disabled)').forEach((button) => button.addEventListener('click', () => {
    const ownerId = button.dataset.echoOwner as PlayerId;
    const position = Number(button.dataset.echoPosition);
    const current = selection.getSnapshot().context.selection;
    if (current.kind === 'perk' && ownerId === actingPlayer() && canTargetSpellEchoSlotForInsertion(gameState, ownerId, position)) {
      const occupied = Boolean(gameState.players[ownerId].spellEcho[position - 1]);
      const replaceExisting = !occupied || allowsAnySpellEchoReplacement(gameState) || window.confirm('Spell Echo position 1 is occupied. Discard the old Perk and replace it?');
      if (replaceExisting) dispatch({ type: 'play-perk', playerId: ownerId, cardInstanceId: current.cardInstanceId, destination: 'echo', echoPosition: position, replaceExisting });
    } else dispatch({ type: 'use-echo-perk', playerId: ownerId, position });
  }));
  document.querySelectorAll<HTMLElement>('[data-echo-preview]').forEach((slot) => {
    slot.addEventListener('pointerenter', (event) => showCardPreview(slot.dataset.echoPreview!, event));
    slot.addEventListener('pointermove', positionCardPreview);
    slot.addEventListener('pointerleave', hideCardPreview);
  });
}

function renderMindTricksReveal() {
  const mind = gameState.mindTricks;
  const viewerId = mode === 'online' ? localSeat : actingPlayer();
  const visible = gameState.phase === 'choosing-mind-tricks-enemy-discard' && mind && viewerId === mind.enemyId;
  if (!visible) {
    mindTricksRevealPanel.classList.add('hidden');
    mindTricksRevealPanel.replaceChildren();
    delete mindTricksRevealPanel.dataset.revealKey;
    return;
  }
  const caster = gameState.players[mind.casterId];
  const cards = mind.revealedInstanceIds.flatMap((id) => {
    const instance = caster.hand.find((card) => card.instanceId === id);
    return instance && isCardRevealedToOpponents(caster, instance, mind.enemyId) ? [instance] : [];
  });
  mindTricksRevealPanel.classList.toggle('hidden', cards.length === 0);
  const key = JSON.stringify([mind.casterId, mind.enemyId, cards, hintsLanguage]);
  if (mindTricksRevealPanel.dataset.revealKey !== key) {
    mindTricksRevealPanel.dataset.revealKey = key;
    mindTricksRevealPanel.innerHTML = `<div class="mind-tricks-reveal-cards">${cards.map((instance) => {
      const card = cardDefinition(instance);
      return `<article class="card ${cardVisualClass(card)}"><span>REVEALED · KEPT IN HAND</span><strong>${cardNameHtml(card, true)}</strong><div><b>${cardBaseValue(instance)}</b> ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></article>`;
    }).join('')}</div>`;
    if (cards.length && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const targets = mindTricksRevealPanel.querySelectorAll<HTMLElement>('.card');
      targets.forEach((target, index) => {
        const source = byId('opponentHandPanels').querySelector<HTMLElement>(`[data-preview-instance="${CSS.escape(cards[index].instanceId)}"]`);
        const from = source?.getBoundingClientRect();
        const to = target.getBoundingClientRect();
        const x = from ? from.left + from.width / 2 - (to.left + to.width / 2) : window.innerWidth / 3;
        const y = from ? from.top + from.height / 2 - (to.top + to.height / 2) : -window.innerHeight / 3;
        target.animate([
          { transform: `translate(${x}px, ${y}px) scale(.18) rotate(12deg)`, opacity: .25 },
          { transform: 'translate(0, 0) scale(1) rotate(0)', opacity: 1 },
        ], { duration: 520, delay: index * 90, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
      });
    }
  }
}

function renderOpponentHand() {
  hideCardPreview();
  const viewerId = actingPlayer();
  const playerIds = (Object.keys(gameState.players) as PlayerId[]).filter((id) => Boolean(gameState.players[id]));
  const opponentIds = playerIds.filter((id) => id !== viewerId);
  const container = byId('opponentHandPanels');
  container.classList.toggle('three-player', playerIds.length === 3);
  container.innerHTML = opponentIds.map((opponentId, index) => {
    const opponent = gameState.players[opponentId];
    const ownerColor = playerUiColor(opponentId);
    const visibleHand = opponent.hand.filter((card) => !unreleasedBlessingForCard(card.instanceId));
    const cards = visibleHand.map((instance) => {
      const card = cardDefinition(instance);
      if (!isCardRevealedToOpponents(opponent, instance, viewerId) && card.kind !== 'status') return `<div class="opponent-card card-back" title="Unrevealed opponent card"></div>`;
      const forcedUse = instance.soulStrikeForcedUse;
      const forcedLabel = forcedUse === 'attack' ? 'MUST ATTACK' : forcedUse === 'defend' ? 'MUST BLOCK' : '';
      const title = forcedLabel ? `Soul Strike: ${forcedLabel.toLowerCase()} with ${card.name} next` : `Revealed: ${card.name} — value ${card.value}`;
      return `<div class="opponent-card revealed ${cardVisualClass(card)} ${forcedUse ? 'soul-strike-marked' : ''}"${oraclePulseAttributes(instance.instanceId)} data-preview-card="${card.id}" data-preview-instance="${escapeHtml(instance.instanceId)}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}"><span>${card.kind}</span><strong>${cardNameHtml(card)}</strong><b>${card.value}</b>${forcedLabel ? `<em>${forcedLabel}</em>` : ''}</div>`;
    }).join('');
    return `<section class="opponent-hand-panel seat-${opponentId.toLowerCase()} opponent-row-${index + 1}" style="--owner-color:${ownerColor}"><span><strong class="opponent-owner-name">${escapeHtml(opponent.name.toUpperCase())}</strong><span> · ${visibleHand.length} CARD${visibleHand.length === 1 ? '' : 'S'}</span></span><div class="opponent-hand">${cards}</div></section>`;
  }).join('');
  document.querySelectorAll<HTMLElement>('[data-preview-card]').forEach((element) => {
    element.addEventListener('mouseenter', () => showCardPreview(element.dataset.previewCard!));
    element.addEventListener('mouseleave', hideCardPreview);
  });
}

function showCardPreview(cardId: string, pointer?: PointerEvent) {
  clearTimeout(cardPreviewCloseTimer);
  const card = CARDS.find((candidate) => candidate.id === cardId);
  if (!card) return;
  const preview = byId('cardHoverPreview');
  preview.innerHTML = `<article class="card ${cardVisualClass(card)}"><span>${card.kind === 'attack' ? 'ACTION · DISCARD ON USE' : card.kind === 'perk' ? 'ACTION: PERK · ONCE PER TURN' : 'REACTION · DISCARD ON USE'}</span><strong>${cardNameHtml(card, true)}</strong><div><b>${card.value}</b> ${card.kind.toUpperCase()} VALUE</div><small>${cardRulesHtml(card)}</small></article>`;
  preview.classList.remove('hidden');
  preview.classList.toggle('cursor-preview', Boolean(pointer));
  if (pointer) positionCardPreview(pointer);
}

function positionCardPreview(pointer: PointerEvent) {
  const preview = byId('cardHoverPreview');
  if (!preview.classList.contains('cursor-preview')) return;
  const halfWidth = Math.min(120, (window.innerWidth - 32) / 2);
  preview.style.left = `${Math.max(halfWidth + 16, Math.min(window.innerWidth - halfWidth - 16, pointer.clientX))}px`;
  preview.style.top = `${Math.max(preview.offsetHeight + 16, pointer.clientY - 14)}px`;
}

function cardRulesText(card: ReturnType<typeof cardDefinition>): string {
  const translation = hintsLanguage === 'ru' ? CARD_RULES_RU[card.id] : undefined;
  const levelEffects = translation?.levelEffects ?? card.levelEffects;
  const levels = levelEffects?.map((effect, index) => `${hintsLanguage === 'ru' ? 'Уровень' : 'Level'} ${index + 1}: ${effect}`).join('\n');
  const fallback = card.kind === 'attack'
    ? hintsLanguage === 'ru' ? `Нанесите боевой урон со значением Атаки ${card.value}.` : `Deal combat damage with ${card.value} Attack Value.`
    : hintsLanguage === 'ru' ? `Защищайтесь со значением Защиты ${card.value}.` : `Defend with ${card.value} Defence Value.`;
  return [levels, translation?.effectText ?? card.effectText, translation?.consumeText ?? card.consumeText, card.specialEffectText].filter(Boolean).join('\n') || fallback;
}

function cardVisualClass(card: ReturnType<typeof cardDefinition>): string {
  return `${card.kind}${card.kind === 'status' && card.name.startsWith('Blessing:') ? ' blessing-status' : ''}${card.id === 'panic' ? ' panic-card' : ''}`;
}

function cardRulesHtml(card: ReturnType<typeof cardDefinition>, includeFallback = true): string {
  const translation = hintsLanguage === 'ru' ? CARD_RULES_RU[card.id] : undefined;
  const levelEffects = translation?.levelEffects ?? card.levelEffects;
  const effectText = translation?.effectText ?? card.effectText;
  const consumeText = translation?.consumeText ?? card.consumeText;
  const levels = levelEffects?.map((effect, index) => `${hintsLanguage === 'ru' ? 'Уровень' : 'Level'} ${index + 1}: ${effect}`).join('\n') ?? '';
  const effect = effectText
    ? (/^\s*\*?consume\s*:/i.test(effectText) ? `<em class="consume-effect">${cardTextHtml(effectText.replace(/^\s*\*/, ''))}</em>` : cardTextHtml(effectText))
    : '';
  const consume = consumeText ? `<em class="consume-effect">${cardTextHtml(consumeText)}</em>` : '';
  const special = card.specialEffectText ? `<em class="consume-effect narrative-spend-effect">${cardTextHtml(card.specialEffectText)}</em>` : '';
  const rules = [cardTextHtml(levels), effect, consume, special].filter(Boolean).join('\n')
    || (includeFallback ? escapeHtml(cardRulesText(card)) : '');
  return card.extraInfo ? `${cardInfoIconHtml(card)}<span class="card-rules-copy">${rules}</span>` : rules;
}

const originalInterfaceText = new WeakMap<Text, string>();
const originalInterfaceAttributes = new WeakMap<Element, Map<string, string>>();
const cardRulePhraseTranslations = new Map<string, string>();
for (const card of CARDS) {
  const translated = CARD_RULES_RU[card.id];
  if (card.effectText && translated?.effectText) cardRulePhraseTranslations.set(card.effectText, translated.effectText);
  if (card.consumeText && translated?.consumeText) cardRulePhraseTranslations.set(card.consumeText, translated.consumeText);
  card.levelEffects?.forEach((effect, index) => {
    const translatedEffect = translated?.levelEffects?.[index];
    if (translatedEffect) {
      cardRulePhraseTranslations.set(effect, translatedEffect);
      cardRulePhraseTranslations.set(`Level ${index + 1}: ${effect}`, `Уровень ${index + 1}: ${translatedEffect}`);
    }
  });
}

function translateInterfaceValue(value: string): string {
  const leading = value.match(/^\s*/)?.[0] ?? '';
  const trailing = value.match(/\s*$/)?.[0] ?? '';
  const core = value.trim();
  if (!core) return value;
  const exact = UI_RU_EXACT[core] ?? cardRulePhraseTranslations.get(core);
  if (exact) return `${leading}${exact}${trailing}`;
  let translated = core
    .replace(/^ROUND (\d+)$/i, 'РАУНД $1')
    .replace(/^(.+)'s turn$/i, 'Ход: $1')
    .replace(/^(.+) won the Quest: (.+)$/, '$1 побеждает в квесте: $2')
    .replace(/^(.+): Draw — (.+)$/, '$1: ничья — $2')
    .replace(/^(.+) wins$/i, '$1 побеждает')
    .replace(/^Level (\d+): /gim, 'Уровень $1: ')
    .replace(/\bAttack Value\b/gi, 'значение Атаки')
    .replace(/\bDefend Value\b/gi, 'значение Защиты')
    .replace(/\bDamage\b/g, 'Урон')
    .replace(/\bRange\b/g, 'Радиус')
    .replace(/\bSquare(s)?\b/g, 'клетк$1')
    .replace(/\bCard(s)?\b/g, 'карт$1')
    .replace(/\bAction(s)?\b/g, 'Действи$1')
    .replace(/\bPlayer(s)?\b/g, 'Игрок$1')
    .replace(/\bTurn\b/g, 'Ход')
    .replace(/\bRound(s)?\b/g, 'Раунд$1')
    .replace(/\bHand\b/g, 'Рука')
    .replace(/\bDeck\b/g, 'Колода')
    .replace(/\bDiscard\b/g, 'Сброс')
    .replace(/\bShow\b/g, 'Показать')
    .replace(/\bHide\b/g, 'Скрыть')
    .replace(/\bCancel\b/g, 'Отменить')
    .replace(/\bSelect\b/g, 'Выберите')
    .replace(/\bWaiting for\b/g, 'Ожидание:')
    .replace(/\bempty\b/gi, 'пустая')
    .replace(/\benemy\b/gi, 'враг')
    .replace(/\bObject\b/g, 'Объект');
  return `${leading}${translated}${trailing}`;
}

function applyInterfaceLanguage(root: ParentNode = app) {
  const russian = hintsLanguage === 'ru';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode() as Text | null;
  while (node) {
    if (russian) {
      if (!originalInterfaceText.has(node)) originalInterfaceText.set(node, node.data);
      const translated = translateInterfaceValue(originalInterfaceText.get(node)!);
      if (node.data !== translated) node.data = translated;
    } else {
      const original = originalInterfaceText.get(node);
      if (original !== undefined && node.data !== original) node.data = original;
    }
    node = walker.nextNode() as Text | null;
  }
  root.querySelectorAll<HTMLElement>('[placeholder], [title], [aria-label]').forEach((element) => {
    let originals = originalInterfaceAttributes.get(element);
    if (!originals) { originals = new Map(); originalInterfaceAttributes.set(element, originals); }
    for (const attribute of ['placeholder', 'title', 'aria-label']) {
      const current = element.getAttribute(attribute);
      if (current === null) continue;
      if (!originals.has(attribute)) originals.set(attribute, current);
      const original = originals.get(attribute)!;
      element.setAttribute(attribute, russian ? translateInterfaceValue(original) : original);
    }
  });
}

function hideCardPreview(event?: Event) {
  clearTimeout(cardPreviewCloseTimer);
  if (event) {
    cardPreviewCloseTimer = setTimeout(() => hideCardPreview(), 240);
    return;
  }
  const preview = document.getElementById('cardHoverPreview');
  preview?.classList.add('hidden');
  preview?.classList.remove('cursor-preview');
  if (preview) { preview.style.left = ''; preview.style.top = ''; }
}

function canLocalAct(playerId: PlayerId) {
  const blessingPending = (blessingPresentationQueues.get(playerId) ?? []).some((presentation) => !presentation.released);
  return !blessingPending && (mode === 'hotseat' ? !merylinBotEnabled || playerId === 'P1' : localSeat === playerId);
}

function notify(message: string) {
  toast.innerHTML = cardTextHtml(message);
  toast.classList.add('visible');
  window.setTimeout(() => toast.classList.remove('visible'), 2600);
}

function renderPrivateNotice() {
  const notice = (gameState as GameState & { privateNotice?: { id: string; playerId: PlayerId; message: string; createdAt: number } | null }).privateNotice;
  const viewerId = mode === 'online' ? localSeat : notice?.playerId;
  if (!notice || notice.id === lastPrivateNoticeId || viewerId !== notice.playerId || Date.now() - notice.createdAt > 10_000) return;
  lastPrivateNoticeId = notice.id;
  window.clearTimeout(centerNoticeTimer);
  centerNotice.innerHTML = cardTextHtml(notice.message);
  centerNotice.classList.add('visible');
  centerNoticeTimer = window.setTimeout(() => centerNotice.classList.remove('visible'), 4000);
}

function closeObjectAttackConfirmation() {
  pendingObjectAttackConfirmation = null;
  byId('objectAttackConfirm').classList.add('hidden');
}

function showObjectAttackConfirmation(event: MouseEvent, title: string, message: string, confirm: () => void) {
  const dialog = byId('objectAttackConfirm');
  byId('objectAttackConfirmTitle').textContent = title;
  byId('objectAttackConfirmMessage').textContent = message;
  pendingObjectAttackConfirmation = { confirm };
  dialog.classList.remove('hidden');

  const arenaRect = dialog.parentElement!.getBoundingClientRect();
  const dialogRect = dialog.getBoundingClientRect();
  const pointerX = event.clientX - arenaRect.left;
  const pointerY = event.clientY - arenaRect.top;
  const gap = 14;
  const edge = 10;
  const left = pointerX + gap + dialogRect.width <= arenaRect.width - edge
    ? pointerX + gap
    : pointerX - dialogRect.width - gap;
  dialog.style.left = `${Math.max(edge, Math.min(arenaRect.width - dialogRect.width - edge, left))}px`;
  dialog.style.top = `${Math.max(edge, Math.min(arenaRect.height - dialogRect.height - edge, pointerY - dialogRect.height / 2))}px`;
  (byId('objectAttackConfirmYes') as HTMLButtonElement).focus({ preventScroll: true });
}

function quickAttackCommand(targetId: PlayerId, cardInstanceId: string): GameCommand | null {
  const attacker = gameState.players[gameState.activePlayerId];
  if (!attacker) return null;
  if (attacker.character === 'spectre') {
    const origin = spectreAttackOriginForTarget(attacker, gameState.players[targetId].position, attacker.hand.find((card) => card.instanceId === cardInstanceId)?.cardId);
    return origin ? { type: 'spectre-attack', playerId: attacker.id, cardInstanceId, origin, targetId, targetKind: 'player' } : null;
  }
  return { type: 'attack', playerId: attacker.id, cardInstanceId, targetId, targetKind: 'player' };
}

function availableQuickAttackCards(targetId: PlayerId) {
  if (!compactHandMode) return [];
  if (quickAttackEligibilityCache?.state === gameState && quickAttackEligibilityCache.targetId === targetId) return quickAttackEligibilityCache.cards;
  const attacker = gameState.players[gameState.activePlayerId];
  const target = gameState.players[targetId];
  const targetIsEntombed = Boolean(target?.wrecknaInsideTombId && gameState.objects.some((object) => object.id === target.wrecknaInsideTombId && object.kind === 'tomb'));
  const cards = !attacker || !target || target.id === attacker.id || target.hp <= 0 || targetIsEntombed
    || gameState.phase !== 'active' || !canLocalAct(attacker.id)
    ? []
    : attacker.hand.filter((instance) => {
        if (cardDefinition(instance).kind !== 'attack') return false;
        const command = quickAttackCommand(targetId, instance.instanceId);
        return Boolean(command && applyCommand(gameState, command).ok);
      });
  quickAttackEligibilityCache = { state: gameState, targetId, cards };
  return cards;
}

function closeQuickAttackPopup() {
  pendingQuickAttackTargetId = null;
  const popup = byId('quickAttackPopup');
  popup.classList.add('hidden');
  popup.style.left = '';
  popup.style.top = '';
  popup.style.width = '';
  byId('quickAttackCards').replaceChildren();
}

function showQuickAttackPopup(event: MouseEvent, targetId: PlayerId) {
  const cards = availableQuickAttackCards(targetId);
  if (cards.length === 0) return;
  closeObjectAttackConfirmation();
  pendingQuickAttackTargetId = targetId;
  const popup = byId('quickAttackPopup');
  byId('quickAttackTitle').textContent = gameState.players[targetId].name;
  byId('quickAttackCards').innerHTML = cards.map((instance) => {
    const card = cardDefinition(instance);
    return `<button class="card attack" type="button" data-quick-attack-card="${escapeHtml(instance.instanceId)}"><span>ATTACK · CLICK TO PLAY</span><strong>${cardNameHtml(card, true)}</strong><div><b>${cardBaseValue(instance)}</b> ATTACK VALUE</div><small>${cardRulesHtml(card)}</small></button>`;
  }).join('');
  popup.style.width = `${Math.min(660, 360 + Math.max(0, cards.length - 1) * 210)}px`;
  byId('quickAttackCards').querySelectorAll<HTMLButtonElement>('[data-quick-attack-card]').forEach((button) => button.addEventListener('click', () => {
    const currentTargetId = pendingQuickAttackTargetId;
    const cardInstanceId = button.dataset.quickAttackCard;
    if (!currentTargetId || !cardInstanceId || !availableQuickAttackCards(currentTargetId).some((card) => card.instanceId === cardInstanceId)) {
      closeQuickAttackPopup();
      return;
    }
    const command = quickAttackCommand(currentTargetId, cardInstanceId);
    closeQuickAttackPopup();
    if (command) dispatch(command);
  }));
  popup.classList.remove('hidden');

  const arenaRect = popup.parentElement!.getBoundingClientRect();
  const popupRect = popup.getBoundingClientRect();
  const pointerX = event.clientX - arenaRect.left;
  const pointerY = event.clientY - arenaRect.top;
  const gap = 14;
  const edge = 10;
  const left = pointerX + gap + popupRect.width <= arenaRect.width - edge ? pointerX + gap : pointerX - popupRect.width - gap;
  const top = pointerY + gap + popupRect.height <= arenaRect.height - edge ? pointerY + gap : pointerY - popupRect.height - gap;
  popup.style.left = `${Math.max(edge, Math.min(arenaRect.width - popupRect.width - edge, left))}px`;
  popup.style.top = `${Math.max(edge, Math.min(arenaRect.height - popupRect.height - edge, top))}px`;
  byId('quickAttackCards').querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
}

function byId(id: string) { return document.getElementById(id)!; }
function escapeHtml(value: string) { const node = document.createElement('span'); node.textContent = value; return node.innerHTML; }

// Three.js board -------------------------------------------------------------
const scene = new THREE.Scene();
const darkArenaBackground = new THREE.Color(0x07100e);
scene.background = darkArenaBackground;
scene.fog = new THREE.Fog(0x07100e, 72, 120);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 2000);
camera.position.set(14.5, 18.5, 15.5);
camera.lookAt(0, 0, 0);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
const hologramShaderTime = { value: 0 };
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
boardEl.appendChild(renderer.domElement);
const overheadStatusLayer = document.createElement('div');
const overlayMeasurements = new OverlayMeasurements();
const frameWorkProfiler = new FrameWorkProfiler();
let lastShaderGrowthEventAt = -Infinity;
overheadStatusLayer.className = 'overhead-status-layer';
boardEl.appendChild(overheadStatusLayer);
const controls = new OrbitControls(camera, renderer.domElement);
// Board input is smoothed once per rendered frame, including wheel/pinch zoom.
controls.enableDamping = false;
controls.enableZoom = false;
controls.enablePan = false;
controls.minDistance = 7;
controls.maxDistance = 58;
controls.minPolarAngle = 0.38;
controls.maxPolarAngle = Math.PI / 2.15;
controls.mouseButtons.LEFT = null;
controls.mouseButtons.MIDDLE = null;
controls.mouseButtons.RIGHT = null;
controls.target.set(0, 0, 0);
controls.update();
const cameraMotion = new SmoothCamera(camera, controls.target);
const hemisphereLight = new THREE.HemisphereLight(0xbde8dc, 0x07100e, 1.6);
scene.add(hemisphereLight);
const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
keyLight.position.set(4, 18, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.left = -24;
keyLight.shadow.camera.right = 24;
keyLight.shadow.camera.top = 24;
keyLight.shadow.camera.bottom = -24;
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 60;
keyLight.shadow.bias = -0.00025;
keyLight.shadow.normalBias = 0.035;
scene.add(keyLight);
const dawnFillLight = new THREE.DirectionalLight(0xffb56b, 0);
dawnFillLight.position.set(-8, 3, -6);
scene.add(dawnFillLight);
scene.add(dawnFillLight.target);
const stormFillDirection = new THREE.Vector3();
const arenaPolishLighting = new ArenaPolishLighting();
const floor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> = new THREE.Mesh(new THREE.CylinderGeometry(12.4, 12.65, 0.42, 64), new THREE.MeshStandardMaterial({ color: 0x0d1b18, roughness: 0.7, metalness: 0.35 }));
floor.userData.geometryKind = 'circle';
floor.position.y = -0.33; floor.receiveShadow = true; scene.add(floor);

// Shared by the sky and stars so clouds and the moon also obscure starlight.
const arenaSkyDetails = `
  uniform float time;
  uniform bool hauntedSky;
  vec3 moonDirection() { return normalize(vec3(-.85, .08, -.5)); }
  float nebulaDensity(vec3 d) {
    float drift = time * .008;
    float band = exp(-pow((d.y + .24 * d.x - .1) * 2.3, 2.0));
    float folds = sin(d.x * 9.0 + d.z * 5.0 + drift)
      + .5 * sin(d.z * 17.0 - d.y * 8.0 - drift * .6);
    return band * smoothstep(-.3, 1.35, folds);
  }
  float moonDisc(vec3 d) {
    return 1.0 - smoothstep(.065, .068, length(d - moonDirection()));
  }
`;
const dawnSkyUniforms = {
  time: hologramShaderTime,
  hauntedSky: { value: false },
  correctOutputColor: { value: true },
  zenithColor: { value: new THREE.Color(0x0e0505) },
  horizonColor: { value: new THREE.Color(0x3d1309) },
  lowerSkyColor: { value: new THREE.Color(0x090304) },
  glowColor: { value: new THREE.Color(0x2e1105) },
  cloudColor: { value: new THREE.Color(0x471b0e) },
  wispColor: { value: new THREE.Color(0x33130c) },
  hazeColor: { value: new THREE.Color(0x4f170b) },
};
const dawnSkyDome = new THREE.Mesh(
  new THREE.SphereGeometry(1500, 64, 32),
  new THREE.ShaderMaterial({
    uniforms: dawnSkyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = normalize((modelMatrix * vec4(position, 0.0)).xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDirection;
      uniform bool correctOutputColor;
      uniform vec3 zenithColor;
      uniform vec3 horizonColor;
      uniform vec3 lowerSkyColor;
      uniform vec3 glowColor;
      uniform vec3 cloudColor;
      uniform vec3 wispColor;
      uniform vec3 hazeColor;
      ${arenaSkyDetails}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float value = 0.0;
        value += noise(p) * .50; p = p * 2.02 + 3.1;
        value += noise(p) * .25; p = p * 2.03 + 1.7;
        value += noise(p) * .125; p = p * 2.01 + 5.4;
        value += noise(p) * .0625;
        return value;
      }
      void main() {
        vec3 direction = normalize(vDirection);
        vec3 sky = mix(lowerSkyColor, horizonColor, smoothstep(-.72, .02, direction.y));
        sky = mix(sky, zenithColor, smoothstep(.02, .78, direction.y));

        vec3 lightDirection = normalize(vec3(-.72, .18, -.66));
        float distantGlow = pow(max(dot(direction, lightDirection), 0.0), 4.0);
        sky += glowColor * distantGlow;

        vec2 skyUv = vec2(atan(direction.z, direction.x) / 6.2831853 + .5, asin(clamp(direction.y, -1.0, 1.0)) / 3.1415926 + .5);
        float cloudNoise = fbm(vec2(skyUv.x * 9.0, skyUv.y * 5.0));
        float cloudShape = smoothstep(.49, .68, cloudNoise);
        float cloudBand = exp(-pow((direction.y - .16) * 2.65, 2.0));
        sky = mix(sky, cloudColor, cloudShape * cloudBand * .16);

        float highWisps = smoothstep(.56, .72, fbm(vec2(skyUv.x * 15.0 + 8.0, skyUv.y * 7.0)))
                        * smoothstep(.08, .58, direction.y);
        sky = mix(sky, wispColor, highWisps * .10);

        float haze = exp(-abs(direction.y) * 7.0);
        sky = mix(sky, hazeColor, haze * .30);

        float nebula = nebulaDensity(direction);
        vec3 nebulaColor = hauntedSky ? vec3(.018, .13, .095) : vec3(.07, .022, .08);
        sky = mix(sky, nebulaColor, nebula * .18);

        float moonDistance = length(direction - moonDirection());
        float disc = moonDisc(direction);
        float halo = exp(-pow((moonDistance - .068) / .014, 2.0));
        vec3 moonTint = hauntedSky ? vec3(.08, .24, .14) : vec3(.3, .19, .12);
        sky += moonTint * halo * (hauntedSky ? .22 : .09);
        if (disc > 0.0) {
          vec3 tangent = normalize(cross(moonDirection(), vec3(0.0, 1.0, 0.0)));
          vec3 up = cross(tangent, moonDirection());
          vec2 uv = vec2(dot(direction, tangent), dot(direction, up)) / .067;
          float surface = .6 + .4 * noise(uv * 13.0);
          float crack = 1.0 - smoothstep(.025, .06, abs(uv.x + .13 * sin(uv.y * 9.0)));
          float edgeLight = smoothstep(.72, 1.0, length(uv));
          vec3 moon = hauntedSky ? moonTint * (.018 + edgeLight * .42)
            : moonTint * surface * (.45 + .35 * uv.x) * (1.0 - crack * .85);
          sky = mix(sky, moon, disc);
        }

        // One short event per 43 seconds; evaluated only during its active window.
        float eventTime = mod(time, 43.0);
        if (eventTime > 32.0 && eventTime < 33.6) {
          float age = (eventTime - 32.0) / 1.6;
          float seed = floor(time / 43.0);
          float angle = seed * 2.39996 + 3.7;
          vec3 start = normalize(vec3(cos(angle), .16, sin(angle)));
          vec3 travel = normalize(cross(start, vec3(0.0, 1.0, 0.0)) + vec3(0.0, -.3, 0.0));
          vec3 head = normalize(start + travel * age * .28);
          float along = dot(direction - head, travel);
          float across = length((direction - head) - along * travel);
          float tail = exp(-across * across / .000006)
            * smoothstep(-.12, 0.0, along) * (1.0 - smoothstep(0.0, .004, along));
          sky += (hauntedSky ? vec3(.18, .5, .34) : vec3(.7, .48, .22))
            * tail * sin(age * 3.14159265) * .65;
        }

        gl_FragColor = vec4(sky, 1.0);
        if (correctOutputColor) {
          #include <colorspace_fragment>
        }
      }
    `,
  }),
);
dawnSkyDome.visible = false;
dawnSkyDome.renderOrder = -1000;
scene.add(dawnSkyDome);
const desertAtmosphere = createDesertAtmosphere(hologramShaderTime);
scene.add(desertAtmosphere.sky, desertAtmosphere.dust);
const stormAtmosphere = createStormAtmosphere(hologramShaderTime);
scene.add(stormAtmosphere.sky, stormAtmosphere.rain, stormAtmosphere.wind);
let nagrandMountains: ReturnType<typeof createNagrandMountains> | undefined;
let nagrandLandEnabled = true;
function ensureNagrandMountains() {
  if (!nagrandMountains) {
    nagrandMountains = createNagrandMountains(hologramShaderTime, `${import.meta.env.BASE_URL}textures/nagrand/cliff-rock-v1.webp`);
    scene.add(nagrandMountains.group);
  }
  return nagrandMountains;
}

const horizonGridUniforms = {
  minorColor: { value: new THREE.Color(0x3d0e06) },
  majorColor: { value: new THREE.Color(0x80210b) },
};
const horizonGrid = new THREE.Mesh(
  new THREE.PlaneGeometry(360, 360),
  new THREE.ShaderMaterial({
    uniforms: horizonGridUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPosition = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPosition;
      uniform vec3 minorColor;
      uniform vec3 majorColor;
      float gridLine(float coordinate, float spacing, float width) {
        float lineDistance = abs(fract(coordinate / spacing + .5) - .5) * spacing;
        float aa = max(fwidth(coordinate), width);
        return (1.0 - smoothstep(width, width + aa, lineDistance)) * width / aa;
      }
      void main() {
        float minor = max(gridLine(vWorldPosition.x, 2.4, .018), gridLine(vWorldPosition.z, 2.4, .018));
        float major = max(gridLine(vWorldPosition.x, 12.0, .045), gridLine(vWorldPosition.z, 12.0, .045));
        float distanceFromArena = length(vWorldPosition.xz);
        float outerFade = 1.0 - smoothstep(35.0, 115.0, distanceFromArena);
        float innerFade = smoothstep(13.0, 25.0, distanceFromArena);
        vec3 color = mix(minorColor, majorColor, major);
        float alpha = max(minor * .12, major * .25) * outerFade * innerFade;
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `,
  }),
);
horizonGrid.rotation.x = -Math.PI / 2;
horizonGrid.position.y = -15;
horizonGrid.visible = false;
scene.add(horizonGrid);

// A single transparent sheet beneath the platform: no volumetric ray marching.
const arenaMist = new THREE.Mesh(
  new THREE.PlaneGeometry(90, 90),
  new THREE.ShaderMaterial({
    uniforms: { time: hologramShaderTime, hauntedSky: dawnSkyUniforms.hauntedSky },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 mistPosition;
      void main() {
        mistPosition = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      uniform bool hauntedSky;
      varying vec2 mistPosition;
      void main() {
        float radius = length(mistPosition);
        float envelope = smoothstep(8.0, 17.0, radius) * (1.0 - smoothstep(22.0, 43.0, radius));
        vec2 p = mistPosition * .18;
        float waves = sin(p.x + sin(p.y * 1.4 + time * .04))
          * sin(p.y * .8 - time * .025) + .35 * sin(p.x * 2.4 + p.y * 1.7 + time * .03);
        float wisps = smoothstep(-.25, 1.2, waves);
        vec3 color = hauntedSky ? vec3(.045, .12, .09) : vec3(.12, .07, .05);
        gl_FragColor = vec4(color, envelope * wisps * .14);
        #include <colorspace_fragment>
      }
    `,
  }),
);
arenaMist.rotation.x = -Math.PI / 2;
arenaMist.position.y = -1.4;
arenaMist.visible = false;
scene.add(arenaMist);

const dawnStarPositions: number[] = [];
const dawnStarSizes: number[] = [];
const dawnStarBrightness: number[] = [];
const dawnStarTwinklePhase: number[] = [];
const dawnStarTwinkleStrength: number[] = [];
const dawnStarCount = 5200;
let dawnStarSeed = 0x6d2b79f5;
const dawnStarRandom = () => {
  dawnStarSeed |= 0;
  dawnStarSeed = dawnStarSeed + 0x6d2b79f5 | 0;
  let value = Math.imul(dawnStarSeed ^ dawnStarSeed >>> 15, 1 | dawnStarSeed);
  value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
  return ((value ^ value >>> 14) >>> 0) / 4294967296;
};
const randomSkyDirection = () => {
  const vertical = THREE.MathUtils.lerp(-1, 1, dawnStarRandom());
  const angle = dawnStarRandom() * Math.PI * 2;
  const horizontalRadius = Math.sqrt(Math.max(0, 1 - vertical * vertical));
  return new THREE.Vector3(Math.cos(angle) * horizontalRadius, vertical, Math.sin(angle) * horizontalRadius);
};
for (let index = 0; index < dawnStarCount; index++) {
  // Broad density variation, with a populated background in every direction.
  // Sample the entire sphere because the board camera usually looks downward.
  let direction: THREE.Vector3;
  let density: number;
  do {
    direction = randomSkyDirection();
    const variation = Math.sin(direction.x * 7 + direction.y * 3)
      * Math.sin(direction.z * 6 - direction.y * 4 + 1.7);
    density = .72 + .24 * variation;
  } while (dawnStarRandom() > density);
  const radius = 1400;
  const brightness = .3 + Math.pow(dawnStarRandom(), 2.3) * .7;
  dawnStarPositions.push(direction.x * radius, direction.y * radius, direction.z * radius);
  dawnStarSizes.push(1.7 + Math.pow(dawnStarRandom(), 5) * 3.8);
  dawnStarBrightness.push(brightness);
  dawnStarTwinklePhase.push(dawnStarRandom() * Math.PI * 2);
  dawnStarTwinkleStrength.push(brightness > .72 ? Math.pow((brightness - .72) / .28, 1.7) * (.1 + dawnStarRandom() * .16) : 0);
}
const dawnStarGeometry = new THREE.BufferGeometry();
dawnStarGeometry.setAttribute('position', new THREE.Float32BufferAttribute(dawnStarPositions, 3));
dawnStarGeometry.setAttribute('size', new THREE.Float32BufferAttribute(dawnStarSizes, 1));
dawnStarGeometry.setAttribute('brightness', new THREE.Float32BufferAttribute(dawnStarBrightness, 1));
dawnStarGeometry.setAttribute('twinklePhase', new THREE.Float32BufferAttribute(dawnStarTwinklePhase, 1));
dawnStarGeometry.setAttribute('twinkleStrength', new THREE.Float32BufferAttribute(dawnStarTwinkleStrength, 1));
const dawnStarUniforms = {
  hauntedSky: dawnSkyUniforms.hauntedSky,
  glowColor: { value: new THREE.Color(0xff4d0e) },
  coreColor: { value: new THREE.Color(0xffdb7a) },
  time: hologramShaderTime,
  pixelRatio: { value: renderer.getPixelRatio() },
};
const dawnStarField = new THREE.Points(
  dawnStarGeometry,
  new THREE.ShaderMaterial({
    uniforms: dawnStarUniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float size;
      attribute float brightness;
      attribute float twinklePhase;
      attribute float twinkleStrength;
      varying float vBrightness;
      varying float vHorizonFade;
      ${arenaSkyDetails}
      uniform float pixelRatio;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = max(3.0, size * 1.8) * pixelRatio;
        float twinkle = 1.0 + sin(time * .7 + twinklePhase) * twinkleStrength;
        vBrightness = brightness * twinkle * (1.0 - .4 * nebulaDensity(normalize(position)))
          * (1.0 - moonDisc(normalize(position)));
        // Gentle haze at the horizon; retain stars in the lower sky backdrop.
        vHorizonFade = mix(.65, 1.0, smoothstep(0.0, .25, abs(normalize(position).y)));
      }
    `,
    fragmentShader: `
      varying float vBrightness;
      varying float vHorizonFade;
      uniform vec3 glowColor;
      uniform vec3 coreColor;
      void main() {
        float distanceFromCenter = length(gl_PointCoord - vec2(.5));
        if (distanceFromCenter > .5) discard;
        float core = exp(-32.0 * distanceFromCenter * distanceFromCenter);
        float glow = exp(-12.0 * distanceFromCenter * distanceFromCenter)
          * (1.0 - smoothstep(.35, .5, distanceFromCenter));
        vec3 color = mix(glowColor, coreColor, core);
        gl_FragColor = vec4(color, (core * .82 + glow * .34) * vBrightness * vHorizonFade);
        #include <colorspace_fragment>
      }
    `,
  }),
);
dawnStarField.frustumCulled = false;
dawnStarField.renderOrder = 10;
dawnStarField.visible = false;
scene.add(dawnStarField);

const DAWN_LIGHT_LEVEL_MIN = .5;
const DAWN_LIGHT_LEVEL_MAX = 2;
const DAWN_LIGHT_LEVEL_STEP = .1;
let dawnArenaMode = false;
let dawnLightLevel = 1;

function setArenaLightingDefaults() {
  const trench = visualArena().id === 'trench';
  filmicToneMapping.enabled = trench;
  dawnLightLevel = trench ? 1.5 : visualArena().id === 'nagrand' ? 1.3 : 1;
  setDawnArenaMode(true);
}

function applyArenaLightLevel() {
  arenaPolishLighting.restore();
  const stormLighting = dawnArenaMode && visualArena().id === 'trench';
  hemisphereLight.intensity = dawnArenaMode ? (stormLighting ? 1.65 : 1.45) * dawnLightLevel : 1.6;
  keyLight.intensity = dawnArenaMode ? 3.35 * dawnLightLevel : 2.8;
  dawnFillLight.intensity = dawnArenaMode ? (stormLighting ? 2.1 : .75) * dawnLightLevel : 0;
  arenaPolishLighting.apply(renderer, keyLight, dawnFillLight, hemisphereLight, {
    arena: visualArena().id, width: visualBoardWidth(), height: visualBoardHeight(), center: boardCenterWorld(),
  });
}

function updateStormFillLight() {
  if (!dawnArenaMode || visualArena().id !== 'trench') return;
  // Low, camera-side bounce lights the visible walls of crates and pillars.
  // The fixed key alone casts shadows, so orbiting never rotates the shadows.
  stormFillDirection.set(camera.position.x - controls.target.x, 0, camera.position.z - controls.target.z).normalize();
  dawnFillLight.target.position.copy(controls.target);
  dawnFillLight.position.copy(controls.target).addScaledVector(stormFillDirection, 14);
  dawnFillLight.position.y += 5;
}

function adjustDawnLightLevel(direction: -1 | 1) {
  dawnLightLevel = Math.round(THREE.MathUtils.clamp(dawnLightLevel + direction * DAWN_LIGHT_LEVEL_STEP, DAWN_LIGHT_LEVEL_MIN, DAWN_LIGHT_LEVEL_MAX) * 10) / 10;
  applyArenaLightLevel();
  notify(`Dawn arena light level: ${Math.round(dawnLightLevel * 100)}%.`);
}

function setDawnArenaMode(enabled: boolean) {
  arenaPolishLighting.restore();
  dawnArenaMode = enabled;
  const lordaeronPalette = enabled && visualArena().id === 'lordaeron';
  const desertPalette = enabled && visualArena().id === 'pipe';
  const stormPalette = enabled && visualArena().id === 'trench';
  const mountainPalette = enabled && visualArena().id === 'nagrand';
  dawnSkyUniforms.hauntedSky.value = lordaeronPalette;
  // Preserve the approved green sky; restore the original warm sky brightness.
  dawnSkyUniforms.correctOutputColor.value = !lordaeronPalette;
  scene.background = enabled ? null : darkArenaBackground;
  scene.fog = new THREE.Fog(enabled ? (lordaeronPalette ? 0x082b20 : 0x241014) : 0x07100e, enabled ? (lordaeronPalette ? 68 : 76) : 72, enabled ? (lordaeronPalette ? 180 : 200) : 120);
  hemisphereLight.color.setHex(enabled ? (lordaeronPalette ? 0x75d8bb : 0xe6b69b) : 0xbde8dc);
  hemisphereLight.groundColor.setHex(enabled ? (lordaeronPalette ? 0x061b12 : 0x17080a) : 0x07100e);
  keyLight.color.setHex(enabled ? (lordaeronPalette ? 0xc4f2df : 0xfff0d2) : 0xffffff);
  dawnFillLight.color.setHex(lordaeronPalette ? 0x4bd27c : 0xffb56b);
  dawnFillLight.position.set(-8, 3, -6);
  dawnFillLight.target.position.set(0, 0, 0);
  keyLight.position.set(enabled ? -7 : 4, enabled ? 11 : 9, enabled ? -4 : 5);
  dawnSkyUniforms.zenithColor.value.setHex(lordaeronPalette ? 0x07351f : 0x0e0505);
  dawnSkyUniforms.horizonColor.value.setHex(lordaeronPalette ? 0x176b3c : 0x3d1309);
  dawnSkyUniforms.lowerSkyColor.value.setHex(lordaeronPalette ? 0x03160f : 0x090304);
  dawnSkyUniforms.glowColor.value.setHex(lordaeronPalette ? 0x1f9a4b : 0x2e1105);
  dawnSkyUniforms.cloudColor.value.setHex(lordaeronPalette ? 0x155b42 : 0x471b0e);
  dawnSkyUniforms.wispColor.value.setHex(lordaeronPalette ? 0x1b7464 : 0x33130c);
  dawnSkyUniforms.hazeColor.value.setHex(lordaeronPalette ? 0x23834b : 0x4f170b);
  horizonGridUniforms.minorColor.value.setHex(lordaeronPalette ? 0x0b4a35 : 0x3d0e06);
  horizonGridUniforms.majorColor.value.setHex(lordaeronPalette ? 0x27a35c : 0x80210b);
  dawnStarUniforms.glowColor.value.setHex(lordaeronPalette ? 0x35cf77 : 0xff4d0e);
  dawnStarUniforms.coreColor.value.setHex(lordaeronPalette ? 0xb8ffe0 : 0xffdb7a);
  if (desertPalette) {
    scene.fog = new THREE.Fog(0x807265, 65, 190);
    hemisphereLight.color.setHex(0xc6d2da);
    hemisphereLight.groundColor.setHex(0x44332a);
    keyLight.color.setHex(0xffe2ba);
    dawnFillLight.color.setHex(0xd79962);
  }
  if (stormPalette) {
    scene.fog = new THREE.Fog(0x4b5d69, 48, 165);
    // Restore the diagonal key; an independent low fill handles dark sides.
    hemisphereLight.color.setHex(0xa7b6c5);
    hemisphereLight.groundColor.setHex(0x35454e);
    keyLight.color.setHex(0xd3dfe9);
    dawnFillLight.color.setHex(0xc7d3dc);
  }
  if (mountainPalette) {
    // Keep the original crimson atmosphere, with room for the distant ranges.
    scene.fog = new THREE.Fog(0x241014, 85, 340);
  }
  updateStormFillLight();
  applyArenaLightLevel();
  dawnSkyDome.visible = enabled && !desertPalette && !stormPalette;
  horizonGrid.visible = enabled && !desertPalette && !stormPalette && !mountainPalette;
  arenaMist.visible = enabled && !desertPalette && !stormPalette && !mountainPalette;
  dawnStarField.visible = enabled && !desertPalette && !stormPalette;
  nagrandMountains?.setDaylight(mountainPalette);
  desertAtmosphere.sky.visible = desertPalette;
  desertAtmosphere.dust.visible = desertPalette;
  stormAtmosphere.sky.visible = stormPalette;
  stormAtmosphere.rain.visible = stormPalette;
  stormAtmosphere.wind.visible = stormPalette;
  (floor.material as THREE.MeshStandardMaterial).color.setHex(stormPalette ? 0x253136 : desertPalette ? 0x39312b : enabled ? (lordaeronPalette ? 0x102c22 : 0x21332f) : 0x0d1b18);
  textureNagrandPlatform(floor, visualArena().id === 'nagrand' && nagrandLandEnabled, renderer.capabilities.getMaxAnisotropy());
  const arenaFrame = boardEl.closest('.arena-frame');
  arenaFrame?.classList.toggle('dawn-mode', enabled);
  arenaFrame?.classList.toggle('lordaeron-dawn-mode', lordaeronPalette);
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const ATTACK_SWORD_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 28 28'%3E%3Cpath d='M25 2 12 15l-3-3L22 1l3 1Z' fill='%23fff4ed' stroke='%23500' stroke-width='1.4' stroke-linejoin='round'/%3E%3Cpath d='m10 13 5 5-2 2-5-5 2-2Z' fill='%23d52f3f' stroke='%23500' stroke-width='1.3'/%3E%3Cpath d='m10 18-5 6-2-2 6-5 1 1Z' fill='%23ffd4d4' stroke='%23500' stroke-width='1.3'/%3E%3C/svg%3E") 25 2, crosshair`;
let daOrkhAsset: Awaited<ReturnType<GLTFLoader['loadAsync']>> | null = null;
let daOrkhAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let spectreAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let johnAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let johnSpiritAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let johnScepterAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let obiWanAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let arenaCrateAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let arenaPillarAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let lordaeronPillarAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
const trenchPillarAssetPromises = new Map<number, ReturnType<GLTFLoader['loadAsync']>>();
let nagrandOuterRingAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let lordaeronPerimeterAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let trenchPerimeterAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let lordaeronTombAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let orkkRageGlowTexture: THREE.CanvasTexture | null = null;
let targetHighlightsDirty = true;
let targetHighlightState: GameState | undefined;
let targetHighlightSelection: unknown;
let targetCursorCrosshair = false;
const cellMeshes: THREE.Mesh[] = [];
// Reuse the routes computed for green highlights instead of pathfinding on every frame.
type MovementPreview = { kind?: 'movement'; points: THREE.Vector3[]; cost: number; command: MovementPreviewCommand; forecast?: ReturnType<typeof forecastMovement> }
  | { kind: 'shield'; points: THREE.Vector3[]; recall: NonNullable<ReturnType<typeof armDaWizPreview>> }
  | { kind: 'ability'; command: GameCommand; forecast?: ReturnType<typeof forecastAbility> };
const movementPreviewRoutes = new Map<THREE.Mesh, MovementPreview>();
const shieldPreviewRoutes = new Map<string, MovementPreview>();
let movementPreviewEnabled = false;
const movementPreviewAltKeys = new Set<string>();
const movementPreviewGroup = new THREE.Group();
movementPreviewGroup.name = 'MovementPathPreview';
scene.add(movementPreviewGroup);
const movementPreviewMaterial = new THREE.MeshBasicMaterial({ color: 0xb4ffe7, depthTest: false, depthWrite: false, toneMapped: false });
const movementCollisionMaterial = new THREE.MeshBasicMaterial({ color: 0xffb56a, depthTest: false, depthWrite: false, toneMapped: false });
let movementPreviewRoute: MovementPreview | undefined;
const movementPreviewLabels: { element: HTMLDivElement; position: THREE.Vector3 }[] = [];
const axisLabels: THREE.Sprite[] = [];
const dummyGroups = new Map<PlayerId, THREE.Group>();
type WeaverHologram = { group: THREE.Group; source: THREE.Object3D; sourceVersion: string; recordKey: string; label: THREE.Sprite; baseScale: THREE.Vector3; startedAt: number };
const weaverHolograms = new Map<PlayerId, WeaverHologram>();
const characterHealthBars = new Map<PlayerId, THREE.Sprite>();
const overheadStatusRows = new Map<PlayerId, HTMLDivElement>();
const overheadStatusBounds = new Map<PlayerId, OverlayBounds>();
type CharacterCalloutBubble = { element: HTMLDivElement; playerId: PlayerId; startedAt: number; delay: number; worldPosition?: THREE.Vector3 };
const characterCalloutBubbles: CharacterCalloutBubble[] = [];
type ObjectCalloutBubble = { element: HTMLDivElement; objectId: string; startedAt: number; delay: number; anchorOffsetY: number; worldPosition: THREE.Vector3 };
const objectCalloutBubbles: ObjectCalloutBubble[] = [];
const CHARACTER_CALLOUT_DURATION_MS = 2500;
const OBJECT_CALLOUT_DURATION_MS = 2500;
const STAT_EFFECT_BUBBLE_DURATION_MS = 2500;
const SLIDE_EARLY_TRIGGER_MS = 100;
const SLIDE_GLIDE_DURATION_MS = 210;
const DIRECT_SLIDE_GLIDE_DURATION_MS = 320;
type PerkUseLabel = { element: HTMLDivElement; cardId: CardTypeId; startedAt: number; fadeStartedAt?: number; fadeDuration: number; cellKey: string };
const perkUseLabels = new Map<PlayerId, PerkUseLabel>();
const PERK_LABEL_HOLD_MS = 1900;
const PERK_LABEL_FADE_MS = 850;
const PERK_LABEL_MOVE_FADE_MS = 360;
const objectGroups = new Map<string, THREE.Group>();
const appleObjects = new AppleObjects();
const spectreShadowTrailGroup = new THREE.Group();
spectreShadowTrailGroup.name = 'SpectreShadowTrail';
scene.add(spectreShadowTrailGroup);
let spectreShadowTrailKey = '';
const nagrandOuterRingGroup = new THREE.Group();
nagrandOuterRingGroup.name = 'NagrandOuterRing';
scene.add(nagrandOuterRingGroup);
let nagrandOuterRingModel: THREE.Group | null = null;
const lordaeronPerimeterGroup = new THREE.Group();
lordaeronPerimeterGroup.name = 'LordaeronPerimeter';
scene.add(lordaeronPerimeterGroup);
let lordaeronPerimeterModel: THREE.Group | null = null;
const trenchPerimeterGroup = new THREE.Group();
trenchPerimeterGroup.name = 'TrenchPerimeter';
// Align the opposing arches with the central trench lanes.
trenchPerimeterGroup.rotation.y = Math.PI * 0.5;
trenchPerimeterGroup.visible = false;
scene.add(trenchPerimeterGroup);
let trenchPerimeterModel: THREE.Group | null = null;
const lordaeronTombGroup = new THREE.Group();
lordaeronTombGroup.name = 'LordaeronHighgroundTomb';
scene.add(lordaeronTombGroup);
let lordaeronTombModel: THREE.Group | null = null;
const lastObjectVisualCells = new Map<string, string>();
type PendingDamageVisual = { presentationTiming?: 'flurry' | 'mana-barrage-combat' | 'mana-barrage-bonus'; playerId: PlayerId; amount: number; collision: boolean; fatal?: boolean; effect?: boolean; triggerRouteProgress?: number; triggered?: boolean };
type ObjectDestructionPiece = {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  rotation: THREE.Euler;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  baseOpacity: number;
};
const objectMovementAnimations = new Map<string, { animationId?: string; from: THREE.Vector3; to: THREE.Vector3; startedAt: number; duration: number; delay?: number; collided: boolean; dx: number; dy: number; path?: THREE.Vector3[]; collisionAt?: THREE.Vector3; collisionTargetKind?: 'player' | 'object'; collisionTargetId?: string; collisionVisibleCenter?: THREE.Vector3; impactDamage?: PendingDamageVisual[]; impactTriggered?: boolean; preserveQuaternion?: THREE.Quaternion; targetQuaternion?: THREE.Quaternion; removeOnComplete?: boolean; destroy?: boolean; shadowDissolve?: boolean; baseScale?: THREE.Vector3; destructionPrepared?: boolean; destructionPieces?: ObjectDestructionPiece[]; equipPlayerId?: PlayerId; parachute?: boolean; releaseSource?: THREE.Object3D; released?: boolean; releaseQuaternion?: THREE.Quaternion; idleQuaternion?: THREE.Quaternion; flightTo?: THREE.Vector3; visibleCenterLocal?: THREE.Vector3; visibleCenterFrom?: THREE.Vector3; visibleCenterTo?: THREE.Vector3; dropDistance?: number; landingShakeDuration?: number; collisionBounceDuration?: number }>();
const pendingDamageVisuals = new Map<string, PendingDamageVisual[]>();
const combatDamageEventIds = new Set<string>();
const pendingCombatDamageVisuals: PendingDamageVisual[] = [];
function releaseCombatDamageVisuals(timing?: 'mana-barrage-combat' | 'mana-barrage-bonus', deferFatal = false) {
  // Fully blocked attacks still reach the hit callback, even without damage visuals.
  if (timing !== 'mana-barrage-bonus' && blockedCombatTargetId) {
    spawnCharacterCalloutBubble(blockedCombatTargetId, 'Attack blocked');
    blockedCombatTargetId = null;
  }
  if (timing !== 'mana-barrage-bonus') oracleBlockVisual?.impact(performance.now());
  if (!timing || !deferFatal) {
    let revealed = false;
    for (const [id, pulse] of oracleCardPulses) {
      if (pulse.startsAt === Infinity) { pulse.startsAt = performance.now(); revealed = true; }
      else if (performance.now() > pulse.startsAt + 1500) oracleCardPulses.delete(id);
    }
    if (revealed) renderOpponentHand();
  }
  // This callback also runs for fully blocked hits, where there are no damage visuals.
  if (timing !== 'mana-barrage-bonus') manaShieldVisual?.effect.impact(performance.now());
  if (timing !== 'mana-barrage-bonus') spellblockVisual?.effect.impact(performance.now());
  // Defensive after-combat effects wait for the final hit of multi-hit attacks.
  if (!timing && heldCounterspell) {
    heldCounterspell.impact(performance.now());
    heldCounterspell = null;
  }
  const ready = pendingCombatDamageVisuals.filter(damage => !timing || damage.presentationTiming === timing);
  for (const damage of ready) {
    pendingCombatDamageVisuals.splice(pendingCombatDamageVisuals.indexOf(damage), 1);
    spawnDamageVisual(damage.playerId, damage.amount, damage.collision, !deferFatal && damage.fatal, damage.effect);
  }
  if (!timing) combatDamageEventIds.clear();
  return ready.length;
}
const objectImpactAnimations = new Map<string, { startedAt: number; origin: THREE.Vector3; quaternion: THREE.Quaternion }>();
const processedObjectPushAnimations = new Set<string>();
const completedObjectMovementAnimationIds = new Set<string>();
const fireboltAnimations: { animationId: string; visual: FireboltVisual; followTargetId?: string }[] = [];
const processedSpellProjectiles = new Set<string>();
const completedAttackEffectAnimations = new Set<string>();
const pendingMindBlastCastEvents = new Set<string>();
const spellProjectileAnimations: { animationId: string; mesh: THREE.Mesh; points: THREE.Vector3[]; startedAt: number; duration: number; delay: number; casterId: PlayerId; boomerang?: boolean; shadowDagger?: boolean; arcane?: boolean; lightning?: boolean }[] = [];
type JohnCastWait = { callbacks: Array<() => void>; target: THREE.Vector3; targetId?: PlayerId; fallbackReleaseAt: number; projectile: boolean; beam: false | 'light' | 'might'; released: boolean; spirit: boolean };
const johnCastWaits = new Map<PlayerId, JohnCastWait>();
const johnBlessedBeamPools = {
  light: new CombatVisualPool(() => new JohnBlessedBeam('light'), effect => effect.group),
  might: new CombatVisualPool(() => new JohnBlessedBeam('might'), effect => effect.group),
};
const combatVisualStaging = new THREE.Scene();
const effectWarmupOrigin = new THREE.Vector3();
const effectWarmupTarget = new THREE.Vector3(1, 0, 0);
const noVisualImpact = () => {};
function createIdleVisual<T extends { stop(): void }>(create: () => T) {
  const visual = create();
  visual.stop();
  return visual;
}
const loganBoltPool = new CombatVisualPool(() => createIdleVisual(() =>
  new LoganAttackVisual(combatVisualStaging, effectWarmupOrigin, effectWarmupTarget, 'arcane-bolt', false, 0, noVisualImpact, true)), effect => effect.root);
const grimoireCleansePool = new CombatVisualPool(() => createIdleVisual(() =>
  new GrimoireCleanseVisual(combatVisualStaging, effectWarmupOrigin, effectWarmupTarget, false, 0, noVisualImpact, true)), effect => effect.root);
const snowballPool = new CombatVisualPool(() => createIdleVisual(() =>
  new SnowballEffectVisual(combatVisualStaging, effectWarmupOrigin, effectWarmupTarget, false, 0, noVisualImpact, true)), effect => effect.root);
const manaShieldPool = new CombatVisualPool(() => createIdleVisual(() =>
  new ManaShieldVisual(combatVisualStaging, effectWarmupOrigin, 0, 2.8, true)), effect => effect.root);
const johnBlessedBeams: { playerId: PlayerId; wait: JohnCastWait; effect: JohnBlessedBeam }[] = [];
const johnCastProjectiles: { playerId: PlayerId; group: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; startedAt: number; duration: number; callbacks: Array<() => void> }[] = [];
type BlessingPresentation = BlessingAnimation & { released: boolean; attackObserved: boolean };
const processedBlessingAnimations = new Set<string>();
const blessingPresentationQueues = new Map<PlayerId, BlessingPresentation[]>();
const moonwaveAnimations: { animationId: string; casterId: PlayerId; mesh: THREE.Mesh; points: THREE.Vector3[]; startedAt: number | null; fallbackAt: number; deadline: number; duration: number }[] = [];
const destructionRouteProgress = new Map<string, number>();
const repentFireAnimations: { animationId: string; fire: JohnRepentFire }[] = [];
const holyFireAnimations: { animationId: string; group: THREE.Group; flames: THREE.Mesh[]; ring?: THREE.Mesh; startedAt: number; duration: number; style: 'holy-fire' | 'cleanse-immolate' }[] = [];
const processedStoicShellHeals = new Set<string>();
const stoicShellHealAnimations: { group: THREE.Group; beam: THREE.Mesh; ring: THREE.Mesh; crown: THREE.Mesh; light: THREE.PointLight; startedAt: number }[] = [];
const processedManaConsumeEvents = new Set<string>();
const manaConsumeAnimations: { parent: THREE.Group; group: THREE.Group; beam: THREE.Mesh; ring: THREE.Mesh; light: THREE.PointLight; startedAt: number }[] = [];
const impactAnimations = new Map<PlayerId, number>();
const damageNumbers: { sprite: THREE.Sprite; playerId: PlayerId; lane: number; startedAt: number; origin: THREE.Vector3 }[] = [];
const statEffectBubbles: { element: HTMLDivElement; playerId: PlayerId; slot: number; startedAt: number }[] = [];
const lastVisualCells = new Map<PlayerId, string>();
type CharacterMovementAnimation = { pyrodash?: boolean; animationId?: string; from: THREE.Vector3; to: THREE.Vector3; startedAt: number; duration: number; path?: THREE.Vector3[]; routeProgress?: number; travelSquares?: number; dash?: boolean; dashCalloutShown?: boolean; fastRun?: boolean; forced?: boolean; verticalOnly?: boolean; teleport?: boolean; obiWanReturn?: boolean; danceThrough?: boolean; flip?: ObiWanFlipSegment; completed?: boolean; turnStartedAt?: number; turnFromRotation?: number; turnToRotation?: number; faceToward?: THREE.Vector3; facingApplied?: boolean; shizzle?: boolean; slideSegmentIndex?: number; slideStartsAtMs?: number };
const movementAnimations = new Map<PlayerId, CharacterMovementAnimation>();
const pendingOnlineDanceSteps = new Map<PlayerId, number>();

function obiWanDanceStepInputLocked(playerId: PlayerId) {
  const animation = dummyGroups.get(playerId)?.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  return obiWanDanceThroughInputLocked(pendingOnlineDanceSteps.has(playerId), movementAnimations.get(playerId), animation?.danceThrough);
}
const characterIdleHolds = new WeakMap<THREE.Group, IdleAnimationHold>();

function syncCharacterIdleHold(group: THREE.Group, hold: boolean) {
  let controller = characterIdleHolds.get(group);
  if (!controller) { controller = new IdleAnimationHold(); characterIdleHolds.set(group, controller); }
  const states = new Set(['wizardAnimation', 'obiWanAnimation', 'orkkAnimation', 'spectreAnimation', 'merylinAnimation', 'johnNormalAnimation', 'johnSpiritAnimation', 'johnAnimation']
    .map(key => group.userData[key] as IdleAnimationState | undefined));
  for (const state of states) if (state) controller.sync(state, hold);
}
const dashWindTrails = new DashWindTrails(scene);
const dashPreviousPosition = new THREE.Vector3();
const portalTeleports = new Map<PlayerId, { movement: CharacterMovementAnimation; visual: PortalTeleport; character: THREE.Group }>();
const portalStyleTeleportCards = new Set<CardTypeId>(['portal', 'portal-perk', 'blink', 'resurrection', 'immortality', 'necronomicon', 'preparation']);
const replicatePullAnimations: { line: THREE.Line; targetId: PlayerId; sourceCell: Cell; sourceObjectId?: string; startedAt: number; duration: number; seed: number }[] = [];
const spectreRelocateTethers: { line: THREE.Line; playerId: PlayerId; replicaId: string; seed: number }[] = [];
type TriggeredCharacterMovement = { playerId: PlayerId; from: THREE.Vector3; to: THREE.Vector3; duration: number; path?: THREE.Vector3[]; travelSquares?: number; forced?: boolean; triggerRouteProgress?: number };
const impactTriggeredCharacterMovements = new Map<string, TriggeredCharacterMovement[]>();
type MatchEndPresentation = {
  key: string;
  defeatedId: PlayerId | null;
  phase: 'effects' | 'death' | 'delay' | 'ready';
  deathEndsAt?: number;
  revealAt?: number;
};
let matchEndPresentation: MatchEndPresentation | null = null;
const pendingDeathAnimationIds = new Set<PlayerId>();
const proceduralDeathAnimations = new Map<PlayerId, { startedAt: number; duration: number; fromRotation: number }>();
const pendingMovementCancellationTargets = new Map<PlayerId, string>();
const characterMovementDirection = new THREE.Vector3();
const wizardLiftedTargets = new Map<PlayerId, { kind: 'player' | 'object'; id: string; baseY: number }>();
const questFlagModels = new Map<string, THREE.Group>();
const questFlagPresentations = new Map<string, { carrierId: PlayerId | null; index: number; location: { x: number; y: number }; pickup?: { from: THREE.Vector3; rotation: THREE.Quaternion; scale: number; startedAt: number | null; location: { x: number; y: number } } }>();
let hotPotatoModel: THREE.Group | null = null;
let hotPotatoCarrier: PlayerId | null = null;
let hotPotatoPickup: { waitForTile: boolean; startedAt: number | null; from: THREE.Vector3; fromScale: number } | null = null;
let boardVisualKey = '';
let fittedArenaKey = '';
let lightingArenaId: ArenaId | null = null;
let cameraGrab: { pointerId: number; pivot: THREE.Vector3; lastX: number; lastY: number; mode: 'orbit' | 'tilt' | 'pan'; dragDistance: number } | null = null;
const cameraTouches = new Map<number, THREE.Vector2>();
let touchCameraPan = false;
let touchPinchDistance = 0;
let suppressTouchBoardSelection = false;
let suppressNextBoardClick = false;
const visualArena = (): ArenaDefinition => {
  const arenaId = (gameState as GameState & { arenaId?: ArenaId }).arenaId;
  if (arenaId === 'pipe') return THE_PIPE_ARENA;
  if (arenaId === 'trench') return THE_TRENCH_ARENA;
  if (arenaId === 'lordaeron' || gameState.boardSize === LORDAERON_ARENA.height) return LORDAERON_ARENA;
  return NAGRAND_ARENA;
};
const visualBoardWidth = () => visualArena().width;
const visualBoardHeight = () => gameState.boardSize;
const placementState = () => (gameState as GameState & { lordaeronPlacement?: { availableBaseIds: ('P1' | 'P2' | 'P3')[]; claims: Partial<Record<PlayerId, 'P1' | 'P2' | 'P3'>> } }).lordaeronPlacement;
const boardGeometryKey = () => `${visualArena().id}-${visualBoardWidth()}x${visualBoardHeight()}-${JSON.stringify(placementState()?.claims ?? {})}-${JSON.stringify(gameState.pipeFloodUntil ?? {})}-${JSON.stringify(kamelotChanges(gameState))}`;
// Arena geometry and live character roots are created on match entry by syncBoard.

renderer.domElement.addEventListener('pointerdown', onCameraRotateStart, { capture: true });
let cameraWheelControlHeld = false;
window.addEventListener('keydown', event => { if (event.key === 'Control') cameraWheelControlHeld = true; }, { capture: true });
window.addEventListener('keyup', event => { if (event.key === 'Control') cameraWheelControlHeld = false; }, { capture: true });
window.addEventListener('blur', () => { cameraWheelControlHeld = false; });
renderer.domElement.addEventListener('wheel', event => {
  event.preventDefault();
  event.stopImmediatePropagation();
  cameraMotion.input(() => zoomCameraByScale(cameraWheelScale(event.deltaY, event.deltaMode, event.ctrlKey && !cameraWheelControlHeld, controls.zoomSpeed)));
}, { capture: true, passive: false });
renderer.domElement.addEventListener('pointermove', onCameraGrabMove, { capture: true });
renderer.domElement.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse' || event.pointerType === 'pen') boardPointerPosition = { clientX: event.clientX, clientY: event.clientY };
});
renderer.domElement.addEventListener('pointerleave', () => { boardPointerPosition = null; });
renderer.domElement.addEventListener('pointerup', finishCameraGrab, { capture: true });
renderer.domElement.addEventListener('pointercancel', finishCameraGrab, { capture: true });
renderer.domElement.addEventListener('lostpointercapture', finishCameraGrab, { capture: true });
renderer.domElement.addEventListener('click', onBoardClick);
renderer.domElement.addEventListener('dblclick', onBoardDoubleClick);
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
let renderedBoardWidth = 0;
let renderedBoardHeight = 0;
window.addEventListener('resize', resize);
new ResizeObserver(() => resize()).observe(boardEl);
resize();
const cameraKeys = new Set<string>();
function boardHitsAt(clientX: number, clientY: number) {
  const rect = renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return [];
  pointer.set((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = intersectBoardTargets(raycaster, [...cellMeshes, ...dummyGroups.values(), ...objectGroups.values()]);
  hits.forEach((hit) => {
    const playerId = hitUserData<PlayerId>(hit, 'playerId');
    const objectId = hitUserData<string>(hit, 'objectId');
    if (playerId) hit.object.userData.playerId = playerId;
    if (objectId) hit.object.userData.objectId = objectId;
  });
  return hits;
}

function attackPlayerFromHits(hits: THREE.Intersection[]) {
  const directPlayerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
  const clickedCell = hits.find((hit) => hit.object.userData.cell)?.object.userData.cell as Cell | undefined;
  const playerOnClickedCell = clickedCell
    ? Object.values(gameState.players).find((player) => player.hp > 0 && player.position.x === clickedCell.x && player.position.y === clickedCell.y)
    : undefined;
  return directPlayerHit ?? playerOnClickedCell?.id;
}

function developerHoverTarget() {
  if (!boardPointerPosition || cameraGrab || touchCameraPan || game.classList.contains('hidden')) return '—';
  const { clientX, clientY } = boardPointerPosition;
  if (document.elementFromPoint(clientX, clientY) !== renderer.domElement) return '—';
  // Sample the same mesh picks as clicks only while diagnostics are visible,
  // at the panel's 0.5-second cadence rather than raycasting every frame.
  const hits = boardHitsAt(clientX, clientY);
  const selected = selection.getSnapshot().context.selection;
  const playerId = selected.kind === 'attack'
    ? attackPlayerFromHits(hits)
    : hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
  const player = playerId ? gameState.players[playerId] : undefined;
  if (player) return `${player.id} · ${player.name} · ${cellLabel(player.position)}`;
  const objectId = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
  const object = gameState.objects.find((entry) => entry.id === objectId);
  if (object) return `${object.name} · ${object.id} · ${cellLabel(object.position)}`;
  const cell = hits.find((hit) => hit.object.userData.cell)?.object.userData.cell as Cell | undefined;
  return cell ? `Square ${cellLabel(cell)}` : '—';
}

// This provider runs at the recorder's five-second cadence, never for every frame.
// Only scalar diagnostics are retained; THREE scenes, meshes and callbacks stay out.
const diagnosticClipObservations = new Map<string, { clip: string; time: number; mixerTime: number; observedAt: number; visible: boolean }>();
let diagnosticAnomalyKey = '';
function resetDiagnosticObservations() {
  frameWorkProfiler.reset();
  lastShaderGrowthEventAt = -Infinity;
  lastLongFrameEventAt = -Infinity;
  diagnosticClipObservations.clear();
  diagnosticAnomalyKey = '';
}
document.addEventListener('visibilitychange', resetDiagnosticObservations);
type DiagnosticAnimation = {
  current: string;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  attack?: { animation?: string; clip?: string; releaseReached?: boolean; impactReached?: boolean; finished?: boolean };
  characterAttack?: { impactReached: boolean; finished?: boolean };
  isAttacking?: boolean;
  hasSwingImpact?: boolean;
  power?: { phase: string; targetId?: string };
  deathEndsAt?: number;
  oneShotUntil?: number;
  idlePauseUntil?: number;
};
function collectDiagnosticSample() {
  const now = performance.now();
  const round = (value: number) => Math.round(value * 1000) / 1000;
  const vector = (value: THREE.Vector3) => [round(value.x), round(value.y), round(value.z)];
  const characters = [...dummyGroups].map(([id, group]) => {
    const animations = ['wizardAnimation', 'orkkAnimation', 'spectreAnimation', 'merylinAnimation', 'obiWanAnimation', 'johnNormalAnimation', 'johnSpiritAnimation'].flatMap((slot) => {
      const state = group.userData[slot] as DiagnosticAnimation | undefined;
      if (!state) return [];
      const action = state.actions[state.current];
      const key = `${id}:${slot}`;
      const previous = diagnosticClipObservations.get(key);
      const running = Boolean(action?.isRunning());
      const activeForm = !slot.startsWith('john') || group.userData.johnAnimation === state;
      const visible = activeForm && group.visible && document.visibilityState === 'visible';
      const elapsed = previous ? now - previous.observedAt : 0;
      const clockNotAdvancing = Boolean(action && visible && previous?.visible && elapsed >= 4000 && elapsed <= 10000 && running && !action.paused && action.getEffectiveTimeScale() !== 0
        && previous?.clip === state.current && previous.time === action.time && previous.mixerTime === state.mixer.time);
      diagnosticClipObservations.set(key, { clip: state.current, time: action?.time ?? 0, mixerTime: state.mixer.time, observedAt: now, visible });
      return [{
        slot, current: state.current, activeForm: slot.startsWith('john') ? activeForm : undefined,
        mixerTime: round(state.mixer.time), mixerScale: state.mixer.timeScale,
        // Include faded/overlapping actions: these often explain a stuck pose.
        actions: Object.entries(state.actions).filter(([name, active]) => name === state.current || active.isRunning() && active.getEffectiveWeight() > .001).map(([name, active]) => ({
          name, time: round(active.time), duration: round(active.getClip().duration), scale: round(active.getEffectiveTimeScale()),
          weight: round(active.getEffectiveWeight()), enabled: active.enabled, paused: active.paused, running: active.isRunning(),
        })),
        attack: typeof state.attack === 'object' ? { clip: state.attack.clip ?? state.attack.animation, releaseReached: state.attack.releaseReached, impactReached: state.attack.impactReached, finished: state.attack.finished } : state.characterAttack ?? (state.isAttacking === undefined ? undefined : { active: state.isAttacking, impactReached: state.hasSwingImpact }),
        power: state.power ? { phase: state.power.phase, targetId: state.power.targetId } : undefined,
        deathRemainingMs: state.deathEndsAt === undefined ? undefined : Math.round(state.deathEndsAt - now),
        clockNotAdvancing: clockNotAdvancing || undefined,
      }];
    });
    return {
      id, character: group.userData.character, position: vector(group.position), visible: group.visible,
      modelLoadSettled: group.userData.characterModelLoadSettled,
      pendingClip: group.userData.pendingOrkkAnimation ?? group.userData.pendingSpectreAnimation ?? group.userData.pendingObiWanAttack ?? group.userData.pendingMerylinBoxAttack,
      pendingJohnCast: Boolean(group.userData.pendingJohnCast), pendingSpiritAttack: Boolean(group.userData.pendingJohnSpiritAttack),
      animations,
    };
  });
  const impactWaits = (kind: string, waits: Map<PlayerId, { callbacks: Array<() => void>; fallbackAt: number }>) => [...waits].map(([id, wait]) => ({ kind, id, callbacks: wait.callbacks.length, remainingMs: Math.round(wait.fallbackAt - now), overdue: now > wait.fallbackAt + 1000 || undefined }));
  const waits = [
    ...impactWaits('merylin-impact', merylinImpactWaits), ...impactWaits('obiwan-impact', obiWanAttackImpactWaits), ...impactWaits('orkk-impact', orkkAttackImpactWaits),
    ...[...johnCastWaits].map(([id, wait]) => ({ kind: 'john-cast', id, callbacks: wait.callbacks.length, released: wait.released, spirit: wait.spirit, remainingMs: Math.round(wait.fallbackReleaseAt - now), overdue: !wait.released && now > wait.fallbackReleaseAt + 1000 || undefined })),
    ...[...loganPowerWaits].map(([id, wait]) => ({ kind: 'logan-power', id, remainingMs: Math.round(wait.fallbackAt - now), overdue: now > wait.fallbackAt + 1000 || undefined })),
  ];
  const movement = [...movementAnimations].map(([id, motion]) => ({ id, ageMs: Math.round(now - motion.startedAt), durationMs: motion.duration, from: vector(motion.from), to: vector(motion.to), completed: motion.completed, overdue: !motion.completed && now > motion.startedAt + motion.duration + 1000 || undefined }));
  const signals = [
    ...characters.flatMap(character => character.animations.filter(animation => animation.clockNotAdvancing).map(animation => `${character.id}:${animation.slot}:clock-not-advancing`)),
    ...waits.filter(wait => wait.overdue).map(wait => `${wait.id}:${wait.kind}:overdue`),
    ...movement.filter(motion => motion.overdue).map(motion => `${motion.id}:movement:overdue`),
  ];
  const anomalyKey = signals.join('|');
  if (anomalyKey !== diagnosticAnomalyKey) {
    diagnosticAnomalyKey = anomalyKey;
    if (signals.length) debugRecorder.event('animation.anomaly', { signals, sampled: true });
  }
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  return {
    view: game.classList.contains('hidden') ? 'lobby' : 'match', mode, phase: gameState.phase, turn: gameState.turn, seat: localSeat,
    renderer: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, width: renderer.domElement.width, height: renderer.domElement.height, dpr: renderer.getPixelRatio(), programs: renderer.info.programs?.length ?? 0, pointLights: visiblePointLightCount(scene, camera), frameWork: frameWorkProfiler.snapshot() },
    heapBytes: memory?.usedJSHeapSize,
    characters,
    waits,
    movement,
    objectMovement: [...objectMovementAnimations].map(([id, movement]) => ({ id, animationId: movement.animationId, ageMs: Math.round(now - movement.startedAt), durationMs: movement.duration, delayMs: movement.delay, collided: movement.collided, released: movement.released })),
    effects: { projectiles: spellProjectileAnimations.length, firebolts: fireboltAnimations.length, moonwaves: moonwaveAnimations.length, repentFire: repentFireAnimations.length, logan: loganAttackVisuals.length, pendingDamage: [...pendingDamageVisuals].map(([id, damage]) => ({ id, count: damage.length })), queuedMovement: [...impactTriggeredCharacterMovements].map(([id, movements]) => ({ id, count: movements.length })), pendingDeaths: [...pendingDeathAnimationIds] },
    combat: { visualAttackId: activeCombatVisualAttackId, completedAttackId: completedCombatVisualAttackId, merylinImpact: merylinCombatImpactPending, obiwanImpact: obiWanCombatImpactPending, orkkImpact: orkkCombatImpactPending, johnImpact: johnCombatImpactPending, loganImpact: loganCombatImpactPending, deferredOrkk: deferredOrkkCombatAttack?.recallAnimationId, genericImpactRemainingMs: genericCombatImpactAt ? Math.round(genericCombatImpactAt - now) : undefined, postCombatRemainingMs: Math.max(0, Math.round(postCombatVisualNotBefore - now)) },
    pendingVisualIntents: { wizard: pendingOnlineWizardPowerVisualIntent?.kind, obiwan: pendingOnlineObiWanPowerVisualIntents.length, orkk: pendingOnlineOrkkVisualIntent?.animation, spectre: pendingOnlineSpectreVisualIntent?.animation },
  };
}
const developerPanel = createDeveloperPanel(() => {
  const connection = byId('connection');
  const onlineStatus = connection.classList.contains('reconnecting') ? 'Reconnecting'
    : connection.classList.contains('disconnected') ? 'Disconnected' : room ? 'Connected' : 'Lobby';
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  const currentSelection = selection.getSnapshot().context.selection;
  const frameWork = frameWorkProfiler.snapshot();
  return [
    ['Draw calls', renderer.info.render.calls.toLocaleString()],
    ['Triangles', renderer.info.render.triangles.toLocaleString()],
    ['Geometries / textures', `${renderer.info.memory.geometries} / ${renderer.info.memory.textures}`],
    ['HUD CPU p95 / max', `${frameWork.hud.p95Ms.toFixed(2)} / ${frameWork.hud.maxMs.toFixed(2)} ms`],
    ['Render CPU p95 / max', `${frameWork.renderSubmission.p95Ms.toFixed(2)} / ${frameWork.renderSubmission.maxMs.toFixed(2)} ms`],
    ['Shader programs / growth frames', `${renderer.info.programs?.length ?? 0} / ${frameWork.growthFrames}`],
    ['Long frames / forced layout max', frameWork.longFrames.supported ? `${frameWork.longFrames.count} / ${frameWork.longFrames.maxForcedStyleLayoutMs.toFixed(2)} ms` : 'API unavailable'],
    ['Render pixels / DPR', `${renderer.domElement.width} × ${renderer.domElement.height} / ${renderer.getPixelRatio().toFixed(2)}`],
    ['JS heap', memory ? `${(memory.usedJSHeapSize / 1048576).toFixed(0)} / ${(memory.jsHeapSizeLimit / 1048576).toFixed(0)} MiB` : 'Unavailable'],
    ['View / mode', `${game.classList.contains('hidden') ? 'Lobby' : 'Match'} / ${mode}`],
    ['Arena', visualArena().id],
    ['Turn / phase', game.classList.contains('hidden') ? '—' : `${gameState.turn} / ${gameState.phase}`],
    ['Active / local seat', `${game.classList.contains('hidden') ? '—' : gameState.activePlayerId} / ${localSeat ?? (mode === 'hotseat' ? 'Shared' : '—')}`],
    ['Connection', mode === 'online' ? onlineStatus : 'Local'],
    ['Room', room?.roomId ?? '—'],
    ['Selection', 'cardInstanceId' in currentSelection ? `${currentSelection.kind} · ${currentSelection.cardInstanceId}` : currentSelection.kind],
    ['Hover target', developerHoverTarget()],
  ];
}, {
  exportDump: () => { debugRecorder.sample(collectDiagnosticSample, true); void debugRecorder.exportDump(gameState); },
  markIssue: (comment) => { debugRecorder.sample(collectDiagnosticSample, true); return debugRecorder.markIssue(gameState, comment); },
  toggleRecording: () => { debugRecorder.toggleRecording(); resetDiagnosticObservations(); debugRecorder.state(gameState); },
  status: () => debugRecorder.status(),
});
let lastLongFrameEventAt = -Infinity;
frameWorkProfiler.observeLongFrames(
  () => !document.hidden && !game.classList.contains('hidden') && !isScenePrewarming(scene)
    && assetLoading.hidden && (developerPanel.visible || debugRecorder.recordingEnabled),
  frame => {
    const now = performance.now();
    if (now - lastLongFrameEventAt < 1000) return;
    lastLongFrameEventAt = now;
    debugRecorder.event('render.long-frame', frame);
  },
);
// Keep camera and visual-setting shortcuts documented in src/hotkeys.ts.
window.addEventListener('keydown', (event) => {
  if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select'))) return;
  if (event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && (event.code === 'KeyR' || event.code === 'KeyD')) {
    event.preventDefault();
    if (!event.repeat) {
      if (event.code === 'KeyR') {
        debugRecorder.toggleRecording();
        resetDiagnosticObservations();
        debugRecorder.state(gameState);
        notify(debugRecorder.status());
      } else {
        debugRecorder.sample(collectDiagnosticSample, true);
        void debugRecorder.exportDump(gameState);
      }
    }
    return;
  }
  if (document.querySelector<HTMLDialogElement>('#statisticsDialog')?.open) return;
  if (event.code === 'KeyD' && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) return;
  if (event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'KeyV' && !game.classList.contains('hidden')) {
    event.preventDefault();
    if (!event.repeat) void toggleVisualPolish();
    return;
  }
  if (event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'KeyB' && !game.classList.contains('hidden')) {
    event.preventDefault();
    if (!event.repeat) toggleFilmicToneMapping();
    return;
  }
  if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.code === 'KeyL' && !game.classList.contains('hidden') && visualArena().id === 'nagrand') {
    event.preventDefault();
    if (!event.repeat) toggleNagrandTextures();
    return;
  }
  if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.code === 'KeyB' && !game.classList.contains('hidden') && visualArena().id === 'nagrand') {
    event.preventDefault();
    if (!event.repeat) {
      nagrandLandEnabled = !nagrandLandEnabled;
      if (nagrandMountains) nagrandMountains.group.visible = nagrandLandEnabled;
      sizeArenaFloor(visualBoardWidth(), visualBoardHeight());
      notify(nagrandLandEnabled ? 'Land shown. Ctrl+B to hide.' : 'Land hidden. Ctrl+B to show.');
    }
    return;
  }
  const lightIncreaseHotkey = event.altKey && !event.ctrlKey && !event.metaKey && (event.key === '+' || event.code === 'Equal' || event.code === 'NumpadAdd');
  const lightDecreaseHotkey = event.altKey && !event.ctrlKey && !event.metaKey && (event.key === '-' || event.code === 'Minus' || event.code === 'NumpadSubtract');
  if (!event.repeat && !game.classList.contains('hidden') && (lightIncreaseHotkey || lightDecreaseHotkey)) {
    event.preventDefault();
    if (dawnArenaMode) adjustDawnLightLevel(lightIncreaseHotkey ? 1 : -1);
    else notify('Light-level adjustment is available in dawn lighting mode. Press Ctrl+K to enable it.');
    return;
  }
  if (event.ctrlKey && event.code === 'KeyK') {
    setDawnArenaMode(!dawnArenaMode);
    notify(dawnArenaMode ? `Dawn arena lighting enabled at ${Math.round(dawnLightLevel * 100)}%.` : 'Dark arena lighting restored.');
    event.preventDefault();
    return;
  }
  if (event.code === 'Home') {
    fitCameraToArena(visualBoardWidth(), visualBoardHeight(), true);
    cameraKeys.clear();
    notify('Camera angle and zoom reset to the arena.');
    event.preventDefault();
    return;
  }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'].includes(event.code)) {
    cameraKeys.add(event.code);
    event.preventDefault();
  }
});
window.addEventListener('keyup', (event) => {
  cameraKeys.delete(event.code);
  if (movementPreviewAltKeys.delete(event.code)) {
    event.preventDefault();
    updateMovementPathPreview();
  }
});
window.addEventListener('blur', () => {
  cameraKeys.clear();
  movementPreviewAltKeys.clear();
  updateMovementPathPreview();
  const touchIds = [...cameraTouches.keys()];
  cameraTouches.clear();
  touchCameraPan = false;
  for (const pointerId of touchIds) {
    if (renderer.domElement.hasPointerCapture(pointerId)) renderer.domElement.releasePointerCapture(pointerId);
  }
  if (cameraGrab) {
    const pointerId = cameraGrab.pointerId;
    cameraGrab = null;
    if (renderer.domElement.hasPointerCapture(pointerId)) renderer.domElement.releasePointerCapture(pointerId);
    renderer.domElement.style.cursor = 'grab';
  }
});
let previousFrameTime = performance.now();
const patchOfFlamesVisuals = new PatchOfFlamesVisuals();
scene.add(patchOfFlamesVisuals.group);
renderer.setAnimationLoop((time) => {
  const frameDeltaMs = time - previousFrameTime;
  const deltaSeconds = Math.min(frameDeltaMs / 1000, 0.05);
  previousFrameTime = time;
  // Loading owns the first render, including the time before prewarming begins.
  if (document.hidden || !assetLoading.hidden || game.classList.contains('hidden') || isScenePrewarming(scene)) return;
  const debugFrameStartedAt = developerPanel.visible || debugRecorder.recordingEnabled ? performance.now() : undefined;
  hologramShaderTime.value = time / 1000;
  patchOfFlamesVisuals.update(gameState, time, worldPosition, !game.classList.contains('hidden'));
  if (nagrandOuterRingGroup.visible) updateNagrandBrazierFire(time);
  if (cameraKeys.size > 0) cameraMotion.input(() => updateCameraMovement(deltaSeconds));
  cameraMotion.update(deltaSeconds);
  updateStormFillLight();
  updateTargetHighlights(time);
  updateMovementPathPreview();
  updateCharacterMovement(time);
  updateReplicatePullTethers(time);
  updateWizardLiftedTargets(time);
  updateObjectMovement(time);
  updateObjectImpactAnimations(time);
  updateSpellProjectiles(time);
  for (const [playerId, wait] of loganPowerWaits) {
    const group = dummyGroups.get(playerId);
    const state = group?.userData.wizardAnimation as WizardAnimationState | undefined;
    const raised = state?.powerRaised === true;
    // A valid clip must reach its raised pose even if playback is unusually slow.
    if (!raised && state?.current === 'Power' && state.deathEndsAt === undefined) continue;
    if (!raised && time < wait.fallbackAt && (state || group?.userData.characterModelLoadSettled === false)) continue;
    loganPowerWaits.delete(playerId);
    applyWizardPowerVisualIntent({ kind: 'resolve', playerId });
    wait.launch();
  }
  for (let i = loganAttackVisuals.length - 1; i >= 0; i--) {
    if (!loganAttackVisuals[i].update(time)) loganAttackVisuals.splice(i, 1);
  }
  if (pendingFlurryAttack && time >= pendingFlurryAttack.startsAt) {
    const startAttack = pendingFlurryAttack.start;
    pendingFlurryAttack = null;
    startAttack();
  }
  if (genericCombatImpactAt && time >= genericCombatImpactAt) {
    genericCombatImpactAt = 0;
    if (!merylinCombatImpactPending && !obiWanCombatImpactPending && !orkkCombatImpactPending && !johnCombatImpactPending && !loganCombatImpactPending) showMissedCombatCallout();
    syncBoard();
    if (!combatAnimationImpactPending()) {
      releaseCombatDamageVisuals();
      refreshCombatImpactUi();
    }
  }
  updateArcaneImpacts(deltaSeconds);
  updateCutThemLegsBlood(time);
  updateSweetPotatoEffects(time);
  updateStoicShellHealAnimations(time);
  updateManaConsumeAnimations(time);
  updateKamelot(time);
  updateBarbarian(time);
  updateWindwalker(time);
  updateCarian(time);
  updateCharacterFacing(deltaSeconds);
  const specialMovementPending = [...movementAnimations.values()].some(movement => movement.flip || movement.danceThrough);
  const effectsPending = combatAnimationImpactPending() || time < postCombatVisualNotBefore
    || finishingBlowVisualsActive(time) || Boolean(spellblockVisual || manaShieldVisual || oracleBlockVisual)
    || counterspellVisuals.length > 0 || loganAttackVisuals.length > 0;
  const holdIdle = effectIdleHoldActive(gameState.phase, postCombatIdleHoldActive, effectsPending, specialMovementPending);
  if (!effectsPending && !holdIdle) postCombatIdleHoldActive = false;
  dummyGroups.forEach((group, id) => {
    const body = group.children[0];
    const defeated = gameState.players[id]?.hp <= 0;
    if (group.userData.character === 'magician') {
      updateSwiftformVisual(group, !defeated && (isShizzleGliding(id) || shizzleVisuals.has(group)));
    }
    if (group.userData.character === 'spectre') {
      updateSpectreShadowCloak(group, !defeated && Boolean(gameState.players[id]?.spectreShadowCloakActive), deltaSeconds);
      const shadow = (gameState as GameState & { spectreShadow?: { casterId: PlayerId } | null }).spectreShadow;
      updateSpectreShadowFootMist(group, !defeated && shadow?.casterId === id && movementAnimations.has(id), deltaSeconds);
    }
    if (defeated) {
      movementAnimations.delete(id);
      if (group.userData.character === 'magician') updateWizardAnimation(group, false, deltaSeconds);
      if (group.userData.character === 'orkk') updateOrkkAnimation(group, id, false, deltaSeconds);
      if (group.userData.character === 'shinobi') updateObiWanAnimation(group, id, false, deltaSeconds, time);
      if (group.userData.character === 'john-christ') updateJohnAnimation(group, id, deltaSeconds);
      if (group.userData.character === 'merylin') updateMerylinAnimation(group, id, deltaSeconds, true);
      if (group.userData.character === 'kazka') updateKazkaAnimation(group, time, 'idle');
      if (group.userData.character === 'fyrebanks') updateFyrebanksAnimation(group, time, 'idle');
      body.position.y = 0;
      const ring = group.getObjectByName('TargetRing');
      if (ring) ring.visible = false;
      const proceduralDeath = proceduralDeathAnimations.get(id);
      if (proceduralDeath) {
        const progress = THREE.MathUtils.clamp((time - proceduralDeath.startedAt) / proceduralDeath.duration, 0, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        group.rotation.z = THREE.MathUtils.lerp(proceduralDeath.fromRotation, Math.PI / 2, eased);
        if (progress >= 1) proceduralDeathAnimations.delete(id);
      }
      return;
    }
    const movement = movementAnimations.get(id);
    group.userData.holdIdle = holdIdle;
    syncCharacterIdleHold(group, holdIdle);
    if (group.userData.character === 'fyrebanks') {
      const pending = gameState.pendingAttack;
      updateFyrebanksAnimation(group, time, pending?.attackerId === id ? 'attack' : pending?.defenderId === id ? 'defend' : 'idle');
    }
    const moving = Boolean(movement);
    const locomoting = moving && !movement?.teleport && !isCharacterSliding(movement, time);
    updateWizardAnimation(group, locomoting, deltaSeconds);
    updateObiWanAnimation(group, id, locomoting, deltaSeconds, time);
    if (group.userData.character === 'shinobi') {
      updateSwiftformVisual(group, obiWanHologramActive(group, id));
      updateObiWanLightsaberAnimation(group, deltaSeconds);
      updateObiWanLightsaberLightPosition(group);
    }
    const forcedMovement = movementAnimations.get(id)?.forced === true;
    if (group.userData.character === 'orkk') updateOrkkAnimation(group, id, locomoting && !forcedMovement, deltaSeconds);
    if (group.userData.character === 'spectre') updateSpectreAnimation(group, id, deltaSeconds);
    if (group.userData.character === 'john-christ') updateJohnAnimation(group, id, deltaSeconds);
    if (group.userData.character === 'merylin') {
      updateMerylinAnimation(group, id, deltaSeconds);
      syncMerylinSummonVisual(group, Boolean(gameState.players[id].merylinSummonActive), time);
    }
    syncCharacterIdleHold(group, holdIdle);
    if (group.userData.character === 'kazka') {
      const attack = gameState.pendingAttack;
      updateKazkaAnimation(group, time, attack?.attackerId === id ? 'attack' : attack?.defenderId === id ? 'defend' : 'idle');
    }
    animateFearSigil(group, time);
    const usesImportedAnimation = group.userData.character === 'magician' || group.userData.character === 'shinobi' || Boolean(group.userData.orkkAnimation) || Boolean(group.userData.spectreAnimation) || Boolean(group.userData.johnAnimation) || Boolean(group.userData.merylinAnimation);
    body.position.y = usesImportedAnimation ? 0 : holdIdle && !locomoting ? group.userData.character === 'wreckna' ? 0.2 : 0 : group.userData.character === 'wreckna' ? 0.2 + Math.sin(time * 0.0022 + (id === 'P1' ? 0 : 2)) * 0.075 : locomoting ? Math.abs(Math.sin(time * 0.012)) * 0.08 : Math.sin(time * 0.002 + (id === 'P1' ? 0 : 2)) * 0.035;
    const lichAura = group.getObjectByName('WrecknaLevitationAura');
    if (lichAura) { lichAura.rotation.z = time * 0.0007; lichAura.scale.setScalar(1 + Math.sin(time * 0.004) * 0.08); }
    if (group.userData.character === 'wreckna') {
      const pulse = 1 + Math.sin(time * 0.006) * 0.18;
      const mightLight = group.getObjectByName('WrecknaMightLight') as THREE.PointLight | undefined;
      if (mightLight?.visible) mightLight.intensity = 3.8 * pulse;
      const mantle = group.getObjectByName('WrecknaRitualMantle');
      if (mantle?.visible) { mantle.rotation.y = Math.sin(time * 0.0018) * 0.035; const mantleLight = mantle.getObjectByName('WrecknaMantleLight') as THREE.PointLight | undefined; if (mantleLight) mantleLight.intensity = 3.2 * pulse; }
      const wisdomCrownLight = group.getObjectByName('WrecknaWisdomCrownLight') as THREE.PointLight | undefined;
      if (wisdomCrownLight?.visible) wisdomCrownLight.intensity = 3.4 * pulse;
      const crownBand = group.getObjectByName('WrecknaCrownBand') as THREE.Mesh | undefined;
      const crownMaterial = crownBand?.material as THREE.MeshStandardMaterial | undefined;
      if (crownMaterial && crownMaterial.emissiveIntensity > 1) crownMaterial.emissiveIntensity = 3.8 * pulse;
      for (const eyeName of ['WrecknaEyeLeft', 'WrecknaEyeRight']) { const eye = group.getObjectByName(eyeName) as THREE.Mesh | undefined; const material = eye?.material as THREE.MeshStandardMaterial | undefined; if (material?.emissiveIntensity && material.emissiveIntensity > 1) material.emissiveIntensity = 5.2 * pulse; }
    }
    const shellAura = group.getObjectByName('StoicShellAura');
    if (shellAura?.visible) {
      const pulse = 1 + Math.sin(time * 0.0045) * 0.055;
      shellAura.scale.set(pulse, pulse * 1.02, pulse);
      shellAura.rotation.y = time * 0.00045;
      const light = shellAura.getObjectByName('StoicShellAuraLight') as THREE.PointLight | undefined;
      if (light) light.intensity = 2.8 + Math.sin(time * 0.006) * 0.7;
    }
    updateManaOrbAnimation(group, time);
    if (group.userData.character === 'fyrebanks') {
      const player = gameState.players[id];
      const visible = player.hp > 0 && !game.classList.contains('hidden');
      updatePyroChargeVisuals(group, player.pyroCharges ?? 0, time, visible);
      updateFlameWardVisuals(group, visible && player.flameWard && !player.flameWard.triggered ? player.flameWard.level : 0, time);
      const movement = movementAnimations.get(id);
      updatePyrodashVisuals(group, visible && Boolean(movement?.pyrodash && time >= movement.startedAt && time < movement.startedAt + movement.duration), time);
    }
    if (group.userData.character === 'orkk') updateOrkkRageCoreAnimation(group, time);
  });
  updateShizzleVisuals(time, deltaSeconds);
  objectGroups.forEach((group, objectId) => {
    if (group.userData.objectKind === 'spirit-guardian') updateSpiritGuardianVisuals(group, deltaSeconds);
    if (group.userData.spectreReplica) updateSpectreAnimation(group, undefined, deltaSeconds);
    const aura = group.getObjectByName('PhylacteryAura');
    if (aura) { aura.rotation.z = time * 0.0008; aura.scale.setScalar(1 + Math.sin(time * 0.004) * 0.08); }
    const lichIcon = group.getObjectByName('WrecknaTombLichIcon') as THREE.Sprite | undefined;
    if (lichIcon?.visible) {
      lichIcon.position.y = 3.05 + Math.sin(time * 0.0035) * 0.09;
      const pulse = 0.96 + Math.sin(time * 0.005) * 0.055;
      lichIcon.scale.set(0.72 * pulse, 0.72 * pulse, 1);
    }
    if (group.userData.spectreReplica && !objectMovementAnimations.has(objectId)) {
      const body = group.children[0];
      if (group.userData.spectreAnimation) {
        if (body) body.position.y = 0;
        group.scale.setScalar(SPECTRE_REPLICA_SCALE);
      } else {
        if (body) body.position.y = Math.sin(time * 0.0035) * 0.08;
        const pulse = 0.96 + Math.sin(time * 0.006) * 0.045;
        group.scale.set(
          SPECTRE_REPLICA_SCALE * pulse,
          SPECTRE_REPLICA_SCALE * (1 + Math.sin(time * 0.005) * 0.035),
          SPECTRE_REPLICA_SCALE * pulse,
        );
      }
    }
  });
  updateShadowTrail(spectreShadowTrailGroup, time / 1000);
  updateMerylinSwingImpacts(time);
  if (oracleBlockVisual && !oracleBlockVisual.update(time)) oracleBlockVisual = null;
  for (let index = oracleRevealVisuals.length - 1; index >= 0; index--) {
    if (!oracleRevealVisuals[index].update(time)) oracleRevealVisuals.splice(index, 1);
  }
  updateObiWanAttackImpacts(time);
  updateOrkkAttackImpacts(time);
  updateBlessingPresentationQueues(time);
  updateJohnCastProjectiles(time, frameDeltaMs);
  if (manaShieldVisual) {
    const { effect, defenderId, replicaId } = manaShieldVisual;
    const target = replicaId ? objectGroups.get(replicaId) : dummyGroups.get(defenderId);
    if (!effect.update(time, target?.position)) manaShieldVisual = null;
  }
  updateStoredManaShieldVisuals(time);
  if (spellblockVisual) {
    const { effect, defenderId, replicaId } = spellblockVisual;
    const target = replicaId ? objectGroups.get(replicaId) : dummyGroups.get(defenderId);
    if (!effect.update(time, target?.position)) spellblockVisual = null;
  }
  for (let i = counterspellVisuals.length - 1; i >= 0; i--) {
    const visual = counterspellVisuals[i];
    if (!visual.update(time)) {
      if (heldCounterspell === visual) heldCounterspell = null;
      counterspellVisuals.splice(i, 1);
    }
  }
  updateArcaneBarriers(time);
  updateFlurries(time);
  updateThorns(time);
  updateSwiftness(time, camera);
  updatePendingDeathAnimations(time);
  updateMatchEndPresentation(time);
  syncWeaverHolograms(time);
  animateHotPotato(time);
  animateQuestFlags(time);
  const hudStartedAt = debugFrameStartedAt === undefined ? 0 : performance.now();
  updateCharacterHealthBars();
  updateDamageVisuals(time);
  updatePerkUseLabels(time);
  updateCharacterCalloutBubbles(time);
  updateObjectCalloutBubbles(time);
  const hudMs = debugFrameStartedAt === undefined ? 0 : performance.now() - hudStartedAt;
  // Sky has infinite apparent distance: camera dolly must not move its stars.
  dawnSkyDome.position.copy(camera.position);
  desertAtmosphere.sky.position.copy(camera.position);
  stormAtmosphere.sky.position.copy(camera.position);
  dawnStarField.position.copy(camera.position);
  const programsBefore = renderer.info.programs?.length ?? 0;
  const renderStartedAt = debugFrameStartedAt === undefined ? 0 : performance.now();
  renderer.render(scene, camera);
  resumeMerylinBotAfterPresentation(time);
  if (debugFrameStartedAt !== undefined) {
    const work = frameWorkProfiler.record(hudMs, performance.now() - renderStartedAt, programsBefore, renderer.info.programs?.length ?? 0);
    if (work.programGrowth && time - lastShaderGrowthEventAt >= 1000) {
      lastShaderGrowthEventAt = time;
      debugRecorder.event('render.program-growth', { added: work.programGrowth, programs: work.programCount,
        renderSubmissionMs: Math.round(work.renderMs * 100) / 100, pointLights: visiblePointLightCount(scene, camera) });
    }
  }
  const workMs = debugFrameStartedAt === undefined ? 0 : performance.now() - debugFrameStartedAt;
  developerPanel.frame(time, workMs);
  debugRecorder.frame(time, workMs);
  debugRecorder.sample(collectDiagnosticSample);
});

function createCharacterHealthBar(playerId: PlayerId) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 64;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.name = 'CharacterHealthBar';
  sprite.scale.set(1.65, 0.275, 1);
  sprite.renderOrder = 110;
  sprite.userData.playerId = playerId;
  sprite.userData.healthKey = '';
  scene.add(sprite);
  characterHealthBars.set(playerId, sprite);
  return sprite;
}

const characterVisibleBounds = new THREE.Box3();
const characterBoundsVertex = new THREE.Vector3();
function visibleCharacterTop(character: THREE.Group) {
  const john = character.userData.johnAnimation as JohnAnimationState | undefined;
  if (john) return john.healthAnchor.getWorldPosition(characterBoundsVertex).y;
  const visualRoot = character.children[0] ?? character;
  const boundsSourceKey = visualRoot.children.map((child) => child.uuid).join(':');
  if (character.userData.healthBoundsSourceKey === boundsSourceKey && Number.isFinite(character.userData.healthVisualTopOffset)) {
    return character.position.y + Number(character.userData.healthVisualTopOffset);
  }
  character.updateWorldMatrix(true, true);
  characterVisibleBounds.makeEmpty();
  visualRoot.traverse((part) => {
    if (!(part instanceof THREE.Mesh) || !part.visible) return;
    let ancestor: THREE.Object3D | null = part.parent;
    while (ancestor && ancestor !== visualRoot) {
      if (!ancestor.visible) return;
      ancestor = ancestor.parent;
    }
    // Measure actual posed vertices once per model. Transforming a local AABB
    // overestimates the top of rotated meshes, especially Logan's long hat.
    const positions = part.geometry.getAttribute('position');
    if (!positions) return;
    if (part instanceof THREE.SkinnedMesh) part.skeleton.update();
    for (let index = 0; index < positions.count; index++) {
      part.getVertexPosition(index, characterBoundsVertex).applyMatrix4(part.matrixWorld);
      characterVisibleBounds.expandByPoint(characterBoundsVertex);
    }
  });
  const top = characterVisibleBounds.isEmpty() ? character.position.y + 2.8 : characterVisibleBounds.max.y;
  character.userData.healthBoundsSourceKey = boundsSourceKey;
  character.userData.healthVisualTopOffset = top - character.position.y;
  return top;
}

function updateCharacterHealthBars(refreshContents = false) {
  const deferCombatRefresh = combatImpactUiDeferred();
  const playerIds = new Set(Object.keys(gameState.players) as PlayerId[]);
  characterHealthBars.forEach((sprite, playerId) => {
    if (playerIds.has(playerId)) return;
    scene.remove(sprite);
    const material = sprite.material as THREE.SpriteMaterial;
    material.map?.dispose();
    material.dispose();
    characterHealthBars.delete(playerId);
  });
  playerIds.forEach((playerId) => {
    const player = gameState.players[playerId];
    const character = dummyGroups.get(playerId);
    const sprite = characterHealthBars.get(playerId) ?? createCharacterHealthBar(playerId);
    const displayedHp = deferCombatRefresh && sprite.userData.healthKey
      ? Number(String(sprite.userData.healthKey).split('/')[0])
      : player.hp;
    sprite.visible = healthBarsVisible && displayedHp > 0 && Boolean(character?.visible);
    if (!character) return;
    sprite.position.copy(character.position);
    const minimumTopOffset = player.character === 'shinobi' ? 2.35 : player.character === 'spectre' ? 2.45 : 0;
    const measuredTop = visibleCharacterTop(character);
    const characterTop = Math.max(measuredTop, character.position.y + minimumTopOffset);
    // Tune each silhouette independently: Logan's measured top leaves a large
    // projected gap, while Orkk needs extra room above his helmet.
    const headClearance = player.character === 'magician' ? -0.85
      : player.character === 'orkk' ? 0.8
        : player.character === 'merylin' ? -0.67
          : 0.28;
    sprite.position.y = characterTop + headClearance;
    if ((deferCombatRefresh || !refreshContents) && sprite.userData.healthKey) return;
    const healthKey = `${player.hp}/${player.maxHp}`;
    if (sprite.userData.healthKey === healthKey) return;
    sprite.userData.healthKey = healthKey;
    const material = sprite.material as THREE.SpriteMaterial;
    const canvas = material.map!.image as HTMLCanvasElement;
    const context = canvas.getContext('2d')!;
    const ratio = THREE.MathUtils.clamp(player.hp / Math.max(1, player.maxHp), 0, 1);
    const fill = playerUiColor(playerId);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.shadowColor = 'rgba(0, 0, 0, 0.55)';
    context.shadowBlur = 6;
    context.shadowOffsetY = 3;
    context.fillStyle = 'rgba(10, 17, 22, 0.94)';
    context.beginPath();
    context.roundRect(8, 17, 368, 30, 9);
    context.fill();
    context.shadowColor = 'transparent';
    context.strokeStyle = 'rgba(225, 237, 242, 0.28)';
    context.lineWidth = 2;
    context.stroke();
    context.save();
    context.beginPath();
    context.roundRect(13, 22, 358, 20, 5);
    context.clip();
    context.fillStyle = 'rgba(255, 255, 255, 0.07)';
    context.fillRect(13, 22, 358, 20);
    if (ratio > 0) {
      context.fillStyle = fill;
      context.fillRect(13, 22, 358 * ratio, 20);
      const sheen = context.createLinearGradient(0, 22, 0, 42);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
      sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.2)');
      context.fillStyle = sheen;
      context.fillRect(13, 22, 358 * ratio, 20);
    }
    context.restore();
    material.map!.needsUpdate = true;
  });
  updateOverheadStatusRows(refreshContents && !deferCombatRefresh);
}

const overheadStatusScreenPosition = new THREE.Vector3();
const overheadStatusCameraDirection = new THREE.Vector3();
const overheadStatusCameraOffset = new THREE.Vector3();
function updateOverheadStatusRows(refreshContents = false) {
  const playerIds = new Set(Object.keys(gameState.players) as PlayerId[]);
  overheadStatusRows.forEach((row, playerId) => {
    if (playerIds.has(playerId)) return;
    overlayMeasurements.forget(row);
    row.remove();
    overheadStatusRows.delete(playerId);
    overheadStatusBounds.delete(playerId);
  });
  playerIds.forEach((playerId) => {
    const player = gameState.players[playerId];
    const character = dummyGroups.get(playerId);
    const healthBar = characterHealthBars.get(playerId);
    let row = overheadStatusRows.get(playerId);
    if (!row) {
      row = document.createElement('div');
      row.className = 'overhead-character-statuses';
      row.style.setProperty('--player-color', playerUiColor(playerId));
      overheadStatusLayer.appendChild(row);
      overlayMeasurements.observe(row);
      overheadStatusRows.set(playerId, row);
      refreshContents = true;
    }
    if (refreshContents) {
      const statusHtml = playerStatusIcons(player);
      const failedIcon = Array.from(row.querySelectorAll<HTMLImageElement>('img.game-icon'))
        .some((icon) => icon.complete && icon.naturalWidth === 0);
      if (row.dataset.statusHtml !== statusHtml || failedIcon) {
        row.dataset.statusHtml = statusHtml;
        row.innerHTML = statusHtml;
      }
    }
    const visible = healthBarsVisible && Boolean(character?.visible) && Boolean(healthBar?.visible) && row.childElementCount > 0;
    row.classList.toggle('hidden', !visible);
    if (!visible || !healthBar) { overheadStatusBounds.delete(playerId); return; }
    overheadStatusScreenPosition.copy(healthBar.position).project(camera);
    const screenX = Math.round((overheadStatusScreenPosition.x * 0.5 + 0.5) * renderedBoardWidth);
    const screenY = Math.round((-overheadStatusScreenPosition.y * 0.5 + 0.5) * renderedBoardHeight);
    row.style.setProperty('--overhead-x', `${screenX}px`);
    row.style.setProperty('--overhead-y', `${screenY}px`);
    camera.getWorldDirection(overheadStatusCameraDirection);
    const cameraDepth = Math.max(0.1, overheadStatusCameraOffset.copy(healthBar.position).sub(camera.position).dot(overheadStatusCameraDirection));
    const pixelsPerWorldUnit = renderedBoardHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * cameraDepth);
    const scale = THREE.MathUtils.clamp(pixelsPerWorldUnit * 0.46 / 64, 0.28, 1.15);
    row.style.setProperty('--overhead-scale', String(scale));
    row.style.setProperty('--overhead-inverse-scale', String(1 / scale));
    const bounds = overlayMeasurements.statusBounds(row, screenX, screenY, scale);
    if (bounds) overheadStatusBounds.set(playerId, bounds);
    else overheadStatusBounds.delete(playerId);
  });
}

function floatingNumberOrigin(playerId: PlayerId, laneSpacing = 0.68) {
  const occupiedLanes = new Set(damageNumbers.filter((entry) => entry.playerId === playerId).map((entry) => entry.lane));
  let lane = 0;
  while (occupiedLanes.has(lane)) lane += 1;
  const laneDirection = lane % 2 === 1 ? 1 : -1;
  const laneDistance = Math.ceil(lane / 2) * laneSpacing;
  const screenRight = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  const origin = (dummyGroups.get(playerId)?.position ?? worldPosition(gameState.players[playerId].position)).clone();
  origin.y += 2.25 + Math.ceil(lane / 2) * 0.08;
  origin.addScaledVector(screenRight, laneDirection * laneDistance);
  return { lane, origin };
}

function spawnDamageVisual(playerId: PlayerId, amount: number, collision: boolean, fatal = false, effect = false) {
  const startedAt = performance.now();
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.font = "900 76px 'Barlow Condensed', Arial"; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.lineWidth = 12; context.strokeStyle = effect ? 'rgba(31,7,48,.96)' : 'rgba(35,0,0,.95)'; context.strokeText(`-${amount}`, 128, 66);
  context.fillStyle = effect ? '#d88cff' : '#ff635f'; context.fillText(`-${amount}`, 128, 66);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
  const { lane, origin } = floatingNumberOrigin(playerId);
  sprite.position.copy(origin); sprite.scale.set(1.25, 0.63, 1); sprite.renderOrder = 100; scene.add(sprite);
  damageNumbers.push({ sprite, playerId, lane, startedAt, origin });
  const damagedGroup = dummyGroups.get(playerId);
  if (startedAt < Number(damagedGroup?.userData.repentDamagePending ?? 0)) {
    damagedGroup!.userData.repentSpiritNotBefore = startedAt + 550;
    delete damagedGroup!.userData.repentDamagePending;
  }
  // Damage counters are the presentation's canonical hit moment. Refresh both
  // board and HUD vitals in this same frame after combat's deferred state opens.
  refreshCombatImpactUi();
  if (collision) impactAnimations.set(playerId, startedAt);
  if (fatal) {
    const group = dummyGroups.get(playerId);
    if (group?.userData.characterModelLoadSettled !== false) {
      playAvailableDeathAnimation(playerId, startedAt);
      pendingDeathAnimationIds.delete(playerId);
    }
  }
}

function refreshCombatImpactUi() {
  updateCharacterHealthBars(true);
  const hudPlayerIds = hudSeatPlayerIds();
  renderFighter(hudPlayerIds[0], 'p1Stats', 'left');
  renderFighter(hudPlayerIds[1], 'p2Stats', 'right');
  if (hudPlayerIds[2]) renderFighter(hudPlayerIds[2], 'p3Stats', 'right');
}

function spawnHealingVisual(playerId: PlayerId, amount: number) {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.font = "900 76px 'Barlow Condensed', Arial"; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.lineWidth = 12; context.strokeStyle = 'rgba(0,35,12,.95)'; context.strokeText(`+${amount}`, 128, 66);
  context.fillStyle = '#62f58b'; context.fillText(`+${amount}`, 128, 66);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
  const { lane, origin } = floatingNumberOrigin(playerId);
  sprite.position.copy(origin); sprite.scale.set(1.25, 0.63, 1); sprite.renderOrder = 100; scene.add(sprite);
  damageNumbers.push({ sprite, playerId, lane, startedAt: performance.now(), origin });
}

function spawnEffectMessage(playerId: PlayerId, text: string, tone: 'positive' | 'negative' | 'blessing') {
  const occupiedSlots = new Set(statEffectBubbles.filter((entry) => entry.playerId === playerId).map((entry) => entry.slot));
  let slot = 0;
  while (occupiedSlots.has(slot)) slot += 1;
  const element = document.createElement('div');
  element.className = `stat-effect-bubble ${tone}`;
  element.textContent = text;
  overheadStatusLayer.appendChild(element);
  overlayMeasurements.observe(element);
  statEffectBubbles.push({ element, playerId, slot, startedAt: performance.now() });
}

function spawnStatEffectVisual(playerId: PlayerId, amount: number, stat: 'MOV' | 'ATT' | 'DEF') {
  if (!amount) return;
  const positive = amount > 0;
  spawnEffectMessage(playerId, `${positive ? '+' : '−'}${Math.abs(amount)} ${stat}`, positive ? 'positive' : 'negative');
}

const characterCalloutScreenPosition = new THREE.Vector3();
function spawnCharacterCalloutBubble(playerId: PlayerId, text: 'Dash' | 'Slide' | 'Fall' | 'Attack blocked' | 'Combat forfeited' | '+1 Range' | 'Missed', worldPosition?: THREE.Vector3) {
  const element = document.createElement('div');
  element.className = `character-callout-bubble ${text.toLowerCase()}`;
  element.style.setProperty('--player-color', playerUiColor(playerId));
  element.textContent = text;
  overheadStatusLayer.appendChild(element);
  const now = performance.now();
  const movement = movementAnimations.get(playerId);
  const slideDelay = text === 'Slide' && movement?.slideStartsAtMs !== undefined
    ? Math.max(0, movement.startedAt + movement.slideStartsAtMs - now)
    : 0;
  const queuedForPlayer = characterCalloutBubbles.filter((bubble) => bubble.playerId === playerId).length;
  characterCalloutBubbles.push({ element, playerId, startedAt: now, delay: slideDelay + queuedForPlayer * 120, worldPosition });
}

function showMissedCombatCallout() {
  const missed = missedCombatCallout;
  if (!missed) return;
  missedCombatCallout = null;
  spawnCharacterCalloutBubble(missed.defenderId, 'Missed', worldPosition(missed.from).add(new THREE.Vector3(0, 2, 0)));
}

function startManaShieldVisual(position: THREE.Vector3, time: number, height: number) {
  const effect = manaShieldPool.acquire();
  effect.start(scene, position, time, height);
  return effect;
}

function updateStoredManaShieldVisuals(time: number) {
  for (const [id, effect] of storedManaShieldVisuals) {
    const player = gameState.players[id];
    if (game.classList.contains('hidden') || !player || player.hp <= 0 || (player.manaShieldAbsorption ?? 0) <= 0) {
      effect.stop();
      storedManaShieldVisuals.delete(id);
    }
  }
  if (game.classList.contains('hidden')) return;
  for (const player of Object.values(gameState.players)) {
    if (player.hp <= 0 || (player.manaShieldAbsorption ?? 0) <= 0) continue;
    const target = dummyGroups.get(player.id);
    if (!target) continue;
    let effect = storedManaShieldVisuals.get(player.id);
    if (!effect) {
      const height = Math.max(2.2, visibleCharacterTop(target) - target.position.y + 0.2);
      effect = startManaShieldVisual(target.position, time, height);
      storedManaShieldVisuals.set(player.id, effect);
    }
    effect.root.visible = target.visible && manaShieldVisual?.defenderId !== player.id;
    effect.update(time, target.position);
  }
}

function updateCharacterCalloutBubbles(time: number) {
  for (let index = characterCalloutBubbles.length - 1; index >= 0; index--) {
    const bubble = characterCalloutBubbles[index];
    const elapsed = time - bubble.startedAt - bubble.delay;
    if (elapsed >= CHARACTER_CALLOUT_DURATION_MS) {
      bubble.element.remove();
      characterCalloutBubbles.splice(index, 1);
      continue;
    }
    const group = dummyGroups.get(bubble.playerId);
    const healthBar = characterHealthBars.get(bubble.playerId);
    if ((!bubble.worldPosition && (!group?.visible || !healthBar)) || elapsed < 0) {
      bubble.element.classList.add('hidden');
      continue;
    }
    const progress = THREE.MathUtils.clamp(elapsed / CHARACTER_CALLOUT_DURATION_MS, 0, 1);
    const opacity = progress < 0.08 ? progress / 0.08 : 1 - THREE.MathUtils.smoothstep(progress, 0.28, 1);
    characterCalloutScreenPosition.copy(bubble.worldPosition ?? healthBar!.position).project(camera);
    const onScreen = characterCalloutScreenPosition.z >= -1 && characterCalloutScreenPosition.z <= 1;
    bubble.element.classList.toggle('hidden', !onScreen);
    const projectedY = (-characterCalloutScreenPosition.y * 0.5 + 0.5) * renderedBoardHeight;
    const statusTop = overheadStatusBounds.get(bubble.playerId)?.top ?? projectedY;
    positionOverlay(bubble.element, (characterCalloutScreenPosition.x * 0.5 + 0.5) * renderedBoardWidth + Math.sin(progress * Math.PI * 2) * 3, Math.min(projectedY, statusTop));
    bubble.element.style.setProperty('--bubble-rise', `${4 + progress * 34}px`);
    bubble.element.style.opacity = String(THREE.MathUtils.clamp(opacity, 0, 1));
  }
}

const objectCalloutBounds = new THREE.Box3();
const objectCalloutScreenPosition = new THREE.Vector3();
function spawnObjectCalloutBubble(objectId: string, text: string, delay = 0) {
  const group = objectGroups.get(objectId);
  if (!group) return;
  group.updateWorldMatrix(true, true);
  objectCalloutBounds.setFromObject(group);
  const anchorOffsetY = objectCalloutBounds.isEmpty() ? 1.2 : Math.max(0.5, objectCalloutBounds.max.y - group.position.y + 0.15);
  const element = document.createElement('div');
  element.className = 'character-callout-bubble object-callout-bubble';
  element.style.setProperty('--player-color', '#79ffe1');
  element.textContent = text;
  overheadStatusLayer.appendChild(element);
  objectCalloutBubbles.push({ element, objectId, startedAt: performance.now(), delay, anchorOffsetY, worldPosition: group.position.clone() });
}

function updateObjectCalloutBubbles(time: number) {
  for (let index = objectCalloutBubbles.length - 1; index >= 0; index--) {
    const bubble = objectCalloutBubbles[index];
    const elapsed = time - bubble.startedAt - bubble.delay;
    if (elapsed >= OBJECT_CALLOUT_DURATION_MS) {
      bubble.element.remove();
      objectCalloutBubbles.splice(index, 1);
      continue;
    }
    const group = objectGroups.get(bubble.objectId);
    if (elapsed < 0 || (group && !group.visible)) {
      bubble.element.classList.add('hidden');
      continue;
    }
    if (group) bubble.worldPosition.copy(group.position);
    const progress = THREE.MathUtils.clamp(elapsed / OBJECT_CALLOUT_DURATION_MS, 0, 1);
    const opacity = progress < 0.06 ? progress / 0.06 : 1 - THREE.MathUtils.smoothstep(progress, 0.5, 1);
    objectCalloutScreenPosition.copy(bubble.worldPosition);
    objectCalloutScreenPosition.y += bubble.anchorOffsetY;
    objectCalloutScreenPosition.project(camera);
    const onScreen = objectCalloutScreenPosition.z >= -1 && objectCalloutScreenPosition.z <= 1;
    bubble.element.classList.toggle('hidden', !onScreen);
    const bubbleRise = 4 + progress * 34;
    const viewportWidth = renderedBoardWidth;
    const viewportHeight = renderedBoardHeight;
    const projectedLeft = (objectCalloutScreenPosition.x * 0.5 + 0.5) * viewportWidth + Math.sin(progress * Math.PI * 2) * 3;
    const projectedTop = (-objectCalloutScreenPosition.y * 0.5 + 0.5) * viewportHeight;
    // Tall Columns can project their top beyond the board viewport. Keep their
    // callout inside the visible play area instead of letting it render above it.
    positionOverlay(bubble.element, THREE.MathUtils.clamp(projectedLeft, 64, Math.max(64, viewportWidth - 64)), THREE.MathUtils.clamp(projectedTop, 24 + bubbleRise, Math.max(24 + bubbleRise, viewportHeight - 12)));
    bubble.element.style.setProperty('--bubble-rise', `${bubbleRise}px`);
    bubble.element.style.opacity = String(THREE.MathUtils.clamp(opacity, 0, 1));
  }
}

function spawnTeleportSquareVisual(cell: Cell) {
  const material = new THREE.MeshBasicMaterial({ color: 0x77e8ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.92, 48), material);
  ring.position.copy(worldPosition(cell)); ring.position.y += 0.1; ring.rotation.x = -Math.PI / 2; ring.renderOrder = 90;
  scene.add(ring);
  const startedAt = performance.now();
  const animateTeleport = () => {
    const progress = (performance.now() - startedAt) / 720;
    if (progress >= 1) {
      scene.remove(ring); ring.geometry.dispose(); material.dispose(); return;
    }
    const pulse = 0.75 + Math.sin(progress * Math.PI) * 0.7;
    ring.scale.setScalar(pulse);
    material.opacity = 0.9 * (1 - progress);
    requestAnimationFrame(animateTeleport);
  };
  requestAnimationFrame(animateTeleport);
}

function updateDamageVisuals(time: number) {
  impactAnimations.forEach((startedAt, playerId) => {
    const body = dummyGroups.get(playerId)?.children[0]; if (!body) return;
    const progress = (time - startedAt) / 520;
    if (progress >= 1) { body.position.x = 0; body.rotation.y = 0; impactAnimations.delete(playerId); return; }
    const strength = (1 - progress) * 0.13;
    body.position.x = Math.sin(progress * Math.PI * 10) * strength;
    body.rotation.y = Math.sin(progress * Math.PI * 8) * strength * 1.8;
  });
  for (let index = damageNumbers.length - 1; index >= 0; index--) {
    const entry = damageNumbers[index]; const progress = (time - entry.startedAt) / 1400;
    if (progress >= 1) {
      scene.remove(entry.sprite); (entry.sprite.material.map as THREE.Texture | null)?.dispose(); entry.sprite.material.dispose(); damageNumbers.splice(index, 1); continue;
    }
    entry.sprite.position.copy(entry.origin); entry.sprite.position.y += progress * 1.15;
    entry.sprite.position.x += Math.sin(progress * Math.PI) * 0.18;
    entry.sprite.material.opacity = 1 - Math.max(0, (progress - 0.55) / 0.45);
  }
  for (let index = statEffectBubbles.length - 1; index >= 0; index--) {
    const entry = statEffectBubbles[index];
    const progress = (time - entry.startedAt) / STAT_EFFECT_BUBBLE_DURATION_MS;
    if (progress >= 1) {
      overlayMeasurements.forget(entry.element);
      entry.element.remove();
      statEffectBubbles.splice(index, 1);
      continue;
    }
    const healthBar = characterHealthBars.get(entry.playerId);
    const character = dummyGroups.get(entry.playerId);
    if (!healthBar || !character?.visible) {
      entry.element.classList.add('hidden');
      continue;
    }
    perkLabelScreenPosition.copy(healthBar.position).project(camera);
    const onScreen = perkLabelScreenPosition.z >= -1 && perkLabelScreenPosition.z <= 1;
    entry.element.classList.toggle('hidden', !onScreen);
    if (!onScreen) continue;
    const projectedX = (perkLabelScreenPosition.x * 0.5 + 0.5) * renderedBoardWidth;
    const projectedY = (-perkLabelScreenPosition.y * 0.5 + 0.5) * renderedBoardHeight;
    const statusRect = overheadStatusBounds.get(entry.playerId);
    const rightEdge = statusRect ? statusRect.right : projectedX + 34;
    const leftEdge = statusRect ? statusRect.left : projectedX - 34;
    const anchorY = statusRect ? statusRect.top + statusRect.height / 2 : projectedY - 20;
    const useLeft = rightEdge + 12 + (overlayMeasurements.width(entry.element) || (entry.element.textContent?.length ?? 0) * 12) > renderedBoardWidth - 8;
    const slotBand = entry.slot === 0 ? 0 : (entry.slot % 2 === 1 ? -1 : 1) * Math.ceil(entry.slot / 2);
    entry.element.classList.toggle('left', useLeft);
    positionOverlay(entry.element, useLeft ? leftEdge - 12 : rightEdge + 12, anchorY + slotBand * 23 - progress * 34);
    entry.element.style.opacity = String(1 - Math.max(0, (progress - 0.55) / 0.45));
  }
}

function spawnMindBlastImpact(event: { id: string; casterId: PlayerId; to: Cell }) {
  const position = worldPosition(event.to).add(new THREE.Vector3(0, 1.85, 0));
  const mesh = createMindBlast();
  mesh.position.copy(position);
  scene.add(mesh);
  spellProjectileAnimations.push({ animationId: event.id, mesh, points: [position, position], startedAt: performance.now(), duration: 820, delay: 0, casterId: event.casterId });
}

function spawnJohnFireImpact(event: { id: string; style?: string; to: Cell; targetId?: string }) {
  const cleanseImmolate = event.style === 'cleanse-immolate';
  const group = new THREE.Group();
  group.name = cleanseImmolate ? 'CleanseImmolate' : 'RepentHolyFire';
  const targetGroup = event.targetId
    ? dummyGroups.get(event.targetId as PlayerId) ?? objectGroups.get(event.targetId)
    : undefined;
  if (targetGroup) {
    targetGroup.add(group);
    group.position.set(0, 0.08, 0);
  } else {
    group.position.copy(worldPosition(event.to)); group.position.y += 0.08;
    scene.add(group);
  }
  const flames: THREE.Mesh[] = [];
  const flameCount = cleanseImmolate ? 7 : 9;
  for (let index = 0; index < flameCount; index++) {
    const angle = index / flameCount * Math.PI * 2;
    const radius = cleanseImmolate ? 0.3 + (index % 2) * 0.08 : index % 3 === 0 ? 0.16 : 0.48;
    const material = new THREE.MeshStandardMaterial({
      color: cleanseImmolate ? (index % 2 ? 0xff9d2e : 0xffe3a0) : (index % 2 ? 0xffd84d : 0xfff3a0),
      emissive: cleanseImmolate ? (index % 2 ? 0xff3000 : 0xff8a00) : (index % 2 ? 0xff7a00 : 0xffd83d),
      emissiveIntensity: cleanseImmolate ? 5 : 4,
      transparent: true,
      opacity: .9,
    });
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(cleanseImmolate ? 0.13 + (index % 3) * 0.025 : 0.16 + (index % 3) * 0.035, cleanseImmolate ? 0.72 + (index % 3) * 0.13 : 0.9 + (index % 4) * 0.17, 8),
      material,
    );
    flame.position.set(Math.cos(angle) * radius, flame.geometry.parameters.height / 2, Math.sin(angle) * radius);
    flame.rotation.z = Math.sin(angle) * .12; flame.rotation.x = Math.cos(angle) * .12;
    flame.userData.baseY = flame.position.y;
    group.add(flame); flames.push(flame);
  }
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(cleanseImmolate ? 0.42 : 0.52, cleanseImmolate ? 0.035 : 0.05, 8, 32),
    new THREE.MeshBasicMaterial({ color: cleanseImmolate ? 0xff5a12 : 0xffbf32, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);
  const light = new THREE.PointLight(cleanseImmolate ? 0xff5a18 : 0xffc33d, cleanseImmolate ? 4.2 : 5, cleanseImmolate ? 4 : 5);
  light.position.y = 1; group.add(light);
  holyFireAnimations.push({ animationId: event.id, group, flames, ring, startedAt: performance.now(), duration: cleanseImmolate ? 1450 : 2000, style: cleanseImmolate ? 'cleanse-immolate' : 'holy-fire' });
}

function startFireSpellVisual(event: SpellProjectile) {
  const absorbing = event.style === 'absorb-flames';
  const ward = event.style === 'flame-ward';
  const from = worldPosition(event.from).add(new THREE.Vector3(0, ward ? 3.25 : absorbing ? .35 : 1.25, 0));
  const to = worldPosition(event.to).add(new THREE.Vector3(0, 1.25, 0));
  const caster = dummyGroups.get(event.casterId);
  if (caster && !absorbing) caster.rotation.y = characterFacingRotation(caster, to.x - from.x, to.z - from.z);
  const route = absorbing ? event.path.map((cell, index) => worldPosition(cell).add(new THREE.Vector3(0, index === event.path.length - 1 ? 1.25 : .35, 0))) : undefined;
  const afterImpact = event.afterProjectileId ? fireboltAnimations.find((entry) => entry.animationId === event.afterProjectileId)?.visual.impactAt ?? 0 : 0;
  const visual = new FireboltVisual(from, to, Math.max(performance.now(), afterImpact), absorbing ? .5 : event.style === 'fireball' || event.style === 'pyro-discharge' ? 1.4 : 1, route, absorbing, ward ? event.flameWardLevel ?? 1 : 0);
  scene.add(visual.group);
  fireboltAnimations.push({ animationId: event.id, visual, followTargetId: ward ? event.targetId : undefined });
}

function startResolvedFireSpell(previous: GameState, current: GameState) {
  const targeting = (previous as GameState & { fireball?: { source?: 'fireball' | 'firebolt' } | null }).fireball;
  if (previous.phase !== 'choosing-fireball-target' || !targeting) return;
  const previousIds = new Set((previous.spellProjectiles ?? []).map((event) => event.id));
  const fireSpell = current.spellProjectiles?.find((event) => (event.style === 'fireball' || event.style === 'firebolt') && !previousIds.has(event.id));
  if (!fireSpell) return;
  // Start at the resolved command/state transition. The general board sync can
  // run later and must not consume or replay this same cast.
  processedSpellProjectiles.add(fireSpell.id);
  startFireSpellVisual(fireSpell);
}

function syncSpellProjectiles() {
  const lightningHops = new Map<PlayerId, number>();
  const queuedAt = performance.now();
  for (const event of gameState.spellProjectiles ?? []) {
    if (processedSpellProjectiles.has(event.id)) continue;
    if (event.style === 'moonwave' && gameState.combatReveal) continue;
    if (event.style === 'lightning' && (gameState.combatReveal || combatAnimationImpactPending())) continue;
    if ((event.style === 'holy-fire' || event.style === 'cleanse-immolate' || event.style === 'repent-fire')
      && (gameState.combatReveal || combatRevealWasVisible || combatAnimationImpactPending() || johnCastWaits.has(event.casterId))) continue;
    if (event.style === 'mind-blast') {
      const caster = gameState.players[event.casterId];
      if (caster && johnUsesCastOverhead(caster.character, caster.spiritForm)) {
        if (pendingMindBlastCastEvents.has(event.id)) continue;
        pendingMindBlastCastEvents.add(event.id);
        const target = worldPosition(event.to).add(new THREE.Vector3(0, 1.25, 0));
        const casterGroup = dummyGroups.get(event.casterId);
        if (casterGroup) casterGroup.rotation.y = characterFacingRotation(casterGroup, target.x - casterGroup.position.x, target.z - casterGroup.position.z);
        playJohnCast(event.casterId, target, () => {
          pendingMindBlastCastEvents.delete(event.id);
          processedSpellProjectiles.add(event.id);
          spawnMindBlastImpact(event);
        }, undefined, 'mind-blast', { projectile: false, releaseSeconds: JOHN_MIND_BLAST_IMPACT_SECONDS });
        continue;
      }
      processedSpellProjectiles.add(event.id);
      spawnMindBlastImpact(event);
      continue;
    }
    processedSpellProjectiles.add(event.id);
    if (event.style === 'fireball' || event.style === 'firebolt' || event.style === 'absorb-flames' || event.style === 'pyro-discharge' || event.style === 'flame-ward') {
      startFireSpellVisual(event);
      continue;
    }
    if (event.style === 'lightning') {
      const from = worldPosition(event.from).add(new THREE.Vector3(0, 1.25, 0));
      const to = worldPosition(event.to).add(new THREE.Vector3(0, 1.25, 0));
      const hop = lightningHops.get(event.casterId) ?? 0;
      lightningHops.set(event.casterId, hop + 1);
      const mesh = createChainLightning(from, to);
      mesh.visible = false;
      scene.add(mesh);
      if (gameState.objectPushAnimations.some((impact) => impact.destroy && impact.triggerAnimationId === event.id)) {
        destructionRouteProgress.set(event.id, 0);
      }
      spellProjectileAnimations.push({ animationId: event.id, mesh, points: [from, to], startedAt: queuedAt, duration: CHAIN_LIGHTNING_STRIKE_MS, delay: hop * CHAIN_LIGHTNING_STRIKE_MS, casterId: event.casterId, lightning: true });
      continue;
    }
    if (event.style === 'moonwave') {
      const points = [event.from, ...event.path].map((cell) => {
        const point = worldPosition(cell);
        point.y += 0.3;
        return point;
      });
      if (event.path.length > 0) {
        const wave = createMoonlightWave();
        wave.visible = false;
        wave.position.copy(points[0]); scene.add(wave);
        const group = dummyGroups.get(event.casterId);
        const state = group?.userData.merylinAnimation as MerylinAnimation | undefined;
        // Box/combat already started the swing. Wall targets need one as well.
        if (!merylinImpactWaits.has(event.casterId) && !state?.isAttacking) {
          if (group) group.rotation.y = characterFacingRotation(group, points[0].x-group.position.x, points[0].z-group.position.z);
          playMerylinSwing(event.casterId, () => {}, 'frostmourne', points[0]);
        }
        destructionRouteProgress.set(event.id, 0);
        const queuedAt = performance.now();
        moonwaveAnimations.push({ animationId: event.id, casterId: event.casterId, mesh: wave, points, startedAt: null,
          fallbackAt: queuedAt + MERYLIN_MOONLIGHT_RELEASE_SECONDS * 1000, deadline: queuedAt + ATTACK_IMPACT_TIMEOUT_MS,
          duration: event.path.length > 1 ? 920 : 620 });
      }
      continue;
    }
    if (event.style === 'holy-fire' || event.style === 'cleanse-immolate' || event.style === 'repent-fire') {
      if (event.style === 'repent-fire') {
        const tiles: THREE.Vector3[] = [];
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const cell = { x: event.to.x + dx, y: event.to.y + dy };
          if (cell.x >= 1 && cell.x <= visualBoardWidth() && cell.y >= 0 && cell.y < visualBoardHeight()) tiles.push(worldPosition(cell));
        }
        const fire = new JohnRepentFire(performance.now(), worldPosition(event.to), tiles);
        scene.add(fire.group);
        repentFireAnimations.push({ animationId: event.id, fire });
      } else spawnJohnFireImpact(event);
      continue;
    }
    const shadowDagger = event.id.includes('-shadow-dagger-');
    const arcane = event.id.includes('-arcane-');
    let points = event.path.map((cell) => worldPosition(cell).add(new THREE.Vector3(0, 1.25, 0)));
    if (shadowDagger) points.unshift(worldPosition(event.from).add(new THREE.Vector3(0, 1.25, 0)));
    if (event.style === 'boomerang') {
      const from = worldPosition(event.from).add(new THREE.Vector3(0, 1.15, 0));
      const to = worldPosition(event.to).add(new THREE.Vector3(0, 1.15, 0));
      const direction = to.clone().sub(from);
      const perpendicular = new THREE.Vector3(-direction.z, 0, direction.x).normalize().multiplyScalar(Math.max(1.6, direction.length() * 0.45));
      points = Array.from({ length: 21 }, (_, step) => {
        const t = step / 20;
        return from.clone().lerp(to, t).add(perpendicular.clone().multiplyScalar(Math.sin(Math.PI * t))).add(new THREE.Vector3(0, Math.sin(Math.PI * t) * 0.45, 0));
      });
    }
    for (let index = 0; index < event.count; index++) {
      const boomerang = event.style === 'boomerang';
      const material = shadowDagger || arcane ? null : new THREE.MeshStandardMaterial({ color: boomerang ? 0xd8a24b : 0xc34cff, emissive: boomerang ? 0xffc45c : 0x8a18ff, emissiveIntensity: 3, metalness: boomerang ? 0.75 : 0, roughness: 0.25 });
      const mesh = arcane ? createArcaneMissile() : shadowDagger
        ? createShadowDaggerProjectile()
        : new THREE.Mesh(boomerang ? new THREE.TorusGeometry(0.22, 0.055, 10, 24, Math.PI * 1.45) : new THREE.SphereGeometry(0.12, 16, 12), material!);
      if (!shadowDagger && !arcane) {
        const light = new THREE.PointLight(boomerang ? 0xffb84f : 0xb14cff, 2.4, 3);
        mesh.add(light);
      }
      mesh.position.copy(points[0]); scene.add(mesh);
      spellProjectileAnimations.push({
        animationId: event.id,
        mesh,
        points,
        startedAt: performance.now(),
        duration: boomerang ? 1050 : shadowDagger ? Math.max(720, (points.length - 1) * 190) : Math.max(900, (points.length - 1) * 480),
        delay: index * 280,
        casterId: event.casterId,
        boomerang,
        shadowDagger,
        arcane,
      });
    }
  }
}

function releaseCompletedEffectDamageVisuals() {
  for (const [animationId, damage] of [...pendingDamageVisuals]) {
    if (!completedAttackEffectAnimations.has(animationId)) continue;
    // Combat confirmation can defer ingestion until after the projectile's
    // entire visual has finished. No active projectile remains to drain it.
    // Delete first so presentation callbacks cannot release the batch twice.
    pendingDamageVisuals.delete(animationId);
    for (const entry of damage) spawnDamageVisual(entry.playerId, entry.amount, entry.collision, entry.fatal, entry.effect);
    debugRecorder.event('animation.completed-effect-damage', { animationId, count: damage.length });
  }
}

function updateSpellProjectiles(time: number) {
  let completedAttackEffectThisFrame = false;
  let lightningDestructionReady = false;
  for (let index = fireboltAnimations.length - 1; index >= 0; index--) {
    const { animationId, visual, followTargetId } = fireboltAnimations[index];
    if (followTargetId && time < visual.impactAt) {
      const target = dummyGroups.get(followTargetId as PlayerId) ?? objectGroups.get(followTargetId);
      if (target) visual.trackTarget(target.position.clone().add(new THREE.Vector3(0, 1.25, 0)));
    }
    const complete = visual.update(time);
    if (time >= visual.impactAt) {
      for (const damage of pendingDamageVisuals.get(animationId) ?? []) {
        spawnDamageVisual(damage.playerId, damage.amount, damage.collision, damage.fatal, damage.effect);
      }
      pendingDamageVisuals.delete(animationId);
    }
    if (complete) {
      visual.dispose();
      completedAttackEffectAnimations.add(animationId);
      completedAttackEffectThisFrame = true;
      fireboltAnimations.splice(index, 1);
    }
  }
  for (let index = spellProjectileAnimations.length - 1; index >= 0; index--) {
    const animation = spellProjectileAnimations[index];
    const elapsed = time - animation.startedAt - animation.delay;
    animation.mesh.visible = elapsed >= 0;
    if (elapsed < 0) continue;
    const progress = Math.min(1, elapsed / animation.duration);
    const impactProgress = animation.lightning ? Math.min(1, elapsed / CHAIN_LIGHTNING_TRAVEL_MS) : progress;
    if (animation.lightning && impactProgress === 1 && destructionRouteProgress.get(animation.animationId) === 0) {
      destructionRouteProgress.set(animation.animationId, 1);
      lightningDestructionReady = true;
    }
    const queuedDamage = pendingDamageVisuals.get(animation.animationId) ?? [];
    const readyDamage = queuedDamage.filter((damage) => (damage.triggerRouteProgress ?? 1) <= impactProgress);
    readyDamage.forEach((damage) => spawnDamageVisual(damage.playerId, damage.amount, damage.collision, damage.fatal, damage.effect));
    const waitingDamage = queuedDamage.filter((damage) => !readyDamage.includes(damage));
    if (waitingDamage.length > 0) pendingDamageVisuals.set(animation.animationId, waitingDamage);
    else if (queuedDamage.length > 0) pendingDamageVisuals.delete(animation.animationId);
    const segmentFloat = progress * Math.max(1, animation.points.length - 1);
    const segment = Math.min(animation.points.length - 2, Math.floor(segmentFloat));
    const local = segmentFloat - segment;
    if (animation.mesh.name === 'MindBlast') {
      updateMindBlast(animation.mesh, elapsed);
    } else if (animation.lightning) {
      updateChainLightning(animation.mesh, elapsed);
    } else {
      animation.mesh.position.lerpVectors(animation.points[segment], animation.points[segment + 1], local);
      animation.mesh.position.y += Math.sin(progress * Math.PI * 8) * 0.08;
    }
    if (animation.arcane) updateArcaneMissile(animation.mesh, animation.points, progress, time / 1000);
    if (animation.shadowDagger) {
      const direction = animation.points[Math.min(segment + 1, animation.points.length - 1)].clone().sub(animation.points[segment]);
      if (direction.lengthSq() > 0.0001) animation.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction.normalize());
      updateShadowDaggerProjectile(animation.mesh, time / 1000, progress);
    }
    if (animation.boomerang) {
      animation.mesh.rotation.y = progress * Math.PI * 12;
      animation.mesh.rotation.x = Math.PI / 2 + Math.sin(progress * Math.PI * 2) * 0.18;
    }
    if (progress >= 1) {
      if (animation.arcane) spawnArcaneImpact(scene, animation.mesh.position);
      scene.remove(animation.mesh);
      animation.mesh.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((childMaterial) => childMaterial.dispose());
      });
      spellProjectileAnimations.splice(index, 1);
      completedAttackEffectAnimations.add(animation.animationId);
      completedAttackEffectThisFrame = true;
    }
  }
  for (let index = moonwaveAnimations.length - 1; index >= 0; index--) {
    const animation = moonwaveAnimations[index];
    if (animation.startedAt === null) {
      const group = dummyGroups.get(animation.casterId);
      const state = group?.userData.merylinAnimation as MerylinAnimation | undefined;
      const canReachRelease = state ? state.isAttacking : group?.userData.characterModelLoadSettled === false;
      if (shouldWaitForAttackImpact(animation, time, canReachRelease, state?.hasMoonlightRelease, state?.deathEndsAt)) continue;
      animation.startedAt = time;
      animation.mesh.visible = true;
    }
    const progress = Math.min(1, (time - animation.startedAt) / animation.duration);
    const easedProgress = THREE.MathUtils.smoothstep(progress, 0, 1);
    const previousProgress = destructionRouteProgress.get(animation.animationId) ?? 0;
    destructionRouteProgress.set(animation.animationId, easedProgress);
    const queuedDamage = pendingDamageVisuals.get(animation.animationId) ?? [];
    const readyDamage = queuedDamage.filter(damage => (damage.triggerRouteProgress ?? 1) <= easedProgress);
    readyDamage.forEach(damage => spawnDamageVisual(damage.playerId, damage.amount, damage.collision, damage.fatal, damage.effect));
    const waitingDamage = queuedDamage.filter(damage => !readyDamage.includes(damage));
    if (waitingDamage.length) pendingDamageVisuals.set(animation.animationId, waitingDamage);
    else pendingDamageVisuals.delete(animation.animationId);
    // Release any Objects crossed on this frame at the same route threshold.
    const segments = animation.points.length - 1;
    if (Math.floor(previousProgress * segments) < Math.floor(easedProgress * segments)) syncBoard();
    const route = easedProgress * (animation.points.length - 1);
    const segment = Math.min(animation.points.length - 2, Math.floor(route));
    const from = animation.points[segment], to = animation.points[segment + 1];
    animation.mesh.position.lerpVectors(from, to, route - segment);
    animation.mesh.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    updateMoonlightWave(animation.mesh, progress, time / 1000);
    if (progress >= 1) {
      disposeMoonlightWave(animation.mesh);
      moonwaveAnimations.splice(index, 1);
      completedAttackEffectAnimations.add(animation.animationId);
      completedAttackEffectThisFrame = true;
    }
  }
  for (let index = repentFireAnimations.length - 1; index >= 0; index--) {
    const { animationId, fire } = repentFireAnimations[index];
    if (fire.update(time)) {
      fire.dispose();
      repentFireAnimations.splice(index, 1);
      completedAttackEffectAnimations.add(animationId);
      completedAttackEffectThisFrame = true;
    }
  }
  for (let index = holyFireAnimations.length - 1; index >= 0; index--) {
    const animation = holyFireAnimations[index];
    const progress = Math.min(1, (time - animation.startedAt) / animation.duration);
    if (animation.style === 'cleanse-immolate') animation.group.rotation.y = progress * Math.PI * 1.35;
    animation.flames.forEach((flame, flameIndex) => {
      const cleanseImmolate = animation.style === 'cleanse-immolate';
      const pulse = (cleanseImmolate ? .62 : .72) + Math.sin(time * (cleanseImmolate ? .018 : .012) + flameIndex * 1.7) * (cleanseImmolate ? .2 : .24);
      flame.scale.set(pulse, (cleanseImmolate ? .62 : .75) + Math.sin(time * .016 + flameIndex) * .3, pulse);
      flame.position.y = Number(flame.userData.baseY) + (cleanseImmolate ? progress * 0.35 : 0);
      (flame.material as THREE.MeshStandardMaterial).opacity = progress > .72 ? Math.max(0, (1 - progress) / .28) : .9;
    });
    if (animation.ring) {
      const ringMaterial = animation.ring.material as THREE.MeshBasicMaterial;
      animation.ring.scale.setScalar(0.7 + progress * 1.25);
      ringMaterial.opacity = Math.max(0, 0.72 * (1 - progress));
    }
    if (progress >= 1) {
      animation.group.removeFromParent();
      animation.group.traverse((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        part.geometry.dispose();
        const materials = Array.isArray(part.material) ? part.material : [part.material];
        materials.forEach((material) => material.dispose());
      });
      holyFireAnimations.splice(index, 1);
      completedAttackEffectAnimations.add(animation.animationId);
      completedAttackEffectThisFrame = true;
    }
  }
  if (lightningDestructionReady || (completedAttackEffectThisFrame && gameState.objectPushAnimations.some((event) => event.arcaneBarrier))) syncBoard();
  // Run every frame: late packets can arrive long after the completion frame.
  releaseCompletedEffectDamageVisuals();
}

function updateCharacterMovement(time: number) {
  dashWindTrails.update(time);
  portalTeleports.forEach((portal, id) => {
    if (movementAnimations.get(id) !== portal.movement || dummyGroups.get(id) !== portal.character) {
      portal.visual.dispose();
      portalTeleports.delete(id);
    }
  });
  movementAnimations.forEach((animation, playerId) => {
    const group = dummyGroups.get(playerId);
    if (!group) return;
    if ((animation.danceThrough || animation.flip) && obiWanDanceThroughPresentationBlocked(playerId, group)) {
      animation.turnStartedAt = time;
      animation.startedAt = time + (animation.flip ? OBI_WAN_FLIP_TURN_MS : OBI_WAN_DANCE_THROUGH_TURN_MS);
      animation.turnFromRotation = group.rotation.y;
      return;
    }
    if (time < animation.startedAt) {
      if (animation.turnStartedAt !== undefined && animation.turnFromRotation !== undefined && animation.turnToRotation !== undefined) {
        const turnProgress = THREE.MathUtils.smoothstep(
          time,
          animation.turnStartedAt,
          animation.startedAt,
        );
        const turnDelta = Math.atan2(
          Math.sin(animation.turnToRotation - animation.turnFromRotation),
          Math.cos(animation.turnToRotation - animation.turnFromRotation),
        );
        group.rotation.y = animation.turnFromRotation + turnDelta * turnProgress;
      }
      return;
    }
    if (animation.faceToward && !animation.facingApplied) {
      const dx = animation.faceToward.x - group.position.x;
      const dz = animation.faceToward.z - group.position.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.0001) group.rotation.y = characterFacingRotation(group, dx, dz);
      animation.facingApplied = true;
    }
    const elapsed = time - animation.startedAt;
    const progress = Math.min(1, elapsed / animation.duration);
    const portal = portalTeleports.get(playerId);
    if (portal) {
      portal.visual.update(progress);
      if (progress >= 1) {
        group.position.copy(animation.to);
        portal.visual.dispose();
        portalTeleports.delete(playerId);
        movementAnimations.delete(playerId);
      }
      return;
    }
    const travelSquares = animation.travelSquares ?? animation.path?.length ?? 1;
    const constantLocomotionSpeed = group.userData.character === 'shinobi'
      || (group.userData.character === 'john-christ' && !animation.forced)
      || (group.userData.character === 'spectre' && !animation.forced)
      || (group.userData.character === 'merylin' && !animation.forced)
      || (group.userData.character === 'magician' && !animation.forced)
      || (group.userData.character === 'orkk' && !animation.forced && travelSquares <= 2);
    let eased = animation.verticalOnly ? progress * progress : constantLocomotionSpeed ? progress : progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
    if (animation.shizzle) eased = THREE.MathUtils.smoothstep(progress, .1, 1);
    if (animation.pyrodash) eased = progress;
    if (animation.flip && !isCharacterSliding(animation, time)) eased = obiWanFlipTravelProgress(progress, animation.flip);
    if (animation.slideSegmentIndex !== undefined && animation.slideStartsAtMs !== undefined) {
      const segmentCount = Math.max(1, animation.path?.length ?? animation.travelSquares ?? 1);
      const slideRouteStart = animation.slideStartsAtMs === 0
        ? 0
        : THREE.MathUtils.clamp(animation.slideSegmentIndex / segmentCount, 0, 1);
      if (elapsed < animation.slideStartsAtMs) {
        const approachProgress = THREE.MathUtils.clamp(elapsed / Math.max(1, animation.slideStartsAtMs), 0, 1);
        const approachEased = animation.flip ? obiWanFlipTravelProgress(elapsed / animation.flip.durationMs, animation.flip) : constantLocomotionSpeed ? approachProgress : approachProgress < 0.5 ? 2 * approachProgress * approachProgress : 1 - Math.pow(-2 * approachProgress + 2, 2) / 2;
        eased = approachEased * slideRouteStart;
      } else {
        const slideProgress = THREE.MathUtils.clamp((elapsed - animation.slideStartsAtMs) / Math.max(1, animation.duration - animation.slideStartsAtMs), 0, 1);
        eased = THREE.MathUtils.lerp(slideRouteStart, 1, slideProgress);
      }
    }
    animation.routeProgress = eased;
    dashPreviousPosition.copy(group.position);
    const hasMovementDirection = moveAlongAnimationRoute(group.position, animation.from, animation.to, animation.path, eased, characterMovementDirection);
    if (animation.pyrodash && animation.animationId) {
      const queued = pendingDamageVisuals.get(animation.animationId) ?? [];
      for (const damage of queued.filter((event) => (event.triggerRouteProgress ?? 1) <= eased)) spawnDamageVisual(damage.playerId, damage.amount, damage.collision, damage.fatal, damage.effect);
      const pending = queued.filter((event) => (event.triggerRouteProgress ?? 1) > eased);
      if (pending.length) pendingDamageVisuals.set(animation.animationId, pending);
      else pendingDamageVisuals.delete(animation.animationId);
    }
    if (animation.dash && !animation.forced && !animation.teleport && !animation.verticalOnly
      && group.visible && !group.userData.defeated && group.position.distanceToSquared(dashPreviousPosition) > 0.000001) {
      if (!animation.dashCalloutShown) {
        spawnCharacterCalloutBubble(playerId, 'Dash');
        animation.dashCalloutShown = true;
      }
      dashWindTrails.emit(playerId, group.position, characterMovementDirection, time);
    }
    if (animation.danceThrough) group.position.y = THREE.MathUtils.lerp(animation.from.y, animation.to.y, eased);
    if (!animation.verticalOnly && !animation.forced && group.userData.facingSide && hasMovementDirection) {
      const { x: dx, z: dz } = characterMovementDirection;
      if (Math.abs(dx) + Math.abs(dz) > 0.0001) {
        group.rotation.y = characterFacingRotation(group, dx, dz);
      }
    }
    if (!animation.verticalOnly && group.userData.character !== 'magician' && group.userData.character !== 'shinobi' && !group.userData.orkkAnimation && !group.userData.spectreAnimation && !group.userData.johnAnimation && !group.userData.merylinAnimation) group.position.y += Math.sin(progress * Math.PI) * 0.1;
    const body = group.children[0];
    if (!animation.verticalOnly && group.userData.character !== 'magician' && group.userData.character !== 'shinobi' && !group.userData.orkkAnimation && !group.userData.spectreAnimation && !group.userData.johnAnimation && !group.userData.merylinAnimation) body.rotation.z = Math.sin(progress * Math.PI) * 0.055;
    if (progress >= 1) {
      group.position.copy(animation.to);
      body.rotation.z = 0;
      if ((animation.danceThrough && group.userData.obiWanAnimation) || (animation.flip && group.userData.obiWanAnimation && !isCharacterSliding(animation, time))) animation.completed = true;
      else {
        movementAnimations.delete(playerId);
        if (animation.danceThrough) renderUI();
      }
    }
  });
}

function isCharacterSliding(animation: CharacterMovementAnimation | undefined, time = performance.now()) {
  return Boolean(animation && animation.slideStartsAtMs !== undefined && time >= animation.startedAt + animation.slideStartsAtMs);
}

function startImpactTriggeredCharacterMovement(animationId: string, startedAt: number, routeProgress = 1) {
  const queued = impactTriggeredCharacterMovements.get(animationId);
  if (!queued) return;
  const ready = queued.filter((movement) => (movement.triggerRouteProgress ?? 1) <= routeProgress);
  ready.forEach((movement) => movementAnimations.set(movement.playerId, { ...movement, startedAt }));
  const pending = queued.filter((movement) => !ready.includes(movement));
  if (pending.length > 0) impactTriggeredCharacterMovements.set(animationId, pending);
  else impactTriggeredCharacterMovements.delete(animationId);
}

function wizardTargetGroup(kind: 'player' | 'object', id: string) {
  return kind === 'player' ? dummyGroups.get(id as PlayerId) : objectGroups.get(id);
}

function liftWizardPowerTarget(playerId: PlayerId, kind: 'player' | 'object', id: string) {
  const target = wizardTargetGroup(kind, id);
  if (!target) return;
  wizardLiftedTargets.set(playerId, { kind, id, baseY: target.position.y });
}

function releaseWizardPowerTarget(playerId: PlayerId) {
  const lifted = wizardLiftedTargets.get(playerId);
  if (!lifted) return;
  const target = wizardTargetGroup(lifted.kind, lifted.id);
  if (target) target.position.y = lifted.baseY;
  wizardLiftedTargets.delete(playerId);
}

function updateWizardLiftedTargets(time: number) {
  wizardLiftedTargets.forEach((lifted, playerId) => {
    const target = wizardTargetGroup(lifted.kind, lifted.id);
    if (!target) {
      wizardLiftedTargets.delete(playerId);
      return;
    }
    target.position.y = lifted.baseY + 0.3 + Math.sin(time * 0.004) * 0.035;
  });
}

function updateCharacterFacing(deltaSeconds: number) {
  dummyGroups.forEach((group, playerId) => {
    if (!group.userData.facingSide) return;
    if (gameState.players[playerId]?.hp <= 0) return;
    if (movementAnimations.has(playerId)) return;
    const wizard = group.userData.wizardAnimation as WizardAnimationState | undefined;
    if (group.userData.character === 'magician' &&
      (loganCastingPlayers.has(playerId) || wizard?.power || wizard?.wall || group.userData.pendingWizardPowerVisualIntent)) return;
    const merylinAnimation = group.userData.merylinAnimation as MerylinAnimation | undefined;
    if (merylinAnimation?.isAttacking || merylinImpactWaits.has(playerId)) {
      const yaw=group.userData.merylinAttackYaw as number | undefined;
      if(yaw!==undefined) group.rotation.y=yaw;
      return;
    }
    const orkkAnimation = group.userData.orkkAnimation as OrkkAnimationState | undefined;
    if (orkkAnimation?.oneShotUntil && performance.now() < orkkAnimation.oneShotUntil) return;
    const spectreAnimation = group.userData.spectreAnimation as SpectreAnimationState | undefined;
    if (spectreAnimation?.oneShot) return;
    const obiWanAnimation = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
    if (obiWanAnimation?.power || obiWanAnimation?.attack || obiWanAnimation?.danceThrough || obiWanAnimation?.flip) return;
    const johnAnimation = group.userData.johnNormalAnimation as JohnAnimationState | undefined;
    const johnSpiritAnimation = group.userData.johnSpiritAnimation as JohnAnimationState | undefined;
    if (johnAnimation?.attack || johnSpiritAnimation?.attack || johnCastWaits.has(playerId)
      || group.userData.pendingJohnCast || group.userData.pendingJohnSpiritAttack) return;
    const shieldStillFlying = [...objectMovementAnimations.keys()].some((objectId) => {
      const object = objectGroups.get(objectId);
      const animation = objectMovementAnimations.get(objectId);
      return (object?.userData.ownerId === playerId || animation?.equipPlayerId === playerId)
        && Boolean(animation?.releaseSource || animation?.equipPlayerId);
    });
    if (shieldStillFlying) return;
    let nearestEnemy: THREE.Group | undefined;
    let nearestDistance = Number.POSITIVE_INFINITY;
    dummyGroups.forEach((candidate, candidateId) => {
      if (candidateId === playerId || gameState.players[candidateId]?.hp <= 0) return;
      const candidateDistance = group.position.distanceToSquared(candidate.position);
      if (candidateDistance < nearestDistance) {
        nearestDistance = candidateDistance;
        nearestEnemy = candidate;
      }
    });
    if (!nearestEnemy) return;
    const dx = nearestEnemy.position.x - group.position.x;
    const dz = nearestEnemy.position.z - group.position.z;
    if (Math.abs(dx) + Math.abs(dz) < 0.001) return;
    const desiredRotation = characterFacingRotation(group, dx, dz);
    const angleDelta = Math.atan2(Math.sin(desiredRotation - group.rotation.y), Math.cos(desiredRotation - group.rotation.y));
    group.rotation.y += angleDelta * Math.min(1, deltaSeconds * 10);
  });
}

function updateObjectMovement(time: number) {
  objectMovementAnimations.forEach((animation, objectId) => {
    const group = objectGroups.get(objectId);
    if (!group) { objectMovementAnimations.delete(objectId); return; }
    const elapsed = time - animation.startedAt - (animation.delay ?? 0);
    if (elapsed < 0) { group.visible = !animation.releaseSource; return; }
    if (animation.destroy && !animation.shadowDissolve && !animation.destructionPrepared) {
      animation.destructionPieces = prepareObjectDestructionPieces(group);
      animation.destructionPrepared = true;
    }
    if (!animation.released && animation.releaseSource) {
      animation.releaseSource.updateWorldMatrix(true, false);
      animation.releaseSource.getWorldPosition(animation.from);
      animation.releaseQuaternion = animation.releaseSource.getWorldQuaternion(new THREE.Quaternion());
      animation.releaseSource.getWorldScale(group.scale);
      animation.baseScale = group.scale.clone();
      // Keep the visible shield centered on the destination cell. Its root is a
      // hand socket, so using the cell center for the root makes the mesh stop short.
      group.position.set(0, 0, 0);
      group.quaternion.copy(animation.releaseQuaternion);
      group.updateWorldMatrix(true, true);
      const flightBounds = new THREE.Box3().setFromObject(group);
      const flightCenterOffset = flightBounds.getCenter(new THREE.Vector3());
      animation.visibleCenterLocal = flightCenterOffset.clone().applyQuaternion(animation.releaseQuaternion.clone().invert());
      animation.visibleCenterFrom = animation.from.clone().add(flightCenterOffset);
      animation.visibleCenterTo = new THREE.Vector3(animation.to.x, animation.visibleCenterFrom.y, animation.to.z);
      if (animation.idleQuaternion) {
        // Measure only the final vertical clearance, then restore the exact
        // release pose. The measured value is later applied as an independent
        // translation and never participates in the rotation calculation.
        group.position.set(0, 0, 0);
        group.quaternion.copy(animation.idleQuaternion);
        group.updateWorldMatrix(true, true);
        const idleBoundsAtZero = new THREE.Box3().setFromObject(group);
        const finalCenterOffsetY = animation.visibleCenterLocal.clone().applyQuaternion(animation.idleQuaternion).y;
        const undroppedFinalRootY = animation.visibleCenterFrom.y - finalCenterOffsetY;
        const groundedFinalRootY = animation.to.y - idleBoundsAtZero.min.y + 0.025;
        animation.dropDistance = Math.max(0, undroppedFinalRootY - groundedFinalRootY);
        if (animation.collided && animation.collisionAt) {
          const impactDirection = animation.collisionAt.clone().sub(animation.visibleCenterFrom);
          impactDirection.y = 0;
          if (impactDirection.lengthSq() > 0.0001) impactDirection.normalize();
          const impactCenter = animation.collisionAt.clone();
          impactCenter.y = animation.visibleCenterFrom.y;
          if (animation.collisionTargetKind === 'object' && animation.collisionTargetId) {
            const targetGroup = objectGroups.get(animation.collisionTargetId);
            if (targetGroup && impactDirection.lengthSq() > 0.0001) {
              targetGroup.updateWorldMatrix(true, true);
              const targetBounds = new THREE.Box3().setFromObject(targetGroup);
              const rayOrigin = animation.visibleCenterFrom.clone();
              rayOrigin.y = targetBounds.getCenter(new THREE.Vector3()).y;
              const surfaceHit = new THREE.Ray(rayOrigin, impactDirection).intersectBox(targetBounds, new THREE.Vector3());
              if (surfaceHit) {
                const idleSize = idleBoundsAtZero.getSize(new THREE.Vector3());
                const shieldRadius = Math.abs(impactDirection.x) * idleSize.x * 0.5 + Math.abs(impactDirection.z) * idleSize.z * 0.5;
                impactCenter.x = surfaceHit.x - impactDirection.x * (shieldRadius + 0.025);
                impactCenter.z = surfaceHit.z - impactDirection.z * (shieldRadius + 0.025);
              }
            }
          }
          animation.collisionVisibleCenter = impactCenter;
        }
        group.position.set(0, 0, 0);
        group.quaternion.copy(animation.releaseQuaternion);
        group.updateWorldMatrix(true, true);
      }
      animation.flightTo = new THREE.Vector3(animation.to.x - flightCenterOffset.x, animation.from.y, animation.to.z - flightCenterOffset.z);
      group.position.copy(animation.from);
      group.quaternion.copy(animation.releaseQuaternion);
      group.visible = true;
      animation.released = true;
      const ownerId = group.userData.ownerId as PlayerId | undefined;
      const equipped = ownerId ? dummyGroups.get(ownerId)?.getObjectByName('EquippedShield') : undefined;
      if (equipped) equipped.visible = false;
    }
    const isReleasedShield = Boolean(animation.releaseQuaternion && animation.flightTo);
    const flightProgress = Math.min(1, elapsed / animation.duration);
    if (isReleasedShield && animation.collided && flightProgress >= 1 && !animation.impactTriggered) {
      animation.impactTriggered = true;
      if (animation.animationId) startImpactTriggeredCharacterMovement(animation.animationId, time);
      animation.impactDamage?.forEach((damage) => {
        damage.triggered = true;
        spawnDamageVisual(damage.playerId, damage.amount, damage.collision, damage.fatal, damage.effect);
      });
      if (animation.collisionTargetKind === 'object' && animation.collisionTargetId) {
        const targetObject = gameState.objects.find((object) => object.id === animation.collisionTargetId);
        const targetGroup = objectGroups.get(animation.collisionTargetId);
        if (targetObject?.kind === 'wooden-box' && targetGroup) {
          objectImpactAnimations.set(animation.collisionTargetId, {
            startedAt: time,
            origin: targetGroup.position.clone(),
            quaternion: targetGroup.quaternion.clone(),
          });
        }
      }
    }
    const progress = isReleasedShield ? flightProgress : Math.min(1, elapsed / animation.duration);
    const travelProgress = animation.collided ? Math.min(1, progress / 0.72) : progress;
    const eased = 1 - Math.pow(1 - travelProgress, 3);
    if (animation.preserveQuaternion && animation.impactDamage) {
      animation.impactDamage.forEach((damage) => {
        if (damage.triggered || damage.triggerRouteProgress === undefined || eased < damage.triggerRouteProgress) return;
        damage.triggered = true;
        spawnDamageVisual(damage.playerId, damage.amount, damage.collision, damage.fatal, damage.effect);
      });
    }
    if (animation.preserveQuaternion && animation.animationId) startImpactTriggeredCharacterMovement(animation.animationId, time, eased);
    if (animation.animationId && destructionRouteProgress.has(animation.animationId)) {
      const animationId = animation.animationId;
      const previousProgress = destructionRouteProgress.get(animationId)!;
      const routeProgress = animation.preserveQuaternion ? eased : flightProgress;
      destructionRouteProgress.set(animationId, routeProgress);
      if (gameState.objectPushAnimations.some((event) => {
        const threshold = event.triggerRouteProgress ?? 1;
        return event.destroy && event.triggerAnimationId === animationId && previousProgress < threshold && threshold <= routeProgress;
      })) syncBoard();
    }
    if (animation.parachute) group.position.lerpVectors(animation.from, animation.to, 1 - Math.pow(1 - progress, 2));
    else if (isReleasedShield) {
      if (animation.idleQuaternion && animation.visibleCenterLocal && animation.visibleCenterFrom && animation.visibleCenterTo) {
        group.quaternion.copy(animation.releaseQuaternion!).slerp(animation.idleQuaternion, flightProgress);
        const flightEaseOut = 1 - Math.pow(1 - flightProgress, 3);
        const flightDestination = animation.collided && animation.collisionVisibleCenter
          ? animation.collisionVisibleCenter
          : animation.visibleCenterTo;
        const desiredCenter = animation.visibleCenterFrom.clone().lerp(flightDestination, flightEaseOut);
        const rotatedCenterOffset = animation.visibleCenterLocal.clone().applyQuaternion(group.quaternion);
        group.position.copy(desiredCenter.sub(rotatedCenterOffset));
        group.position.y -= (animation.dropDistance ?? 0) * flightEaseOut;
      } else {
        const flightEaseOut = 1 - Math.pow(1 - flightProgress, 3);
        group.position.lerpVectors(animation.from, animation.flightTo!, flightEaseOut);
        group.quaternion.copy(animation.releaseQuaternion!);
      }
    }
    else moveAlongAnimationRoute(group.position, animation.from, animation.to, animation.path, eased);
    if (!animation.releaseQuaternion && animation.collided && progress > 0.72) {
      const bounceProgress = (progress - 0.72) / 0.28;
      const recoil = Math.sin(bounceProgress * Math.PI) * 0.38;
      group.position.x += animation.dx * 1.92 * recoil;
      group.position.z += animation.dy * 1.92 * recoil;
    }
    if (!animation.destroy && !animation.parachute && !animation.releaseQuaternion && !animation.preserveQuaternion) {
      group.position.y += Math.sin(progress * Math.PI) * 0.85;
      group.rotation.x = Math.sin(progress * Math.PI) * 0.32;
      group.rotation.z = Math.sin(progress * Math.PI * 2) * 0.18;
    } else if (animation.preserveQuaternion) {
      group.quaternion.copy(animation.preserveQuaternion);
      if (animation.targetQuaternion) group.quaternion.slerp(animation.targetQuaternion, eased);
      group.position.y += Math.sin(progress * Math.PI) * 0.28;
    } else if (animation.parachute) group.rotation.y += 0.012;
    if (animation.shadowDissolve) {
      const fade = 1 - THREE.MathUtils.smoothstep(progress, 0.12, 1);
      const pulse = 1 + Math.sin(progress * Math.PI) * 0.22;
      group.scale.copy(animation.baseScale ?? new THREE.Vector3(1, 1, 1)).multiplyScalar(pulse * Math.max(0.06, fade));
      group.position.y += progress * 1.6;
      group.rotation.y += progress * 0.18;
      group.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          material.transparent = true;
          material.opacity = fade;
          if (material instanceof THREE.MeshStandardMaterial) {
            material.emissive.set(0x6b2bd9);
            material.emissiveIntensity = 1.2 + progress * 3.5;
          }
        }
      });
    } else if (animation.destroy) {
      const fade = 1 - THREE.MathUtils.smoothstep(progress, 0.38, 1);
      animation.destructionPieces?.forEach((piece) => {
        piece.mesh.position.copy(piece.origin).addScaledVector(piece.velocity, progress);
        piece.mesh.position.y -= 1.25 * progress * progress;
        piece.mesh.rotation.set(
          piece.rotation.x + piece.angularVelocity.x * progress,
          piece.rotation.y + piece.angularVelocity.y * progress,
          piece.rotation.z + piece.angularVelocity.z * progress,
        );
        (piece.mesh.material as THREE.Material & { opacity: number }).opacity = piece.baseOpacity * fade;
      });
      if (!animation.destructionPieces) {
        const collapse = Math.max(.04, 1 - Math.pow(progress, 1.35));
        group.scale.copy(animation.baseScale ?? new THREE.Vector3(1, 1, 1)).multiplyScalar(collapse);
        group.rotation.y = progress * Math.PI * 3;
      }
      group.children.filter((child) => child.name === 'TombDebris').forEach((debris) => {
        const velocity = debris.userData.velocity as THREE.Vector3;
        const origin = debris.userData.origin as THREE.Vector3;
        debris.position.copy(origin).addScaledVector(velocity, progress);
        debris.position.y += Math.sin(progress * Math.PI) * Number(debris.userData.arc ?? 0.8);
        debris.rotation.x += 0.16; debris.rotation.z += 0.12;
      });
    }
    const collisionBounceDuration = isReleasedShield && animation.collided ? (animation.collisionBounceDuration ?? 230) : 0;
    const collisionBounceElapsed = elapsed - animation.duration;
    const collisionBounceProgress = collisionBounceDuration > 0 ? THREE.MathUtils.clamp(collisionBounceElapsed / collisionBounceDuration, 0, 1) : 1;
    if (isReleasedShield && animation.collided && flightProgress >= 1 && collisionBounceProgress < 1 && animation.visibleCenterLocal && animation.visibleCenterTo) {
      group.quaternion.copy(animation.idleQuaternion ?? animation.releaseQuaternion!);
      const bounceEaseOut = 1 - Math.pow(1 - collisionBounceProgress, 3);
      const impactCenter = (animation.collisionVisibleCenter ?? animation.visibleCenterTo).clone();
      impactCenter.y -= animation.dropDistance ?? 0;
      const landingCenter = animation.visibleCenterTo.clone();
      landingCenter.y -= animation.dropDistance ?? 0;
      const desiredCenter = impactCenter.clone().lerp(landingCenter, bounceEaseOut);
      group.position.copy(desiredCenter.sub(animation.visibleCenterLocal.clone().applyQuaternion(group.quaternion)));
    }
    const landingShakeDuration = isReleasedShield && !animation.collided ? (animation.landingShakeDuration ?? 320) : 0;
    const landingShakeElapsed = elapsed - animation.duration;
    const landingShakeProgress = landingShakeDuration > 0 ? THREE.MathUtils.clamp(landingShakeElapsed / landingShakeDuration, 0, 1) : 1;
    const completed = progress >= 1 && landingShakeProgress >= 1 && collisionBounceProgress >= 1;
    if (isReleasedShield && !animation.collided && progress >= 1 && landingShakeProgress < 1) {
      const decay = 1 - landingShakeProgress;
      const shakeAngle = Math.sin(landingShakeProgress * Math.PI * 8) * 0.055 * decay;
      group.quaternion.copy(animation.idleQuaternion ?? animation.releaseQuaternion!).multiply(
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), shakeAngle),
      );
      if (animation.visibleCenterTo && animation.visibleCenterLocal) {
        group.position.copy(animation.visibleCenterTo).sub(animation.visibleCenterLocal.clone().applyQuaternion(group.quaternion));
        group.position.y -= animation.dropDistance ?? 0;
      }
      const amplitude = 0.09 * decay;
      group.position.x += Math.sin(landingShakeProgress * Math.PI * 8) * amplitude;
      group.position.z += Math.sin(landingShakeProgress * Math.PI * 10 + Math.PI / 3) * amplitude * 0.7;
    }
    if (completed) {
      animation.impactDamage?.forEach((damage) => {
        if (damage.triggered) return;
        damage.triggered = true;
        spawnDamageVisual(damage.playerId, damage.amount, damage.collision, damage.fatal, damage.effect);
      });
      if (isReleasedShield && animation.visibleCenterTo && animation.visibleCenterLocal) {
        group.quaternion.copy(animation.idleQuaternion ?? animation.releaseQuaternion!);
        group.position.copy(animation.visibleCenterTo).sub(animation.visibleCenterLocal.clone().applyQuaternion(group.quaternion));
        group.position.y -= animation.dropDistance ?? 0;
      } else group.position.copy(animation.flightTo ?? animation.to);
      group.visible = true;
      if (!animation.releaseQuaternion && !animation.preserveQuaternion) group.rotation.set(0, 0, 0);
      const parachute = group.getObjectByName('RespawnParachute');
      if (parachute) group.remove(parachute);
      objectMovementAnimations.delete(objectId);
      if (animation.removeOnComplete) {
        if (group.userData.objectKind === 'lens') disposeLens(group); scene.remove(group); objectGroups.delete(objectId); lastObjectVisualCells.delete(objectId);
        if (animation.equipPlayerId) {
          const equipped = dummyGroups.get(animation.equipPlayerId)?.getObjectByName('EquippedShield');
          if (equipped) equipped.visible = true;
        }
      }
      if (animation.animationId) {
        completedObjectMovementAnimationIds.add(animation.animationId);
        if (deferredOrkkCombatAttack?.recallAnimationId === animation.animationId) {
          const attack = deferredOrkkCombatAttack;
          deferredOrkkCombatAttack = null;
          startOrkkCombatAttack(attack);
        }
        if (gameState.objectPushAnimations.some((event) => event.waitForAnimationId === animation.animationId && !processedObjectPushAnimations.has(event.id))) {
          syncBoard();
        }
      }
    }
  });
}

function moveAlongAnimationRoute(position: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3, path: THREE.Vector3[] | undefined, progress: number, direction?: THREE.Vector3) {
  const validPoint = (point: THREE.Vector3 | undefined): point is THREE.Vector3 => Boolean(point) && Number.isFinite(point!.x) && Number.isFinite(point!.y) && Number.isFinite(point!.z);
  const route = [from, ...(path ?? []).filter(validPoint)];
  if (!validPoint(route[route.length - 1]) || !route[route.length - 1].equals(to)) route.push(to);
  const safeProgress = Number.isFinite(progress) ? THREE.MathUtils.clamp(progress, 0, 1) : 1;
  if (route.length < 2 || !validPoint(route[0]) || !validPoint(route[1])) {
    position.copy(validPoint(to) ? to : from);
    return false;
  }
  const scaled = safeProgress * (route.length - 1);
  const segment = Math.min(route.length - 2, Math.max(0, Math.floor(scaled)));
  position.lerpVectors(route[segment], route[segment + 1], THREE.MathUtils.clamp(scaled - segment, 0, 1));
  direction?.subVectors(route[segment + 1], route[segment]);
  return true;
}

function updateCameraMovement(deltaSeconds: number) {
  if (cameraKeys.size === 0) return;
  const rotationDirection = (cameraKeys.has('KeyQ') ? 1 : 0) - (cameraKeys.has('KeyE') ? 1 : 0);
  if (rotationDirection !== 0) {
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationDirection * 1.65 * deltaSeconds);
    rotateCameraPoseAroundPivot(yaw, controls.target);
    levelCameraHorizon();
    camera.updateMatrixWorld(true);
  }
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  forward.y = 0;
  if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
  forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
  const movement = new THREE.Vector3();
  if (cameraKeys.has('KeyW')) movement.add(forward);
  if (cameraKeys.has('KeyS')) movement.sub(forward);
  if (cameraKeys.has('KeyD')) movement.add(right);
  if (cameraKeys.has('KeyA')) movement.sub(right);
  if (movement.lengthSq() === 0) return;
  movement.normalize().multiplyScalar(6.25 * deltaSeconds);
  translateCamera(movement);
}

function translateCamera(movement: THREE.Vector3) {
  const nextTarget = controls.target.clone().add(movement);
  const movementRadius = cameraMovementRadius();
  const boardCenter = boardCenterWorld();
  nextTarget.x = THREE.MathUtils.clamp(nextTarget.x, boardCenter.x - movementRadius, boardCenter.x + movementRadius);
  nextTarget.z = THREE.MathUtils.clamp(nextTarget.z, boardCenter.z - movementRadius, boardCenter.z + movementRadius);
  const appliedMovement = nextTarget.sub(controls.target);
  camera.position.add(appliedMovement);
  controls.target.add(appliedMovement);
  // Mouse-drag rotation uses its own pivot snapshot. Move that snapshot with
  // the camera so the next pointer event does not snap back to the old pivot.
  cameraGrab?.pivot.add(appliedMovement);
}

function cameraMovementRadius() {
  const halfWidth = Math.max(1, visualBoardWidth() - 1) * 0.96;
  const halfHeight = Math.max(1, visualBoardHeight() - 1) * 0.96;
  const boardRadius = Math.max(halfWidth, halfHeight);
  return (boardRadius * 4 + 8) * 1.75;
}

function boardCenterWorld(width = visualBoardWidth(), height = visualBoardHeight()) {
  const first = worldPosition({ x: 1, y: 0 });
  const last = worldPosition({ x: width, y: height - 1 });
  return first.add(last).multiplyScalar(.5).setY(.12);
}

function trenchTileDepth(cell: Cell) {
  const arena = visualArena();
  if (!arena.trenchSquares?.includes(cellLabel(cell))) return 0;
  return arena.id === 'trench' ? TRENCH_TILE_DEPTH : arena.id === 'pipe' ? 0.18 : 0;
}

function slideRampRise(cell: Cell, progress: number) {
  // The recessed Trench ramps stay level a little longer at their low ends.
  const lowEnd = visualArena().id === 'trench' && trenchTileDepth(cell) > 0 ? 0.25 : 0;
  return THREE.MathUtils.smoothstep(progress, lowEnd, 1);
}

function createSlideRamp(cell: Cell, color: number): THREE.Group {
  const root = new THREE.Group();
  const arena = visualArena();
  const cardinalDirections = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
  const highAt = (dx: number, dy: number) => arena.highground.includes(cellLabel({ x: cell.x + dx, y: cell.y + dy }));
  const rise = cardinalDirections.find((direction) => highAt(direction.x, direction.y));
  if (!rise) return root;
  const lateral = { x: -rise.y, y: rise.x };
  const segments = 8;
  const lowEdge = -.86;
  const highEdge = .96; // Bridges the narrow grid seam to the orthogonal High Ground Square.
  const halfWidth = .86;
  const trenchDepth = trenchTileDepth(cell);
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= segments; row++) {
    const progress = row / segments;
    const along = THREE.MathUtils.lerp(lowEdge, highEdge, progress);
    // The parent tile is recessed; compensate at the upper end so it still
    // joins the unchanged high ground, increasing the slope's rise.
    const height = slideRampRise(cell, progress) * (.375 + trenchDepth) + .085;
    for (let column = 0; column <= segments; column++) {
      const across = THREE.MathUtils.lerp(-halfWidth, halfWidth, column / segments);
      positions.push(lateral.x * across + rise.x * along, height, lateral.y * across + rise.y * along);
    }
  }
  for (let row = 0; row < segments; row++) for (let column = 0; column < segments; column++) {
    const a = row * (segments + 1) + column;
    const b = a + 1;
    const c = a + segments + 1;
    const d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const rampGeometry = new THREE.BufferGeometry();
  rampGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  rampGeometry.setIndex(indices);
  fillRampGeometry(rampGeometry);
  const material = new THREE.MeshStandardMaterial({ color, emissive: 0x123f42, emissiveIntensity: .28, roughness: .68, metalness: .1, side: THREE.DoubleSide });
  const ramp = new THREE.Mesh(rampGeometry, material);
  ramp.receiveShadow = true;
  root.add(ramp);

  // Follow the main solid slope with a centered downhill indicator.
  root.updateMatrixWorld(true);
  const surfaces = [...root.children];
  const ray = new THREE.Raycaster();
  const silhouette = [
    [0, -.56], [.30, -.12], [.095, -.12], [.095, .50],
    [-.095, .50], [-.095, -.12], [-.30, -.12], [0, -.56],
  ];
  const arrowPoints: THREE.Vector3[] = [];
  for (let edge = 0; edge < silhouette.length - 1; edge++) {
    const [ax, az] = silhouette[edge];
    const [bx, bz] = silhouette[edge + 1];
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / .025);
    for (let step = 0; step < steps; step++) {
      const across = THREE.MathUtils.lerp(ax, bx, step / steps);
      const along = THREE.MathUtils.lerp(az, bz, step / steps);
      const x = lateral.x * across + rise.x * along;
      const z = lateral.y * across + rise.y * along;
      ray.set(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(surfaces, false)[0];
      if (hit) arrowPoints.push(new THREE.Vector3(x, hit.point.y + .045, z));
    }
  }
  if (arrowPoints.length > 2) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < arrowPoints.length; i++) {
      path.add(new THREE.LineCurve3(arrowPoints[i], arrowPoints[(i + 1) % arrowPoints.length]));
    }
    const arrow = new THREE.Mesh(
      new THREE.TubeGeometry(path, arrowPoints.length * 2, .012, 5, true),
      new THREE.MeshBasicMaterial({ color: 0x67e8d1, transparent: true, opacity: .9 }),
    );
    arrow.name = 'SlideDirectionArrow';
    root.add(arrow);
  }
  return root;
}

function createCell(cell: Cell) {
  const label = cellLabel(cell);
  const arena = visualArena();
  const lordaeron = arena.id === 'lordaeron';
  const highGround = (gameState.elevations[label] ?? 0) > 0;
  const base = baseSquareAt(gameState, label);
  const kamelotPainted = kamelotChanges(gameState).some((change) => change.label === label);
  const ownerOne = base?.ownerId === 'P1';
  const ownerTwo = base?.ownerId === 'P2';
  const ownerThree = base?.ownerId === 'P3';
  const baseId = (['P1', 'P2', 'P3'] as const).find((id) => LORDAERON_ARENA.bases[id].includes(label));
  const placement = placementState();
  const claimant = placement && baseId ? (Object.entries(placement.claims).find(([, claimedBase]) => claimedBase === baseId)?.[0] as PlayerId | undefined) : undefined;
  const unclaimedPlacementBase = gameState.phase === 'choosing-base-placement' && Boolean(baseId) && placement?.availableBaseIds.includes(baseId!);
  const drawSquare = !kamelotPainted && arena.drawSquares.includes(label);
  const protectedSquare = arena.highgroundProtected.includes(label);
  const slideSquare = arena.slideSquares?.includes(label) ?? false;
  const trenchSquare = arena.trenchSquares?.includes(label) ?? false;
  const waterSquare = arena.id === 'pipe' && isShallowWater(gameState, cell);
  const buttonSquare = arena.buttonSquares?.includes(label) ?? false;
  const baseOwner = claimant ?? base?.ownerId;
  const baseColor = baseOwner ? new THREE.Color(playerUiColor(baseOwner)).getHex() : null;
  const claimedColor = kamelotPainted || !claimant ? null : baseColor;
  const upgradedBase = kamelotPainted && (base?.value ?? 0) >= 2;
  const perfectedBase = kamelotPainted && base?.value === 3;
  const color = unclaimedPlacementBase && !kamelotPainted ? 0xc21f35 : baseColor !== null ? upgradedBase ? new THREE.Color(baseColor).lerp(new THREE.Color(0xffffff), perfectedBase ? 0.5 : 0.25).getHex() : baseColor : waterSquare ? drawSquare ? 0xa58a29 : 0x1c7190 : drawSquare ? 0x917a22 : highGround ? 0x285046 : buttonSquare ? 0x6c3939 : trenchSquare ? 0x755c45 : protectedSquare ? 0x1d3d38 : (cell.x + cell.y) % 2 ? 0x17322c : 0x122923;
  const emissive = unclaimedPlacementBase && !kamelotPainted ? 0xff1638 : baseColor ?? (drawSquare ? 0x292307 : 0x000000);
  const material = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: unclaimedPlacementBase ? 0.85 : perfectedBase ? 0.95 : upgradedBase ? 0.78 : kamelotPainted ? 0.58 : 0.35, roughness: 0.72, metalness: 0.15 });
  const lordaeronTombCell = lordaeron && highGround;
  if (lordaeronTombCell && !kamelotPainted) {
    material.transparent = true;
    material.opacity = 0;
    material.depthWrite = false;
    material.colorWrite = false;
  }
  const highGroundHeight = lordaeron ? LORDAERON_HIGHGROUND_TOP_Y + 0.08 : STANDARD_HIGHGROUND_HEIGHT;
  const highGroundCenterY = lordaeron ? (LORDAERON_HIGHGROUND_TOP_Y - 0.08) * 0.5 : STANDARD_HIGHGROUND_CENTER_Y;
  const polishTile = polishedNagrandTiles(arena.id);
  const tileHeight = highGround ? highGroundHeight : 0.16;
  const mesh = new THREE.Mesh(polishTile ? polishedTileGeometry(tileHeight, cell.x, cell.y) : new THREE.BoxGeometry(1.72, tileHeight, 1.72), material);
  if (arena.id === 'trench') {
    const preserveColor = !trenchSquare && (ownerOne || ownerTwo || ownerThree || drawSquare || unclaimedPlacementBase || claimedColor !== null);
    textureTrenchTile(mesh, label, renderer.capabilities.getMaxAnisotropy(), preserveColor);
  }
  if (lordaeron && !highGround) {
    const preserveColor = ownerOne || ownerTwo || ownerThree || drawSquare || unclaimedPlacementBase || claimedColor !== null;
    textureLordaeronTile(mesh, label, renderer.capabilities.getMaxAnisotropy(), preserveColor);
  }
  if (polishTile) {
    texturePolishedTile(material, cell.x, cell.y, Boolean(ownerOne || ownerTwo || ownerThree || drawSquare || kamelotPainted || unclaimedPlacementBase || claimedColor !== null), highGround, renderer.capabilities.getMaxAnisotropy(), protectedSquare);
  } else if (arena.id === 'nagrand' && nagrandNewTextures) {
    textureNagrandTile(mesh, label, renderer.capabilities.getMaxAnisotropy(), ownerOne || ownerTwo || ownerThree || drawSquare);
  }
  mesh.position.copy(worldPosition(cell)); mesh.position.y = highGround ? highGroundCenterY : -trenchTileDepth(cell);
  mesh.receiveShadow = true;
  mesh.castShadow = polishTile;
  mesh.userData.cell = cell;
  if (lordaeronTombCell) {
    const highlight = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x19d3a2, transparent: true, opacity: 0.46, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    );
    highlight.name = `LordaeronTombCellHighlight-${label}`;
    highlight.renderOrder = 5;
    highlight.visible = false;
    highlight.userData.cell = cell;
    mesh.userData.tombHighlight = highlight;
    mesh.add(highlight);
  }
  scene.add(mesh); cellMeshes.push(mesh);
  if (slideSquare) {
    const ramp = createSlideRamp(cell, color);
    if (arena.id === 'trench') {
      ramp.traverse((child) => {
        if (!(child instanceof THREE.Mesh) || !(child.material instanceof THREE.MeshStandardMaterial)) return;
        const positions = child.geometry.attributes.position;
        const uv = new Float32Array(positions.count * 2);
        for (let i = 0; i < positions.count; i++) {
          uv[i * 2] = (positions.getX(i) + 0.86) / 1.72;
          uv[i * 2 + 1] = (0.86 - positions.getZ(i)) / 1.72;
        }
        child.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        child.material.emissive.setHex(0x000000);
        child.userData.slideBaseEmissiveIntensity = child.material.emissiveIntensity;
        textureTrenchTile(child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, label, renderer.capabilities.getMaxAnisotropy());
      });
    }
    ramp.userData.cell = cell;
    mesh.add(ramp);
  }
}

function ensureCharacterHitArea(root: THREE.Group) {
  if (root.getObjectByName('CharacterHitArea')) return;
  const hitArea = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.72, 3.2, 12),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
  );
  hitArea.name = 'CharacterHitArea';
  hitArea.position.y = 1.6;
  root.add(hitArea);
}

function hitUserData<T>(hit: THREE.Intersection, key: string): T | undefined {
  // Imported GLBs may complete after a board sync. Resolve identity from their
  // owning group as well as the hit mesh so a freshly loaded model is clickable.
  for (let object: THREE.Object3D | null = hit.object; object; object = object.parent) {
    const value = object.userData[key] as T | undefined;
    if (value !== undefined) return value;
  }
  return undefined;
}

function createDummy(color: number) {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const material = new THREE.MeshStandardMaterial({ color: 0xcbd0c9, roughness: 0.48, metalness: 0.18 });
  const accent = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.35 });
  const add = (geometry: THREE.BufferGeometry, mat: THREE.Material, position: [number, number, number], parent = body) => { const mesh = new THREE.Mesh(geometry, mat); mesh.position.set(...position); mesh.castShadow = true; parent.add(mesh); return mesh; };
  add(new THREE.SphereGeometry(0.28, 20, 16), material, [0, 1.72, 0]);
  add(new THREE.CapsuleGeometry(0.29, 0.68, 8, 16), material, [0, 1.07, 0]);
  add(new THREE.TorusGeometry(0.31, 0.055, 10, 28), accent, [0, 1.34, 0]).rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    const arm = add(new THREE.CapsuleGeometry(0.095, 0.58, 5, 10), material, [side * 0.42, 1.12, 0]); arm.rotation.z = side * -0.18;
    const leg = add(new THREE.CapsuleGeometry(0.12, 0.68, 5, 10), material, [side * 0.16, 0.43, 0]); leg.rotation.z = side * 0.04;
  }
  const base = add(new THREE.CylinderGeometry(0.52, 0.62, 0.12, 32), accent, [0, 0.12, 0], root);
  base.userData.player = true;
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.72, 0.88, 48),
    new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
  );
  targetRing.name = 'TargetRing';
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.035;
  targetRing.visible = false;
  root.add(targetRing);
  root.userData.player = true;
  return root;
}

function createWoodenBox() {
  const root = new THREE.Group();
  // Pick one quarter-turn once per box, retained through asset loading and movement.
  root.rotation.y = Math.floor(Math.random() * 4) * (Math.PI / 2);
  const fallback = new THREE.Group();
  fallback.name = 'WoodenBoxProceduralFallback';
  root.add(fallback);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a542d, roughness: 0.88 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x4b2b18, roughness: 0.94 });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.05, 1.12), wood);
  crate.position.y = 0.61; crate.castShadow = true; crate.receiveShadow = true; fallback.add(crate);
  for (const side of [-1, 1]) {
    const horizontal = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.1), darkWood);
    horizontal.position.set(0, 0.61, side * 0.57); horizontal.castShadow = true; fallback.add(horizontal);
    const diagonal = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.11), darkWood);
    diagonal.position.set(0, 0.61, side * 0.585); diagonal.rotation.z = 0.68 * side; diagonal.castShadow = true; fallback.add(diagonal);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 1.2), darkWood);
  top.position.y = 1.17; top.castShadow = true; fallback.add(top);
  void loadArenaCrateAsset().then((asset) => installArenaProp(root, fallback, asset, 'ArenaCrateImportedModel', new THREE.Vector3(1.38, 1.38, 1.38))).catch((error) => {
    reportDiagnosticError('Failed to load arena crate; keeping procedural fallback.', error);
  });
  return root;
}

function createArenaPillar() {
  const arenaId = visualArena().id;
  const root = new THREE.Group();
  root.scale.set(1.1, 1.25, 1.1);
  if (arenaId === 'pipe') {
    root.name = 'Pipe Column';
    root.userData.pillarVariant = 'pipe';
    const metal = new THREE.MeshStandardMaterial({ color: 0x485e65, metalness: 0.8, roughness: 0.31 });
    const rim = new THREE.MeshStandardMaterial({ color: 0x25333b, metalness: 0.75, roughness: 0.37 });
    const main = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 3.8, 24), metal);
    main.position.y = 1.9; main.castShadow = true; root.add(main);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.22, 24), rim);
    collar.position.y = 2.5; collar.castShadow = true; root.add(collar);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.35, 16), metal);
    spout.rotation.x = Math.PI / 2; spout.position.set(0, 2.42, 0.7); spout.castShadow = true; root.add(spout);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.12, 16), rim);
    lip.rotation.x = Math.PI / 2; lip.position.set(0, 2.42, 1.36); root.add(lip);
    return root;
  }
  // Keep the newer extracted Trench columns available as temporary assets,
  // while The Trench reuses the established Lordaeron pillar model.
  const variant = arenaId === 'nagrand' ? 'nagrand' : 'lordaeron';
  const trenchModel = null;
  root.name = `Pillar - ${arenaId}`;
  root.userData.pillarVariant = variant;
  root.userData.pillarArena = arenaId;
  root.userData.trenchModel = trenchModel;
  // Choose once per spawned column, so game-state updates cannot make it spin.
  root.rotation.y = Math.random() * Math.PI * 2;
  const fallback = new THREE.Group();
  fallback.name = `${variant}PillarProceduralFallback`;
  root.add(fallback);
  const wood = new THREE.MeshStandardMaterial({ color: variant === 'nagrand' ? 0x68401f : 0x514d47, roughness: 0.86 });
  const dark = new THREE.MeshStandardMaterial({ color: variant === 'nagrand' ? 0x352012 : 0x292724, roughness: 0.92 });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 2.8, 12), wood);
  column.position.y = 1.45; column.castShadow = true; column.receiveShadow = true; fallback.add(column);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.28, 12), dark);
  base.position.y = 0.14; base.castShadow = true; fallback.add(base);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 0.34, 12), dark);
  cap.position.y = 2.92; cap.castShadow = true; fallback.add(cap);
  const assetPromise = trenchModel !== null ? loadTrenchPillarAsset(trenchModel) : variant === 'nagrand' ? loadArenaPillarAsset() : loadLordaeronPillarAsset();
  const targetSize = variant === 'nagrand' ? new THREE.Vector3(1.564, 3.5535, 1.564) : new THREE.Vector3(1.6456, 4.2108, 1.6456);
  void assetPromise.then((asset) => installArenaProp(root, fallback, asset, `${variant}PillarImportedModel${trenchModel ?? ''}`, targetSize)).catch((error) => {
    reportDiagnosticError(`Failed to load the ${variant} arena pillar; keeping procedural fallback.`, error);
  });
  return root;
}

function showBestOfThreeModeSelect(flow: 'hotseat' | 'online') {
  const panel = byId('onlineWaiting');
  panel.innerHTML = `<p class="eyebrow">BEST-OF-THREE</p><h2>Choose Series Mode</h2><div class="character-choices"><button data-series-mode="duel"><strong>1 versus 1</strong><small>Keep the same characters for Matches 1 and 2</small></button><button data-series-mode="tournament"><strong>The Tournament</strong><small>Choose a different character for each of the first two matches</small></button></div><button class="lobby-back-button" id="backToFormat" type="button">Back to Game Format</button>`;
  panel.querySelectorAll<HTMLButtonElement>('[data-series-mode]').forEach((button) => button.addEventListener('click', () => {
    const seriesMode = button.dataset.seriesMode as BestOfThreeMode;
    if (flow === 'online') void connectOnline('create', 'bo3', 'nagrand', false, seriesMode);
    else if (seriesMode === 'tournament') showHotseatTournamentSelect();
    else showHotseatCharacterSelect('duel', 'nagrand', seriesMode);
  }));
  panel.querySelector<HTMLButtonElement>('#backToFormat')!.addEventListener('click', () => showFormatSelect(flow));
}

function createPipeButton() {
  const root = new THREE.Group();
  root.name = 'Flood Button';
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.35, 16), new THREE.MeshStandardMaterial({ color: 0x38474d, metalness: 0.55 }));
  base.position.y = 0.18; base.castShadow = true; root.add(base);
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.42, 0.18, 16), new THREE.MeshStandardMaterial({ color: 0xc43d3f, emissive: 0x431114, emissiveIntensity: 0.55 }));
  button.position.y = 0.45; button.castShadow = true; root.add(button);
  return root;
}

function loadArenaCrateAsset() {
  return arenaCrateAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/arena-crate-square.glb?v=20260830-1`);
}

function loadArenaPillarAsset() {
  return arenaPillarAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/arena-wooden-pillar.glb?v=20260830-1`);
}

function loadLordaeronPillarAsset() {
  return lordaeronPillarAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/arena-lordaeron-pillar.glb?v=20260906-3`);
}

function improveImportedTextureQuality(root: THREE.Object3D) {
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  root.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      const textures = [material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap, material.emissiveMap, material.alphaMap];
      textures.forEach((texture) => {
        if (!texture) return;
        texture.anisotropy = anisotropy;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
      });
    });
  });
}

function installArenaProp(root: THREE.Group, fallback: THREE.Group, asset: Awaited<ReturnType<GLTFLoader['loadAsync']>>, name: string, targetSize: THREE.Vector3, castShadow = true) {
  if (fallback.parent !== root || root.userData.destroying) return;
  const model = asset.scene.clone(true) as THREE.Group;
  model.name = name;
  // Object highlighting changes material emissive values at runtime. GLTF scene
  // clones share materials by default, so every prop instance needs its own
  // material objects or highlighting one crate will make all crates glow.
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.material = Array.isArray(child.material)
      ? child.material.map((material) => material.clone())
      : child.material.clone();
  });
  improveImportedTextureQuality(model);
  const sourceSize = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  if (sourceSize.x <= 0 || sourceSize.y <= 0 || sourceSize.z <= 0) throw new Error(`${name} has invalid bounds.`);
  model.scale.set(targetSize.x / sourceSize.x, targetSize.y / sourceSize.y, targetSize.z / sourceSize.z);
  const scaledBounds = new THREE.Box3().setFromObject(model);
  model.position.y -= scaledBounds.min.y;
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = castShadow;
    child.receiveShadow = true;
  });
  disposeTemporaryCharacterBody(fallback);
  fallback.removeFromParent();
  root.add(model);
  targetHighlightsDirty = true;
}

function createSpiritGuardian(level: number) {
  const root = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffdc78, emissive: 0xd99a24, emissiveIntensity: 1.8, transparent: true, opacity: 0.82, roughness: 0.28, metalness: 0.32 });
  const lightGold = new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffc84a, emissiveIntensity: 1.35, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number]) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.castShadow = true; root.add(mesh); return mesh; };
  add(new THREE.CapsuleGeometry(0.34, 0.78, 8, 16), gold, [0, 1.15, 0]);
  add(new THREE.SphereGeometry(0.27, 18, 14), lightGold, [0, 1.82, 0]);
  const cloak = add(new THREE.ConeGeometry(0.58, 1.5, 18, 1, true), lightGold, [0, 0.92, 0.2]); cloak.rotation.x = -0.08;
  for (const side of [-1, 1]) {
    const wing = add(new THREE.ConeGeometry(0.34, 1.5, 5), lightGold, [side * 0.52, 1.46, 0.28]);
    wing.name = `GuardianWing${side}`; wing.userData.side = side;
    wing.rotation.z = side * -0.72; wing.rotation.x = 0.18; wing.scale.z = 0.32;
  }
  const spear = add(new THREE.CylinderGeometry(0.035, 0.045, 2.7, 10), gold, [0.62, 1.23, -0.04]); spear.rotation.z = -0.08;
  const spearTip = add(new THREE.ConeGeometry(0.11, 0.38, 10), lightGold, [0.73, 2.58, -0.04]); spearTip.rotation.z = -0.08;
  const shield = add(new THREE.CylinderGeometry(0.46, 0.46, 0.12, 28), gold, [-0.46, 1.18, -0.22]); shield.rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(0.13, 14, 10), lightGold, [-0.46, 1.18, -0.3]);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 10, 40), lightGold); halo.position.set(0, 2.18, 0); halo.rotation.x = Math.PI / 2; root.add(halo);
  const glow = new THREE.PointLight(0xffc74f, level >= 2 ? 4.5 : 3, 5); glow.position.set(0, 1.4, 0); root.add(glow);
  root.scale.setScalar(level >= 2 ? 1.13 : 0.75);
  addSpiritGuardianVisuals(root);
  return root;
}

function createProceduralOrkkShieldObject() {
  const root = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x555b5b, roughness: 0.34, metalness: 0.88 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x202525, roughness: 0.48, metalness: 0.8 });
  const shield = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.75, 0.2), iron);
  shield.position.y = 0.96; shield.castShadow = true; root.add(shield);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), dark);
  boss.scale.z = 0.42; boss.position.set(0, 0.98, -0.14); boss.castShadow = true; root.add(boss);
  for (const x of [-0.52, 0, 0.52]) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.45, 10), iron);
    spike.rotation.x = -Math.PI / 2; spike.position.set(x, 1.05, -0.35); spike.castShadow = true; root.add(spike);
  }
  return root;
}

function createDaOrkk(playerColor = 0xff5d68, previewRageStacks = 0) {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  root.userData.previewRageStacks = previewRageStacks;
  root.userData.deathAnimationAvailable = false;
  root.userData.characterModelLoadSettled = false;
  root.userData.facingSide = 'positive-z';
  const skin = new THREE.MeshStandardMaterial({ color: 0x477f3b, roughness: 0.75 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x51595a, roughness: 0.35, metalness: 0.86 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x70431f, roughness: 0.9 });
  const tusk = new THREE.MeshStandardMaterial({ color: 0xe2d5ac, roughness: 0.72 });
  const accent = new THREE.MeshStandardMaterial({ color: playerColor, emissive: playerColor, emissiveIntensity: 0.55 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent = body) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.castShadow = true; parent.add(mesh); return mesh; };
  add(new THREE.CapsuleGeometry(0.42, 0.75, 8, 18), skin, [0, 1.05, 0]);
  add(new THREE.SphereGeometry(0.34, 20, 16), skin, [0, 1.74, 0]);
  for (const side of [-1, 1]) { const tuskMesh = add(new THREE.ConeGeometry(0.055, 0.28, 10), tusk, [side * 0.19, 1.63, -0.27]); tuskMesh.rotation.x = Math.PI; }
  for (const side of [-1, 1]) { const leg = add(new THREE.CapsuleGeometry(0.15, 0.58, 6, 12), skin, [side * 0.2, 0.38, 0]); leg.rotation.z = side * 0.08; }
  const club = add(new THREE.CylinderGeometry(0.13, 0.19, 1.45, 10), wood, [0.58, 1.15, 0]); club.rotation.z = -0.38;
  const clubHead = add(new THREE.CylinderGeometry(0.25, 0.34, 0.62, 9), wood, [0.81, 1.8, 0]); clubHead.rotation.z = -0.38;
  const equippedShield = createOrkkShieldObject(); equippedShield.name = 'EquippedShield'; equippedShield.scale.setScalar(0.82); equippedShield.position.set(-0.65, 0.12, -0.05); equippedShield.rotation.y = -0.25; body.add(equippedShield);
  add(new THREE.CylinderGeometry(0.58, 0.68, 0.12, 32), accent, [0, 0.1, 0]);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 48), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  ring.name = 'TargetRing'; ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; ring.visible = false; root.add(ring); root.userData.player = true;
  attachDaOrkhModel(root, body);
  return root;
}

type OrkkAnimationName = 'IdleWithShield' | 'IdleNoShield' | 'CasualWalk' | 'Walking' | 'Running' | 'Encourage' | 'ShieldThrow' | 'CharacterAttack' | 'BoxAttack' | 'Dead';
const ORKK_LOCOMOTION_FPS = 24;
const ORKK_CASUAL_WALK_FRAMES = 33;
const ORKK_CASUAL_WALK_TIME_SCALE = 1.2;
const ORKK_WALKING_FRAMES = 24.8;
const ORKK_WALKING_TIME_SCALE = 1.1;
const ORKK_RUNNING_FRAMES_PER_CELL = 8;
const ORKK_RUNNING_TIME_SCALE = 1.1;
const ORKK_BASE_ATTACK_FPS = 24;
const ORKK_BASE_ATTACK_END_FRAME = 45;
const ORKK_BASE_ATTACK_IMPACT_FRAME = 23;
const ORKK_BASE_ATTACK_TIME_SCALE = 1.4;
const ORKK_CHARACTER_ATTACK_FPS = 24;
const ORKK_CHARACTER_ATTACK_IMPACT_FRAME = 28;
type OrkkAnimationState = {
  mixer: THREE.AnimationMixer;
  actions: Record<OrkkAnimationName, THREE.AnimationAction>;
  current: OrkkAnimationName;
  oneShotUntil?: number;
  characterAttack?: { impactReached: boolean; finished?: boolean };
  deathEndsAt?: number;
  shieldThrowReleaseMs: number;
  shieldIdleSocketLocalQuaternion: THREE.Quaternion;
};

function orkkMovementDuration(travelSquares: number, fastRun = false) {
  if (!fastRun && travelSquares <= 1) return ORKK_CASUAL_WALK_FRAMES / ORKK_LOCOMOTION_FPS / ORKK_CASUAL_WALK_TIME_SCALE * 1000;
  if (!fastRun && travelSquares === 2) return ORKK_WALKING_FRAMES / ORKK_LOCOMOTION_FPS / ORKK_WALKING_TIME_SCALE * 1000;
  return travelSquares * ORKK_RUNNING_FRAMES_PER_CELL / ORKK_LOCOMOTION_FPS / ORKK_RUNNING_TIME_SCALE * 1000;
}

function alignOrkkLocomotionRoot(source: THREE.AnimationClip, idle: THREE.AnimationClip) {
  const clip = source.clone();
  const idleHips = idle.tracks.find((track) => track.name.endsWith('Hips.position'));
  const movingHips = clip.tracks.find((track) => track.name.endsWith('Hips.position'));
  if (!idleHips || !movingHips || idleHips.getValueSize() !== 3 || movingHips.getValueSize() !== 3) return clip;
  const offsetX = idleHips.values[0] - movingHips.values[0];
  const offsetZ = idleHips.values[2] - movingHips.values[2];
  for (let index = 0; index < movingHips.values.length; index += 3) {
    movingHips.values[index] += offsetX;
    movingHips.values[index + 2] += offsetZ;
  }
  return clip;
}

function attachDaOrkhModel(...args: Parameters<typeof attachDaOrkhModelImpl>) {
  return trackGameAssetPreparation(attachDaOrkhModelImpl(...args));
}

async function attachDaOrkhModelImpl(root: THREE.Group, body: THREE.Group) {
  await prepareGameResources(undefined, ['orkk']);
  try {
    const asset = await loadDaOrkhAsset();
    if (body.parent !== root) return;
    const model = cloneSkeleton(asset.scene) as THREE.Group;
    model.name = 'DaOrkhImportedModel';
    model.scale.setScalar(1.6);
    stabilizeOrkkHeldProps(model);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      child.material = Array.isArray(child.material) ? child.material.map((material) => material.clone()) : child.material.clone();
    });
    disposeTemporaryCharacterBody(body);
    body.add(model);
    root.userData.orkkRageEyes = installOrkkRageEyes(model);
    installOrkkRageCoreGlow(root, model);
    const clips = Object.fromEntries(asset.animations.map((clip) => [clip.name, clip]));
    const required = ['DaOrkh_Idle_With_Shield', 'DaOrkh_Idle_No_Shield', 'DaOrkh_Casual_Walk', 'DaOrkh_Walking', 'DaOrkh_Running', 'DaOrkh_Skill_01', 'DaOrkh_Skill_03', 'DaOrkh_Shield_Throw', 'DaOrkh_Base_UUID', 'DaOrkh_Dead'];
    if (required.some((name) => !clips[name])) throw new Error(`Da Orkk GLB is missing: ${required.filter((name) => !clips[name]).join(', ')}`);
    const alignedCasualWalk = alignOrkkLocomotionRoot(clips.DaOrkh_Casual_Walk, clips.DaOrkh_Idle_With_Shield);
    const alignedWalking = alignOrkkLocomotionRoot(clips.DaOrkh_Walking, clips.DaOrkh_Idle_With_Shield);
    const alignedRunning = alignOrkkLocomotionRoot(clips.DaOrkh_Running, clips.DaOrkh_Idle_With_Shield);
    // One board square needs only the first step cycle, not the full multi-step source clip.
    const casualWalkOneSquare = THREE.AnimationUtils.subclip(alignedCasualWalk, 'DaOrkh_Casual_Walk_One_Square', 0, ORKK_CASUAL_WALK_FRAMES, ORKK_LOCOMOTION_FPS);
    const baseAttack = THREE.AnimationUtils.subclip(
      clips.DaOrkh_Base_UUID,
      'DaOrkh_Base_UUID_45_Frames',
      0,
      ORKK_BASE_ATTACK_END_FRAME,
      ORKK_BASE_ATTACK_FPS,
    );
    const mixer = new THREE.AnimationMixer(model);
    const actions = {
      IdleWithShield: mixer.clipAction(clips.DaOrkh_Idle_With_Shield),
      IdleNoShield: mixer.clipAction(clips.DaOrkh_Idle_No_Shield),
      CasualWalk: mixer.clipAction(casualWalkOneSquare),
      Walking: mixer.clipAction(alignedWalking),
      Running: mixer.clipAction(alignedRunning),
      Encourage: mixer.clipAction(clips.DaOrkh_Skill_01),
      ShieldThrow: mixer.clipAction(clips.DaOrkh_Shield_Throw),
      CharacterAttack: mixer.clipAction(clips.DaOrkh_Skill_03),
      BoxAttack: mixer.clipAction(baseAttack),
      Dead: mixer.clipAction(clips.DaOrkh_Dead),
    };
    actions.CasualWalk.timeScale = ORKK_CASUAL_WALK_TIME_SCALE;
    actions.Walking.timeScale = ORKK_WALKING_TIME_SCALE;
    actions.Running.timeScale = ORKK_RUNNING_TIME_SCALE;
    actions.Encourage.setLoop(THREE.LoopOnce, 1); actions.Encourage.clampWhenFinished = true;
    actions.ShieldThrow.setLoop(THREE.LoopOnce, 1); actions.ShieldThrow.clampWhenFinished = true;
    actions.CharacterAttack.setLoop(THREE.LoopOnce, 1); actions.CharacterAttack.clampWhenFinished = true;
    actions.BoxAttack.setLoop(THREE.LoopOnce, 1); actions.BoxAttack.clampWhenFinished = true;
    actions.Dead.setLoop(THREE.LoopOnce, 1); actions.Dead.clampWhenFinished = true;
    actions.BoxAttack.timeScale = ORKK_BASE_ATTACK_TIME_SCALE;
    const playerId = root.userData.playerId as PlayerId | undefined;
    const shieldEquipped = playerId ? gameState.players[playerId]?.shieldEquipped !== false : true;
    const initial = shieldEquipped ? 'IdleWithShield' : 'IdleNoShield';
    actions[initial].play();
    mixer.update(0);
    const equippedShield = model.getObjectByName('Ironbound_Obelisk');
    if (equippedShield) { equippedShield.name = 'EquippedShield'; equippedShield.visible = shieldEquipped; }
    root.updateWorldMatrix(true, true);
    const releaseSocket = model.getObjectByName('Shield_Release_Socket');
    const rootWorldQuaternion = root.getWorldQuaternion(new THREE.Quaternion());
    const shieldIdleSocketLocalQuaternion = releaseSocket
      ? rootWorldQuaternion.invert().multiply(releaseSocket.getWorldQuaternion(new THREE.Quaternion()))
      : new THREE.Quaternion();
    const yawFreeIdleEuler = new THREE.Euler().setFromQuaternion(shieldIdleSocketLocalQuaternion, 'YXZ');
    yawFreeIdleEuler.y = 0;
    shieldIdleSocketLocalQuaternion.setFromEuler(yawFreeIdleEuler);
    root.userData.orkkAnimation = { mixer, actions, current: initial, shieldThrowReleaseMs: clips.DaOrkh_Shield_Throw.duration * 1000, shieldIdleSocketLocalQuaternion } satisfies OrkkAnimationState;
    root.userData.deathAnimationAvailable = true;
    objectGroups.forEach((shieldGroup, objectId) => {
      if (shieldGroup.userData.ownerId === playerId && !objectMovementAnimations.has(objectId)) settleOrkkShieldAtRest(shieldGroup);
    });
    root.traverse((child) => { if (playerId) child.userData.playerId = playerId; });
    const pendingAnimation = root.userData.pendingOrkkAnimation as 'Encourage' | 'ShieldThrow' | 'CharacterAttack' | 'BoxAttack' | undefined;
    if (pendingAnimation) { delete root.userData.pendingOrkkAnimation; playOrkkOneShot(playerId!, pendingAnimation); }
  } catch (error) {
    reportDiagnosticError('Failed to load Da Orkk model; keeping procedural fallback.', error);
    root.userData.deathAnimationAvailable = false;
  } finally {
    root.userData.characterModelLoadSettled = true;
  }
}

function playOrkkAnimation(group: THREE.Group, name: OrkkAnimationName, fade = 0.12) {
  const state = group.userData.orkkAnimation as OrkkAnimationState | undefined;
  if (!state || state.current === name) return;
  state.actions[state.current].fadeOut(fade);
  state.actions[name].reset().fadeIn(fade).play();
  state.current = name;
}

function aimMerylinAttack(group:THREE.Group,weapon:MerylinWeapon,target:THREE.Vector3) {
  group.userData.merylinAttackTarget=target.clone();
  const angles=group.userData.merylinHitDirections as Record<MerylinWeapon,number> | undefined;
  const dx=target.x-group.position.x,dz=target.z-group.position.z;
  if(Math.abs(dx)+Math.abs(dz)<.0001) return;
  const yaw=merylinAttackYaw(dx,dz,angles?.[weapon] ?? 0);
  group.userData.merylinAttackYaw=yaw;
  group.rotation.y=yaw;
}

function playMerylinSwing(playerId: PlayerId, impact: () => void, weapon: MerylinWeapon='frostmourne', target?:THREE.Vector3) {
  const waiting = merylinImpactWaits.get(playerId);
  if (waiting) { waiting.callbacks.push(impact); return; }
  debugRecorder.event('animation.attack-requested', { playerId, character: 'merylin', weapon });
  const group = dummyGroups.get(playerId);
  if(group && target) aimMerylinAttack(group,weapon,target);
  const state = group?.userData.merylinAnimation as MerylinAnimation | undefined;
  if (state) {
    state.attack(weapon);
    (group!.userData.merylinWeapons as MerylinWeapons).attack(weapon);
  } else if (group) group.userData.pendingMerylinBoxAttack = weapon;
  const startedAt = performance.now();
  merylinImpactWaits.set(playerId, { callbacks: [impact], fallbackAt: startedAt + merylinHitSeconds(weapon) * 1000, deadline: startedAt + ATTACK_IMPACT_TIMEOUT_MS });
}

function updateMerylinSwingImpacts(time: number) {
  for (const [id, wait] of merylinImpactWaits) {
    const group = dummyGroups.get(id);
    const state = group?.userData.merylinAnimation as MerylinAnimation | undefined;
    const canReachImpact = state ? state.isAttacking : group?.userData.characterModelLoadSettled === false;
    if (shouldWaitForAttackImpact(wait, time, canReachImpact, state?.hasSwingImpact, state?.deathEndsAt)) continue;
    merylinImpactWaits.delete(id);
    if (group) delete group.userData.pendingMerylinBoxAttack;
    debugRecorder.event('animation.impact', { playerId: id, character: 'merylin' });
    for (const callback of wait.callbacks) callback();
  }
}

function playObiWanAttack(playerId: PlayerId, clip: ObiWanAttackClip, impact: () => void = () => {}) {
  const waiting = obiWanAttackImpactWaits.get(playerId);
  if (waiting) { waiting.callbacks.push(impact); return; }
  debugRecorder.event('animation.attack-requested', { playerId, character: 'shinobi', clip });
  const player = gameState.players[playerId];
  if (!player || player.character !== 'shinobi') { impact(); return; }
  const group = dummyGroups.get(playerId);
  const state = group?.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  if (state) startObiWanAttack(state, clip);
  else if (group) {
    group.userData.pendingObiWanAttack = clip;
    group.userData.obiWanAttackEndsAt = performance.now() + (clip === OBI_WAN_CUT_THEM_LEGS_CLIP ? OBI_WAN_CUT_THEM_LEGS_DURATION_SECONDS : OBI_WAN_LEG_KICK_DURATION_SECONDS) * 1000;
  }
  const startedAt = performance.now();
  obiWanAttackImpactWaits.set(playerId, {
    callbacks: [impact],
    fallbackAt: startedAt + OBI_WAN_ATTACK_HIT_SECONDS[clip] * 1000,
    deadline: startedAt + ATTACK_IMPACT_TIMEOUT_MS,
  });
}

function updateObiWanAttackImpacts(time: number) {
  for (const [id, wait] of obiWanAttackImpactWaits) {
    const group = dummyGroups.get(id);
    const state = group?.userData.obiWanAnimation as ObiWanAnimationState | undefined;
    const canReachImpact = state ? Boolean(state.attack && !state.attack.finished) : group?.userData.characterModelLoadSettled === false;
    if (shouldWaitForAttackImpact(wait, time, canReachImpact, state?.attack?.impactReached, state?.deathEndsAt)) continue;
    obiWanAttackImpactWaits.delete(id);
    if (group) delete group.userData.pendingObiWanAttack;
    debugRecorder.event('animation.impact', { playerId: id, character: 'shinobi' });
    for (const callback of wait.callbacks) callback();
  }
}

function shouldWaitForAttackImpact(wait: Pick<AttackImpactWait, 'fallbackAt' | 'deadline'>, time: number, canReachImpact: boolean, reachedImpact?: boolean, deathEndsAt?: number) {
  // Prefer the live clip. An unavailable or interrupted clip uses the authored timing.
  return !reachedImpact && deathEndsAt === undefined && time < wait.deadline && (canReachImpact || time < wait.fallbackAt);
}

function startJohnCastAnimation(state: JohnAnimationState, animation: JohnAttackAnimationName = 'Attack') {
  if (!johnAnimationAvailableInForm(animation, state.spirit)) return false;
  state.actions[state.current].fadeOut(0.08);
  const action = state.actions[animation];
  action.stop();
  action.reset().setEffectiveTimeScale(johnAttackPlaybackRate(animation)).fadeIn(0.08).play();
  state.current = animation;
  state.attack = { animation, releaseSeconds: johnAttackReleaseSeconds(animation), releaseReached: false };
  if (state.staff) applyJohnScepterPose(state.staff, animation);
  return true;
}

function playJohnCast(
  playerId: PlayerId,
  target: THREE.Vector3,
  impact: () => void = () => {},
  attackerWasInSpiritForm?: boolean,
  cardId?: string,
  presentation?: { projectile?: boolean; releaseSeconds?: number; targetId?: PlayerId },
) {
  const character = dummyGroups.get(playerId);
  if (character) {
    const dx = target.x - character.position.x;
    const dz = target.z - character.position.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.0001) character.rotation.y = characterFacingRotation(character, dx, dz);
  }
  const waiting = johnCastWaits.get(playerId);
  if (waiting) { waiting.callbacks.push(impact); return; }
  debugRecorder.event('animation.attack-requested', { playerId, character: 'john-christ', cardId, spirit: attackerWasInSpiritForm });
  const player = gameState.players[playerId];
  if (!player || player.character !== 'john-christ') { impact(); return; }
  const spirit = Boolean(attackerWasInSpiritForm ?? player.spiritForm);
  const group = dummyGroups.get(playerId);
  const state = group?.userData[spirit ? 'johnSpiritAnimation' : 'johnNormalAnimation'] as JohnAnimationState | undefined;
  const animation: JohnAttackAnimationName = spirit ? 'Attack' : johnAttackAnimation(cardId);
  let releaseSeconds = presentation?.releaseSeconds
    ?? (spirit ? JOHN_SPIRIT_ATTACK_DAMAGE_SECONDS : johnAttackReleaseSeconds(animation));
  if (cardId === 'repent' && !spirit) {
    // Match the animation updater's end-of-clip tolerance so it cannot retire
    // the raised-hand pose before releasing the impact and damage counters.
    releaseSeconds = (state?.actions.Cleanse.getClip().duration ?? 26 / 24) - 1 / 120;
    if (group) group.userData.repentDamagePending = performance.now() + 5000;
  }
  if (state) {
    // A loaded rig starts immediately; only an absent rig gets a pending-load
    // marker. A stale marker would hold Spirit Form or the Blessing queue open.
    if (group) {
      delete group.userData[spirit ? 'pendingJohnSpiritAttack' : 'pendingJohnCast'];
      delete group.userData[spirit ? 'pendingJohnSpiritAttackReleaseSeconds' : 'pendingJohnCastReleaseSeconds'];
    }
    if (!startJohnCastAnimation(state, animation)) { impact(); return; }
  } else if (group) {
    if (spirit) {
      group.userData.pendingJohnSpiritAttack = true;
      group.userData.pendingJohnSpiritAttackReleaseSeconds = releaseSeconds;
    } else {
      group.userData.pendingJohnCast = animation;
      group.userData.pendingJohnCastReleaseSeconds = releaseSeconds;
    }
  }
  if (state?.attack) state.attack.releaseSeconds = releaseSeconds;
  johnCastWaits.set(playerId, {
    callbacks: [impact],
    target: target.clone(),
    targetId: presentation?.targetId,
    fallbackReleaseAt: performance.now() + releaseSeconds * 1000 / johnAttackPlaybackRate(animation),
    projectile: presentation?.projectile ?? (!spirit && johnAttackUsesProjectile(cardId)),
    beam: !spirit && animation === 'BlessedBeam' ? cardId === 'blessed-might' ? 'might' : 'light' : false,
    released: false,
    spirit,
  });
}

function launchJohnCastProjectile(playerId: PlayerId, wait: JohnCastWait, time: number) {
  debugRecorder.event('animation.projectile-released', { playerId, character: 'john-christ', spirit: wait.spirit });
  const character = dummyGroups.get(playerId);
  const state = character?.userData.johnNormalAnimation as JohnAnimationState | undefined;
  character?.updateWorldMatrix(true, true);
  const staffHead = state?.staff?.getObjectByName('JohnChristScepterHeadSocket');
  const hand = state?.model.getObjectByName('RightHand');
  const from = staffHead?.getWorldPosition(new THREE.Vector3())
    ?? hand?.getWorldPosition(new THREE.Vector3())
    ?? character?.position.clone().add(new THREE.Vector3(0, 1.45, 0))
    ?? wait.target.clone();
  const direction = wait.target.clone().sub(from).normalize();
  from.addScaledVector(direction, 0.13);
  const group = new THREE.Group();
  group.name = 'JohnCastOverheadProjectile';
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff0a6, emissive: 0xffa800, emissiveIntensity: 5.5, roughness: 0.18 }),
  );
  core.scale.set(1, 0.72, 1.6);
  core.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction);
  group.add(core);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffcf45, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  group.add(halo);
  group.add(new THREE.PointLight(0xffb62e, 4.8, 2.8, 2));
  group.position.copy(from);
  scene.add(group);
  johnCastProjectiles.push({
    playerId,
    group,
    from,
    to: wait.target.clone(),
    startedAt: time,
    duration: johnCastProjectileDurationMs(from.distanceTo(wait.target)),
    callbacks: wait.callbacks,
  });
  wait.released = true;
}

function updateJohnCastProjectiles(time: number, frameDeltaMs: number) {
  johnCastWaits.forEach((wait, playerId) => {
    if (wait.released) return;
    const state = dummyGroups.get(playerId)?.userData[wait.spirit ? 'johnSpiritAnimation' : 'johnNormalAnimation'] as JohnAnimationState | undefined;
    if (wait.beam && state?.attack) {
      if (!state.attack.releaseReached) return;
    } else if (!state?.attack?.releaseReached && time < wait.fallbackReleaseAt + (state ? 180 : 0)) return;
    if (wait.beam) {
      const origin = johnBeamOrigin(playerId, wait.target);
      const target = johnBeamTarget(wait);
      const style = wait.beam;
      const effect = johnBlessedBeamPools[style].acquire();
      effect.start(origin.distanceTo(target), () => {
        debugRecorder.event('animation.blessed-beam-impact', { playerId, style });
        for (const callback of wait.callbacks) callback();
        syncBoard();
      });
      wait.released = true;
      johnBlessedBeams.push({ playerId, wait, effect });
      scene.add(effect.group);
      debugRecorder.event('animation.blessed-beam-released', { playerId, style, travelMs: Math.round(effect.travelMs) });
      if (!state) {
        const group = dummyGroups.get(playerId);
        if (group) { delete group.userData.pendingJohnCast; delete group.userData.pendingJohnCastReleaseSeconds; }
      }
      return;
    }
    if (wait.projectile) {
      launchJohnCastProjectile(playerId, wait, time);
      return;
    }
    wait.released = true;
    johnCastWaits.delete(playerId);
    for (const callback of wait.callbacks) callback();
    syncBoard();
  });
  for (let index = johnBlessedBeams.length - 1; index >= 0; index--) {
    const beam = johnBlessedBeams[index];
    if (!beam.effect.update(frameDeltaMs, johnBeamOrigin(beam.playerId, beam.wait.target), johnBeamTarget(beam.wait))) continue;
    beam.effect.stop();
    johnBlessedBeams.splice(index, 1);
    if (johnCastWaits.get(beam.playerId) === beam.wait) johnCastWaits.delete(beam.playerId);
  }
  for (let index = johnCastProjectiles.length - 1; index >= 0; index--) {
    const projectile = johnCastProjectiles[index];
    const progress = Math.min(1, (time - projectile.startedAt) / projectile.duration);
    const eased = 1 - Math.pow(1 - progress, 2);
    projectile.group.position.lerpVectors(projectile.from, projectile.to, eased);
    projectile.group.position.y += Math.sin(progress * Math.PI) * 0.12;
    projectile.group.scale.setScalar(0.9 + Math.sin(progress * Math.PI) * 0.28);
    if (progress < 1) continue;
    scene.remove(projectile.group);
    projectile.group.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      (part.material as THREE.Material).dispose();
    });
    johnCastProjectiles.splice(index, 1);
    johnCastWaits.delete(projectile.playerId);
    for (const callback of projectile.callbacks) callback();
  }
}

function johnBeamOrigin(playerId: PlayerId, fallback: THREE.Vector3) {
  const group = dummyGroups.get(playerId);
  const state = group?.userData.johnNormalAnimation as JohnAnimationState | undefined;
  return state?.staff?.getObjectByName('JohnChristScepterHeadSocket')?.getWorldPosition(new THREE.Vector3())
    ?? group?.localToWorld(new THREE.Vector3(0, 1.8, -0.5))
    ?? fallback.clone();
}

function johnBeamTarget(wait: JohnCastWait) {
  const target = wait.targetId ? dummyGroups.get(wait.targetId) : undefined;
  return target?.localToWorld(new THREE.Vector3(0, 1.25, 0)) ?? wait.target.clone();
}

function syncBlessingPresentationEvents() {
  for (const event of gameState.blessingAnimations) {
    if (processedBlessingAnimations.has(event.id)) continue;
    processedBlessingAnimations.add(event.id);
    const queue = blessingPresentationQueues.get(event.playerId) ?? [];
    queue.push({ ...event, released: false, attackObserved: false });
    blessingPresentationQueues.set(event.playerId, queue);
  }
}

function unreleasedBlessingForCard(instanceId: string) {
  for (const queue of blessingPresentationQueues.values()) {
    if (queue.some((presentation) => presentation.cardInstanceId === instanceId && !presentation.released)) return true;
  }
  return false;
}

function displayedStoicShell(playerId: PlayerId, actual: boolean) {
  if (!actual) return false;
  return !(blessingPresentationQueues.get(playerId) ?? []).some((presentation) => presentation.revealStoicShell && !presentation.released);
}

function johnAttackAnimationActive(playerId: PlayerId) {
  const group = dummyGroups.get(playerId);
  const normal = group?.userData.johnNormalAnimation as JohnAnimationState | undefined;
  const spirit = group?.userData.johnSpiritAnimation as JohnAnimationState | undefined;
  return Boolean(normal?.attack || spirit?.attack || group?.userData.pendingJohnCast || group?.userData.pendingJohnSpiritAttack || johnCastWaits.has(playerId));
}

function enemyAttackAnimationActive(defenderId: PlayerId, time: number) {
  for (const [playerId, group] of dummyGroups) {
    if (playerId === defenderId) continue;
    const merylin = group.userData.merylinAnimation as MerylinAnimation | undefined;
    if (merylin?.isAttacking) return true;
    const obiWan = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
    if (obiWan?.attack && !obiWan.attack.finished) return true;
    const orkk = group.userData.orkkAnimation as OrkkAnimationState | undefined;
    if (orkk?.characterAttack && !orkk.characterAttack.finished) return true;
    if (orkk?.oneShotUntil && time < orkk.oneShotUntil && (orkk.current === 'CharacterAttack' || orkk.current === 'BoxAttack')) return true;
    const john = group.userData.johnNormalAnimation as JohnAnimationState | undefined;
    const johnSpirit = group.userData.johnSpiritAnimation as JohnAnimationState | undefined;
    if (john?.attack || johnSpirit?.attack) return true;
  }
  return false;
}

function startJohnBlessingAnimation(state: JohnAnimationState, presentation: BlessingPresentation) {
  if (!johnAnimationAvailableInForm('Blessing', state.spirit)) return false;
  state.actions[state.current].fadeOut(0.08);
  const action = state.actions.Blessing;
  action.stop();
  action.reset().setEffectiveTimeScale(1).fadeIn(0.08).play();
  state.current = 'Blessing';
  state.blessing = { presentation };
  if (state.staff) applyJohnScepterPose(state.staff, 'Blessing');
  return true;
}

function releaseBlessingPresentation(presentation: BlessingPresentation) {
  if (presentation.released) return;
  presentation.released = true;
  completedAttackEffectAnimations.add(presentation.id);
  spawnEffectMessage(presentation.playerId, cardDefinition({ instanceId: presentation.cardInstanceId, cardId: presentation.cardId }).name, 'blessing');
  if (presentation.cardId === 'blessing-swiftness') {
    spawnStatEffectVisual(presentation.playerId, 1, 'MOV');
    const player = gameState.players[presentation.playerId];
    const character = dummyGroups.get(presentation.playerId);
    if (player) spawnSwiftness(scene, character?.position ?? worldPosition(player.position), player.spiritForm, true, character);
  }
  const group = dummyGroups.get(presentation.playerId);
  const player = gameState.players[presentation.playerId];
  if (group && player) updateStoicShellAura(group, displayedStoicShell(presentation.playerId, player.stoicShell));
  renderUI();
  if (gameState.objectPushAnimations.some((event) => event.arcaneBarrier?.waitForAttackEffectIds?.includes(presentation.id))) syncBoard();
}

function updateBlessingPresentationQueues(time: number) {
  for (const [playerId, queue] of blessingPresentationQueues) {
    const presentation = queue[0];
    if (!presentation) { blessingPresentationQueues.delete(playerId); continue; }
    const player = gameState.players[playerId];
    const group = dummyGroups.get(playerId);
    const state = group?.userData.johnNormalAnimation as JohnAnimationState | undefined;
    if (!player || player.character !== 'john-christ' || player.hp <= 0) {
      releaseBlessingPresentation(presentation);
      queue.shift();
      continue;
    }
    // Gameplay must never wait for a clip that does not exist in the active
    // form. Resolve the event immediately and skip only its presentation.
    if (!johnAnimationAvailableInForm('Blessing', player.spiritForm)) {
      releaseBlessingPresentation(presentation);
      queue.shift();
      continue;
    }
    if (!state) {
      if (group?.userData.characterModelLoadSettled !== false) {
        releaseBlessingPresentation(presentation);
        queue.shift();
      }
      continue;
    }
    if (state.blessing) continue;
    if (presentation.source === 'attack' && presentation.playAttackFirst) {
      if (johnAttackAnimationActive(playerId)) presentation.attackObserved = true;
      if (!presentation.attackObserved || state.attack) continue;
    }
    if (presentation.source === 'block' && enemyAttackAnimationActive(playerId, time)) continue;
    if (!startJohnBlessingAnimation(state, presentation)) {
      releaseBlessingPresentation(presentation);
      queue.shift();
    }
  }
}

function playLoganSpell(playerId: PlayerId, cardId: LoganSpell, target: THREE.Vector3, consume: boolean,
  impact: (index: number, last: boolean) => void, secondBolt = false) {
  const group = dummyGroups.get(playerId);
  const to = target.clone().add(new THREE.Vector3(0, 1.05, 0));
  loganCastingPlayers.add(playerId);
  applyWizardPowerVisualIntent({ kind: 'cast', playerId, target: to, hold: true });
  loganPowerWaits.set(playerId, { fallbackAt: performance.now() + 8000, launch: () => {
    startLoganBoltSequence(secondBolt, hit => {
      const hand = group?.getObjectByName('mixamorigLeftHand');
      group?.updateWorldMatrix(true, true);
      const from = hand?.getWorldPosition(new THREE.Vector3())
        ?? (group?.position ?? worldPosition(gameState.players[playerId].position)).clone().add(new THREE.Vector3(0, 1.35, 0));
      from.addScaledVector(to.clone().sub(from).normalize(), 0.2);
      const startedAt = performance.now();
      if (cardId === 'grimoire-cleanse' || cardId === 'snowball-effect') {
        const visual = (cardId === 'grimoire-cleanse' ? grimoireCleansePool : snowballPool).acquire();
        visual.start(scene, from, to, consume, startedAt, hit);
        loganAttackVisuals.push(visual);
      } else {
        const visual = loganBoltPool.acquire();
        visual.start(scene, from, to, cardId, consume, startedAt, hit);
        loganAttackVisuals.push(visual);
      }
    }, (index, last) => {
      if (last) loganCastingPlayers.delete(playerId);
      impact(index, last);
    });
  } });
}

function playBoxAttack(playerId: PlayerId, impact: () => void = () => {}, cardId?: string, target?: THREE.Vector3, attackerWasInSpiritForm?: boolean): number {
  if (isLoganSpell(cardId) && target) {
    const consume = gameState.players[playerId].manaMode === 'consume';
    playLoganSpell(playerId, cardId, target, consume, (_index, last) => { if (last) impact(); }, cardId === 'mana-barrage' && consume);
    return Number.POSITIVE_INFINITY;
  }
  const group = dummyGroups.get(playerId);
  if (group?.userData.character === 'magician' && target) {
    applyWizardPowerVisualIntent({ kind: 'cast', playerId, target: target.clone().add(new THREE.Vector3(0, 1.05, 0)), hold: false });
    const wizard = group.userData.wizardAnimation as WizardAnimationState | undefined;
    return wizard ? ARCHMAGE_RAISE_SECONDS * 1000 : 650;
  }
  if (group?.userData.character === 'merylin') {
    playMerylinSwing(playerId, impact, merylinWeaponForCard(cardId), target);
    return Number.POSITIVE_INFINITY;
  }
  const player = gameState.players[playerId];
  const obiWanClip = player ? obiWanAttackClip(player.character, player.lightsaberBuff, cardId) : null;
  if (obiWanClip) {
    playObiWanAttack(playerId, obiWanClip, impact);
    return Number.POSITIVE_INFINITY;
  }
  if (player?.character === 'john-christ') {
    playJohnCast(playerId, (target ?? group?.position ?? new THREE.Vector3()).clone().add(new THREE.Vector3(0, 0.8, 0)), impact, attackerWasInSpiritForm ?? player.spiritForm, cardId);
    return Number.POSITIVE_INFINITY;
  }
  playOrkkOneShot(playerId, 'BoxAttack');
  return (ORKK_BASE_ATTACK_IMPACT_FRAME / ORKK_BASE_ATTACK_FPS) * 1000 / ORKK_BASE_ATTACK_TIME_SCALE;
}

function playOrkkOneShot(playerId: PlayerId, name: 'Encourage' | 'ShieldThrow' | 'CharacterAttack' | 'BoxAttack') {
  const group = dummyGroups.get(playerId);
  const state = group?.userData.orkkAnimation as OrkkAnimationState | undefined;
  if (!group) return;
  if (!state) { group.userData.pendingOrkkAnimation = name; return; }
  const action = state.actions[name];
  if (state.current === name) {
    action.stop();
    action.reset().fadeIn(0.08).play();
  } else {
    playOrkkAnimation(group, name, 0.08);
  }
  action.paused = false;
  action.enabled = true;
  state.characterAttack = name === 'CharacterAttack' ? { impactReached: false } : undefined;
  const effectiveTimeScale = Math.max(Math.abs(action.getEffectiveTimeScale()), Math.abs(action.timeScale), 0.001);
  state.oneShotUntil = performance.now() + action.getClip().duration * 1000 / effectiveTimeScale;
}

function playOrkkCharacterAttack(playerId: PlayerId, impact: () => void = () => {}) {
  const waiting = orkkAttackImpactWaits.get(playerId);
  if (waiting) { waiting.callbacks.push(impact); return; }
  debugRecorder.event('animation.attack-requested', { playerId, character: 'orkk', clip: 'CharacterAttack' });
  const player = gameState.players[playerId];
  if (!player || player.character !== 'orkk') { impact(); return; }
  playOrkkOneShot(playerId, 'CharacterAttack');
  const startedAt = performance.now();
  orkkAttackImpactWaits.set(playerId, {
    callbacks: [impact],
    fallbackAt: startedAt + ORKK_CHARACTER_ATTACK_IMPACT_FRAME / ORKK_CHARACTER_ATTACK_FPS * 1000,
    deadline: startedAt + ATTACK_IMPACT_TIMEOUT_MS,
  });
}

function updateOrkkAttackImpacts(time: number) {
  for (const [id, wait] of orkkAttackImpactWaits) {
    const group = dummyGroups.get(id);
    const state = group?.userData.orkkAnimation as OrkkAnimationState | undefined;
    const reached = state?.characterAttack?.impactReached === true;
    const playing = state?.current === 'CharacterAttack' && state.deathEndsAt === undefined
      && state.actions.CharacterAttack.isRunning() && !state.actions.CharacterAttack.paused
      && state.actions.CharacterAttack.getEffectiveTimeScale() > 0;
    // Let an intact authored clip reach its hit frame even at a slow speed.
    // Interrupted/stopped clips must not strand deferred HP and death forever.
    const loadingGrace = !state && group?.userData.characterModelLoadSettled === false ? 2000 : 0;
    if (!reached && state?.deathEndsAt === undefined && ((playing && (wait.deadline === undefined || time < wait.deadline)) || time < wait.fallbackAt + loadingGrace)) continue;
    orkkAttackImpactWaits.delete(id);
    if (group?.userData.pendingOrkkAnimation === 'CharacterAttack') delete group.userData.pendingOrkkAnimation;
    debugRecorder.event('animation.impact', { playerId: id, character: 'orkk', recovered: !reached });
    for (const callback of wait.callbacks) callback();
  }
}

function playOrkkDeathAnimation(playerId: PlayerId, startedAt: number): number | null {
  const group = dummyGroups.get(playerId);
  const state = group?.userData.orkkAnimation as OrkkAnimationState | undefined;
  if (!group || !state || !group.userData.deathAnimationAvailable) return null;
  if (state.deathEndsAt !== undefined) return state.deathEndsAt;
  state.actions[state.current].fadeOut(0.12);
  state.actions.Dead.reset().fadeIn(0.12).play();
  state.current = 'Dead';
  state.oneShotUntil = undefined;
  const duration = state.actions.Dead.getClip().duration * 1000;
  state.deathEndsAt = startedAt + duration;
  return state.deathEndsAt;
}

function applyOrkkVisualIntent(intent: OrkkVisualIntent) {
  debugRecorder.event('animation.visual-intent', { playerId: intent.playerId, character: 'orkk', animation: intent.animation });
  const group = dummyGroups.get(intent.playerId);
  if (!group) return;
  if (intent.target) {
    const dx = intent.target.x - group.position.x;
    const dz = intent.target.z - group.position.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.0001) group.rotation.y = characterFacingRotation(group, dx, dz);
  }
  playOrkkOneShot(intent.playerId, intent.animation);
}

function updateOrkkAnimation(group: THREE.Group, playerId: PlayerId, moving: boolean, deltaSeconds: number) {
  const state = group.userData.orkkAnimation as OrkkAnimationState | undefined;
  if (!state) return;
  state.mixer.update(deltaSeconds);
  if (state.deathEndsAt !== undefined) return;
  if (state.characterAttack) {
    const action = state.actions.CharacterAttack;
    state.characterAttack.impactReached ||= action.time >= ORKK_CHARACTER_ATTACK_IMPACT_FRAME / ORKK_CHARACTER_ATTACK_FPS;
    if (action.isRunning()) return;
    if (!state.characterAttack.finished) {
      action.fadeOut(0.1);
      const equippedShield = group.getObjectByName('EquippedShield');
      const idle = gameState.players[playerId].shieldEquipped && equippedShield?.visible !== false ? 'IdleWithShield' : 'IdleNoShield';
      state.actions[idle].reset().fadeIn(0.1).play();
      state.current = idle;
      state.oneShotUntil = undefined;
      state.characterAttack.finished = true;
      return;
    }
    state.characterAttack = undefined;
  }
  if (state.oneShotUntil !== undefined && state.actions[state.current].isRunning()) return;
  state.oneShotUntil = undefined;
  if (moving) {
    const movement = movementAnimations.get(playerId);
    const squares = movement?.travelSquares ?? movement?.path?.length ?? 1;
    const movementName = movement?.fastRun || squares >= 3 ? 'Running' : squares === 2 ? 'Walking' : 'CasualWalk';
    playOrkkAnimation(group, movementName);
  } else {
    const equippedShield = group.getObjectByName('EquippedShield');
    const visiblyEquipped = gameState.players[playerId].shieldEquipped && equippedShield?.visible !== false;
    playOrkkAnimation(group, visiblyEquipped ? 'IdleWithShield' : 'IdleNoShield');
  }
}

function ensureMatchEndPresentation() {
  if (gameState.phase !== 'finished') return;
  const defeatedIds = (Object.keys(gameState.players) as PlayerId[]).filter((id) => gameState.players[id].hp <= 0);
  const key = `${gameState.turn}:${gameState.winner ?? 'none'}:${defeatedIds.join(',')}`;
  if (matchEndPresentation?.key === key) return;
  const newlyDefeatedId = defeatedIds.find((id) => pendingDeathAnimationIds.has(id)) ?? defeatedIds[0] ?? null;
  matchEndPresentation = {
    key,
    defeatedId: newlyDefeatedId,
    phase: newlyDefeatedId ? 'effects' : 'ready',
  };
}

function resetMatchEndPresentation() {
  if (!matchEndPresentation) return;
  dummyGroups.forEach((group, playerId) => {
    const merylin = group.userData.merylinAnimation as MerylinAnimation | undefined;
    if (merylin?.deathEndsAt !== undefined) merylin.reset();
    const orkk = group.userData.orkkAnimation as OrkkAnimationState | undefined;
    if (orkk?.deathEndsAt !== undefined) {
      orkk.actions.Dead.stop();
      const idle = gameState.players[playerId]?.shieldEquipped ? 'IdleWithShield' : 'IdleNoShield';
      orkk.actions[idle].reset().play();
      orkk.current = idle;
      orkk.deathEndsAt = undefined;
    }
    const obiWan = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
    if (obiWan?.deathEndsAt !== undefined) {
      obiWan.actions.Dead.stop();
      obiWan.actions.Idle.reset().play();
      obiWan.current = 'Idle';
      obiWan.deathEndsAt = undefined;
    }
    const wizard = group.userData.wizardAnimation as WizardAnimationState | undefined;
    if (wizard?.deathEndsAt !== undefined) {
      wizard.reset();
    }
  });
  pendingDeathAnimationIds.clear();
  proceduralDeathAnimations.clear();
  matchEndPresentation = null;
}

function resetPerkUndoVisuals() {
  const removeEffect = (root: THREE.Object3D) => {
    root.removeFromParent();
    root.traverse((part) => {
      if (part instanceof THREE.Mesh || part instanceof THREE.Line) part.geometry.dispose();
      if (part instanceof THREE.Mesh || part instanceof THREE.Line || part instanceof THREE.Sprite) {
        for (const material of Array.isArray(part.material) ? part.material : [part.material]) material.dispose();
      }
    });
  };
  const previousSummary = lastCombatSummaryHtml;
  resetSeriesMatchVisuals();
  lastCombatSummaryHtml = previousSummary;
  clearPerkUseLabels();
  for (const { visual } of fireboltAnimations.splice(0)) visual.dispose();
  for (const { mesh } of spellProjectileAnimations.splice(0)) removeEffect(mesh);
  for (const { mesh } of moonwaveAnimations.splice(0)) removeEffect(mesh);
  for (const { group } of johnCastProjectiles.splice(0)) removeEffect(group);
  for (const { group } of holyFireAnimations.splice(0)) removeEffect(group);
  for (const { group } of stoicShellHealAnimations.splice(0)) removeEffect(group);
  for (const { group } of manaConsumeAnimations.splice(0)) removeEffect(group);
  for (const { line } of replicatePullAnimations.splice(0)) removeEffect(line);
  for (const { line } of spectreRelocateTethers.splice(0)) removeEffect(line);
  for (const portal of portalTeleports.values()) portal.visual.dispose();
  portalTeleports.clear();
  pendingDamageVisuals.clear();
  impactTriggeredCharacterMovements.clear();
  pendingMovementCancellationTargets.clear();
  impactAnimations.clear();
  destructionRouteProgress.clear();
  blessingPresentationQueues.clear();
  for (const { sprite } of damageNumbers.splice(0)) removeEffect(sprite);
  for (const { element } of statEffectBubbles.splice(0)) { overlayMeasurements.forget(element); element.remove(); }
  // Restored events are history; they should not spawn effects a second time.
  for (const event of gameState.objectPushAnimations) processedObjectPushAnimations.add(event.id);
  for (const event of gameState.spellProjectiles ?? []) processedSpellProjectiles.add(event.id);
  for (const event of gameState.blessingAnimations ?? []) processedBlessingAnimations.add(event.id);
}

function resetSeriesMatchVisuals() {
  clearThorns();
  clearSwiftness();
  clearSweetPotatoEffects();
  resetMatchEndPresentation();
  resetCombatSummary();
  boardVisualKey = '';
  lastVisualCells.clear();
  lastObjectVisualCells.clear();
  movementAnimations.clear();
  pendingOnlineDanceSteps.clear();
  dashWindTrails.clear();
  objectMovementAnimations.clear();
  objectImpactAnimations.clear();
  processedObjectPushAnimations.clear();
  completedObjectMovementAnimationIds.clear();
  dummyGroups.forEach((group) => { disposePyroChargeVisuals(group); disposeFlameWardVisuals(group); disposePyrodashVisuals(group); scene.remove(group); });
  dummyGroups.clear();
  objectGroups.forEach((group) => { if (group.userData.objectKind === 'lens') disposeLens(group); scene.remove(group); });
  objectGroups.clear();
}

function playAvailableDeathAnimation(playerId: PlayerId, startedAt: number) {
  const group = dummyGroups.get(playerId);
  if (!group) return null;
  if (group.userData.character === 'magician') return playWizardDeathAnimation(playerId, startedAt);
  if (group.userData.character === 'orkk') return playOrkkDeathAnimation(playerId, startedAt);
  if (group.userData.character === 'shinobi') return playObiWanDeathAnimation(playerId, startedAt);
  if (group.userData.character === 'merylin' && group.userData.merylinAnimation) {
    return (group.userData.merylinAnimation as MerylinAnimation).die(startedAt);
  }
  if (group.userData.character === 'john-christ' && group.userData.johnSpiritAnimation) {
    updateSpiritFormVisual(group, true);
    const state = group.userData.johnSpiritAnimation as JohnAnimationState;
    if (state.deathEndsAt !== undefined) return state.deathEndsAt;
    state.mixer.stopAllAction();
    state.death!.reset().setEffectiveTimeScale(1).play();
    state.deathEndsAt = startedAt + state.death!.getClip().duration * 1000;
    return state.deathEndsAt;
  }
  const existing = proceduralDeathAnimations.get(playerId);
  if (existing) return existing.startedAt + existing.duration;
  const duration = 700;
  proceduralDeathAnimations.set(playerId, { startedAt, duration, fromRotation: group.rotation.z });
  return startedAt + duration;
}

function actionMovementAndEffectsActive() {
  return fireboltAnimations.length > 0 || spellProjectileAnimations.length > 0 || johnCastProjectiles.length > 0
    || johnBlessedBeams.length > 0 || moonwaveAnimations.length > 0 || holyFireAnimations.length > 0
    || objectMovementAnimations.size > 0 || movementAnimations.size > 0 || objectImpactAnimations.size > 0 || impactAnimations.size > 0;
}

function botActionPresentationActive(time: number) {
  // The reveal and Frostmourne choice must resolve before the queued hit can play.
  if (gameState.combatReveal || gameState.phase === 'choosing-frostmourne') return false;
  if (combatAnimationImpactPending() || (Number.isFinite(postCombatVisualNotBefore) && time < postCombatVisualNotBefore)
    || actionMovementAndEffectsActive() || loganPowerWaits.size > 0 || loganAttackVisuals.length > 0
    || merylinImpactWaits.size > 0 || orkkAttackImpactWaits.size > 0 || obiWanAttackImpactWaits.size > 0 || johnCastWaits.size > 0
    || repentFireAnimations.length > 0 || manaConsumeAnimations.length > 0 || stoicShellHealAnimations.length > 0
    || spellblockVisual || manaShieldVisual || oracleBlockVisual || counterspellVisuals.length > 0 || arcaneBarriersActive()) return true;
  for (const group of dummyGroups.values()) {
    const orkk = group.userData.orkkAnimation as OrkkAnimationState | undefined;
    if (orkk?.oneShotUntil !== undefined) return true;
    if ((group.userData.merylinAnimation as MerylinAnimation | undefined)?.isAttacking) return true;
    const obiWan = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
    if (obiWan?.attack && !obiWan.attack.finished) return true;
    if (obiWan?.power && obiWan.power.phase !== 'holding') return true;
    const wizard = group.userData.wizardAnimation as WizardAnimationState | undefined;
    if (wizard?.power && wizard.power.phase !== 'holding') return true;
    if ((group.userData.spectreAnimation as SpectreAnimationState | undefined)?.oneShot) return true;
    const john = group.userData.johnAnimation as JohnAnimationState | undefined;
    if (john?.attack || john?.blessing) return true;
  }
  return false;
}

function finishingBlowVisualsActive(time: number) {
  if (actionMovementAndEffectsActive()) return true;
  if (damageNumbers.length > 0 || statEffectBubbles.length > 0 || stoicShellHealAnimations.length > 0 || manaConsumeAnimations.length > 0) return true;
  for (const group of dummyGroups.values()) {
    const wizard = group.userData.wizardAnimation as WizardAnimationState | undefined;
    if (wizard?.power) return true;
    const obiWan = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
    if (obiWan?.power || (obiWan?.attack && !obiWan.attack.finished)) return true;
    const orkk = group.userData.orkkAnimation as OrkkAnimationState | undefined;
    if (orkk?.deathEndsAt === undefined && orkk?.oneShotUntil && time < orkk.oneShotUntil) return true;
    const spectre = group.userData.spectreAnimation as SpectreAnimationState | undefined;
    if (spectre?.oneShot) return true;
  }
  return false;
}

function updatePendingDeathAnimations(time: number) {
  if (gameState.phase === 'finished' || pendingDeathAnimationIds.size === 0 || time < postCombatVisualNotBefore || finishingBlowVisualsActive(time)) return;
  pendingDeathAnimationIds.forEach((playerId) => {
    const group = dummyGroups.get(playerId);
    if (!group || gameState.players[playerId]?.hp > 0) {
      pendingDeathAnimationIds.delete(playerId);
      return;
    }
    if (group.userData.characterModelLoadSettled === false) return;
    playAvailableDeathAnimation(playerId, time);
    pendingDeathAnimationIds.delete(playerId);
  });
}

function updateMatchEndPresentation(time: number) {
  if (gameState.phase !== 'finished') return;
  ensureMatchEndPresentation();
  const presentation = matchEndPresentation;
  if (!presentation || presentation.phase === 'ready') return;
  if (presentation.phase === 'effects') {
    if (time < postCombatVisualNotBefore || finishingBlowVisualsActive(time)) return;
    const defeated = presentation.defeatedId ? gameState.players[presentation.defeatedId] : null;
    const group = presentation.defeatedId ? dummyGroups.get(presentation.defeatedId) : undefined;
    if (defeated && group?.userData.characterModelLoadSettled === false) return;
    const deathEndsAt = defeated && presentation.defeatedId
      ? playAvailableDeathAnimation(presentation.defeatedId, time)
      : null;
    if (deathEndsAt) {
      presentation.phase = 'death';
      presentation.deathEndsAt = deathEndsAt;
    } else {
      presentation.phase = 'delay';
      presentation.revealAt = time + 1000;
    }
    return;
  }
  if (presentation.phase === 'death') {
    if (time < (presentation.deathEndsAt ?? time)) return;
    presentation.phase = 'delay';
    presentation.revealAt = time + 1000;
    return;
  }
  if (presentation.phase === 'delay' && time >= (presentation.revealAt ?? time)) {
    presentation.phase = 'ready';
    renderMatchResults();
  }
}

function createLongHatLogan(playerColor = 0x169bd3) {
  const root = new THREE.Group(); const body = new THREE.Group(); body.name = 'LongHatLoganBody'; root.add(body);
  root.userData.deathAnimationAvailable = false;
  root.userData.characterModelLoadSettled = false;
  root.userData.facingSide = 'positive-z';
  const robe = new THREE.MeshStandardMaterial({ color: 0x182354, roughness: 0.72, metalness: 0.16 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x8f79c7, roughness: 0.58 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc79a78, roughness: 0.74 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a321d, roughness: 0.9 });
  const sapphire = new THREE.MeshStandardMaterial({ color: 0x42baff, emissive: 0x087edb, emissiveIntensity: 3.5, roughness: 0.12 });
  const star = new THREE.MeshStandardMaterial({ color: 0xffe99a, emissive: 0xd7a93c, emissiveIntensity: 1.7 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent = body) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.castShadow = true; parent.add(mesh); return mesh; };
  add(new THREE.ConeGeometry(0.48, 1.18, 22), robe, [0, 0.68, 0]);
  add(new THREE.SphereGeometry(0.25, 22, 16), skin, [0, 1.57, 0]);
  add(new THREE.CylinderGeometry(0.48, 0.48, 0.08, 28), trim, [0, 1.83, 0]);
  const hat = add(new THREE.ConeGeometry(0.34, 1.42, 24), robe, [0.08, 2.5, 0]); hat.rotation.z = -0.13;
  for (const [x, y, z] of [[-0.23, 0.75, -0.42], [0.17, 1.03, -0.38], [-0.1, 1.28, -0.31], [0.08, 2.35, -0.25], [-0.12, 2.67, -0.18]] as [number, number, number][]) add(new THREE.OctahedronGeometry(0.055, 0), star, [x, y, z]);
  const arm = add(new THREE.CapsuleGeometry(0.08, 0.48, 6, 10), robe, [0.38, 1.15, 0]); arm.rotation.z = 0.48;
  const wand = add(new THREE.CylinderGeometry(0.035, 0.045, 0.86, 12), wood, [0.62, 1.43, -0.03]); wand.rotation.z = -0.42;
  add(new THREE.OctahedronGeometry(0.11, 1), sapphire, [0.8, 1.82, -0.03]);
  root.userData.player = true;
  const manaAura = new THREE.Group(); manaAura.name = 'ManaOrbAura'; root.add(manaAura);
  for (let index = 0; index < 3; index++) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 14), new THREE.MeshStandardMaterial({ color: 0x69d4ff, emissive: 0x168fe8, emissiveIntensity: 4.2, roughness: 0.08, transparent: true, opacity: 0.96 }));
    orb.name = `ManaOrb${index + 1}`; orb.visible = false; orb.userData.orbIndex = index; randomizeManaOrbit(orb); manaAura.add(orb);
  }
  attachLongHatLoganModel(root, body);
  return root;
}

function loadDaOrkhAsset() {
  return daOrkhAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/da-orkh-optimized-skill03.glb?v=20260916-1`).then((asset) => {
    daOrkhAsset = asset;
    asset.scene.updateWorldMatrix(true, true);
    return asset;
  }).catch((error) => {
    daOrkhAssetPromise = null;
    throw error;
  });
}

function getOrkkRageGlowTexture() {
  if (orkkRageGlowTexture) return orkkRageGlowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create Da Orkk Rage glow texture.');
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255, 245, 224, 1)');
  gradient.addColorStop(0.14, 'rgba(255, 92, 42, 0.95)');
  gradient.addColorStop(0.42, 'rgba(255, 16, 4, 0.48)');
  gradient.addColorStop(1, 'rgba(160, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  orkkRageGlowTexture = new THREE.CanvasTexture(canvas);
  orkkRageGlowTexture.colorSpace = THREE.SRGBColorSpace;
  return orkkRageGlowTexture;
}

function installOrkkRageCoreGlow(root: THREE.Group, model: THREE.Group) {
  const socket = model.getObjectByName('Scepter_Core_Socket');
  if (!socket || socket.getObjectByName('OrkkRageCoreEffect')) return;
  root.updateWorldMatrix(true, true);
  const socketWorldScale = socket.getWorldScale(new THREE.Vector3());
  const effect = new THREE.Group();
  effect.name = 'OrkkRageCoreEffect';
  effect.userData.strength = 0;
  effect.userData.inverseWorldScale = new THREE.Vector3(
    1 / Math.max(socketWorldScale.x, 0.0001),
    1 / Math.max(socketWorldScale.y, 0.0001),
    1 / Math.max(socketWorldScale.z, 0.0001),
  );

  const shellMaterial = new THREE.MeshBasicMaterial({
    color: 0xff1804,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), shellMaterial);
  shell.name = 'OrkkRageCoreShell';
  shell.renderOrder = 7;
  const inverseScale = effect.userData.inverseWorldScale as THREE.Vector3;
  shell.userData.baseScale = new THREE.Vector3(0.38 * inverseScale.x, 0.32 * inverseScale.y, 0.32 * inverseScale.z);
  shell.scale.copy(shell.userData.baseScale as THREE.Vector3);
  effect.add(shell);

  const auraMaterial = new THREE.SpriteMaterial({
    map: getOrkkRageGlowTexture(),
    color: 0xff2408,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const glow = new THREE.Sprite(auraMaterial);
  glow.name = 'OrkkRageCoreGlow';
  glow.renderOrder = 8;
  glow.userData.baseScale = new THREE.Vector3(
    0.52 * inverseScale.x,
    0.52 * inverseScale.y,
    1,
  );
  glow.scale.copy(glow.userData.baseScale as THREE.Vector3);
  effect.add(glow);

  for (let index = 0; index < 7; index++) {
    const particle = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getOrkkRageGlowTexture(),
      color: index % 2 === 0 ? 0xff2a06 : 0xff6a12,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }));
    particle.name = `OrkkRageCoreParticle${index + 1}`;
    particle.renderOrder = 9;
    particle.userData.phase = index / 7;
    particle.userData.speed = 0.72 + (index % 3) * 0.16;
    particle.userData.worldSize = 0.075 + (index % 3) * 0.018;
    effect.add(particle);
  }

  effect.visible = false;
  const light = new THREE.PointLight(0xff2408, 0, 2.2, 2);
  light.name = 'OrkkRageCoreLight';
  effect.add(light);
  socket.add(effect);
  const playerId = root.userData.playerId as PlayerId | undefined;
  updateOrkkRageCoreGlow(root, playerId ? gameState.players[playerId]?.rageStacks ?? 0 : Number(root.userData.previewRageStacks ?? 0));
}

function updateOrkkRageCoreGlow(root: THREE.Group, rageStacks: number) {
  const eyeRage = root.userData.defeated === true ? 0 : rageStacks;
  (root.userData.orkkRageEyes as ReturnType<typeof installOrkkRageEyes> | undefined)?.setRage(eyeRage);
  const cappedRage = THREE.MathUtils.clamp(rageStacks, 0, 8);
  const strength = cappedRage / 8;
  const effect = root.getObjectByName('OrkkRageCoreEffect') as THREE.Group | undefined;
  const glow = root.getObjectByName('OrkkRageCoreGlow') as THREE.Sprite | undefined;
  const shell = root.getObjectByName('OrkkRageCoreShell') as THREE.Mesh | undefined;
  const light = root.getObjectByName('OrkkRageCoreLight') as THREE.PointLight | undefined;
  if (effect) {
    effect.visible = cappedRage > 0;
    effect.userData.strength = strength;
  }
  if (glow) {
    const material = glow.material as THREE.SpriteMaterial;
    material.opacity = cappedRage > 0 ? 0.08 + strength * 0.3 : 0;
  }
  if (shell) (shell.material as THREE.MeshBasicMaterial).opacity = cappedRage > 0 ? 0.2 + strength * 0.62 : 0;
  if (light) light.intensity = cappedRage > 0 ? 0.7 + strength * 5.3 : 0;
}

function updateOrkkRageCoreAnimation(root: THREE.Group, time: number) {
  (root.userData.orkkRageEyes as ReturnType<typeof installOrkkRageEyes> | undefined)?.update(time);
  const effect = root.getObjectByName('OrkkRageCoreEffect') as THREE.Group | undefined;
  if (!effect?.visible) return;
  const strength = effect.userData.strength as number;
  const inverseScale = effect.userData.inverseWorldScale as THREE.Vector3;
  const pulse = 1 + Math.sin(time * 0.009) * (0.035 + strength * 0.055);
  const shell = effect.getObjectByName('OrkkRageCoreShell') as THREE.Mesh | undefined;
  const glow = effect.getObjectByName('OrkkRageCoreGlow') as THREE.Sprite | undefined;
  if (shell) shell.scale.copy(shell.userData.baseScale as THREE.Vector3).multiplyScalar((0.82 + strength * 0.22) * pulse);
  if (glow) glow.scale.copy(glow.userData.baseScale as THREE.Vector3).multiplyScalar((0.72 + strength * 0.4) * pulse);
  effect.children.forEach((child) => {
    if (!(child instanceof THREE.Sprite) || child === glow) return;
    const phase = child.userData.phase as number;
    const speed = child.userData.speed as number;
    const cycle = (time * 0.00055 * speed + phase) % 1;
    const angle = phase * Math.PI * 2 + time * 0.0012 * speed;
    const radius = 0.11 + Math.sin(cycle * Math.PI) * 0.055;
    child.position.set(
      Math.cos(angle) * radius * inverseScale.x,
      (cycle - 0.42) * 0.22 * inverseScale.y,
      Math.sin(angle) * radius * inverseScale.z,
    );
    const worldSize = (child.userData.worldSize as number) * (0.55 + strength * 0.75) * Math.sin(cycle * Math.PI);
    child.scale.set(worldSize * inverseScale.x, worldSize * inverseScale.y, 1);
    (child.material as THREE.SpriteMaterial).opacity = (0.16 + strength * 0.6) * Math.sin(cycle * Math.PI);
  });
}

function updateObjectImpactAnimations(time: number) {
  objectImpactAnimations.forEach((animation, objectId) => {
    const group = objectGroups.get(objectId);
    if (!group) { objectImpactAnimations.delete(objectId); return; }
    const progress = (time - animation.startedAt) / 300;
    if (progress >= 1) {
      group.position.copy(animation.origin);
      group.quaternion.copy(animation.quaternion);
      objectImpactAnimations.delete(objectId);
      return;
    }
    const decay = 1 - progress;
    group.position.copy(animation.origin);
    group.position.x += Math.sin(progress * Math.PI * 10) * 0.065 * decay;
    group.position.z += Math.sin(progress * Math.PI * 12 + Math.PI / 3) * 0.045 * decay;
    group.quaternion.copy(animation.quaternion).multiply(
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.sin(progress * Math.PI * 8) * 0.035 * decay),
    );
  });
}

function characterFacingRotation(group: THREE.Group, dx: number, dz: number) {
  return Math.atan2(dx, dz) + (group.userData.facingSide === 'negative-z' ? Math.PI : 0);
}

function obiWanAttackFacingRotation(group: THREE.Group, dx: number, dz: number, clip: ObiWanAttackClip) {
  return characterFacingRotation(group, dx, dz) + OBI_WAN_ATTACK_FACING_OFFSET_RADIANS[clip];
}

function installImportedShield(root: THREE.Group, asset: Awaited<ReturnType<GLTFLoader['loadAsync']>>) {
  if (root.userData.importedOrkkShield || root.userData.destroying) return;
  const source = asset.scene.getObjectByName('Ironbound_Obelisk');
  const socket = asset.scene.getObjectByName('Shield_Release_Socket');
  if (!(source instanceof THREE.Mesh) || !socket) return;
  root.clear();
  const mesh = new THREE.Mesh(source.geometry, Array.isArray(source.material) ? source.material.map((material) => material.clone()) : source.material.clone());
  mesh.name = 'Ironbound_Obelisk_Mesh';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  source.updateWorldMatrix(true, false);
  socket.updateWorldMatrix(true, false);
  socket.matrixWorld.clone().invert().multiply(source.matrixWorld).decompose(mesh.position, mesh.quaternion, mesh.scale);
  root.add(mesh);
  socket.getWorldScale(root.scale);
  root.scale.multiplyScalar(1.6);
  root.userData.importedOrkkShield = true;
  delete root.userData.shieldRestQuaternion;
  settleOrkkShieldAtRest(root);
}

function settleOrkkShieldAtRest(root: THREE.Group, ownerId?: PlayerId, target?: THREE.Vector3) {
  if (ownerId) root.userData.ownerId = ownerId;
  if (target) root.userData.restingTarget = target.clone();
  const restingTarget = root.userData.restingTarget as THREE.Vector3 | undefined;
  if (!restingTarget) return;
  placeOrkkShieldAtRest(root, restingTarget);
}

function createOrkkShieldObject() {
  const root = createProceduralOrkkShieldObject();
  const install = (asset: Awaited<ReturnType<GLTFLoader['loadAsync']>>) => installImportedShield(root, asset);
  if (daOrkhAsset) install(daOrkhAsset);
  else loadDaOrkhAsset().then(install).catch((error) => reportDiagnosticError('Failed to load Da Orkk shield model.', error));
  return root;
}

type WizardAnimationState = ArchmageAnimation;
type WizardPowerRuntime = ArchmagePower;
let longHatLoganAsset: ReturnType<GLTFLoader['loadAsync']> | null = null;

function loadLongHatLoganAsset() {
  return longHatLoganAsset ??= loadGameModel(`${import.meta.env.BASE_URL}models/celestial-archmage.glb?v=20261008-1`);
}

function disposeTemporaryCharacterBody(body: THREE.Group) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  body.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    geometries.add(child.geometry);
    const childMaterials = Array.isArray(child.material) ? child.material : [child.material];
    childMaterials.forEach((material) => materials.add(material));
  });
  body.clear();
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}

function attachLongHatLoganModel(...args: Parameters<typeof attachLongHatLoganModelImpl>) {
  return trackGameAssetPreparation(attachLongHatLoganModelImpl(...args));
}

async function attachLongHatLoganModelImpl(root: THREE.Group, body: THREE.Group) {
  await prepareGameResources(undefined, ['magician']);
  try {
    const asset = await loadLongHatLoganAsset();
    if (body.parent !== root) return;
    const model = cloneSkeleton(asset.scene) as THREE.Group;
    model.name = 'LongHatLoganImportedModel';
    model.scale.setScalar(ARCHMAGE_SCALE);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      // Logan's thin, double-sided skinned surfaces self-shadow as dense bands
      // in Three.js. Keep his cast silhouette without rendering that shadow acne.
      child.receiveShadow = false;
      child.material = Array.isArray(child.material)
        ? child.material.map((material) => material.clone())
        : child.material.clone();
    });
    disposeTemporaryCharacterBody(body);
    body.add(model);
    root.userData.wizardAnimation = new ArchmageAnimation(model, asset.animations, SPELLBLOCK_ASSEMBLY_MS / 1000);
    root.userData.deathAnimationAvailable = true;

    const playerId = root.userData.playerId as PlayerId | undefined;
    if (playerId && gameState.players[playerId]) syncManaOrbVisual(root, gameState.players[playerId]);
    root.traverse((child) => { if (playerId) child.userData.playerId = playerId; });
    const pendingPowerIntent = root.userData.pendingWizardPowerVisualIntent as WizardPowerVisualIntent | undefined;
    if (pendingPowerIntent) {
      delete root.userData.pendingWizardPowerVisualIntent;
      applyWizardPowerVisualIntent(pendingPowerIntent);
    }
  } catch (error) {
    root.userData.deathAnimationAvailable = false;
    reportDiagnosticError('Failed to load Long Hat Logan model; keeping procedural fallback.', error);
  } finally {
    root.userData.characterModelLoadSettled = true;
  }
}

function finishWizardPowerAnimation(group: THREE.Group, state: WizardAnimationState) {
  const playerId = group.userData.playerId as PlayerId | undefined;
  if (playerId) releaseWizardPowerTarget(playerId);
  state.cancelPower();
}

function playWizardDeathAnimation(playerId: PlayerId, startedAt: number): number | null {
  const group = dummyGroups.get(playerId);
  const state = group?.userData.wizardAnimation as WizardAnimationState | undefined;
  if (!group || !state || !group.userData.deathAnimationAvailable) return null;
  releaseWizardPowerTarget(playerId);
  return state.startDeath(startedAt);
}

function wizardPowerEffectFinished(power: WizardPowerRuntime, playerId: PlayerId) {
  if (loganCastingPlayers.has(playerId)) return false;
  if (!power.resolvedAt || performance.now() - power.resolvedAt < 120) return false;
  if (spellProjectileAnimations.some((animation) => animation.casterId === playerId)) return false;
  if (movementAnimations.has(playerId)) return false;
  if (power.targetKind === 'object' && power.targetId && objectMovementAnimations.has(power.targetId)) return false;
  if (power.targetKind === 'player' && power.targetId && movementAnimations.has(power.targetId as PlayerId)) return false;
  return true;
}

function applyWizardPowerVisualIntent(intent: WizardPowerVisualIntent) {
  debugRecorder.event('animation.visual-intent', { playerId: intent.playerId, character: 'magician', kind: intent.kind, targetId: 'targetId' in intent ? intent.targetId : undefined });
  const group = dummyGroups.get(intent.playerId);
  if (!group) return;
  const state = group.userData.wizardAnimation as WizardAnimationState | undefined;
  if (intent.kind === 'cancel') {
    delete group.userData.pendingWizardPowerVisualIntent;
    releaseWizardPowerTarget(intent.playerId);
    if (state?.power) finishWizardPowerAnimation(group, state);
    return;
  }
  if (intent.kind === 'resolve') {
    releaseWizardPowerTarget(intent.playerId);
    state?.resolvePower(performance.now());
    return;
  }
  const dx = intent.target.x - group.position.x;
  const dz = intent.target.z - group.position.z;
  if (Math.abs(dx) + Math.abs(dz) > 0.0001) group.rotation.y = Math.atan2(dx, dz);
  if (!state) {
    group.userData.pendingWizardPowerVisualIntent = intent;
    return;
  }
  if (state.power) finishWizardPowerAnimation(group, state);
  state.startPower({
    phase: intent.hold ? 'playing' : 'resolving',
    holdAtEnd: intent.hold,
    targetKind: intent.targetKind,
    targetId: intent.targetId,
    resolvedAt: intent.hold ? undefined : performance.now(),
  });
}

function isShizzleGliding(playerId: PlayerId) {
  const movement = movementAnimations.get(playerId);
  return gameState.players[playerId]?.hp > 0 && !movement?.forced
    && Boolean(movement?.shizzle || (gameState.shizzle?.casterId === playerId && gameState.shizzle.started));
}

function updateShizzleVisuals(now: number, delta: number) {
  for (const [id, group] of dummyGroups) {
    if (group.userData.character !== 'magician' || !isShizzleGliding(id)) continue;
    if (!shizzleVisuals.has(group)) shizzleVisuals.set(group, new ShizzleVisual(scene, group));
  }
  for (const [group, effect] of shizzleVisuals) {
    const id = group.userData.playerId as PlayerId;
    const valid = dummyGroups.get(id) === group && group.parent && gameState.players[id]?.hp > 0;
    const movement = movementAnimations.get(id);
    if (!valid || movement?.forced || (movement && !movement.shizzle)) {
      effect.dispose(); shizzleVisuals.delete(group); continue;
    }
    const enemies = [...dummyGroups].filter(([otherId]) => otherId !== id && gameState.players[otherId]?.hp > 0).map(([, other]) => other);
    if (!effect.update(now, delta, isShizzleGliding(id), movement?.shizzle ? movement : undefined, enemies)) {
      effect.dispose(); shizzleVisuals.delete(group);
    }
  }
}

function updateWizardAnimation(group: THREE.Group, moving: boolean, deltaSeconds: number) {
  const state = group.userData.wizardAnimation as WizardAnimationState | undefined;
  if (!state) return;
  const playerId = group.userData.playerId as PlayerId | undefined;
  const movement = playerId ? movementAnimations.get(playerId) : undefined;
  let powerFacingSettled = true;
  if (state.power?.targetKind && state.power.targetId && state.power.phase !== 'lowering') {
    const target = wizardTargetGroup(state.power.targetKind, state.power.targetId);
    if (target) {
      const dx = target.position.x - group.position.x;
      const dz = target.position.z - group.position.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.0001) {
        const desired = Math.atan2(dx, dz);
        const angle = Math.atan2(Math.sin(desired - group.rotation.y), Math.cos(desired - group.rotation.y));
        group.rotation.y += angle * Math.min(1, deltaSeconds * 14);
        powerFacingSettled = Math.abs(angle) < .025;
      }
    }
  }
  const wallActive = Boolean(playerId && spellblockVisual?.defenderId === playerId && !spellblockVisual.replicaId);
  if (wallActive && state.power && playerId) releaseWizardPowerTarget(playerId);
  let motion;
  if (moving && movement && !movement.forced && !movement.verticalOnly) {
    const progress = THREE.MathUtils.clamp((performance.now() - movement.startedAt) / movement.duration, 0, 1);
    const segmentCount = Math.max(1, movement.path?.length ?? movement.travelSquares ?? 1);
    const approach = movement.slideStartsAtMs === undefined ? progress
      : progress * movement.duration / Math.max(1, movement.slideStartsAtMs) * (movement.slideSegmentIndex ?? segmentCount) / segmentCount;
    const route = merylinRouteMotion([movement.from, ...(movement.path?.length ? movement.path : [movement.to])], approach);
    motion = { squares: movement.travelSquares ?? segmentCount, fastRun: movement.fastRun, travelledDistance: route.travelledDistance, bodyScale: group.children[0].scale.x };
  }
  const power = state.power;
  const effectsFinished = Boolean(power && playerId && powerFacingSettled && wizardPowerEffectFinished(power, playerId));
  state.update(deltaSeconds, motion, wallActive, effectsFinished,
    wallActive ? (performance.now() - spellblockVisual!.effect.startedAt) / 1000 : undefined,
    Boolean(playerId && isShizzleGliding(playerId)), Boolean(group.userData.holdIdle));
  if (state.powerRaised && state.power?.holdAtEnd && !state.power.liftStarted && state.power.phase !== 'resolving') {
    if (playerId && state.power.targetKind && state.power.targetId) {
      liftWizardPowerTarget(playerId, state.power.targetKind, state.power.targetId);
      state.power.liftStarted = true;
    }
  }
  if (power && !state.power && playerId) releaseWizardPowerTarget(playerId);
}

function loadSpectreAsset() {
  return spectreAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/spectre-optimized.glb?v=20260905-1`);
}

type SpectreAnimationName = 'Idle' | 'Walk' | 'Run' | 'Fear' | 'Arise';
const SPECTRE_LOCOMOTION_FPS = 24;
const SPECTRE_WALK_FRAMES_PER_CELL = 24;
const SPECTRE_WALK_TIME_SCALE = 1;
const SPECTRE_RUN_FRAMES_PER_CELL = 6;
const SPECTRE_RUN_TIME_SCALE = 1.1;
const SPECTRE_RELOCATE_SWAP_MS = 280;
const LIGHTBRINGER_SWAP_MS = 180;
const SPECTRE_SCALE = 1.38;
const SPECTRE_REPLICA_SCALE = 1.32;
type SpectreAnimationState = {
  mixer: THREE.AnimationMixer;
  actions: Record<SpectreAnimationName, THREE.AnimationAction>;
  current: SpectreAnimationName;
  oneShot?: 'Fear' | 'Arise';
  idlePauseUntil?: number;
  idlePhaseOffsetSeconds: number;
  idlePauseDurationMs: number;
};

function spectreIdlePhase(root: THREE.Group) {
  const identity = String(root.userData.objectId ?? root.userData.playerId ?? Math.random());
  let hash = 2166136261;
  for (let index = 0; index < identity.length; index++) hash = Math.imul(hash ^ identity.charCodeAt(index), 16777619);
  return (hash >>> 0) / 0xffffffff;
}

function spectreMovementDuration(travelSquares: number, fastRun = false) {
  const squares = Math.max(1, travelSquares);
  const framesPerCell = fastRun || squares >= 3 ? SPECTRE_RUN_FRAMES_PER_CELL : SPECTRE_WALK_FRAMES_PER_CELL;
  const timeScale = fastRun || squares >= 3 ? SPECTRE_RUN_TIME_SCALE : SPECTRE_WALK_TIME_SCALE;
  return squares * framesPerCell / SPECTRE_LOCOMOTION_FPS / timeScale * 1000;
}

const perkLabelScreenPosition = new THREE.Vector3();
function spawnPerkUseLabel(event: PerkUseEvent) {
  if (event.cardId === 'carian-stance') {
    spawnCarian(scene, worldPosition(gameState.players[event.playerId].position), event.level ?? 1);
  }
  if (event.cardId === 'windwalker-stance') {
    spawnWindwalker(scene, worldPosition(gameState.players[event.playerId].position), event.level ?? 1);
  }
  if (event.cardId === 'barbarian-stance') {
    spawnBarbarian(scene, worldPosition(gameState.players[event.playerId].position), event.level ?? 1);
  }
  if (event.cardId === 'kamelot-stance') {
    const player = gameState.players[event.playerId];
    const base = baseSquareAt(gameState, cellLabel(player.position));
    // The server broadcasts perk-used before its updated state; local play
    // calls this after applying the command and already has the new value.
    const defense = mode === 'online'
      ? base?.ownerId === event.playerId ? Math.min(3, base.value + 1) : 1
      : base?.value ?? 1;
    spawnKamelot(scene, worldPosition(player.position), event.playerId === 'P1' ? 0x63d9ff : event.playerId === 'P2' ? 0xff8296 : 0xc49aff, defense);
  }
  if (event.cardId === 'preparation') {
    const character = dummyGroups.get(event.playerId);
    if (character) loganAttackVisuals.push(new PreparationVisual(scene, character.position,
      performance.now(), event.level ?? 1, character));
  }
  if (!perkLabelsVisible) return;
  perkUseLabels.get(event.playerId)?.element.remove();
  const element = document.createElement('div');
  element.className = 'perk-use-label';
  element.style.setProperty('--player-color', playerUiColor(event.playerId));
  element.innerHTML = cardTextHtml(event.level ? `${event.name} - lvl${event.level}` : event.name);
  overheadStatusLayer.appendChild(element);
  perkUseLabels.set(event.playerId, {
    element,
    cardId: event.cardId,
    startedAt: performance.now(),
    fadeDuration: PERK_LABEL_FADE_MS,
    cellKey: cellLabel(gameState.players[event.playerId].position),
  });
}

function clearPerkUseLabels() {
  perkUseLabels.forEach((label) => label.element.remove());
  perkUseLabels.clear();
}

function fadePerkUseLabelForMovement(playerId: PlayerId, cellKey: string, cause?: GameState['players'][PlayerId]['visualMovementCause'], sourceCardId?: CardTypeId) {
  const label = perkUseLabels.get(playerId);
  if (!label || label.cellKey === cellKey) return;
  label.cellKey = cellKey;
  if (cause === 'own-card' && sourceCardId === label.cardId) return;
  label.fadeStartedAt ??= performance.now();
  label.fadeDuration = PERK_LABEL_MOVE_FADE_MS;
}

function updatePerkUseLabels(time: number) {
  perkUseLabels.forEach((label, playerId) => {
    const group = dummyGroups.get(playerId);
    const healthBar = characterHealthBars.get(playerId);
    if (!perkLabelsVisible || !group?.visible || !healthBar) {
      label.element.classList.add('hidden');
      return;
    }
    const naturalFadeAt = label.startedAt + PERK_LABEL_HOLD_MS;
    if (!label.fadeStartedAt && time >= naturalFadeAt) label.fadeStartedAt = naturalFadeAt;
    const opacity = label.fadeStartedAt ? 1 - (time - label.fadeStartedAt) / label.fadeDuration : 1;
    if (opacity <= 0) {
      label.element.remove();
      perkUseLabels.delete(playerId);
      return;
    }
    perkLabelScreenPosition.copy(healthBar.position).project(camera);
    const onScreen = perkLabelScreenPosition.z >= -1 && perkLabelScreenPosition.z <= 1;
    label.element.classList.toggle('hidden', !onScreen);
    const projectedY = (-perkLabelScreenPosition.y * 0.5 + 0.5) * renderedBoardHeight;
    const statusTop = overheadStatusBounds.get(playerId)?.top ?? projectedY - 26;
    positionOverlay(label.element, (perkLabelScreenPosition.x * 0.5 + 0.5) * renderedBoardWidth, Math.min(projectedY - 26, statusTop - 10));
    label.element.style.opacity = String(THREE.MathUtils.clamp(opacity, 0, 1));
  });
}

function playSpectreAnimation(group: THREE.Group, name: SpectreAnimationName, fade = 0.12) {
  const state = group.userData.spectreAnimation as SpectreAnimationState | undefined;
  if (!state) return;
  const previous = state.actions[state.current];
  const next = state.actions[name];
  if (state.current !== name) previous.fadeOut(fade);
  next.reset().fadeIn(fade).play();
  if (name === 'Idle') next.time = state.idlePhaseOffsetSeconds;
  state.current = name;
  state.oneShot = name === 'Fear' || name === 'Arise' ? name : undefined;
  state.idlePauseUntil = undefined;
}

function applySpectreVisualIntent(intent: SpectreVisualIntent) {
  debugRecorder.event('animation.visual-intent', { playerId: intent.playerId, character: 'spectre', animation: intent.animation });
  const group = dummyGroups.get(intent.playerId);
  if (!group) return;
  const state = group.userData.spectreAnimation as SpectreAnimationState | undefined;
  if (!state) {
    group.userData.pendingSpectreAnimation = intent.animation;
    return;
  }
  playSpectreAnimation(group, intent.animation);
}

function updateSpectreAnimation(group: THREE.Group, playerId: PlayerId | undefined, deltaSeconds: number) {
  const state = group.userData.spectreAnimation as SpectreAnimationState | undefined;
  if (!state) return;
  state.mixer.update(deltaSeconds);
  const currentAction = state.actions[state.current];
  if (state.oneShot) {
    if (currentAction.paused) playSpectreAnimation(group, 'Idle', 0.12);
    return;
  }
  const movement = playerId ? movementAnimations.get(playerId) : undefined;
  const locomoting = Boolean(movement && !movement.verticalOnly && !movement.forced && !movement.teleport && !isCharacterSliding(movement));
  if (locomoting && movement) {
    const travelSquares = movement.travelSquares ?? movement.path?.length ?? 1;
    const movementName: SpectreAnimationName = movement.fastRun || travelSquares >= 3 ? 'Run' : 'Walk';
    if (state.current !== movementName) playSpectreAnimation(group, movementName);
    return;
  }
  if (state.current === 'Walk' || state.current === 'Run') {
    playSpectreAnimation(group, 'Idle');
    return;
  }
  if (state.current !== 'Idle' || !currentAction.paused) return;
  state.idlePauseUntil ??= performance.now() + state.idlePauseDurationMs;
  if (performance.now() >= state.idlePauseUntil) playSpectreAnimation(group, 'Idle', 0);
}

function attachSpectreModel(...args: Parameters<typeof attachSpectreModelImpl>) {
  return trackGameAssetPreparation(attachSpectreModelImpl(...args));
}

async function attachSpectreModelImpl(root: THREE.Group, body: THREE.Group, replica: boolean) {
  await prepareGameResources(undefined, ['spectre']);
  try {
    const asset = await loadSpectreAsset();
    if (body.parent !== root) return;
    const model = cloneSkeleton(asset.scene) as THREE.Group;
    model.name = 'SpectreImportedModel';
    model.position.y = 0;
    model.rotation.y = Math.PI;
    model.scale.setScalar(1.18);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = !replica;
      // Spectre's closely layered skinned mesh produces the same striped
      // self-shadow artifact as Logan. Replicas share this imported mesh.
      child.receiveShadow = false;
      child.material = Array.isArray(child.material)
        ? child.material.map((material) => material.clone())
        : child.material.clone();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.color.multiply(new THREE.Color(replica ? 0x9b7cff : 0x75658c));
          material.emissive.set(replica ? 0x47288f : 0x160d2b);
          material.emissiveIntensity = Math.max(material.emissiveIntensity, replica ? 0.65 : 0.24);
          material.roughness = Math.max(material.roughness, replica ? 0.48 : 0.62);
        }
        if (replica) makeSpectreReplicaMaterialOpaque(material);
      });
    });
    const persistentEffects = body.children.filter((child) => child instanceof THREE.PointLight);
    persistentEffects.forEach((child) => child.removeFromParent());
    disposeTemporaryCharacterBody(body);
    persistentEffects.forEach((child) => body.add(child));
    body.add(model);
    const playerId = root.userData.playerId as PlayerId | undefined;
    const objectId = root.userData.objectId as string | undefined;
    model.traverse((child) => {
      if (playerId) child.userData.playerId = playerId;
      if (objectId) child.userData.objectId = objectId;
    });
    const clips = Object.fromEntries(asset.animations.map((clip) => [clip.name, clip]));
    const required = ['Alert', 'Arise', 'Casual_Walk', 'RunFast', 'Skill_01'];
    if (required.some((name) => !clips[name])) throw new Error(`Spectre GLB is missing: ${required.filter((name) => !clips[name]).join(', ')}`);
    const mixer = new THREE.AnimationMixer(model);
    const actions: Record<SpectreAnimationName, THREE.AnimationAction> = {
      Idle: mixer.clipAction(clips.Alert),
      Walk: mixer.clipAction(clips.Casual_Walk),
      Run: mixer.clipAction(clips.RunFast),
      Fear: mixer.clipAction(clips.Skill_01),
      Arise: mixer.clipAction(clips.Arise),
    };
    actions.Walk.timeScale = SPECTRE_WALK_TIME_SCALE;
    actions.Run.timeScale = SPECTRE_RUN_TIME_SCALE;
    actions.Idle.setLoop(THREE.LoopOnce, 1); actions.Idle.clampWhenFinished = true;
    actions.Fear.setLoop(THREE.LoopOnce, 1); actions.Fear.clampWhenFinished = true;
    actions.Arise.setLoop(THREE.LoopOnce, 1); actions.Arise.clampWhenFinished = true;
    const idlePhase = spectreIdlePhase(root);
    root.userData.spectreAnimation = {
      mixer,
      actions,
      current: replica ? 'Arise' : 'Idle',
      idlePhaseOffsetSeconds: clips.Alert.duration * idlePhase * 0.7,
      idlePauseDurationMs: 3600 + idlePhase * 2800,
    } satisfies SpectreAnimationState;
    const pending = root.userData.pendingSpectreAnimation as 'Fear' | undefined;
    delete root.userData.pendingSpectreAnimation;
    playSpectreAnimation(root, pending ?? (replica ? 'Arise' : 'Idle'), 0);
    mixer.update(0);
  } catch (error) {
    reportDiagnosticError('Failed to load Spectre model; keeping procedural fallback.', error);
  }
}

function createSpectre(_playerColor = 0x169bd3, replica = false) {
  const root = new THREE.Group();
  root.scale.setScalar(replica ? SPECTRE_REPLICA_SCALE : SPECTRE_SCALE);
  const body = new THREE.Group(); body.name = replica ? 'SpectreReplicaBody' : 'SpectreBody'; root.add(body);
  root.userData.facingSide = 'negative-z';
  root.userData.spectreReplica = replica;
  const shadow = new THREE.MeshStandardMaterial({ color: replica ? 0x211840 : 0x100e1b, emissive: replica ? 0x6d42d8 : 0x160d2b, emissiveIntensity: replica ? 1.65 : 0.42, roughness: 0.8 });
  const armor = new THREE.MeshStandardMaterial({ color: replica ? 0x49327d : 0x29243d, emissive: replica ? 0x8a59ff : 0x170e2d, emissiveIntensity: replica ? 1.8 : 0.34, metalness: 0.5, roughness: 0.46 });
  if (replica) {
    makeSpectreReplicaMaterialOpaque(shadow);
    makeSpectreReplicaMaterialOpaque(armor);
  }
  const glow = new THREE.MeshBasicMaterial({
    color: replica ? 0xbc8cff : 0x8d69ff,
    transparent: !replica,
    opacity: replica ? 1 : 0.95,
    blending: replica ? THREE.NormalBlending : THREE.AdditiveBlending,
    depthWrite: replica,
  });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent = body) => {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.castShadow = !replica; parent.add(mesh); return mesh;
  };
  const cloak = add(new THREE.ConeGeometry(0.48, 1.35, 18, 1, true), shadow, [0, 0.82, 0]); cloak.rotation.y = Math.PI;
  add(new THREE.CapsuleGeometry(0.25, 0.54, 7, 14), armor, [0, 1.39, 0]);
  const hood = add(new THREE.SphereGeometry(0.34, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.72), shadow, [0, 1.91, 0]); hood.rotation.x = 0.12;
  const mask = add(new THREE.BoxGeometry(0.25, 0.31, 0.055), armor, [0, 1.88, -0.292]); mask.rotation.x = -0.08;
  for (const side of [-1, 1]) {
    const eye = add(new THREE.SphereGeometry(0.035, 10, 8), glow, [side * 0.072, 1.93, -0.333]); eye.scale.z = 0.35;
    const shoulder = add(new THREE.SphereGeometry(0.18, 12, 9), armor, [side * 0.35, 1.52, 0]); shoulder.scale.set(1.25, 0.7, 1);
    const arm = add(new THREE.CapsuleGeometry(0.07, 0.46, 5, 9), shadow, [side * 0.4, 1.18, -0.02]); arm.rotation.z = side * 0.18;
    const dagger = add(new THREE.ConeGeometry(0.055, 0.55, 5), glow, [side * 0.49, 0.83, -0.08]); dagger.rotation.z = side * -0.18;
  }
  const light = new THREE.PointLight(replica ? 0xa474ff : 0x7450e8, replica ? 3.8 : 2.2, 4); light.position.set(0, 1.25, -0.15); body.add(light);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 48), new THREE.MeshBasicMaterial({ color: replica ? 0xc79cff : 0x9b77ff, transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
  ring.name = 'TargetRing'; ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; ring.visible = false; root.add(ring);
  root.userData.player = !replica;
  attachSpectreModel(root, body, replica);
  return root;
}

let merylinAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let stingAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let excaliburAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let moonlightAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;
let lightbringerAssetPromise: ReturnType<GLTFLoader['loadAsync']> | null = null;

function attachMerylinModel(...args: Parameters<typeof attachMerylinModelImpl>) {
  return trackGameAssetPreparation(attachMerylinModelImpl(...args));
}

async function attachMerylinModelImpl(root: THREE.Group, body: THREE.Group) {
  await prepareGameResources(undefined, ['merylin']);
  try {
    const asset = await (merylinAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/merylin-pendragon.glb?v=20260914-6`).catch(error => {
      merylinAssetPromise = null;
      throw error;
    }));
    if (body.parent !== root) return;
    const model = cloneSkeleton(asset.scene) as THREE.Group;
    model.name = 'MerylinImportedModel';
    model.scale.setScalar(MERYLIN_SCALE);
    model.traverse(child => {
      if (root.userData.playerId) child.userData.playerId = root.userData.playerId;
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true; child.receiveShadow = false;
      child.material = Array.isArray(child.material) ? child.material.map(m => m.clone()) : child.material.clone();
    });
    const importedSword = model.getObjectByName('Weapon_Frostmourne');
    if (!importedSword) throw new Error('Merylin GLB is missing Weapon_Frostmourne');
    importedSword.visible = false;
    const stingAsset = await (stingAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/sting.glb?v=20260914-2`).catch(error=>{
      stingAssetPromise=null; throw error;
    }));
    if(body.parent!==root) return;
    const sting=stingAsset.scene.getObjectByName('Sting_Blade')!.clone(true);
    sting.name='Weapon_Sting';
    sting.traverse(child=>{
      if(!(child instanceof THREE.Mesh)) return;
      child.material=Array.isArray(child.material)?child.material.map(m=>m.clone()):child.material.clone();
      child.castShadow=true;
      if(root.userData.playerId) child.userData.playerId=root.userData.playerId;
    });
    model.getObjectByName('RightHand')!.add(sting);
    sting.visible=false;
    const excaliburAsset=await (excaliburAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/excalibur.glb?v=20260914-1`).catch(error=>{
      excaliburAssetPromise=null; throw error;
    }));
    if(body.parent!==root) return;
    const excalibur=excaliburAsset.scene.getObjectByName('Excalibur_Blade')!.clone(true);
    excalibur.name='Weapon_Excalibur';
    excalibur.traverse(child=>{
      if(!(child instanceof THREE.Mesh)) return;
      child.material=Array.isArray(child.material)?child.material.map(m=>m.clone()):child.material.clone();
      child.castShadow=true;
      if(root.userData.playerId) child.userData.playerId=root.userData.playerId;
    });
    model.getObjectByName('RightHand')!.add(excalibur);
    excalibur.visible=false;
    const moonlightAsset=await (moonlightAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/moonlight.glb?v=20260915-1`).catch(error=>{
      moonlightAssetPromise=null; throw error;
    }));
    if(body.parent!==root) return;
    const moonlightSource=moonlightAsset.scene.getObjectByProperty('type','Mesh') as THREE.Mesh | undefined;
    if (!moonlightSource) throw new Error('Moonlight GLB is missing its blade mesh');
    const moonlight=moonlightSource.clone(true);
    moonlight.name='Weapon_Moonlight';
    moonlight.traverse(child=>{
      if(!(child instanceof THREE.Mesh)) return;
      child.material=Array.isArray(child.material)?child.material.map(m=>m.clone()):child.material.clone();
      child.castShadow=true;
      if(root.userData.playerId) child.userData.playerId=root.userData.playerId;
    });
    model.getObjectByName('RightHand')!.add(moonlight);
    moonlight.visible=false;
    const lightbringerAsset=await (lightbringerAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/lightbringer.glb?v=20260915-2`).catch(error=>{
      lightbringerAssetPromise=null; throw error;
    }));
    if(body.parent!==root) return;
    const lightbringerSource=lightbringerAsset.scene.getObjectByName('Lightbringer_Blade') as THREE.Mesh | undefined;
    if (!lightbringerSource) throw new Error('Lightbringer GLB is missing Lightbringer_Blade');
    const lightbringer=lightbringerSource.clone(true);
    lightbringer.name='Weapon_Lightbringer';
    lightbringer.traverse(child=>{
      if(!(child instanceof THREE.Mesh)) return;
      child.material=Array.isArray(child.material)?child.material.map(m=>m.clone()):child.material.clone();
      child.castShadow=true;
      if(root.userData.playerId) child.userData.playerId=root.userData.playerId;
    });
    model.getObjectByName('RightHand')!.add(lightbringer);
    lightbringer.visible=false;
    root.userData.merylinHitDirections=merylinHitDirections(model,asset.animations);
    const state = new MerylinAnimation(model, asset.animations);
    // Keep Swordcraft visuals when replacing the procedural body.
    const summon = body.getObjectByName('MerylinSummonForm');
    if (summon) {
      const windHair = summon.getObjectByName('MerylinWindHair');
      if (windHair) { summon.remove(windHair); body.add(windHair); }
      body.remove(summon);
    }
    disposeTemporaryCharacterBody(body);
    body.add(model);
    if (!root.userData.playerId) softenMerylinPreviewFace(model);
    const frostBlade = importedSword.getObjectByName('Frostmourne_Mesh_Optimized');
    if (frostBlade instanceof THREE.Mesh) root.userData.frostmourneEffects = new FrostmourneEffects(frostBlade, root);
    root.userData.merylinWeapons = new MerylinWeapons(importedSword, sting, excalibur, moonlight, lightbringer);
    if(sting instanceof THREE.Mesh) root.userData.stingEffects=new StingEffects(sting,root);
    root.userData.moonlightEffects = new MoonlightEffects(moonlight);
    root.userData.lightbringerEffects = new LightbringerEffects(lightbringer);
    if (summon) {
      const hand = model.getObjectByName('RightHand');
      if (hand) {
        hand.add(summon);
        summon.scale.setScalar(1 / MERYLIN_SCALE);
        const sword = summon.getObjectByName('MerylinSummonedSword');
        if (sword) sword.visible = false;
      } else body.add(summon);
    }
    root.userData.merylinAnimation = state;
    if (root.userData.pendingMerylinBoxAttack) {
      const weapon=root.userData.pendingMerylinBoxAttack as MerylinWeapon;
      state.attack(weapon);
      (root.userData.merylinWeapons as MerylinWeapons).attack(weapon);
      delete root.userData.pendingMerylinBoxAttack;
    }
    root.userData.facingSide = 'positive-z';
    root.userData.deathAnimationAvailable = true;
    // The archive initially faces the negative-Z procedural fallback toward the camera.
    // Reset that half-turn when its positive-Z imported replacement arrives asynchronously.
    if (characterPreviewModels.get('merylin') === root) root.rotation.set(0, 0, 0);
    const playerId = root.userData.playerId as PlayerId | undefined;
    if (playerId) {
      faceCharacterTowardNearestOpponent(root, playerId);
      if(state.isAttacking && root.userData.merylinAttackTarget) aimMerylinAttack(root,state.attackWeapon,root.userData.merylinAttackTarget);
      if (gameState.players[playerId]?.hp <= 0 && !pendingDeathAnimationIds.has(playerId)) {
        state.die(performance.now());
        root.rotation.z = 0;
        proceduralDeathAnimations.delete(playerId);
      }
    }
  } catch (error) {
    reportDiagnosticError('Failed to load Merylin model; keeping procedural fallback.', error);
  } finally {
    root.userData.characterModelLoadSettled = true;
  }
}

function updateMerylinAnimation(group: THREE.Group, playerId: PlayerId | undefined, delta: number, busy = false, previewWeapon?: MerylinWeapon) {
  const state = group.userData.merylinAnimation as MerylinAnimation | undefined;
  if (!state) return;
  if (state.deathEndsAt !== undefined && playerId && gameState.players[playerId]?.hp > 0) state.reset();
  const route = playerId ? movementAnimations.get(playerId) : undefined;
  const now = performance.now();
  const moving = route && now >= route.startedAt && !route.forced && !route.verticalOnly && !route.teleport && !isCharacterSliding(route, now);
  let motion = { distance: 0, travelledDistance: 0 };
  if (route) {
    const points = [route.from, ...(route.path ?? [])];
    if (!points[points.length - 1].equals(route.to)) points.push(route.to);
    motion = merylinRouteMotion(points, (now - route.startedAt) / route.duration);
  }
  const summoned = previewWeapon !== undefined || Boolean(playerId && gameState.players[playerId]?.merylinSummonActive);
  state.update(delta, moving ? {
    fastRun: route.fastRun,
    squares: route.travelSquares ?? route.path?.length ?? 1,
    ...motion, durationMs: route.duration, elapsedMs: now - route.startedAt,
    bodyScale: Math.max(.001, group.children[0].scale.x * group.scale.x),
  } : undefined, busy || Boolean(group.userData.holdIdle) || Boolean(route) || Boolean(playerId && impactAnimations.has(playerId)), summoned);
  const weapons=group.userData.merylinWeapons as MerylinWeapons | undefined;
  weapons?.update(delta, summoned, state.isAttacking, state.current, busy || Boolean(route), previewWeapon);
  (group.userData.frostmourneEffects as FrostmourneEffects | undefined)?.update(now, Boolean(weapons?.frostVisible), state.isAttacking && state.attackWeapon==='frostmourne', weapons?.frostOpacity ?? 0);
  (group.userData.stingEffects as StingEffects | undefined)?.update(now, Boolean(weapons?.stingVisible), state.isAttacking && state.attackWeapon==='sting', weapons?.stingOpacity ?? 0);
  (group.userData.moonlightEffects as MoonlightEffects | undefined)?.update(now, Boolean(weapons?.moonlightVisible), state.isAttacking && state.attackWeapon==='moonlight', weapons?.moonlightOpacity ?? 0);
  (group.userData.lightbringerEffects as LightbringerEffects | undefined)?.update(now, Boolean(weapons?.lightbringerVisible), state.isAttacking && state.attackWeapon==='lightbringer', weapons?.lightbringerOpacity ?? 0);
}

function createMerylin(_playerColor = 0x169bd3) {
  const root = new THREE.Group();
  root.userData.characterModelLoadSettled = false;
  root.userData.deathAnimationAvailable = false;
  const body = new THREE.Group(); body.name = 'MerylinBody'; root.add(body);
  root.userData.facingSide = 'negative-z';
  const purple = new THREE.MeshStandardMaterial({ color: 0x55207d, roughness: 0.68 });
  const purpleDark = new THREE.MeshStandardMaterial({ color: 0x261039, roughness: 0.78 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9a184, roughness: 0.7 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x4a241d, roughness: 0.8 });
  const plate = new THREE.MeshStandardMaterial({ color: 0x98a4b7, metalness: 0.82, roughness: 0.27 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c84b, emissive: 0x5c3405, emissiveIntensity: 0.35, roughness: 0.38 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent = body) => {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  add(new THREE.ConeGeometry(0.54, 1.28, 28), purple, [0, 0.73, 0]);
  const torso = add(new THREE.CapsuleGeometry(0.25, 0.46, 7, 16), purple, [0, 1.35, 0]); torso.scale.set(1, 1, 0.82);
  // Skin-toned inset forms the open neckline without adding a separate garment layer.
  const neckline = add(new THREE.SphereGeometry(0.18, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), skin, [0, 1.57, -0.205]); neckline.scale.set(0.72, 0.75, 0.26); neckline.rotation.x = 0.16;
  const starPositions: Array<[number, number, number]> = [[-0.22, 0.42, -0.45], [0.24, 0.62, -0.43], [-0.34, 0.82, -0.36], [0.12, 0.98, -0.37], [0.3, 1.18, -0.24], [-0.18, 1.3, -0.25]];
  for (const [x, y, z] of starPositions) {
    const star = add(new THREE.OctahedronGeometry(0.045, 0), gold, [x, y, z]); star.scale.set(1, 1.35, 0.32); star.rotation.z = x * 2.1;
  }
  const leftShoulder = add(new THREE.SphereGeometry(0.22, 16, 10), plate, [-0.36, 1.5, 0]); leftShoulder.scale.set(1.3, 0.72, 1.05);
  const leftArm = add(new THREE.CapsuleGeometry(0.08, 0.5, 5, 10), purpleDark, [-0.42, 1.16, 0]); leftArm.rotation.z = 0.15;
  const leftGauntlet = add(new THREE.CapsuleGeometry(0.105, 0.3, 5, 10), plate, [-0.47, 0.88, -0.02]); leftGauntlet.rotation.z = 0.15;
  const shield = new THREE.Group(); shield.name = 'MerylinSteelShield'; shield.position.set(-0.55, 1.12, -0.25); shield.rotation.set(-0.08, -0.18, 0.08); body.add(shield);
  const shieldFace = add(new THREE.CylinderGeometry(0.31, 0.31, 0.065, 28), plate, [0, 0, 0], shield); shieldFace.rotation.x = Math.PI / 2; shieldFace.scale.set(0.82, 1, 1.12);
  const shieldRim = add(new THREE.TorusGeometry(0.31, 0.025, 8, 28), plate, [0, 0, -0.04], shield); shieldRim.scale.set(0.82, 1.12, 1);
  const shieldBoss = add(new THREE.SphereGeometry(0.095, 14, 9), plate, [0, 0, -0.075], shield); shieldBoss.scale.set(1, 1, 0.48);
  const shieldBand = add(new THREE.BoxGeometry(0.035, 0.53, 0.035), gold, [0, 0, -0.082], shield); shieldBand.rotation.z = 0.03;
  const rightArm = add(new THREE.CapsuleGeometry(0.075, 0.55, 5, 10), purpleDark, [0.39, 1.16, 0]); rightArm.rotation.z = -0.18;
  add(new THREE.SphereGeometry(0.105, 12, 9), skin, [0.45, 0.85, -0.02]);
  const head = add(new THREE.SphereGeometry(0.25, 20, 15), skin, [0, 1.91, 0]); head.scale.set(0.9, 1.05, 0.88);
  add(new THREE.SphereGeometry(0.28, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, [0, 2.01, 0.03]);
  const hairMass = add(new THREE.ConeGeometry(0.34, 1.12, 18, 1, true), hair, [0, 1.48, 0.18]); hairMass.rotation.y = Math.PI;
  add(new THREE.CylinderGeometry(0.48, 0.48, 0.07, 28), purpleDark, [0, 2.18, 0]);
  const hat = add(new THREE.ConeGeometry(0.31, 0.9, 22), purple, [0.06, 2.62, 0]); hat.rotation.z = -0.12;
  const hatBand = add(new THREE.TorusGeometry(0.245, 0.035, 8, 24), gold, [0, 2.28, 0]); hatBand.rotation.x = Math.PI / 2;
  const summon = new THREE.Group(); summon.name = 'MerylinSummonForm'; summon.visible = false; body.add(summon);
  const sword = new THREE.Group(); sword.name = 'MerylinSummonedSword'; sword.position.set(0.55, 1.08, -0.08); sword.rotation.z = -0.12; summon.add(sword);
  const bladeColors = [0xb9132f, 0x17131d, 0x8d96a1, 0xe1ad35];
  const bladeGeometries: THREE.BufferGeometry[] = [
    new THREE.BoxGeometry(0.085, 1.18, 0.045),
    new THREE.BoxGeometry(0.12, 0.78, 0.055),
    new THREE.ConeGeometry(0.035, 1.12, 8),
    new THREE.CylinderGeometry(0.035, 0.1, 1.02, 7),
  ];
  bladeGeometries.forEach((geometry, index) => {
    const material = new THREE.MeshBasicMaterial({ color: bladeColors[0], transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false });
    const blade = new THREE.Mesh(geometry, material); blade.name = `MerylinSwordShape${index}`; blade.position.y = 0.62; blade.visible = index === 0; sword.add(blade);
  });
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.055, 0.07), new THREE.MeshBasicMaterial({ color: 0xe2b84d, transparent: true, opacity: 0.62 })); guard.position.y = 0.04; sword.add(guard);
  const windHair = new THREE.Group(); windHair.name = 'MerylinWindHair'; summon.add(windHair);
  for (let index = 0; index < 7; index++) {
    const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.68 + index * 0.035, 4, 7), hair.clone());
    strand.position.set((index - 3) * 0.075, 1.58 - Math.abs(index - 3) * 0.03, 0.22); strand.rotation.z = -0.72 - index * 0.035; strand.userData.windOffset = index * 0.7; windHair.add(strand);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 48), new THREE.MeshBasicMaterial({ color: 0xc889ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.name = 'TargetRing'; ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; ring.visible = false; root.add(ring); root.userData.player = true;
  void attachMerylinModel(root, body);
  return root;
}

function syncMerylinSummonVisual(group: THREE.Group, active: boolean, time: number) {
  if (group.userData.character !== 'merylin') return;
  active ||= Boolean((group.userData.merylinAnimation as MerylinAnimation | undefined)?.isAttacking);
  const importedSword = group.getObjectByName('Weapon_Frostmourne');
  // Imported sword visibility belongs to the per-character weapon controller.
  const summon = group.getObjectByName('MerylinSummonForm');
  if (!summon) return;
  summon.visible = active;
  const sword = importedSword ? undefined : summon.getObjectByName('MerylinSummonedSword');
  if (!active) {
    if (sword) sword.userData.morphInitialized = false;
    return;
  }
  if (sword) {
    const palette = [0xb9132f, 0x17131d, 0x8d96a1, 0xe1ad35];
    const cycle = Math.floor(time / 1400);
    if (!sword.userData.morphInitialized) {
      sword.userData.morphInitialized = true;
      sword.userData.currentShape = Math.floor(Math.random() * 4);
      sword.userData.currentColor = palette[Math.floor(Math.random() * palette.length)];
      sword.userData.lastMorphCycle = cycle;
      sword.userData.morphing = false;
    } else if (sword.userData.lastMorphCycle !== cycle) {
      const currentShape = sword.userData.currentShape as number;
      let nextShape = Math.floor(Math.random() * 3);
      if (nextShape >= currentShape) nextShape += 1;
      sword.userData.nextShape = nextShape;
      sword.userData.nextColor = palette[Math.floor(Math.random() * palette.length)];
      sword.userData.morphStartedAt = time;
      sword.userData.lastMorphCycle = cycle;
      sword.userData.morphing = true;
    }
    const morphProgress = sword.userData.morphing ? THREE.MathUtils.smoothstep((time - sword.userData.morphStartedAt) / 720, 0, 1) : 0;
    const currentShape = sword.userData.currentShape as number;
    const nextShape = sword.userData.nextShape as number | undefined;
    for (let index = 0; index < 4; index++) {
      const blade = summon.getObjectByName(`MerylinSwordShape${index}`) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
      if (!blade) continue;
      const isCurrent = index === currentShape;
      const isNext = sword.userData.morphing && index === nextShape;
      blade.visible = isCurrent || Boolean(isNext);
      if (isCurrent) {
        blade.material.color.setHex(sword.userData.currentColor);
        blade.material.opacity = 0.58 * (1 - morphProgress);
        blade.scale.set(1 + morphProgress * 0.16, 1 - morphProgress * 0.12, 1);
      } else if (isNext) {
        blade.material.color.setHex(sword.userData.nextColor);
        blade.material.opacity = 0.58 * morphProgress;
        blade.scale.set(1.16 - morphProgress * 0.16, 0.82 + morphProgress * 0.18, 1);
      } else blade.scale.set(1, 1, 1);
    }
    if (sword.userData.morphing && morphProgress >= 1) {
      sword.userData.currentShape = sword.userData.nextShape;
      sword.userData.currentColor = sword.userData.nextColor;
      sword.userData.morphing = false;
    }
  }
  if (sword) { sword.scale.setScalar(0.96 + Math.sin(time * 0.006) * 0.06); sword.rotation.y = Math.sin(time * 0.0025) * 0.14; }
  const windHair = summon.getObjectByName('MerylinWindHair');
  windHair?.children.forEach((strand) => { strand.rotation.y = Math.sin(time * 0.004 + strand.userData.windOffset) * 0.22; strand.rotation.z = -0.72 + Math.sin(time * 0.0032 + strand.userData.windOffset) * 0.16; });
}

function createWreckna(playerColor = 0x169bd3) {
  const root = new THREE.Group();
  const body = new THREE.Group(); body.name = 'WrecknaBody'; root.add(body);
  root.userData.facingSide = 'negative-z';
  const bone = new THREE.MeshStandardMaterial({ color: 0xd7decc, roughness: 0.78 });
  const boneDark = new THREE.MeshStandardMaterial({ color: 0x718077, roughness: 0.82 });
  const armor = new THREE.MeshStandardMaterial({ color: 0x172836, roughness: 0.42, metalness: 0.72 });
  const crown = new THREE.MeshStandardMaterial({ color: 0x607887, emissive: 0x173b52, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.86 });
  const frost = new THREE.MeshStandardMaterial({ color: 0x6d93a3, emissive: 0x17445d, emissiveIntensity: 0.45, roughness: 0.2 });
  const robe = new THREE.MeshStandardMaterial({ color: 0x151329, emissive: 0x171342, emissiveIntensity: 0.35, roughness: 0.88 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent = body) => {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.castShadow = true; parent.add(mesh); return mesh;
  };
  const spectralTail = add(new THREE.ConeGeometry(0.48, 1.18, 18, 1, true), robe, [0, 0.83, 0]);
  spectralTail.rotation.y = Math.PI;
  add(new THREE.CapsuleGeometry(0.27, 0.62, 6, 14), armor, [0, 1.42, 0]);
  for (const side of [-1, 1]) {
    const shoulder = add(new THREE.ConeGeometry(0.25, 0.62, 5), armor, [side * 0.43, 1.58, 0]);
    shoulder.rotation.z = side * -Math.PI / 2; shoulder.rotation.y = Math.PI / 2;
    const upperArm = add(new THREE.CapsuleGeometry(0.07, 0.43, 5, 9), side > 0 ? boneDark.clone() : boneDark, [side * 0.49, 1.2, 0]);
    upperArm.name = side > 0 ? 'WrecknaRightArm' : 'WrecknaLeftArm';
    upperArm.rotation.z = side * 0.24;
    const hand = add(new THREE.SphereGeometry(0.105, 12, 9), side > 0 ? bone.clone() : bone, [side * 0.56, 0.91, -0.02]);
    hand.name = side > 0 ? 'WrecknaRightHand' : 'WrecknaLeftHand';
  }
  const mightLight = new THREE.PointLight(0xff2638, 3.8, 2.5); mightLight.name = 'WrecknaMightLight'; mightLight.position.set(0.55, 1.13, -0.04); mightLight.visible = false; body.add(mightLight);
  const skull = add(new THREE.SphereGeometry(0.25, 20, 15), bone, [0, 1.98, 0]); skull.scale.set(0.82, 1, 0.78);
  const jaw = add(new THREE.BoxGeometry(0.27, 0.16, 0.2), boneDark, [0, 1.79, -0.035]); jaw.rotation.x = -0.08;
  for (const side of [-1, 1]) {
    const eye = add(new THREE.SphereGeometry(0.052, 12, 8), frost, [side * 0.085, 2.01, -0.205]); eye.name = side < 0 ? 'WrecknaEyeLeft' : 'WrecknaEyeRight'; eye.scale.z = 0.55;
    const cheek = add(new THREE.ConeGeometry(0.045, 0.22, 6), boneDark, [side * 0.14, 1.87, -0.16]); cheek.rotation.z = side * 0.24;
  }
  const crownBand = add(new THREE.CylinderGeometry(0.24, 0.27, 0.12, 10), crown, [0, 2.19, 0]);
  crownBand.name = 'WrecknaCrownBand';
  crownBand.rotation.y = Math.PI / 10;
  for (let index = 0; index < 7; index++) {
    const angle = index / 7 * Math.PI * 2;
    const spike = add(new THREE.ConeGeometry(0.045, 0.43, 5), crown, [Math.sin(angle) * 0.21, 2.4, Math.cos(angle) * 0.21]);
    spike.name = `WrecknaCrownSpike${index + 1}`;
    spike.rotation.z = Math.sin(angle) * 0.18; spike.rotation.x = -Math.cos(angle) * 0.18;
  }
  const wisdomCrownLight = new THREE.PointLight(0x26bfff, 3.4, 2.8); wisdomCrownLight.name = 'WrecknaWisdomCrownLight'; wisdomCrownLight.position.set(0, 2.35, 0); wisdomCrownLight.visible = false; body.add(wisdomCrownLight);
  const mantle = new THREE.Group(); mantle.name = 'WrecknaRitualMantle'; mantle.visible = false; body.add(mantle);
  const mantleGold = new THREE.MeshStandardMaterial({ color: 0xe0b94b, emissive: 0xb66a12, emissiveIntensity: 2.1, roughness: 0.3, metalness: 0.72 });
  const collar = add(new THREE.TorusGeometry(0.39, 0.09, 8, 24, Math.PI), mantleGold, [0, 1.62, 0.08], mantle); collar.rotation.x = Math.PI / 2; collar.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const mantlePlate = add(new THREE.ConeGeometry(0.23, 0.78, 5), mantleGold, [side * 0.39, 1.5, 0.12], mantle);
    mantlePlate.rotation.z = side * -0.48; mantlePlate.rotation.x = -0.2;
  }
  const cape = add(new THREE.ConeGeometry(0.48, 1.16, 10, 1, true, 0, Math.PI), mantleGold, [0, 1.03, 0.2], mantle); cape.rotation.y = Math.PI / 2;
  const mantleLight = new THREE.PointLight(0xffc94d, 3.2, 4); mantleLight.name = 'WrecknaMantleLight'; mantleLight.position.set(0, 1.5, 0.18); mantle.add(mantleLight);
  const aura = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 8, 42), new THREE.MeshBasicMaterial({ color: 0x65ccff, transparent: true, opacity: 0.58 }));
  aura.name = 'WrecknaLevitationAura'; aura.rotation.x = Math.PI / 2; aura.position.y = 0.31; body.add(aura);
  const light = new THREE.PointLight(0x4fc8ff, 2.4, 4); light.position.set(0, 1.55, -0.2); body.add(light);
  add(new THREE.CylinderGeometry(0.56, 0.65, 0.12, 32), new THREE.MeshStandardMaterial({ color: playerColor, emissive: playerColor, emissiveIntensity: 0.65 }), [0, 0.1, 0], root);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 48), new THREE.MeshBasicMaterial({ color: 0x72dcff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.name = 'TargetRing'; ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; ring.visible = false; root.add(ring); root.userData.player = true;
  return root;
}

function syncWrecknaPhylacteryVisuals(group: THREE.Group, playerId: PlayerId) {
  if (group.userData.character !== 'wreckna') return;
  const might = Boolean(activeWrecknaPhylactery(gameState, playerId, 'might'));
  const wisdom = Boolean(activeWrecknaPhylactery(gameState, playerId, 'wisdom'));
  const ritual = Boolean(activeWrecknaPhylactery(gameState, playerId, 'ritual'));
  for (const name of ['WrecknaRightArm', 'WrecknaRightHand']) {
    const mesh = group.getObjectByName(name) as THREE.Mesh | undefined;
    const material = mesh?.material as THREE.MeshStandardMaterial | undefined;
    if (!material) continue;
    material.color.setHex(might ? 0xd92c36 : name.endsWith('Hand') ? 0xd7decc : 0x718077);
    material.emissive.setHex(might ? 0xff1828 : 0x000000);
    material.emissiveIntensity = might ? 2.8 : 0;
  }
  const mightLight = group.getObjectByName('WrecknaMightLight') as THREE.PointLight | undefined;
  if (mightLight) mightLight.visible = might;
  for (const name of ['WrecknaEyeLeft', 'WrecknaEyeRight']) {
    const eye = group.getObjectByName(name) as THREE.Mesh | undefined;
    const material = eye?.material as THREE.MeshStandardMaterial | undefined;
    if (!material) continue;
    material.color.setHex(wisdom ? 0xaeeeff : 0x6d93a3);
    material.emissive.setHex(wisdom ? 0x26bfff : 0x17445d);
    material.emissiveIntensity = wisdom ? 5.2 : 0.45;
    eye!.scale.setScalar(wisdom ? 1.18 : 1);
    eye!.scale.z *= 0.55;
  }
  const crownBand = group.getObjectByName('WrecknaCrownBand') as THREE.Mesh | undefined;
  const crownMaterial = crownBand?.material as THREE.MeshStandardMaterial | undefined;
  if (crownMaterial) {
    crownMaterial.color.setHex(wisdom ? 0x8adfff : 0x607887);
    crownMaterial.emissive.setHex(wisdom ? 0x26bfff : 0x173b52);
    crownMaterial.emissiveIntensity = wisdom ? 3.8 : 0.55;
  }
  const wisdomCrownLight = group.getObjectByName('WrecknaWisdomCrownLight') as THREE.PointLight | undefined;
  if (wisdomCrownLight) wisdomCrownLight.visible = wisdom;
  const mantle = group.getObjectByName('WrecknaRitualMantle');
  if (mantle) mantle.visible = ritual;
}

let wrecknaLichTexture: THREE.Texture | undefined;
function createWrecknaTomb() {
  const root = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x59636b, roughness: 0.94 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x303840, roughness: 0.98 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xc5cbbd, roughness: 0.86 });
  const coffin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.05, 0.48), stone); coffin.position.y = 1.13; coffin.castShadow = true; coffin.receiveShadow = true; root.add(coffin);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.78, 0.14), darkStone); lid.position.set(0, 1.12, -0.29); lid.castShadow = true; root.add(lid);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.42, 5), stone); crown.position.y = 2.34; crown.rotation.y = Math.PI; crown.castShadow = true; root.add(crown);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), bone); skull.position.set(0, 1.45, -0.39); skull.scale.set(0.85, 1, 0.62); skull.castShadow = true; root.add(skull);
  for (const side of [-1, 1]) { const boneBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 7), bone); boneBar.position.set(0, 0.92, -0.39); boneBar.rotation.z = side * 0.78; root.add(boneBar); }
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.2, 0.74), darkStone); base.position.y = 0.11; base.castShadow = true; root.add(base);
  const lichTexture = wrecknaLichTexture!;
  const lichIcon = new THREE.Sprite(new THREE.SpriteMaterial({ map: lichTexture, color: 0xffffff, transparent: true, depthTest: false, depthWrite: false }));
  lichIcon.name = 'WrecknaTombLichIcon';
  lichIcon.position.y = 3.05;
  lichIcon.scale.set(0.72, 0.72, 1);
  lichIcon.renderOrder = 115;
  lichIcon.visible = false;
  lichIcon.raycast = () => {};
  root.add(lichIcon);
  return root;
}

function syncWrecknaTombLichIcon(group: THREE.Group, tombId: string) {
  const icon = group.getObjectByName('WrecknaTombLichIcon') as THREE.Sprite | undefined;
  if (!icon) return;
  const occupant = Object.values(gameState.players).find((player) => player.character === 'wreckna' && player.wrecknaInsideTombId === tombId);
  icon.visible = Boolean(occupant);
  if (!occupant) { delete icon.userData.playerId; return; }
  icon.userData.playerId = occupant.id;
  (icon.material as THREE.SpriteMaterial).color.setHex(occupant.id === 'P1' ? 0x169bd3 : occupant.id === 'P2' ? 0xff5d68 : 0xa06cff);
}

type JohnAnimationState = {
  death?: THREE.AnimationAction;
  deathEndsAt?: number;
  model: THREE.Group;
  spirit: boolean;
  mixer: THREE.AnimationMixer;
  actions: Record<JohnAnimationName, THREE.AnimationAction>;
  current: JohnAnimationName;
  body: THREE.Group;
  healthAnchor: THREE.Object3D;
  staff?: THREE.Object3D;
  movementStartedAt?: number;
  routeDistance: number;
  attack?: { animation: JohnAttackAnimationName; releaseSeconds: number; releaseReached: boolean; beamRecoveryStarted?: boolean };
  blessing?: { presentation: BlessingPresentation };
};

function johnRepentRaiseDefersSpiritVisual(group: THREE.Group, playerId: PlayerId): boolean {
  if (gameState.players[playerId]?.hp <= 0) return false;
  const pending = gameState.pendingAttack;
  const pendingNormalRepent = pending?.attackerId === playerId
    && pending.cardId === 'repent'
    && !pending.attackerWasInSpiritForm;
  const queuedNormalRepent = johnCombatAttacker?.attackerId === playerId
    && johnCombatAttacker.cardId === 'repent'
    && !johnCombatAttacker.attackerWasInSpiritForm;
  const normal = group.userData.johnNormalAnimation as JohnAnimationState | undefined;
  const raisingHand = normal?.attack?.animation === 'Cleanse';
  const counterReading = performance.now() < Number(group.userData.repentSpiritNotBefore ?? 0);
  return Boolean(pendingNormalRepent || queuedNormalRepent || raisingHand || counterReading);
}

function johnSpiritAttackDefersNormalVisual(group: THREE.Group, playerId: PlayerId): boolean {
  if (gameState.players[playerId]?.hp <= 0) return false;
  const queuedSpiritAttack = johnCombatAttacker?.attackerId === playerId
    && johnCombatAttacker.attackerWasInSpiritForm;
  const spirit = group.userData.johnSpiritAnimation as JohnAnimationState | undefined;
  const loadingSpiritAttack = group.userData.pendingJohnSpiritAttack === true;
  const waitingSpiritImpact = johnCastWaits.get(playerId)?.spirit === true;
  return Boolean(queuedSpiritAttack || spirit?.attack || loadingSpiritAttack || waitingSpiritImpact);
}

// Bone-local transforms authored in Blender for the optimized scepter. Blender
// stores quaternions as w,x,y,z; Three.js expects x,y,z,w.
const JOHN_SCEPTER_POSES: Record<JohnAnimationName, {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  scale: number;
}> = {
  Idle: { position: [-1.29069448, 12.61922646, 2.85937119], quaternion: [0.68877989, -0.7156539, 0.05587576, 0.10148717], scale: 67.68447 },
  Walk: { position: [8.76818562, 13.34613705, -1.54648757], quaternion: [0.64134777, -0.57101053, -0.22247671, 0.46165374], scale: 67.68447 },
  Run: { position: [-0.40190029, 15.96422958, -1.52334976], quaternion: [0.655083, -0.58753252, -0.19742815, 0.43208089], scale: 67.68447 },
  Attack: { position: [-1.29069448, 12.61922646, 2.85937119], quaternion: [0.68877989, -0.7156539, 0.05587576, 0.10148717], scale: 67.68447 },
  Cleanse: { position: [-1.29069448, 12.61922646, 2.85937119], quaternion: [0.68877989, -0.7156539, 0.05587576, 0.10148717], scale: 67.68447 },
  MindBlast: { position: [1.07135069, 6.8659, 1.21547055], quaternion: [-0.97138727, 0.18215443, 0.07831559, 0.13074103], scale: 67.68445 },
  Blessing: { position: [3.26746321, 13.90686035, -1.33904958], quaternion: [0.63792229, -0.63442659, -0.11687256, 0.42059341], scale: 67.68447 },
  BlessedBeam: { position: [-1.29069448, 12.61922646, 2.85937119], quaternion: [0.68877989, -0.7156539, 0.05587576, 0.10148717], scale: 67.68447 },
};

// glTF converted mesh vertices (x,y,z) to (x,z,-y), while the
// exported bone retains its Blender local axes. Undo the mesh conversion
// before applying the authored bone-local transform (right multiplication).
const JOHN_SCEPTER_GLTF_TO_BLENDER = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
function applyJohnScepterPose(staff: THREE.Object3D, animation: JohnAnimationName) {
  const pose = JOHN_SCEPTER_POSES[animation];
  staff.position.set(...pose.position);
  staff.quaternion.set(...pose.quaternion).multiply(JOHN_SCEPTER_GLTF_TO_BLENDER);
  staff.scale.setScalar(pose.scale);
}

function loadJohnScepterAsset() {
  return (johnScepterAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/john-christ-scepter.glb?v=20260912-2`).catch((error) => { johnScepterAssetPromise = null; throw error; }));
}

function attachJohnModel(...args: Parameters<typeof attachJohnModelImpl>) {
  return trackGameAssetPreparation(attachJohnModelImpl(...args));
}

async function attachJohnModelImpl(root: THREE.Group, body: THREE.Group, spirit = false) {
  await prepareGameResources(undefined, ['john-christ']);
  root.userData.characterModelLoadSettled = false;
  try {
    const asset = await (spirit ? (johnSpiritAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/john-christ-spirit.glb?v=20260911-1`).catch((error) => { johnSpiritAssetPromise = null; throw error; })) : (johnAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/john-christ.glb?v=20260922-7`).catch((error) => { johnAssetPromise = null; throw error; })));
    if (body.parent !== root) return;
    const model = cloneSkeleton(asset.scene) as THREE.Group;
    model.name = spirit ? 'JohnChristSpiritModel' : 'JohnChristImportedModel';
    model.rotation.y = Math.PI;
    model.scale.setScalar(JOHN_MODEL_SCALE);
    let staff: THREE.Object3D | undefined;
    if (!spirit) {
      try {
        const scepterAsset = await loadJohnScepterAsset();
        const hand = model.getObjectByName('RightHand');
        if (!hand) throw new Error('John Christ GLB is missing RightHand');
        const sourceStaff = scepterAsset.scene.getObjectByName('Golden_Cross_Scepter');
        if (!sourceStaff) throw new Error('Scepter GLB is missing Golden_Cross_Scepter');
        // The standalone GLB contains the Blender world transform on its mesh
        // node. Attach the mesh itself and replace that transform with the
        // authored RightHand-local pose to avoid applying it twice.
        staff = sourceStaff.clone(true);
        staff.name = 'JohnChristScepter';
        staff.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          child.castShadow = true;
          child.receiveShadow = true;
          child.material = Array.isArray(child.material) ? child.material.map((m) => m.clone()) : child.material.clone();
        });
        const headSocket = new THREE.Object3D();
        headSocket.name = 'JohnChristScepterHeadSocket';
        headSocket.position.set(...JOHN_SCEPTER_HEAD_LOCAL);
        staff.add(headSocket);
        applyJohnScepterPose(staff, 'Idle');
        hand.add(staff);
      } catch (error) {
        reportDiagnosticError('Failed to load John Christ scepter; continuing without staff.', error);
      }
    }
    const mixer = new THREE.AnimationMixer(model);
    const actions = {} as Record<JohnAnimationName, THREE.AnimationAction>;
    for (const name of Object.keys(JOHN_CLIPS) as JohnAnimationName[]) {
      const sourceClip = spirit
        ? name === 'Idle'
          ? createJohnSpiritIdle(model, asset.animations.find(c => c.name === 'Alert')!)
          : asset.animations.find(c => c.name === (name === 'Attack' ? JOHN_SPIRIT_ATTACK_CLIP : 'Unsteady_Walk'))
        : asset.animations.find((candidate) => candidate.name === JOHN_CLIPS[name]);
      if (!sourceClip) throw new Error(`John Christ GLB missing ${JOHN_CLIPS[name]}`);
      const clip = !spirit && name === 'Blessing'
        ? groundJohnBlessingClip(model, asset.animations.find((candidate) => candidate.name === JOHN_CLIPS.Idle)!, sourceClip)
        : !spirit && (name === 'MindBlast' || name === 'BlessedBeam') ? sourceClip.clone() : sourceClip;
      if (!spirit && name === 'BlessedBeam') {
        // Blender exports frame 1 at 1/fps; start this clip at source frame 1.
        clip.tracks.forEach((track) => track.shift(-1 / JOHN_BLESSED_BEAM_FPS));
        clip.resetDuration();
      }
      if (!spirit && name === 'MindBlast') {
        clip.tracks.forEach((track) => track.trim(0, JOHN_MIND_BLAST_END_SECONDS));
        clip.duration = JOHN_MIND_BLAST_END_SECONDS;
      }
      const oneShot = name === 'Attack' || name === 'Cleanse' || name === 'MindBlast' || name === 'BlessedBeam' || name === 'Blessing';
      actions[name] = mixer.clipAction(clip).setLoop(oneShot ? THREE.LoopOnce : THREE.LoopRepeat, oneShot ? 1 : Infinity);
      if (oneShot) actions[name].clampWhenFinished = false;
    }
    const playerId = root.userData.playerId as PlayerId | undefined;
    model.traverse((child) => {
      if (playerId) child.userData.playerId = playerId;
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = false;
      child.material = Array.isArray(child.material) ? child.material.map((m) => m.clone()) : child.material.clone();
    });
    model.traverse(child => {
      if (child instanceof THREE.Mesh) {
        for (const material of Array.isArray(child.material) ? child.material : [child.material]) setJohnSpiritTransparency(material, spirit);
      }
    });
    if (!spirit) disposeTemporaryCharacterBody(body);
    body.add(model);
    actions.Idle.play();
    mixer.update(0);
    const healthAnchor = attachJohnHealthAnchor(model);
    const deathClip = spirit ? asset.animations.find(c => c.name === 'Dead') : undefined;
    if (spirit && !deathClip) throw new Error('Spirit model is missing Dead');
    const death = deathClip ? mixer.clipAction(deathClip).setLoop(THREE.LoopOnce, 1) : undefined;
    if (death) death.clampWhenFinished = true;
    const state: JohnAnimationState = { mixer, actions, current: 'Idle', body, model, spirit, healthAnchor, death, staff, routeDistance: 0 };
    root.userData[spirit ? 'johnSpiritAnimation' : 'johnNormalAnimation'] = state;
    if (!spirit) root.userData.johnAnimation = state;
    if (!spirit && root.userData.pendingJohnCast) {
      const pendingJohnCast = root.userData.pendingJohnCast as JohnAttackAnimationName;
      const pendingJohnCastReleaseSeconds = Number(root.userData.pendingJohnCastReleaseSeconds);
      delete root.userData.pendingJohnCast;
      delete root.userData.pendingJohnCastReleaseSeconds;
      startJohnCastAnimation(state, pendingJohnCast);
      if (state.attack && Number.isFinite(pendingJohnCastReleaseSeconds)) state.attack.releaseSeconds = pendingJohnCastReleaseSeconds;
    }
    if (spirit && root.userData.pendingJohnSpiritAttack) {
      const releaseSeconds = Number(root.userData.pendingJohnSpiritAttackReleaseSeconds);
      delete root.userData.pendingJohnSpiritAttack;
      delete root.userData.pendingJohnSpiritAttackReleaseSeconds;
      startJohnCastAnimation(state, 'Attack');
      if (state.attack && Number.isFinite(releaseSeconds)) state.attack.releaseSeconds = releaseSeconds;
    }
    model.visible = !spirit;
    if (playerId) updateSpiritFormVisual(root, Boolean(gameState.players[playerId].spiritForm));
    if (!spirit) void attachJohnModel(root, body, true);
    else { root.userData.characterModelLoadSettled = true; root.userData.deathAnimationAvailable = true; }
  } catch (error) {
    root.userData.characterModelLoadSettled = true;
    reportDiagnosticError('Failed to load John Christ; keeping procedural fallback.', error);
  }
}

function updateJohnAnimation(group: THREE.Group, playerId: PlayerId | undefined, deltaSeconds: number) {
  const normal = group.userData.johnNormalAnimation as JohnAnimationState | undefined;
  const spirit = group.userData.johnSpiritAnimation as JohnAnimationState | undefined;
  if (normal && spirit) {
    if (playerId) {
      const player = gameState.players[playerId];
      const pending = pendingSpiritVisualAttack(playerId);
      const desired = spiritVisualDesired(
        player.spiritForm,
        player.hp <= 0,
        pending?.cardInstanceId,
        Boolean(pending),
        completedCombatVisualAttackId ?? undefined,
        johnSpiritAttackDefersNormalVisual(group, playerId),
      );
      const presentedDesired = desired && !johnRepentRaiseDefersSpiritVisual(group, playerId);
      const current = Boolean(group.userData.spiritVisualTarget);
      const released = resolveSpiritVisualTarget(current, presentedDesired, performance.now(), postCombatVisualNotBefore);
      if (released !== current) updateSpiritFormVisual(group, released);
    }
    const active = Boolean(group.userData.spiritVisualTarget);
    const blend = advanceSpiritBlend(group.userData.spiritVisualBlend ?? 0, active, deltaSeconds);
    group.userData.spiritVisualBlend = blend;
    const pulse = applySpiritBlend(normal.model, spirit.model, normal.body, blend);
    updateJohnSpiritTransition(group, blend);
    const glow = group.getObjectByName('SpiritFormGlow') as THREE.PointLight | undefined;
    if (glow) glow.intensity = 4.8 * blend + 4 * pulse * pulse;
    // Keep the outgoing pose alive during the brief overlap.
    const outgoing = active ? normal : spirit;
    if (blend > 0 && blend < 1) outgoing.mixer.update(deltaSeconds);
  }
  const state = group.userData.johnAnimation as JohnAnimationState | undefined;
  if (!state) return;
  if (state.deathEndsAt !== undefined) {
    if (playerId && gameState.players[playerId].hp > 0) {
      state.death?.stop(); state.deathEndsAt = undefined;
      state.actions.Idle.reset().play(); state.current = 'Idle';
      if (!state.spirit && state.staff) applyJohnScepterPose(state.staff, 'Idle');
    } else { state.mixer.update(deltaSeconds); return; }
  }
  if (state.attack) {
    const action = state.actions[state.attack.animation];
    if (state.attack.animation === 'BlessedBeam' && !state.attack.beamRecoveryStarted) {
      const toHold = Math.max(0, (JOHN_BLESSED_BEAM_HOLD_SECONDS - action.time) / JOHN_BLESSED_BEAM_SPEED);
      state.mixer.update(Math.min(deltaSeconds, toHold));
      state.attack.releaseReached ||= action.time >= state.attack.releaseSeconds;
      if (action.time >= JOHN_BLESSED_BEAM_HOLD_SECONDS - 1e-6) {
        const wait = playerId ? johnCastWaits.get(playerId) : undefined;
        if (wait) return;
        state.attack.beamRecoveryStarted = true;
        action.time = JOHN_BLESSED_BEAM_RECOVERY_SECONDS;
        state.mixer.update(0);
      }
      return;
    }
    state.mixer.update(deltaSeconds);
    state.attack.releaseReached ||= action.time >= state.attack.releaseSeconds;
    if (action.isRunning() && action.time < action.getClip().duration - 1 / 120) return;
    if (playerId && state.attack.releaseReached && johnCastWaits.get(playerId)?.released === false) return;
    state.attack = undefined;
    action.fadeOut(0.08);
    state.actions.Idle.reset().setEffectiveTimeScale(1).fadeIn(0.08).play();
    state.current = 'Idle';
    if (state.staff) applyJohnScepterPose(state.staff, 'Idle');
    return;
  }
  if (state.blessing) {
    state.mixer.update(deltaSeconds);
    const action = state.actions.Blessing;
    if (action.time >= JOHN_BLESSING_RELEASE_SECONDS) releaseBlessingPresentation(state.blessing.presentation);
    if (action.isRunning() && action.time < action.getClip().duration - 1 / 120) return;
    releaseBlessingPresentation(state.blessing.presentation);
    const queue = playerId ? blessingPresentationQueues.get(playerId) : undefined;
    if (queue?.[0] === state.blessing.presentation) queue.shift();
    state.blessing = undefined;
    action.fadeOut(0.16);
    state.actions.Idle.reset().setEffectiveTimeScale(1).fadeIn(0.16).play();
    state.current = 'Idle';
    if (state.staff) applyJohnScepterPose(state.staff, 'Idle');
    return;
  }
  const movement = playerId ? movementAnimations.get(playerId) : undefined;
  const now = performance.now();
  const walking = movement && now >= movement.startedAt && !movement.forced && !movement.teleport && !movement.verticalOnly && !isCharacterSliding(movement, now);
  const next: JohnAnimationName = walking ? state.spirit ? 'Walk' : johnMovementClip(movement.travelSquares ?? movement.path?.length ?? 1, movement.fastRun) : 'Idle';
  if (state.current !== next) {
    state.actions[state.current].fadeOut(0.1);
    state.actions[next].reset().setEffectiveTimeScale(1).fadeIn(0.1).play();
    state.current = next;
    if (!state.spirit && state.staff) applyJohnScepterPose(state.staff, next);
  }
  state.mixer.update(deltaSeconds);
  if (walking && next !== 'Idle') {
    if (state.movementStartedAt !== movement.startedAt) {
      state.movementStartedAt = movement.startedAt;
      let previous = movement.from;
      state.routeDistance = 0;
      for (const point of [...(movement.path ?? []), movement.to]) {
        state.routeDistance += Math.hypot(point.x - previous.x, point.z - previous.z);
        previous = point;
      }
    }
    const action = state.actions[next];
    const rate = state.spirit ? johnSpiritPlaybackRate(state.routeDistance, movement.duration, state.body.scale.x) : johnPlaybackRate(next, state.routeDistance, movement.duration, state.body.scale.x);
    action.setEffectiveTimeScale(rate);
    // Derive phase from the same clock as board travel, including late asset loads.
    action.time = ((now - movement.startedAt) / 1000 * rate) % action.getClip().duration;
    state.mixer.update(0);
  } else {
    state.movementStartedAt = undefined;
  }
}

function createJohnChrist(_playerColor = 0x169bd3) {
  const root = new THREE.Group(); const body = new THREE.Group(); body.name = 'JohnBody'; root.add(body);
  root.userData.facingSide = 'negative-z';
  const white = new THREE.MeshStandardMaterial({ color: 0xf2eee0, roughness: 0.68 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd6aa36, roughness: 0.3, metalness: 0.58 });
  const red = new THREE.MeshStandardMaterial({ color: 0x8f1831, roughness: 0.72 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc99b7d, roughness: 0.74 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent = body) => {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(...position); mesh.castShadow = true; parent.add(mesh); return mesh;
  };
  add(new THREE.ConeGeometry(0.5, 1.25, 24), white, [0, 0.72, 0]);
  const bulk = new THREE.Group(); bulk.name = 'SpiritBulk'; body.add(bulk);
  add(new THREE.CapsuleGeometry(0.31, 0.48, 7, 16), white, [0, 1.22, 0], bulk);
  for (const side of [-1, 1]) {
    const shoulder = add(new THREE.SphereGeometry(0.19, 16, 12), red, [side * 0.36, 1.34, 0], bulk); shoulder.scale.set(1.3, 0.75, 1);
    const arm = add(new THREE.CapsuleGeometry(0.085, 0.5, 5, 10), white, [side * 0.4, 1.04, 0]);
    arm.name = side < 0 ? 'JohnArmLeft' : 'JohnArmRight';
    arm.rotation.z = side < 0 ? 0.16 : -0.4;
  }
  add(new THREE.SphereGeometry(0.25, 20, 16), skin, [0, 1.73, 0]);
  add(new THREE.CylinderGeometry(0.32, 0.39, 0.09, 24), gold, [0, 1.94, 0]);
  const mitre = add(new THREE.ConeGeometry(0.28, 0.65, 4), white, [0, 2.25, 0]); mitre.rotation.y = Math.PI / 4;
  add(new THREE.BoxGeometry(0.055, 0.34, 0.055), gold, [0, 2.7, 0]);
  add(new THREE.BoxGeometry(0.23, 0.055, 0.055), gold, [0, 2.72, 0]);
  const staff = add(new THREE.CylinderGeometry(0.035, 0.045, 1.65, 12), gold, [0.57, 1.08, 0]); staff.rotation.z = -0.08;
  add(new THREE.SphereGeometry(0.11, 14, 10), gold, [0.64, 1.91, 0]);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 48), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.name = 'TargetRing'; ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035; ring.visible = false; root.add(ring); root.userData.player = true;
  prepareJohnSpiritTransition(root);
  void attachJohnModel(root, body);
  return root;
}

function randomizeManaOrbit(orb: THREE.Object3D) {
  orb.userData.orbitRadiusX = 0.62 + Math.random() * 0.34;
  orb.userData.orbitRadiusZ = 0.58 + Math.random() * 0.38;
  orb.userData.orbitSpeed = (0.00072 + Math.random() * 0.00105) * (Math.random() < 0.5 ? -1 : 1);
  orb.userData.orbitPhase = Math.random() * Math.PI * 2;
  orb.userData.orbitHeight = 0.86 + Math.random() * 0.48;
  orb.userData.orbitVerticalAmplitude = 0.10 + Math.random() * 0.23;
  orb.userData.orbitVerticalFrequency = 1.25 + Math.random() * 1.8;
  orb.userData.orbitWobble = 0.025 + Math.random() * 0.08;
  orb.userData.orbitWobbleSpeed = 0.0011 + Math.random() * 0.0025;
  orb.userData.orbitWobblePhase = Math.random() * Math.PI * 2;
}

function syncManaOrbVisual(group: THREE.Group, player: GameState['players'][PlayerId]) {
  const importedOrbs = [1, 2, 3].map((index) => group.getObjectByName(`Wizard_Orb_0${index}_Root`));
  if (importedOrbs.every((orb): orb is THREE.Object3D => Boolean(orb))) {
    const visibleCount = player.character === 'magician' ? player.manaPoints : 0;
    importedOrbs.forEach((orb, index) => { orb.visible = index < visibleCount; });
    return;
  }
  const aura = group.getObjectByName('ManaOrbAura') as THREE.Group | undefined;
  if (!aura) return;
  const consumeOrbs = player.character === 'magician' && player.manaMode === 'consume' && player.id === gameState.activePlayerId;
  const visibleCount = player.character === 'magician' ? player.manaPoints : 0;
  const previousCount = Number(aura.userData.visibleCount ?? 0);
  const countChanged = previousCount !== visibleCount;
  aura.children.forEach((child, index) => {
    child.visible = index < visibleCount;
    const material = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
    material.color.setHex(consumeOrbs ? 0xb66cff : 0x69d4ff);
    material.emissive.setHex(consumeOrbs ? 0x7a24da : 0x168fe8);
    if (countChanged && index < visibleCount) {
      randomizeManaOrbit(child);
      child.userData.spawnedAt = performance.now();
    }
  });
  aura.userData.visibleCount = visibleCount;
}

function updateManaOrbAnimation(group: THREE.Group, time: number) {
  const aura = group.getObjectByName('ManaOrbAura') as THREE.Group | undefined;
  if (!aura) return;
  aura.children.forEach((child, index) => {
    if (!child.visible) return;
    const speed = Number(child.userData.orbitSpeed ?? 0.00125);
    const phase = Number(child.userData.orbitPhase ?? index * Math.PI * 2 / 3);
    const angle = time * speed + phase;
    const wobble = Math.sin(time * Number(child.userData.orbitWobbleSpeed ?? 0.002) + Number(child.userData.orbitWobblePhase ?? 0)) * Number(child.userData.orbitWobble ?? 0.05);
    const radiusX = Number(child.userData.orbitRadiusX ?? 0.78) + wobble;
    const radiusZ = Number(child.userData.orbitRadiusZ ?? 0.78) - wobble * 0.7;
    const height = Number(child.userData.orbitHeight ?? 1.05)
      + Math.sin(angle * Number(child.userData.orbitVerticalFrequency ?? 2) + phase * 0.6) * Number(child.userData.orbitVerticalAmplitude ?? 0.18);
    child.position.set(Math.cos(angle) * radiusX, height, Math.sin(angle) * radiusZ);
    const spawnProgress = Math.min(1, (time - Number(child.userData.spawnedAt ?? 0)) / 420);
    const scale = Math.max(0.01, spawnProgress) * (1 + Math.sin(time * 0.006 + index) * 0.08);
    child.scale.setScalar(scale);
  });
}

function syncManaConsumeAnimation(playerId: PlayerId, group: THREE.Group) {
  const eventId = gameState.players[playerId].manaConsumeEventId;
  if (!eventId || processedManaConsumeEvents.has(eventId)) return;
  processedManaConsumeEvents.add(eventId);
  spawnCharacterCalloutBubble(playerId, '+1 Range');
  const effect = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.64, 7, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xb978ff, transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.position.y = 4.1;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.8, 48), new THREE.MeshBasicMaterial({ color: 0xc184ff, transparent: true, opacity: 0.94, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1;
  const light = new THREE.PointLight(0xa84dff, 9, 7); light.position.y = 1.7;
  effect.add(beam, ring, light); group.add(effect);
  manaConsumeAnimations.push({ parent: group, group: effect, beam, ring, light, startedAt: performance.now() });
}

function updateManaConsumeAnimations(time: number) {
  for (let index = manaConsumeAnimations.length - 1; index >= 0; index--) {
    const animation = manaConsumeAnimations[index];
    const progress = Math.min(1, (time - animation.startedAt) / 1900);
    animation.beam.scale.set(0.8 + Math.sin(progress * Math.PI * 8) * 0.12, 1, 0.8 + Math.sin(progress * Math.PI * 8) * 0.12);
    animation.ring.scale.setScalar(0.5 + progress * 2.2);
    (animation.beam.material as THREE.MeshBasicMaterial).opacity = 0.72 * (1 - progress);
    (animation.ring.material as THREE.MeshBasicMaterial).opacity = 0.94 * (1 - progress);
    animation.light.intensity = 9 * (1 - progress);
    if (progress < 1) continue;
    animation.parent.remove(animation.group);
    animation.beam.geometry.dispose(); (animation.beam.material as THREE.Material).dispose();
    animation.ring.geometry.dispose(); (animation.ring.material as THREE.Material).dispose();
    manaConsumeAnimations.splice(index, 1);
  }
}

function syncStoicShellHealAnimations() {
  for (const player of Object.values(gameState.players)) {
    if (player.character !== 'john-christ' || player.stoicShellHealedTurn !== gameState.turn) continue;
    const eventId = player.stoicShellHealEventId;
    if (!eventId) continue;
    if (processedStoicShellHeals.has(eventId)) continue;
    processedStoicShellHeals.add(eventId);
    const group = new THREE.Group();
    const beamMaterial = new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.82, 6.4, 32, 1, true), beamMaterial);
    beam.position.y = 3.2;
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xffdc4d, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.68, 48), ringMaterial);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08;
    const crownMaterial = new THREE.MeshBasicMaterial({ color: 0xffffc7, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const crown = new THREE.Mesh(new THREE.RingGeometry(0.34, 1.05, 64), crownMaterial);
    crown.rotation.x = -Math.PI / 2; crown.position.y = 6.18;
    const light = new THREE.PointLight(0xffe77d, 10, 7); light.position.y = 2.2;
    group.add(beam, ring, crown, light); group.position.copy(worldPosition(player.position)); scene.add(group);
    stoicShellHealAnimations.push({ group, beam, ring, crown, light, startedAt: performance.now() });
  }
}

function updateStoicShellHealAnimations(time: number) {
  for (let index = stoicShellHealAnimations.length - 1; index >= 0; index--) {
    const animation = stoicShellHealAnimations[index];
    const progress = Math.min(1, (time - animation.startedAt) / 2100);
    const pulse = 0.76 + Math.sin(progress * Math.PI * 6) * 0.14;
    animation.beam.scale.set(pulse, 1, pulse);
    animation.ring.scale.setScalar(0.7 + progress * 1.8);
    animation.crown.rotation.z = progress * Math.PI * 1.5;
    animation.crown.scale.setScalar(0.86 + Math.sin(progress * Math.PI) * 0.35);
    (animation.beam.material as THREE.MeshBasicMaterial).opacity = 0.72 * (1 - progress);
    (animation.ring.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - progress);
    (animation.crown.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - progress);
    animation.light.intensity = 10 * (1 - progress);
    if (progress < 1) continue;
    scene.remove(animation.group);
    animation.beam.geometry.dispose(); (animation.beam.material as THREE.Material).dispose();
    animation.ring.geometry.dispose(); (animation.ring.material as THREE.Material).dispose();
    animation.crown.geometry.dispose(); (animation.crown.material as THREE.Material).dispose();
    stoicShellHealAnimations.splice(index, 1);
  }
}

type ObiWanAnimationState = {
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  current: 'Idle' | 'CasualWalkOneCell' | 'Walking' | 'Running' | 'RunFast' | 'Power' | 'Dead' | ObiWanAttackClip | typeof OBI_WAN_DANCE_THROUGH_CLIP | typeof OBI_WAN_FLIP_CLIP;
  power?: ObiWanPowerRuntime;
  attack?: { clip: ObiWanAttackClip; impactReached: boolean; finished?: boolean };
  danceThrough?: { holding: boolean; stepStartFrame: number; stepEndFrame: number };
  flip?: CharacterMovementAnimation;
  deathEndsAt?: number;
};

type ObiWanPowerRuntime = {
  phase: 'playing' | 'holding' | 'resolving';
  targetKind?: 'player' | 'object';
  targetId?: string;
  resolvedAt?: number;
};

const OBI_WAN_WALK_FPS = 24;
const OBI_WAN_WALK_TIME_SCALE = 1.2;
const OBI_WAN_CASUAL_WALK_FRAMES = 34;
const OBI_WAN_WALKING_FRAMES = 24.8;
const OBI_WAN_WALKING_TIME_SCALE = 1.1;
const OBI_WAN_RUN_TIME_SCALE = 1.1;
const OBI_WAN_RUN_FRAMES_PER_CELL = 8;
const OBI_WAN_RUN_FAST_TIME_SCALE = 1.1;
const OBI_WAN_RUN_FAST_FRAMES_PER_CELL = 6;

function obiWanRunningDuration(travelSquares: number) {
  return Math.max(0, travelSquares) * OBI_WAN_RUN_FRAMES_PER_CELL / OBI_WAN_WALK_FPS / OBI_WAN_RUN_TIME_SCALE * 1000;
}

function obiWanRunFastDuration(travelSquares: number) {
  return Math.max(0, travelSquares) * OBI_WAN_RUN_FAST_FRAMES_PER_CELL / OBI_WAN_WALK_FPS / OBI_WAN_RUN_FAST_TIME_SCALE * 1000;
}

function obiWanMovementDuration(travelSquares: number, fastRun = false) {
  if (fastRun) return obiWanRunFastDuration(travelSquares);
  if (travelSquares <= 1) return OBI_WAN_CASUAL_WALK_FRAMES / OBI_WAN_WALK_FPS / OBI_WAN_WALK_TIME_SCALE * 1000;
  if (travelSquares === 2) return OBI_WAN_WALKING_FRAMES / OBI_WAN_WALK_FPS / OBI_WAN_WALKING_TIME_SCALE * 1000;
  return travelSquares >= 5 ? obiWanRunFastDuration(travelSquares) : obiWanRunningDuration(travelSquares);
}

function alignObiWanLocomotionRoot(source: THREE.AnimationClip, idle: THREE.AnimationClip) {
  const clip = source.clone();
  const idleHips = idle.tracks.find((track) => track.name.endsWith('Hips.position'));
  const movingHips = clip.tracks.find((track) => track.name.endsWith('Hips.position'));
  if (!idleHips || !movingHips || idleHips.getValueSize() !== 3 || movingHips.getValueSize() !== 3) return clip;
  const offsetX = idleHips.values[0] - movingHips.values[0];
  const offsetZ = idleHips.values[2] - movingHips.values[2];
  for (let index = 0; index < movingHips.values.length; index += 3) {
    movingHips.values[index] += offsetX;
    movingHips.values[index + 2] += offsetZ;
  }
  return clip;
}

function prepareObiWanInPlaceClip(source: THREE.AnimationClip, idle: THREE.AnimationClip) {
  const clip = source.clone();
  const idleHips = idle.tracks.find((track) => track.name.endsWith('Hips.position'));
  const movingHips = clip.tracks.find((track) => track.name.endsWith('Hips.position'));
  if (!idleHips || !movingHips || idleHips.getValueSize() !== 3 || movingHips.getValueSize() !== 3) return clip;
  for (let index = 0; index < movingHips.values.length; index += 3) {
    movingHips.values[index] = idleHips.values[0];
    movingHips.values[index + 1] = idleHips.values[1];
    movingHips.values[index + 2] = idleHips.values[2];
  }
  return clip;
}

function lightsaberGeometryPart(geometry: THREE.BufferGeometry, blade: boolean, bladeBase: number) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const position = source.getAttribute('position');
  const keptTriangles: number[] = [];
  for (let vertex = 0; vertex < position.count; vertex += 3) {
    const centerY = (position.getY(vertex) + position.getY(vertex + 1) + position.getY(vertex + 2)) / 3;
    if ((centerY >= bladeBase) === blade) keptTriangles.push(vertex, vertex + 1, vertex + 2);
  }
  const result = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const values: number[] = [];
    for (const vertex of keptTriangles) {
      for (let component = 0; component < attribute.itemSize; component += 1) values.push(attribute.getComponent(vertex, component));
    }
    result.setAttribute(name, new THREE.Float32BufferAttribute(values, attribute.itemSize, attribute.normalized));
  }
  result.computeBoundingBox();
  result.computeBoundingSphere();
  source.dispose();
  return result;
}

function makeObiWanBladeMaterial(material: THREE.MeshStandardMaterial, bladeLength: number) {
  const reveal = { value: 0 };
  material.userData.reveal = reveal;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.saberReveal = reveal;
    shader.uniforms.saberBladeLength = { value: Math.max(bladeLength, 0.0001) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vSaberBladeY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSaberBladeY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSaberBladeY;\nuniform float saberReveal;\nuniform float saberBladeLength;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vSaberBladeY > saberBladeLength * saberReveal) discard;');
  };
  material.customProgramCacheKey = () => 'obi-wan-blade-reveal-v1';
  material.needsUpdate = true;
  return material;
}

function enhanceObiWanLightsaber(model: THREE.Group, playerColor: number) {
  const saber = model.getObjectByName('Lightsaber');
  if (!saber) return;
  let saberMesh: THREE.Mesh | undefined;
  saber.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    saberMesh ??= child;
  });
  if (!saberMesh) return;
  saberMesh.geometry.computeBoundingBox();
  const bounds = saberMesh.geometry.boundingBox;
  if (!bounds) return;
  const bladeBase = THREE.MathUtils.lerp(bounds.min.y, bounds.max.y, 0.25);
  const hiltGeometry = lightsaberGeometryPart(saberMesh.geometry, false, bladeBase);
  const bladeGeometry = lightsaberGeometryPart(saberMesh.geometry, true, bladeBase);
  // Put the blade's socket at local Y=0 so scaling changes only its length;
  // the mesh itself remains fixed to the hilt throughout deployment.
  bladeGeometry.translate(0, -bladeBase, 0);
  saberMesh.geometry = hiltGeometry;
  saberMesh.name = 'ObiWanImportedLightsaberHilt';
  saberMesh.material = new THREE.MeshStandardMaterial({ color: 0x5d666d, metalness: 0.82, roughness: 0.28 });
  const bladeLength = bladeGeometry.boundingBox?.max.y ?? bounds.max.y - bladeBase;
  const bladeMaterial = makeObiWanBladeMaterial(new THREE.MeshStandardMaterial({ color: playerColor, emissive: playerColor, emissiveIntensity: 5.5, metalness: 0.18, roughness: 0.12 }), bladeLength);
  const blade = new THREE.Mesh(bladeGeometry, bladeMaterial);
  blade.name = 'ObiWanImportedLightsaberBlade';
  blade.position.y = bladeBase;
  saberMesh.add(blade);
  const center = bladeGeometry.boundingBox?.getCenter(new THREE.Vector3()) ?? new THREE.Vector3();
  const bladeLight = new THREE.PointLight(playerColor, 0, 3.2, 2);
  bladeLight.name = 'ObiWanLightsaberLight';
  bladeLight.castShadow = false;
  bladeLight.userData.activeIntensity = 5.2;
  bladeLight.userData.bladeMesh = blade;
  bladeLight.userData.bladeCenter = center;
  model.add(bladeLight);
}

function syncObiWanLightsaberVisual(group: THREE.Group, player: GameState['players'][PlayerId]) {
  const animation = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  const playerId = group.userData.playerId as PlayerId | undefined;
  const danceThroughBlocked = playerId ? obiWanDanceThroughPresentationBlocked(playerId, group) : false;
  const danceThroughPlayerId = gameState.danceThrough?.playerId ?? gameState.activePlayerId;
  const ownsDanceThrough = playerId === danceThroughPlayerId;
  const visible = player.character === 'shinobi' && shouldShowObiWanLightsaberDuringDance(
    player.lightsaberBuff,
    danceThroughBlocked || !ownsDanceThrough ? undefined : player.visualMovement?.sourceCardId,
    ownsDanceThrough && !danceThroughBlocked && Boolean(animation?.danceThrough || gameState.phase === 'dance-through'),
  );
  group.userData.obiWanLightsaberVisible = visible;
  group.userData.obiWanLightsaberTarget = visible ? 1 : 0;
  if (group.userData.obiWanLightsaberProgress === undefined) group.userData.obiWanLightsaberProgress = visible ? 1 : 0;
}

function obiWanHologramActive(group: THREE.Group, playerId: PlayerId) {
  const player = gameState.players[playerId];
  if (!player || player.hp <= 0) return false;
  const animation = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  const danceThroughPlayerId = gameState.danceThrough?.playerId ?? gameState.activePlayerId;
  const danceThroughActive = danceThroughPlayerId === playerId && !obiWanDanceThroughPresentationBlocked(playerId, group) && (
    Boolean(animation?.danceThrough)
    || (gameState.phase === 'dance-through' && danceThroughPlayerId === playerId)
  );
  return Boolean(player.swiftformCanPassEnemies || danceThroughActive);
}

function obiWanDanceThroughPresentationBlocked(playerId: PlayerId, group = dummyGroups.get(playerId)) {
  const animation = group?.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  if (obiWanAttackImpactWaits.has(playerId) || (animation?.attack && !animation.attack.finished)) return true;
  return gameState.objectPushAnimations.some((event) => {
    if (event.attackAnimationPlayerId !== playerId) return false;
    if (!processedObjectPushAnimations.has(event.id)) return true;
    return objectMovementAnimations.get(event.objectId)?.animationId === event.id;
  });
}

function updateObiWanLightsaberAnimation(group: THREE.Group, deltaSeconds: number) {
  const animation = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  const fallbackClip = group.userData.pendingObiWanAttack as ObiWanAttackClip | undefined;
  // Light the Saber becomes active at combat impact, but the unarmed kick
  // must finish before the blade starts extending.
  const { target, progress } = obiWanLightsaberFrame(
    Boolean(group.userData.obiWanLightsaberTarget),
    animation ? animation.attack?.clip : fallbackClip,
    animation ? Boolean(animation.attack?.finished) : performance.now() >= Number(group.userData.obiWanAttackEndsAt ?? 0),
    group.userData.obiWanLightsaberProgress as number | undefined,
    deltaSeconds,
  );
  group.userData.obiWanLightsaberProgress = progress;
  const hiltVisible = target > 0 || progress > 0;
  for (const hiltName of ['ObiWanImportedLightsaberHilt', 'ObiWanFallbackLightsaberHilt']) {
    const hilt = group.getObjectByName(hiltName);
    if (hilt) hilt.visible = hiltVisible;
  }
  for (const bladeName of ['ObiWanImportedLightsaberBlade', 'ObiWanFallbackLightsaberBlade']) {
    const blade = group.getObjectByName(bladeName);
    if (!blade) continue;
    blade.visible = progress > 0;
    blade.scale.y = 1;
    const materials = blade instanceof THREE.Mesh ? (Array.isArray(blade.material) ? blade.material : [blade.material]) : [];
    materials.forEach((material) => {
      const reveal = material.userData.reveal as { value: number } | undefined;
      if (reveal) reveal.value = progress;
    });
  }
  for (const lightName of ['ObiWanLightsaberLight', 'ObiWanFallbackLightsaberLight']) {
    const light = group.getObjectByName(lightName) as THREE.PointLight | undefined;
    if (light) light.intensity = Number(light.userData.activeIntensity ?? 0) * progress;
  }
}

function updateObiWanLightsaberLightPosition(group: THREE.Group) {
  const model = group.getObjectByName('ObiWanImportedModel');
  const light = group.getObjectByName('ObiWanLightsaberLight') as THREE.PointLight | undefined;
  if (!model || !light) return;
  const bladeMesh = light.userData.bladeMesh as THREE.Mesh | undefined;
  const bladeCenter = light.userData.bladeCenter as THREE.Vector3 | undefined;
  if (!bladeMesh || !bladeCenter) return;
  const worldCenter = bladeMesh.localToWorld(bladeCenter.clone());
  light.position.copy(model.worldToLocal(worldCenter));
}

function obiWanMovementCancellationTarget(state: GameState, playerId: PlayerId): Cell | null {
  if (state.players[playerId]?.character !== 'shinobi' || state.movementUndo?.playerId !== playerId) return null;
  try {
    const restored = JSON.parse(state.movementUndo.stateJson) as GameState;
    return { ...restored.players[playerId].position };
  } catch {
    return null;
  }
}

function movementCancellationVisualPath(playerId: PlayerId, fromCell: Cell, cells: Cell[]) {
  const path = cells.map(worldPosition);
  const forward = movementAnimations.get(playerId);
  if (!forward?.path?.length || forward.obiWanReturn || !forward.to.equals(worldPosition(fromCell))) return path;
  const forwardPath = forward.path;
  if (forwardPath.length > path.length
    || !forwardPath.slice(0, -1).every((point, index) => point.equals(path[forwardPath.length - 2 - index]))) return path;
  // Start at the current animation segment if the forward move is still playing.
  const untraveled = Math.max(0, forwardPath.length - 1 - Math.floor((forward.routeProgress ?? 0) * forwardPath.length));
  return path.slice(untraveled);
}

function beginObiWanCancellationReturn(playerId: PlayerId, targetCell: Cell, path: THREE.Vector3[]) {
  const group = dummyGroups.get(playerId);
  if (!group) return;
  const target = worldPosition(targetCell);
  const from = group.position.clone();
  const travelSquares = path.length || distanceFromWorld(from, target);
  pendingMovementCancellationTargets.set(playerId, cellLabel(targetCell));
  movementAnimations.set(playerId, {
    from,
    to: target,
    startedAt: performance.now(),
    duration: Math.max(120, obiWanRunningDuration(travelSquares)),
    path,
    travelSquares,
    obiWanReturn: true,
  });
  const firstStep = path[0] ?? target;
  const dx = firstStep.x - from.x;
  const dz = firstStep.z - from.z;
  if (Math.abs(dx) + Math.abs(dz) > 0.0001) group.rotation.y = characterFacingRotation(group, dx, dz);
  const state = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  if (!state) return;
  state.mixer.stopAllAction();
  state.actions.Running.reset().play();
  state.current = 'Running';
}

function loadObiWanAsset() {
  return obiWanAssetPromise ??= loadGameModel(`${import.meta.env.BASE_URL}models/obi-wan-optimized.glb?v=20261013-mixamo-cut`).catch((error) => {
    obiWanAssetPromise = null;
    throw error;
  });
}

function attachObiWanModel(...args: Parameters<typeof attachObiWanModelImpl>) {
  return trackGameAssetPreparation(attachObiWanModelImpl(...args));
}

async function attachObiWanModelImpl(root: THREE.Group, body: THREE.Group, playerColor: number) {
  await prepareGameResources(undefined, ['shinobi']);
  try {
    const asset = await loadObiWanAsset();
    if (body.parent !== root) return;
    const model = cloneSkeleton(asset.scene) as THREE.Group;
    model.name = 'ObiWanImportedModel';
    model.position.y = 0;
    model.scale.setScalar(OBI_WAN_MODEL_SCALE);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = false;
      child.material = Array.isArray(child.material)
        ? child.material.map((material) => material.clone())
        : child.material.clone();
    });
    disposeTemporaryCharacterBody(body);
    body.add(model);
    await prepareObiWanMeditation(root);
    enhanceObiWanLightsaber(model, playerColor);
    updateObiWanLightsaberAnimation(root, 0);
    const idleClip = asset.animations.find((clip) => clip.name === 'Idle');
    const casualWalkClip = asset.animations.find((clip) => clip.name === 'Casual_Walk');
    const walkingClip = asset.animations.find((clip) => clip.name === 'Walking');
    const runningClip = asset.animations.find((clip) => clip.name === 'Running');
    const runFastClip = asset.animations.find((clip) => clip.name === 'RunFast');
    const powerClip = asset.animations.find((clip) => clip.name === 'Power');
    const deadClip = asset.animations.find((clip) => clip.name === 'Dead');
    const legKickClip = asset.animations.find((clip) => clip.name === OBI_WAN_LEG_KICK_CLIP);
    const doubleSwingClip = asset.animations.find((clip) => clip.name === OBI_WAN_DOUBLE_SWING_CLIP);
    const cutThemLegsClip = asset.animations.find((clip) => clip.name === OBI_WAN_CUT_THEM_LEGS_CLIP);
    const danceThroughClip = asset.animations.find((clip) => clip.name === OBI_WAN_DANCE_THROUGH_CLIP);
    const flipClip = asset.animations.find((clip) => clip.name === OBI_WAN_FLIP_CLIP);
    if (!idleClip || !casualWalkClip || !walkingClip || !runningClip || !runFastClip || !powerClip || !deadClip || !legKickClip || !doubleSwingClip || !cutThemLegsClip || !danceThroughClip || !flipClip) throw new Error('Obi-Wan GLB must contain Idle, Casual_Walk, Walking, Running, RunFast, Power, Dead, Leg_Kick, Double_Swing, Cut_Them_Legs, Dance_Through, and Flip clips.');
    const alignedCasualWalk = alignObiWanLocomotionRoot(casualWalkClip, idleClip);
    const alignedWalking = alignObiWanLocomotionRoot(walkingClip, idleClip);
    const alignedRunning = alignObiWanLocomotionRoot(runningClip, idleClip);
    const alignedRunFast = alignObiWanLocomotionRoot(runFastClip, idleClip);
    const preparedDoubleSwing = prepareObiWanInPlaceClip(doubleSwingClip, idleClip);
    const preparedDanceThrough = prepareObiWanInPlaceClip(danceThroughClip, idleClip);
    const oneCellWalk = THREE.AnimationUtils.subclip(alignedCasualWalk, 'CasualWalkOneCell', 0, 35, OBI_WAN_WALK_FPS);
    const mixer = new THREE.AnimationMixer(model);
    const actions = Object.fromEntries(asset.animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
    actions.CasualWalkOneCell = mixer.clipAction(oneCellWalk);
    actions.Walking = mixer.clipAction(alignedWalking);
    actions.Running = mixer.clipAction(alignedRunning);
    actions.RunFast = mixer.clipAction(alignedRunFast);
    actions[OBI_WAN_DOUBLE_SWING_CLIP] = mixer.clipAction(preparedDoubleSwing);
    actions[OBI_WAN_DANCE_THROUGH_CLIP] = mixer.clipAction(preparedDanceThrough);
    actions[OBI_WAN_FLIP_CLIP] = mixer.clipAction(prepareObiWanFlipClip(flipClip, idleClip, model));
    actions.CasualWalkOneCell.timeScale = OBI_WAN_WALK_TIME_SCALE;
    actions.Walking.timeScale = OBI_WAN_WALKING_TIME_SCALE;
    actions.Running.timeScale = OBI_WAN_RUN_TIME_SCALE;
    actions.RunFast.timeScale = OBI_WAN_RUN_FAST_TIME_SCALE;
    actions.Power.setLoop(THREE.LoopOnce, 1);
    actions.Power.clampWhenFinished = true;
    actions.Dead.setLoop(THREE.LoopOnce, 1);
    actions.Dead.clampWhenFinished = true;
    actions[OBI_WAN_LEG_KICK_CLIP].setLoop(THREE.LoopOnce, 1);
    actions[OBI_WAN_LEG_KICK_CLIP].clampWhenFinished = true;
    actions[OBI_WAN_DOUBLE_SWING_CLIP].setLoop(THREE.LoopOnce, 1);
    actions[OBI_WAN_DOUBLE_SWING_CLIP].clampWhenFinished = true;
    actions[OBI_WAN_CUT_THEM_LEGS_CLIP].setLoop(THREE.LoopOnce, 1);
    actions[OBI_WAN_CUT_THEM_LEGS_CLIP].clampWhenFinished = true;
    actions[OBI_WAN_DANCE_THROUGH_CLIP].setLoop(THREE.LoopRepeat, Infinity);
    actions[OBI_WAN_DANCE_THROUGH_CLIP].clampWhenFinished = false;
    actions[OBI_WAN_FLIP_CLIP].setLoop(THREE.LoopOnce, 1);
    actions[OBI_WAN_FLIP_CLIP].clampWhenFinished = true;
    actions.Idle.play();
    mixer.update(0);
    root.userData.obiWanAnimation = { mixer, actions, current: 'Idle' } satisfies ObiWanAnimationState;
    const pendingObiWanAttack = root.userData.pendingObiWanAttack as ObiWanAttackClip | undefined;
    if (pendingObiWanAttack) {
      delete root.userData.pendingObiWanAttack;
      startObiWanAttack(root.userData.obiWanAnimation as ObiWanAnimationState, pendingObiWanAttack);
    }
    root.userData.deathAnimationAvailable = true;
    const playerId = root.userData.playerId as PlayerId | undefined;
    if (playerId) updateSwiftformVisual(root, obiWanHologramActive(root, playerId));
    const pendingPowerIntents = root.userData.pendingObiWanPowerVisualIntents as ObiWanPowerVisualIntent[] | undefined;
    if (pendingPowerIntents) {
      delete root.userData.pendingObiWanPowerVisualIntents;
      pendingPowerIntents.forEach(applyObiWanPowerVisualIntent);
    }
  } catch (error) {
    root.userData.deathAnimationAvailable = false;
    reportDiagnosticError('Failed to load Obi-Wan model; keeping procedural fallback.', error);
  } finally {
    root.userData.characterModelLoadSettled = true;
  }
}

function finishObiWanPowerAnimation(state: ObiWanAnimationState) {
  state.actions.Power.paused = false;
  state.actions.Power.fadeOut(0.12);
  state.actions.Idle.reset().fadeIn(0.12).play();
  state.current = 'Idle';
  state.power = undefined;
}

const OBI_WAN_DANCE_THROUGH_MODEL_Y_OFFSET = -0.08;

function setObiWanDanceThroughGroundOffset(group: THREE.Group, active: boolean) {
  const model = group.getObjectByName('ObiWanImportedModel');
  if (model) model.position.y = active ? OBI_WAN_DANCE_THROUGH_MODEL_Y_OFFSET : 0;
}

function poseObiWanForDanceThrough(group: THREE.Group, state: ObiWanAnimationState) {
  if (state.danceThrough && state.current === OBI_WAN_DANCE_THROUGH_CLIP) return;
  if (state.power) finishObiWanPowerAnimation(state);
  state.attack = undefined;
  // Reclaim the pose after an interruption and discard any older cross-fades.
  state.mixer.stopAllAction();
  state.danceThrough ??= {
    holding: true,
    stepStartFrame: OBI_WAN_DANCE_THROUGH_ENTRY_FRAME,
    stepEndFrame: OBI_WAN_DANCE_THROUGH_STEP_FRAMES,
  };
  sampleObiWanDanceThroughPose(state.actions[OBI_WAN_DANCE_THROUGH_CLIP], state.danceThrough.stepStartFrame);
  state.current = OBI_WAN_DANCE_THROUGH_CLIP;
  setObiWanDanceThroughGroundOffset(group, true);
  group.userData.obiWanLightsaberVisible = true;
  group.userData.obiWanLightsaberTarget = 1;
  group.userData.obiWanLightsaberProgress = 1;
}

function finishObiWanDanceThrough(group: THREE.Group, playerId: PlayerId, state: ObiWanAnimationState) {
  const action = state.actions[OBI_WAN_DANCE_THROUGH_CLIP];
  if (state.current === OBI_WAN_DANCE_THROUGH_CLIP) {
    action.fadeOut(0.12);
    state.actions.Idle.reset().fadeIn(0.12).play();
    state.current = 'Idle';
  } else {
    action.stop();
  }
  state.danceThrough = undefined;
  setObiWanDanceThroughGroundOffset(group, false);
  const lightsaberVisible = Boolean(gameState.players[playerId]?.lightsaberBuff);
  group.userData.obiWanLightsaberVisible = lightsaberVisible;
  group.userData.obiWanLightsaberTarget = lightsaberVisible ? 1 : 0;
}

function startObiWanAttack(state: ObiWanAnimationState, clip: ObiWanAttackClip) {
  if (state.deathEndsAt !== undefined) return;
  if (state.power) finishObiWanPowerAnimation(state);
  state.actions[state.current].fadeOut(0.08);
  const action = state.actions[clip];
  action.paused = false;
  action.reset().setEffectiveTimeScale(1).fadeIn(0.08).play();
  state.current = clip;
  state.attack = { clip, impactReached: false };
}

function playObiWanDeathAnimation(playerId: PlayerId, startedAt: number): number | null {
  const group = dummyGroups.get(playerId);
  const state = group?.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  if (!group || !state || !group.userData.deathAnimationAvailable) return null;
  if (state.deathEndsAt !== undefined) return state.deathEndsAt;
  if (state.power) finishObiWanPowerAnimation(state);
  state.attack = undefined;
  state.actions[state.current].fadeOut(0.12);
  state.actions.Dead.reset().fadeIn(0.12).play();
  state.current = 'Dead';
  const duration = state.actions.Dead.getClip().duration * 1000;
  state.deathEndsAt = startedAt + duration;
  return state.deathEndsAt;
}

function startObiWanPowerAnimation(state: ObiWanAnimationState) {
  if (state.power) finishObiWanPowerAnimation(state);
  state.attack = undefined;
  state.actions[state.current].fadeOut(0.12);
  state.actions.Power.paused = false;
  state.actions.Power.reset().fadeIn(0.12).play();
  state.current = 'Power';
  state.power = { phase: 'playing' };
}

function obiWanPowerEffectFinished(power: ObiWanPowerRuntime) {
  if (!power.resolvedAt || performance.now() - power.resolvedAt < 120) return false;
  if (power.targetKind === 'object' && power.targetId && objectMovementAnimations.has(power.targetId)) return false;
  if (power.targetKind === 'player' && power.targetId && movementAnimations.has(power.targetId as PlayerId)) return false;
  return true;
}

function applyObiWanPowerVisualIntent(intent: ObiWanPowerVisualIntent) {
  debugRecorder.event('animation.visual-intent', { playerId: intent.playerId, character: 'shinobi', kind: intent.kind, targetId: 'targetId' in intent ? intent.targetId : undefined });
  const group = dummyGroups.get(intent.playerId);
  if (!group) return;
  const state = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  if (!state) {
    const pending = group.userData.pendingObiWanPowerVisualIntents as ObiWanPowerVisualIntent[] | undefined;
    group.userData.pendingObiWanPowerVisualIntents = [...(pending ?? []), intent];
    return;
  }
  if (intent.kind === 'cancel') {
    if (state.power) finishObiWanPowerAnimation(state);
    return;
  }
  if (intent.kind === 'start') {
    startObiWanPowerAnimation(state);
    return;
  }
  if (intent.kind === 'resolve') {
    if (state.power) {
      state.power.phase = 'resolving';
      state.power.resolvedAt = performance.now();
    }
    return;
  }
  const dx = intent.target.x - group.position.x;
  const dz = intent.target.z - group.position.z;
  if (Math.abs(dx) + Math.abs(dz) > 0.0001) group.rotation.y = characterFacingRotation(group, dx, dz);
  if (!state.power) startObiWanPowerAnimation(state);
  state.power!.targetKind = intent.targetKind;
  state.power!.targetId = intent.targetId;
  if (intent.resolves) {
    state.power!.phase = 'resolving';
    state.power!.resolvedAt = performance.now();
  }
}

function updateObiWanAnimation(group: THREE.Group, playerId: PlayerId, moving: boolean, deltaSeconds: number, time: number) {
  const state = group.userData.obiWanAnimation as ObiWanAnimationState | undefined;
  if (!state) return;
  const combat = gameState.pendingAttack;
  const busy = Boolean(group.userData.holdIdle) || moving || movementAnimations.has(playerId) || state.deathEndsAt !== undefined
    || Boolean(state.attack && !state.attack.finished) || Boolean(state.power || state.danceThrough || state.flip)
    || gameState.players[playerId]?.hp <= 0
    || Boolean(combat && (combat.attackerId === playerId || combat.defenderId === playerId))
    || (gameState.phase === 'dance-through' && (gameState.danceThrough?.playerId ?? gameState.activePlayerId) === playerId);
  updateObiWanMeditation(group, deltaSeconds, busy);
  if (state.deathEndsAt !== undefined) {
    state.mixer.update(deltaSeconds);
    return;
  }
  const movement = movementAnimations.get(playerId);
  const danceThroughPlayerId = gameState.danceThrough?.playerId ?? gameState.activePlayerId;
  const ownsDanceThrough = danceThroughPlayerId === playerId;
  if (state.attack) {
    if (state.attack.finished) {
      state.attack = undefined;
    } else {
      const action = state.actions[state.attack.clip];
      state.mixer.update(deltaSeconds);
      state.attack.impactReached ||= action.time >= OBI_WAN_ATTACK_HIT_SECONDS[state.attack.clip];
      if (!action.isRunning()) {
        action.fadeOut(0.1);
        state.actions.Idle.reset().fadeIn(0.1).play();
        state.current = 'Idle';
        state.attack.finished = true;
      }
      return;
    }
  }
  if (movement?.flip && !isCharacterSliding(movement)) {
    if (obiWanDanceThroughPresentationBlocked(playerId, group) || performance.now() < movement.startedAt) {
      state.mixer.update(deltaSeconds);
      return;
    }
    const action = state.actions[OBI_WAN_FLIP_CLIP];
    if (state.flip !== movement) {
      if (state.power) finishObiWanPowerAnimation(state);
      state.actions[state.current].stop();
      action.reset().setEffectiveWeight(1).play();
      action.paused = true;
      state.current = OBI_WAN_FLIP_CLIP;
      state.flip = movement;
    }
    // Clamp to the exact segment boundary using the tile movement's clock.
    action.time = obiWanFlipFrame((performance.now() - movement.startedAt) / movement.flip.durationMs, movement.flip) / OBI_WAN_FLIP_FPS;
    state.mixer.update(deltaSeconds);
    if (!movement.completed) return;
    movementAnimations.delete(playerId);
  }
  if (state.flip) {
    const waitingForSecondStep = state.flip.flip?.holdAfter && gameState.phase === 'double-jump'
      && gameState.doubleJump?.playerId === playerId && (!movement || movement.completed);
    if (waitingForSecondStep) {
      state.actions[OBI_WAN_FLIP_CLIP].paused = true;
      state.mixer.update(0);
      return;
    }
    // Keep frame 65 frozen during the fade; never advance into the cut tail.
    state.actions[OBI_WAN_FLIP_CLIP].paused = true;
    state.actions[OBI_WAN_FLIP_CLIP].fadeOut(0.12);
    state.actions.Idle.reset().fadeIn(0.12).play();
    state.current = 'Idle';
    state.flip = undefined;
    state.mixer.update(deltaSeconds);
    return;
  }
  const danceThroughBlocked = obiWanDanceThroughPresentationBlocked(playerId, group);
  if (ownsDanceThrough && gameState.phase === 'dance-through' && !state.danceThrough && !danceThroughBlocked) poseObiWanForDanceThrough(group, state);
  if (movement?.danceThrough && danceThroughBlocked) {
    state.mixer.update(deltaSeconds);
    return;
  }
  if (movement?.danceThrough) {
    poseObiWanForDanceThrough(group, state);
    const dance = state.danceThrough!;
    if (time < movement.startedAt) return;
    dance.holding = false;
    const action = state.actions[OBI_WAN_DANCE_THROUGH_CLIP];
    const progress = movement.completed ? 1 : (time - movement.startedAt) / movement.duration;
    sampleObiWanDanceThroughPose(action, obiWanDanceThroughFrame(progress, dance.stepStartFrame, dance.stepEndFrame));
    if (movement.completed) {
      const stepEndFrame = dance.stepEndFrame;
      const endsLoop = stepEndFrame >= OBI_WAN_DANCE_THROUGH_STEP_FRAMES * 2;
      state.danceThrough = {
        holding: true,
        stepStartFrame: endsLoop ? 0 : stepEndFrame,
        stepEndFrame: endsLoop ? OBI_WAN_DANCE_THROUGH_STEP_FRAMES : OBI_WAN_DANCE_THROUGH_STEP_FRAMES * 2,
      };
      movementAnimations.delete(playerId);
      renderUI();
    }
    return;
  }
  if (state.danceThrough) {
    if (state.current === OBI_WAN_DANCE_THROUGH_CLIP && ownsDanceThrough && shouldHoldObiWanDanceThrough(gameState.phase, false)) {
      const action = state.actions[OBI_WAN_DANCE_THROUGH_CLIP];
      action.paused = true;
      state.danceThrough.holding = true;
      state.mixer.update(0);
    } else {
      finishObiWanDanceThrough(group, playerId, state);
      state.mixer.update(deltaSeconds);
    }
    return;
  }
  if (state.power) {
    if (state.power.targetKind && state.power.targetId) {
      const target = wizardTargetGroup(state.power.targetKind, state.power.targetId);
      if (target) {
        const dx = target.position.x - group.position.x;
        const dz = target.position.z - group.position.z;
        if (Math.abs(dx) + Math.abs(dz) > 0.0001) group.rotation.y = characterFacingRotation(group, dx, dz);
      }
    }
    state.mixer.update(deltaSeconds);
    const reachedFinalFrame = state.actions.Power.time >= state.actions.Power.getClip().duration - 1 / 60;
    if (reachedFinalFrame) {
      if (state.power.phase === 'playing') state.power.phase = 'holding';
      else if (state.power.phase === 'resolving' && obiWanPowerEffectFinished(state.power)) finishObiWanPowerAnimation(state);
    }
    return;
  }
  const travelSquares = movement?.travelSquares ?? movement?.path?.length ?? 1;
  const locomoting = moving && movement && !movement.verticalOnly && !movement.forced;
  const next: ObiWanAnimationState['current'] = !locomoting
    ? 'Idle'
      : movement.fastRun ? 'RunFast'
      : movement.obiWanReturn ? 'Running'
      : travelSquares <= 1 ? 'CasualWalkOneCell'
      : travelSquares === 2 ? 'Walking'
        : travelSquares >= 5 ? 'RunFast'
          : 'Running';
  if (state.current !== next) {
    state.actions[state.current].fadeOut(0.12);
    state.actions[next].reset().fadeIn(0.12).play();
    state.current = next;
  }
  state.mixer.update(deltaSeconds);
}

function createObiWanShinobi(playerColor = 0x169bd3, previewLightsaber = false) {
  const root = new THREE.Group();
  root.userData.obiWanLightsaberVisible = previewLightsaber;
  root.userData.deathAnimationAvailable = false;
  root.userData.characterModelLoadSettled = false;
  const body = new THREE.Group();
  body.name = 'ObiWanBody';
  root.add(body);
  root.userData.facingSide = 'positive-z';
  const robe = new THREE.MeshStandardMaterial({ color: 0xb8aa8c, roughness: 0.82 });
  const underRobe = new THREE.MeshStandardMaterial({ color: 0x514a40, roughness: 0.88 });
  const cloak = new THREE.MeshStandardMaterial({ color: 0x292d2d, roughness: 0.92, side: THREE.DoubleSide });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc69b7d, roughness: 0.72 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x9da4a3, roughness: 0.95 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x343c42, roughness: 0.28, metalness: 0.82 });
  const saberMaterial = new THREE.MeshStandardMaterial({ color: playerColor, emissive: playerColor, emissiveIntensity: 4.5, roughness: 0.08 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], parent = body) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Layered robe and cloak silhouette.
  add(new THREE.ConeGeometry(0.43, 0.92, 20), robe, [0, 0.62, 0]);
  add(new THREE.CapsuleGeometry(0.27, 0.46, 7, 16), underRobe, [0, 1.12, 0]);
  const sash = add(new THREE.TorusGeometry(0.3, 0.055, 8, 24), robe, [0, 0.91, 0]);
  sash.rotation.x = Math.PI / 2;
  const cape = add(new THREE.ConeGeometry(0.48, 1.18, 20, 1, true, 0, Math.PI * 1.25), cloak, [0, 0.84, 0.18]);
  cape.rotation.y = Math.PI * 0.38;

  // Face, grey hair, beard, and a deep hood surrounding the head.
  add(new THREE.SphereGeometry(0.255, 24, 18), skin, [0, 1.68, 0]);
  const hairCap = add(new THREE.SphereGeometry(0.265, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), hair, [0, 1.73, 0]);
  hairCap.rotation.x = -0.06;
  const beard = add(new THREE.ConeGeometry(0.2, 0.28, 18), hair, [0, 1.53, -0.035]);
  beard.rotation.x = Math.PI;
  const hood = add(new THREE.TorusGeometry(0.34, 0.105, 12, 30, Math.PI * 1.5), cloak, [0, 1.7, 0.02]);
  hood.rotation.z = Math.PI * 0.75;

  // Robed arms; the right hand carries an angled lightsaber.
  const leftArm = add(new THREE.CapsuleGeometry(0.095, 0.57, 6, 12), robe, [-0.4, 1.12, 0]);
  leftArm.rotation.z = -0.28;
  const saberArm = add(new THREE.CapsuleGeometry(0.095, 0.55, 6, 12), robe, [0.38, 1.18, -0.01]);
  saberArm.rotation.z = 0.58;
  add(new THREE.SphereGeometry(0.11, 14, 10), skin, [0.55, 0.96, -0.01]);
  const fallbackLightsaber = new THREE.Group();
  fallbackLightsaber.name = 'ObiWanFallbackLightsaber';
  body.add(fallbackLightsaber);
  const hilt = add(new THREE.CylinderGeometry(0.055, 0.065, 0.38, 16), metal, [0.64, 1.15, -0.01], fallbackLightsaber);
  hilt.name = 'ObiWanFallbackLightsaberHilt';
  hilt.rotation.z = -0.52;
  const blade = add(new THREE.CylinderGeometry(0.035, 0.047, 1.38, 18), saberMaterial, [0.99, 1.85, -0.01], fallbackLightsaber);
  blade.name = 'ObiWanFallbackLightsaberBlade';
  blade.rotation.z = -0.52;
  const fallbackBladeBase = -0.69;
  blade.geometry.translate(0, -fallbackBladeBase, 0);
  blade.position.add(new THREE.Vector3(0, fallbackBladeBase, 0).applyQuaternion(blade.quaternion));
  blade.material = makeObiWanBladeMaterial(saberMaterial, 1.38);
  const bladeGlow = new THREE.PointLight(playerColor, 2.8, 3.2);
  bladeGlow.name = 'ObiWanFallbackLightsaberLight';
  bladeGlow.userData.activeIntensity = 2.8;
  bladeGlow.intensity = 0;
  bladeGlow.position.set(0.9, 1.65, 0);
  fallbackLightsaber.add(bladeGlow);
  root.userData.obiWanLightsaberTarget = previewLightsaber ? 1 : 0;
  root.userData.obiWanLightsaberProgress = previewLightsaber ? 1 : 0;
  updateObiWanLightsaberAnimation(root, 0);

  for (const side of [-1, 1]) {
    const leg = add(new THREE.CapsuleGeometry(0.11, 0.52, 5, 10), underRobe, [side * 0.15, 0.32, 0]);
    leg.rotation.z = side * 0.05;
  }
  const targetRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 48), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  targetRing.name = 'TargetRing';
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.035;
  targetRing.visible = false;
  root.add(targetRing);
  root.userData.player = true;
  attachObiWanModel(root, body, playerColor);
  return root;
}

function createAxisLabels() {
  const top = worldPosition({ x: 1, y: 0 }).z - 1.2;
  const left = worldPosition({ x: 1, y: 0 }).x - 1.2;
  for (let x = 1; x <= visualBoardWidth(); x++) addLabel(String.fromCharCode(64 + x), worldPosition({ x, y: 0 }).x, top);
  for (let y = 0; y < visualBoardHeight(); y++) addLabel(String(y + 1), left, worldPosition({ x: 1, y }).z);
}

function addLabel(text: string, x: number, z: number) {
  const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 128;
  const context = canvas.getContext('2d')!; context.font = '700 68px Arial'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = '#79ffe1'; context.fillText(text, 64, 68);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.8 }));
  sprite.position.set(x, 0.12, z); sprite.scale.set(0.7, 0.7, 0.7); scene.add(sprite); axisLabels.push(sprite);
}

function rebuildBoardGeometry(width: number, height: number) {
  nagrandTextureButton.classList.toggle('hidden', visualArena().id !== 'nagrand');
  nagrandTextureButton.textContent = polishedNagrandTiles(visualArena().id) ? 'Textures: polished · Shift+V' : `Textures: ${nagrandNewTextures ? 'new' : 'original'} · Ctrl+L`;
  nagrandTextureButton.setAttribute('aria-pressed', String(polishedNagrandTiles(visualArena().id) || nagrandNewTextures));
  const mistCenter = boardCenterWorld(width, height);
  arenaMist.position.set(mistCenter.x, -1.4, mistCenter.z);
  desertAtmosphere.dust.position.x = mistCenter.x;
  desertAtmosphere.dust.position.z = mistCenter.z;
  stormAtmosphere.rain.position.set(mistCenter.x, 0, mistCenter.z);
  stormAtmosphere.wind.position.x = mistCenter.x;
  stormAtmosphere.wind.position.z = mistCenter.z;
  cellMeshes.splice(0).forEach((mesh) => {
    scene.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
    const highlight = mesh.userData.tombHighlight as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
    if (highlight) { highlight.geometry.dispose(); highlight.material.dispose(); }
  });
  axisLabels.splice(0).forEach((label) => { scene.remove(label); label.material.map?.dispose(); label.material.dispose(); });
  boardVisualKey = boardGeometryKey();
  for (let y = 0; y < height; y++) for (let x = 1; x <= width; x++) createCell({ x, y });
  createAxisLabels();
  syncNagrandOuterRing(width, height);
  syncLordaeronPerimeter(width, height);
  syncTrenchPerimeter(width, height);
  syncLordaeronTomb();
  fitCameraToArena(width, height);
  // Arena dimensions can change while the preview remains enabled.
  if (visualPolish.enabled) applyArenaLightLevel();
}

function loadNagrandOuterRingAsset() {
  if (nagrandOuterRingAssetPromise) return nagrandOuterRingAssetPromise;
  return nagrandOuterRingAssetPromise = loadGameModel(`${import.meta.env.BASE_URL}models/nagrand-outer-ring.glb?v=20260830-1`).catch((error) => {
    nagrandOuterRingAssetPromise = null;
    throw error;
  });
}

function nagrandOuterRingSpan(width: number, height: number) {
  return Math.max(width, height) * 1.92 + 9.6;
}

function sizeNagrandOuterRing(model: THREE.Group, width: number, height: number) {
  const sourceSize = model.userData.sourceSize as THREE.Vector3;
  const targetOuterSpan = nagrandOuterRingSpan(width, height);
  model.scale.set(targetOuterSpan / sourceSize.x, 3.2 / sourceSize.y, targetOuterSpan / sourceSize.z);
}

function syncNagrandOuterRing(width: number, height: number) {
  const visible = visualArena().id === 'nagrand';
  if (visible) {
    const mountains = ensureNagrandMountains();
    mountains.setDaylight(dawnArenaMode);
    mountains.sync(nagrandLandEnabled, boardCenterWorld(width, height), nagrandOuterRingSpan(width, height));
  } else if (nagrandMountains) nagrandMountains.group.visible = false;
  nagrandOuterRingGroup.visible = visible;
  if (!visible) return;
  const center = boardCenterWorld(width, height);
  nagrandOuterRingGroup.position.set(center.x, -0.12, center.z);
  if (nagrandOuterRingModel) {
    sizeNagrandOuterRing(nagrandOuterRingModel, width, height);
    return;
  }
  void loadNagrandOuterRingAsset().then((asset) => {
    if (nagrandOuterRingModel) return;
    const model = asset.scene.clone(true) as THREE.Group;
    model.name = 'NagrandOuterRingImportedModel';
    model.userData.sourceSize = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    sizeNagrandOuterRing(model, width, height);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    nagrandOuterRingModel = model;
    addNagrandBrazierFire(model);
    nagrandOuterRingGroup.add(model);
  }).catch((error) => {
    reportDiagnosticError('Failed to load the Nagrand outer ring.', error);
  });
}

function loadLordaeronPerimeterAsset() {
  if (lordaeronPerimeterAssetPromise) return lordaeronPerimeterAssetPromise;
  return lordaeronPerimeterAssetPromise = loadGameModel(`${import.meta.env.BASE_URL}models/lordaeron-cemetery-perimeter.glb?v=20260910-1`);
}

function lordaeronPerimeterSpan(width: number, height: number) {
  // The source perimeter is square. Uniform scaling preserves its proportions while
  // leaving decorative/non-walkable space beside a rectangular 8x11 board.
  return Math.max(width, height) * 1.92 + 11.3;
}

function sizeLordaeronPerimeter(model: THREE.Group, width: number, height: number) {
  const sourceSize = model.userData.sourceSize as THREE.Vector3;
  const sourceCenter = model.userData.sourceCenter as THREE.Vector3;
  const sourceMinY = model.userData.sourceMinY as number;
  const scale = lordaeronPerimeterSpan(width, height) / Math.max(sourceSize.x, sourceSize.z);
  model.scale.setScalar(scale);
  model.position.set(-sourceCenter.x * scale, 0.02 - sourceMinY * scale, -sourceCenter.z * scale);
}

function syncLordaeronPerimeter(width: number, height: number) {
  const visible = visualArena().id === 'lordaeron';
  lordaeronPerimeterGroup.visible = visible;
  if (!visible) return;
  const center = boardCenterWorld(width, height);
  lordaeronPerimeterGroup.position.set(center.x, 0, center.z);
  if (lordaeronPerimeterModel) {
    sizeLordaeronPerimeter(lordaeronPerimeterModel, width, height);
    return;
  }
  void loadLordaeronPerimeterAsset().then((asset) => {
    if (lordaeronPerimeterModel) return;
    const model = asset.scene.clone(true) as THREE.Group;
    model.name = 'LordaeronPerimeterImportedModel';
    improveImportedTextureQuality(model);
    const sourceBounds = new THREE.Box3().setFromObject(model);
    model.userData.sourceSize = sourceBounds.getSize(new THREE.Vector3());
    model.userData.sourceCenter = sourceBounds.getCenter(new THREE.Vector3());
    model.userData.sourceMinY = sourceBounds.min.y;
    sizeLordaeronPerimeter(model, width, height);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    lordaeronPerimeterModel = model;
    lordaeronPerimeterGroup.add(model);
  }).catch((error) => {
    reportDiagnosticError('Failed to load the Lordaeron cemetery perimeter.', error);
  });
}

// The exported perimeter has a centered 1.47 x 1.46 opening, with its original
// floor level at y=0. Leave one world unit between the board and each inner wall.
function trenchPerimeterScale(width: number, height: number) {
  return (Math.max(width, height) * 1.92 + 2) / 1.46;
}

function loadTrenchPillarAsset(model: number) {
  let promise = trenchPillarAssetPromises.get(model);
  if (!promise) {
    promise = loadGameModel(`${import.meta.env.BASE_URL}models/trench-column-${model}.glb?v=20260909-2`);
    trenchPillarAssetPromises.set(model, promise);
    void promise.catch(() => trenchPillarAssetPromises.delete(model));
  }
  return promise;
}

function syncTrenchPerimeter(width: number, height: number) {
  const visible = visualArena().id === 'trench';
  trenchPerimeterGroup.visible = visible;
  if (!visible) return;
  const center = boardCenterWorld(width, height);
  trenchPerimeterGroup.position.set(center.x, 0, center.z);
  trenchPerimeterGroup.scale.setScalar(trenchPerimeterScale(width, height));
  if (trenchPerimeterModel) return;
  if (!trenchPerimeterAssetPromise) {
    trenchPerimeterAssetPromise = loadGameModel(`${import.meta.env.BASE_URL}models/trench-perimeter.glb?v=20260909-1`);
  }
  void trenchPerimeterAssetPromise.then((asset) => {
    if (trenchPerimeterModel) return;
    const model = asset.scene.clone(true) as THREE.Group;
    model.name = 'TrenchPerimeterImportedModel';
    improveImportedTextureQuality(model);
    model.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    trenchPerimeterModel = model;
    trenchPerimeterGroup.add(model);
  }).catch((error) => {
    trenchPerimeterAssetPromise = null;
    reportDiagnosticError('Failed to load The Trench perimeter.', error);
  });
}

function loadLordaeronTombAsset() {
  if (lordaeronTombAssetPromise) return lordaeronTombAssetPromise;
  return lordaeronTombAssetPromise = loadGameModel(`${import.meta.env.BASE_URL}models/lordaeron-cemetery-tomb.glb?v=20260906-3`);
}

function lordaeronHighgroundFootprint() {
  const positions = LORDAERON_ARENA.highground.map((label) => worldPosition({
    x: label.charCodeAt(0) - 64,
    y: Number(label.slice(1)) - 1,
  }));
  const minX = Math.min(...positions.map((position) => position.x));
  const maxX = Math.max(...positions.map((position) => position.x));
  const minZ = Math.min(...positions.map((position) => position.z));
  const maxZ = Math.max(...positions.map((position) => position.z));
  return {
    centerX: (minX + maxX) * 0.5,
    centerZ: (minZ + maxZ) * 0.5,
    sizeX: maxX - minX + 1.72,
    sizeZ: maxZ - minZ + 1.72,
  };
}

function sizeLordaeronTomb(model: THREE.Group) {
  const content = model.children[0] as THREE.Group;
  const sourceSize = model.userData.sourceSize as THREE.Vector3;
  const sourceCenter = model.userData.sourceCenter as THREE.Vector3;
  const sourceMinY = model.userData.sourceMinY as number;
  const footprint = lordaeronHighgroundFootprint();
  const scaleX = footprint.sizeZ * LORDAERON_TOMB_OVERHANG_SCALE / sourceSize.x;
  const scaleY = (LORDAERON_HIGHGROUND_TOP_Y - LORDAERON_TOMB_BASE_Y) / sourceSize.y;
  const scaleZ = footprint.sizeX * LORDAERON_TOMB_OVERHANG_SCALE / sourceSize.z;
  content.scale.set(scaleX, scaleY, scaleZ);
  content.rotation.y = Math.PI * 0.5;
  const transformedCenter = new THREE.Vector3(sourceCenter.x * scaleX, 0, sourceCenter.z * scaleZ)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), content.rotation.y);
  content.position.set(-transformedCenter.x, -sourceMinY * scaleY, -transformedCenter.z);
  lordaeronTombGroup.position.set(footprint.centerX, LORDAERON_TOMB_BASE_Y, footprint.centerZ);
}

function syncLordaeronTomb() {
  const visible = visualArena().id === 'lordaeron';
  lordaeronTombGroup.visible = visible;
  if (!visible) return;
  if (lordaeronTombModel) {
    sizeLordaeronTomb(lordaeronTombModel);
    fitLordaeronTombHighlights();
    return;
  }
  void loadLordaeronTombAsset().then((asset) => {
    if (lordaeronTombModel) return;
    const content = asset.scene.clone(true) as THREE.Group;
    improveImportedTextureQuality(content);
    const sourceBounds = new THREE.Box3().setFromObject(content);
    const model = new THREE.Group();
    model.name = 'LordaeronHighgroundTombImportedModel';
    model.userData.sourceSize = sourceBounds.getSize(new THREE.Vector3());
    model.userData.sourceCenter = sourceBounds.getCenter(new THREE.Vector3());
    model.userData.sourceMinY = sourceBounds.min.y;
    content.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    model.add(content);
    sizeLordaeronTomb(model);
    lordaeronTombModel = model;
    lordaeronTombGroup.add(model);
    fitLordaeronTombHighlights();
  }).catch((error) => {
    reportDiagnosticError('Failed to load the Lordaeron high-ground tomb.', error);
  });
}

function fitLordaeronTombHighlights() {
  if (!lordaeronTombModel) return;
  for (const tile of cellMeshes) {
    const highlight = tile.userData.tombHighlight as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
    if (!highlight) continue;
    highlight.geometry.dispose();
    highlight.geometry = surfaceTileHighlight(lordaeronTombModel, tile, 0.86, LORDAERON_HIGHGROUND_TOP_Y - 0.3);
  }
}

type CameraViewportCenter = { x: number; y: number };

function configureCameraProjectionForLayout(): CameraViewportCenter {
  const width = renderer.domElement.clientWidth;
  const height = renderer.domElement.clientHeight;
  if (width < 1 || height < 1) return { x: 0, y: 0 };

  camera.aspect = width / height;
  const boardRect = boardEl.getBoundingClientRect();
  const hudRect = game.querySelector<HTMLElement>(':scope > .hud')?.getBoundingClientRect();
  const commandDeckRect = game.querySelector<HTMLElement>(':scope > .command-deck')?.getBoundingClientRect();
  const overlapsBoardWidth = (rect: DOMRect | undefined) => Boolean(rect && rect.right > boardRect.left && rect.left < boardRect.right);
  const topInset = overlapsBoardWidth(hudRect)
    ? THREE.MathUtils.clamp(hudRect!.bottom - boardRect.top, 0, height)
    : 0;
  const bottomInset = overlapsBoardWidth(commandDeckRect)
    ? THREE.MathUtils.clamp(boardRect.bottom - commandDeckRect!.top, 0, height)
    : 0;
  const hasUsableViewport = height - topInset - bottomInset >= 120;
  const visibleCenterY = hasUsableViewport
    ? (topInset + height - bottomInset) / 2
    : height / 2;
  const offsetY = height / 2 - visibleCenterY;

  // Render the same full-size canvas through an offset frustum. The arena's
  // optical center then lands in the space that is not covered by the HUD and
  // command deck, regardless of viewport height or Windows display scaling.
  camera.setViewOffset(width, height, 0, offsetY, width, height);
  return { x: 0, y: offsetY * 2 / height };
}

function sizeArenaFloor(width: number, height: number) {
  // Keep the support surface below the recessed Trench tiles instead of hiding them.
  floor.position.y = visualArena().id === 'trench' ? -0.33 - TRENCH_TILE_DEPTH : -0.33;
  if (visualArena().id === 'lordaeron' || visualArena().id === 'trench') {
    textureNagrandPlatform(floor, false, renderer.capabilities.getMaxAnisotropy());
    if (floor.userData.geometryKind !== 'rectangle') {
      floor.geometry.dispose();
      floor.geometry = new THREE.BoxGeometry(1, 0.42, 1);
      floor.userData.geometryKind = 'rectangle';
    }
    if (visualArena().id === 'trench') {
      // Support the cut perimeter at its wall bases, with the outer plants
      // extending beyond the platform. Keep the playable tiles unchanged.
      const span = trenchPerimeterScale(width, height) * 1.62;
      floor.scale.set(span, 1, span);
    } else {
      floor.scale.set(width * 1.92 + 11.3, 1, height * 1.92 + 11.3);
    }
    return;
  }
  if (floor.userData.geometryKind !== 'circle') {
    floor.geometry.dispose();
    floor.geometry = new THREE.CylinderGeometry(12.4, 12.65, 0.42, 64);
    floor.userData.geometryKind = 'circle';
  }
  const spanX = Math.max(1, width - 1) * 1.92;
  const spanZ = Math.max(1, height - 1) * 1.92;
  const arenaRadius = Math.hypot(spanX, spanZ) / 2 + 2;
  const floorRadius = visualArena().id === 'nagrand' ? nagrandOuterRingSpan(width, height) * 0.49 : arenaRadius;
  floor.scale.set(floorRadius / 12.4, 1, floorRadius / 12.4);
  textureNagrandPlatform(floor, visualArena().id === 'nagrand' && nagrandLandEnabled, renderer.capabilities.getMaxAnisotropy());
  if (visualArena().id !== 'nagrand' || !nagrandLandEnabled) floor.material.color.setHex(dawnArenaMode ? 0x21332f : 0x0d1b18);
}

function fitCameraToArena(width: number, height: number, force = false) {
  const arenaKey = `${visualArena().id}-${width}x${height}`;
  if (!force && fittedArenaKey === arenaKey) return;
  fittedArenaKey = arenaKey;

  const spanX = Math.max(1, width - 1) * 1.92;
  const spanZ = Math.max(1, height - 1) * 1.92;
  sizeArenaFloor(width, height);

  // Start every arena slightly off-axis and low for a three-quarter view.
  const viewingDirection = new THREE.Vector3(0.5, 1.05, 1).normalize();
  const center = boardCenterWorld(width, height);
  const viewportCenter = configureCameraProjectionForLayout();
  const landscapeFraming = visualArena().id === 'nagrand' ? NAGRAND_LANDSCAPE_SCALE : 1;
  const cameraDistance = fittedCameraDistance(center, viewingDirection, spanX, spanZ, viewportCenter) * 1.68 * landscapeFraming;
  controls.target.copy(center);
  camera.position.copy(center).add(viewingDirection.multiplyScalar(cameraDistance));
  controls.maxDistance = Math.max(42, cameraDistance * 2.1);
  controls.update();
  cameraMotion.reset();
}

function fittedCameraDistance(center: THREE.Vector3, viewingDirection: THREE.Vector3, spanX: number, spanZ: number, viewportCenter: CameraViewportCenter) {
  const margin = 1.25;
  const corners = [
    new THREE.Vector3(center.x - spanX / 2 - margin, 0, center.z - spanZ / 2 - margin),
    new THREE.Vector3(center.x + spanX / 2 + margin, 0, center.z - spanZ / 2 - margin),
    new THREE.Vector3(center.x - spanX / 2 - margin, 0, center.z + spanZ / 2 + margin),
    new THREE.Vector3(center.x + spanX / 2 + margin, 0, center.z + spanZ / 2 + margin),
  ];
  let near = 12;
  let far = 80;
  for (let iteration = 0; iteration < 24; iteration++) {
    const distance = (near + far) / 2;
    camera.position.copy(center).addScaledVector(viewingDirection, distance);
    camera.lookAt(center);
    camera.updateMatrixWorld(true);
    const fits = corners.every((corner) => {
      const projected = corner.clone().project(camera);
      return Math.abs(projected.x - viewportCenter.x) <= .9 && Math.abs(projected.y - viewportCenter.y) <= .86;
    });
    if (fits) far = distance;
    else near = distance;
  }
  return far;
}

function worldPosition(cell: Cell) {
  const highGround = (gameState.elevations[cellLabel(cell)] ?? 0) > 0;
  const arena = visualArena();
  const slide = arena.slideSquares?.includes(cellLabel(cell)) ?? false;
  const highGroundY = arena.id === 'lordaeron' ? LORDAERON_HIGHGROUND_ENTITY_Y : STANDARD_HIGHGROUND_TOP_Y;
  const trenchDepth = trenchTileDepth(cell);
  const rampCenterProgress = 0.86 / (0.86 + 0.96);
  const slideY = .085 - trenchDepth + slideRampRise(cell, rampCenterProgress) * (.375 + trenchDepth);
  return new THREE.Vector3((cell.x - (visualBoardWidth() + 1) / 2) * 1.92, highGround ? highGroundY : slide ? slideY : .08 - trenchDepth, (cell.y - (visualBoardHeight() - 1) / 2) * 1.92);
}

function automaticSlideSegmentIndex(movement: NonNullable<GameState['players'][PlayerId]['visualMovement']>) {
  if (movement.slideEffectsIgnored) return undefined;
  const route = [movement.from, ...movement.path];
  const arena = visualArena();
  for (let entryIndex = 1; entryIndex < route.length - 1; entryIndex++) {
    const enteredFrom = route[entryIndex - 1];
    const slideSquare = route[entryIndex];
    const forcedTo = route[entryIndex + 1];
    if (!arena.slideSquares?.includes(cellLabel(slideSquare)) || (gameState.elevations[cellLabel(enteredFrom)] ?? 0) <= 0) continue;
    const dx = slideSquare.x - enteredFrom.x;
    const dy = slideSquare.y - enteredFrom.y;
    if (forcedTo.x - slideSquare.x === dx && forcedTo.y - slideSquare.y === dy) return entryIndex;
  }
  return undefined;
}

function syncSpectreShadowTrail() {
  const shadow = (gameState as GameState & { spectreShadow?: { casterId: PlayerId; trail: Cell[] } | null }).spectreShadow;
  const nextKey = shadow?.trail.length
    ? `${shadow.casterId}:${shadow.trail.map(cellLabel).join('|')}`
    : '';
  if (nextKey === spectreShadowTrailKey) return;
  spectreShadowTrailKey = nextKey;
  for (const child of [...spectreShadowTrailGroup.children]) {
    spectreShadowTrailGroup.remove(child);
    child.traverse((descendant) => {
      if (!(descendant instanceof THREE.Mesh)) return;
      descendant.geometry.dispose();
      const materials = Array.isArray(descendant.material) ? descendant.material : [descendant.material];
      materials.forEach((material) => material.dispose());
    });
  }
  if (!shadow?.trail.length) return;
  spectreShadowTrailGroup.add(createShadowTrail(shadow.trail.map(worldPosition)));
}

function replicatePullChestPosition(sourceCell: Cell, sourceObjectId?: string) {
  const replicaGroup = sourceObjectId ? objectGroups.get(sourceObjectId) : undefined;
  const chestBone = replicaGroup?.getObjectByName('Spine');
  if (chestBone) return chestBone.getWorldPosition(new THREE.Vector3());
  if (replicaGroup) return replicaGroup.localToWorld(new THREE.Vector3(0, 1.35, 0));
  return worldPosition(sourceCell).add(new THREE.Vector3(0, 1.55, 0));
}

function createSpectreTetherLine() {
  const material = new THREE.LineBasicMaterial({ color: 0x9b6dff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
  const line = new THREE.Line(new THREE.BufferGeometry(), material);
  line.renderOrder = 92;
  line.visible = false;
  scene.add(line);
  return line;
}

function spectreChestPosition(group: THREE.Group) {
  const chestBone = group.getObjectByName('Spine');
  return chestBone
    ? chestBone.getWorldPosition(new THREE.Vector3())
    : group.localToWorld(new THREE.Vector3(0, 1.35, 0));
}

function updateTwitchingTether(line: THREE.Line, source: THREE.Vector3, destination: THREE.Vector3, time: number, seed: number, progress: number) {
  const direction = destination.clone().sub(source);
  const sideways = new THREE.Vector3(-direction.z, 0, direction.x);
  if (sideways.lengthSq() > 0.0001) sideways.normalize();
  const points = Array.from({ length: 15 }, (_, pointIndex) => {
    const t = pointIndex / 14;
    const envelope = Math.sin(Math.PI * t);
    const twitch = Math.sin(time * 0.031 + pointIndex * 2.31 + seed) * 0.105
      + Math.sin(time * 0.057 - pointIndex * 1.17) * 0.045;
    return source.clone().lerp(destination, t)
      .addScaledVector(sideways, twitch * envelope)
      .add(new THREE.Vector3(0, Math.sin(time * 0.044 + pointIndex * 1.83) * 0.075 * envelope, 0));
  });
  line.geometry.setFromPoints(points);
  (line.material as THREE.LineBasicMaterial).opacity = progress < 0.82 ? 0.95 : 0.95 * (1 - progress) / 0.18;
}

function spawnReplicatePullTether(targetId: PlayerId, source: Cell, sourceObjectId: string | undefined, startedAt: number, duration: number) {
  const line = createSpectreTetherLine();
  replicatePullAnimations.push({ line, targetId, sourceCell: { ...source }, sourceObjectId, startedAt, duration, seed: Math.random() * Math.PI * 2 });
}

function spawnSpectreRelocateTether(playerId: PlayerId, replicaId: string) {
  if (spectreRelocateTethers.some((tether) => tether.playerId === playerId && tether.replicaId === replicaId)) return;
  const line = createSpectreTetherLine();
  spectreRelocateTethers.push({ line, playerId, replicaId, seed: Math.random() * Math.PI * 2 });
}

function updateReplicatePullTethers(time: number) {
  for (let index = replicatePullAnimations.length - 1; index >= 0; index--) {
    const animation = replicatePullAnimations[index];
    const target = dummyGroups.get(animation.targetId);
    if (time < animation.startedAt) {
      animation.line.visible = false;
      continue;
    }
    animation.line.visible = true;
    const progress = Math.min(1, (time - animation.startedAt) / animation.duration);
    if (!target || progress >= 1) {
      scene.remove(animation.line);
      animation.line.geometry.dispose();
      (animation.line.material as THREE.Material).dispose();
      replicatePullAnimations.splice(index, 1);
      continue;
    }
    const source = replicatePullChestPosition(animation.sourceCell, animation.sourceObjectId);
    const destination = target.position.clone().add(new THREE.Vector3(0, 1.15, 0));
    updateTwitchingTether(animation.line, source, destination, time, animation.seed, progress);
  }
  for (const player of Object.values(gameState.players)) {
    if (player.id === gameState.activePlayerId && player.spectreRelocateTetherReplicaId) {
      spawnSpectreRelocateTether(player.id, player.spectreRelocateTetherReplicaId);
    }
  }
  for (let index = spectreRelocateTethers.length - 1; index >= 0; index--) {
    const animation = spectreRelocateTethers[index];
    const spectre = dummyGroups.get(animation.playerId);
    const replica = objectGroups.get(animation.replicaId);
    const tetherIsActive = gameState.activePlayerId === animation.playerId
      && gameState.players[animation.playerId]?.spectreRelocateTetherReplicaId === animation.replicaId;
    if (!spectre || !replica || !tetherIsActive) {
      scene.remove(animation.line);
      animation.line.geometry.dispose();
      (animation.line.material as THREE.Material).dispose();
      spectreRelocateTethers.splice(index, 1);
      continue;
    }
    animation.line.visible = true;
    updateTwitchingTether(animation.line, spectreChestPosition(spectre), spectreChestPosition(replica), time, animation.seed, 0);
  }
}

function faceCharacterTowardNearestOpponent(group: THREE.Group, playerId: PlayerId) {
  if (gameState.players[playerId]?.hp <= 0) return;
  let nearestPosition: THREE.Vector3 | undefined;
  let nearestDistance = Number.POSITIVE_INFINITY;
  (Object.keys(gameState.players) as PlayerId[]).forEach((candidateId) => {
    if (candidateId === playerId || gameState.players[candidateId].hp <= 0) return;
    const candidatePosition = worldPosition(gameState.players[candidateId].position);
    const distance = group.position.distanceToSquared(candidatePosition);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestPosition = candidatePosition;
    }
  });
  if (!nearestPosition) return;
  const dx = nearestPosition.x - group.position.x;
  const dz = nearestPosition.z - group.position.z;
  if (Math.abs(dx) + Math.abs(dz) > 0.0001) group.rotation.y = characterFacingRotation(group, dx, dz);
}

function fadingDestructionMaterial(color: number, roughness: number, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, transparent: true });
}

function showHandCardPreview(source: HTMLElement, pointer: PointerEvent) {
  clearTimeout(cardPreviewCloseTimer);
  const preview = byId('cardHoverPreview');
  preview.innerHTML = `<article class="${source.className}">${source.innerHTML}</article>`;
  preview.classList.remove('hidden');
  preview.classList.add('cursor-preview');
  positionCardPreview(pointer);
}

function prepareObjectDestructionPieces(group: THREE.Group): ObjectDestructionPiece[] | undefined {
  const kind = group.userData.objectKind as string | undefined;
  if (kind !== 'wooden-box' && kind !== 'orkk-shield' && kind !== 'lens') return undefined;
  group.userData.destroying = true;
  group.children.forEach((child) => { child.visible = false; });
  const pieces: ObjectDestructionPiece[] = [];
  const addPiece = (mesh: THREE.Mesh, position: THREE.Vector3, velocity: THREE.Vector3, angularVelocity: THREE.Vector3) => {
    mesh.name = 'ObjectDestructionPiece';
    mesh.position.copy(position);
    mesh.castShadow = true;
    group.add(mesh);
    const material = mesh.material as THREE.MeshStandardMaterial;
    pieces.push({ mesh, origin: position.clone(), rotation: mesh.rotation.clone(), velocity, angularVelocity, baseOpacity: material.opacity });
  };
  if (kind === 'wooden-box') {
    const woodColors = [0x9a6034, 0x75411f, 0x4d2b18];
    for (let index = 0; index < 7; index++) {
      const side = index % 2 === 0 ? -1 : 1;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(index < 2 ? 1.02 : 0.64, 0.13, index < 2 ? 0.3 : 0.22),
        fadingDestructionMaterial(woodColors[index % woodColors.length], 0.9),
      );
      mesh.rotation.set((index % 3 - 1) * 0.18, index * 0.74, index % 2 ? 0.45 : -0.38);
      addPiece(
        mesh,
        new THREE.Vector3((index % 3 - 1) * 0.28, 0.3 + (index % 4) * 0.22, side * (0.12 + (index % 3) * 0.12)),
        new THREE.Vector3(side * (0.45 + index * 0.06), 0.35 + (index % 3) * 0.18, (index % 3 - 1) * 0.55),
        new THREE.Vector3(2.1 + index * 0.22, side * (1.5 + index * 0.17), side * 2.4),
      );
    }
  } else if (kind === 'lens') {
    for (let index = 0; index < 8; index++) {
      const angle = index * Math.PI / 4;
      const golden = index % 2 === 0;
      const geometry = golden ? new THREE.TorusGeometry(.48, .055, 6, 9, Math.PI / 3) : new THREE.ConeGeometry(.2, .45, 3);
      const material = fadingDestructionMaterial(golden ? 0xe2b549 : 0x9be6ff, golden ? .32 : .08, golden ? .8 : .1);
      material.transparent = true; material.opacity = golden ? 1 : .6;
      const mesh = new THREE.Mesh(geometry, material);
      addPiece(mesh, new THREE.Vector3(Math.cos(angle) * .18, .7, Math.sin(angle) * .12), new THREE.Vector3(Math.cos(angle) * .8, .4 + index * .03, Math.sin(angle) * .7), new THREE.Vector3(index * .4, 2.1, -index * .3));
    }
  } else {
    const pieceCount = 6;
    for (let index = 0; index < pieceCount; index++) {
      const angle = index / pieceCount * Math.PI * 2;
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.58, 0.12, 5, 1, false, angle - 0.34, 0.68),
        fadingDestructionMaterial(index % 2 ? 0x545c60 : 0x737d80, 0.48, 0.72),
      );
      mesh.rotation.x = Math.PI / 2;
      addPiece(
        mesh,
        new THREE.Vector3(0, 0.58, 0),
        new THREE.Vector3(Math.cos(angle) * 0.82, 0.28 + (index % 2) * 0.18, Math.sin(angle) * 0.82),
        new THREE.Vector3(Math.sin(angle) * 2.8, 1.4 + index * 0.18, Math.cos(angle) * 2.8),
      );
    }
  }
  return pieces;
}

// Consume authoritative events once, including lethal/fully absorbed retaliation.
function playPendingSwiftness() {
  for (const event of gameState.objectPushAnimations) {
    if (!event.swiftness || processedObjectPushAnimations.has(event.id)) continue;
    processedObjectPushAnimations.add(event.id);
    const targetId = event.swiftness.targetId;
    spawnSwiftness(scene, worldPosition(event.from), false, false, dummyGroups.get(targetId), () => {
      const player = gameState.players[targetId];
      return gameState.phase !== 'finished' && player.hp > 0
        && player.movementAnnulledByBlessedSwiftness && player.movementRemaining <= 0
        && !player.windwalkerUnrestrictedMovement;
    });
    if (event.swiftness.annulledMovement > 0) spawnStatEffectVisual(event.swiftness.targetId, -event.swiftness.annulledMovement, 'MOV');
  }
}

function playPendingThorns(): boolean {
  let played = false;
  for (const event of gameState.objectPushAnimations) {
    if (!event.thorns || processedObjectPushAnimations.has(event.id)) continue;
    processedObjectPushAnimations.add(event.id);
    combatDamageEventIds.delete(event.id);
    const damage = event.damage;
    spawnThorns(scene, worldPosition(event.thorns.source), worldPosition(event.from), event.thorns.spirit, () => {
      if (damage) spawnDamageVisual(damage.playerId, damage.amount, damage.collision, damage.fatal, damage.effect);
    });
    played = true;
  }
  return played;
}

function arcaneBarrierWaiting(event: GameState['objectPushAnimations'][number]): boolean {
  return Boolean(event.arcaneBarrier && (
    gameState.combatReveal
    || combatAnimationImpactPending()
    || event.arcaneBarrier.waitForAttackEffectIds?.some((id) => !completedAttackEffectAnimations.has(id))
  ));
}

function syncBoard() {
  targetHighlightsDirty = true;
  syncBlessingPresentationEvents();
  const waitingBarrier = gameState.objectPushAnimations.find((event) => event.arcaneBarrier && arcaneBarrierWaiting(event));
  const arenaId = visualArena().id;
  if (lightingArenaId !== arenaId) {
    lightingArenaId = arenaId;
    setArenaLightingDefaults();
  }
  if (boardVisualKey !== boardGeometryKey()) rebuildBoardGeometry(visualBoardWidth(), visualBoardHeight());
  syncSpectreShadowTrail();
  (Object.keys(gameState.players) as PlayerId[]).forEach((id) => {
    const character = gameState.players[id].character;
    let group = dummyGroups.get(id);
    if (!group || group.userData.character !== character) {
      if (group) { disposePyroChargeVisuals(group); disposeFlameWardVisuals(group); disposePyrodashVisuals(group); scene.remove(group); }
      const color = id === 'P1' ? 0x169bd3 : id === 'P2' ? 0xff5d68 : 0xa06cff;
      group = character === 'orkk' ? createDaOrkk(color) : character === 'shinobi' ? createObiWanShinobi(color) : character === 'magician' ? createLongHatLogan(color) : character === 'john-christ' ? createJohnChrist(color) : character === 'spectre' ? createSpectre(color) : character === 'wreckna' ? createWreckna(color) : character === 'merylin' ? createMerylin(color) : character === 'kazka' ? createKazka() : character === 'fyrebanks' ? createFyrebanks() : createDummy(color);
      group.userData.character = character;
      dummyGroups.set(id, group); scene.add(group); lastVisualCells.delete(id); movementAnimations.delete(id);
    }
    group.userData.playerId = id;
    ensureCharacterHitArea(group);
    const entombed = character === 'wreckna' && Boolean(gameState.players[id].wrecknaInsideTombId && gameState.objects.some((object) => object.id === gameState.players[id].wrecknaInsideTombId && object.kind === 'tomb'));
    const wasVisible = group.visible;
    // Keep every FFA character visible while bases are claimed. The state
    // already gives each unplaced player a provisional base position; hiding
    // unclaimed models made the final Focus choice look as if the match had
    // deleted every character and left the board unplayable.
    group.visible = !entombed;
    if (!group) return;
    const cell = gameState.players[id].position;
    const target = worldPosition(cell);
    const defeated = gameState.players[id].hp <= 0;
    const hasRiggedDeathPose = character === 'magician' || character === 'orkk' || character === 'shinobi' || (character === 'john-christ' && Boolean(group.userData.johnSpiritAnimation)) || (character === 'merylin' && Boolean(group.userData.merylinAnimation));
    if (defeated && group.userData.defeated !== true) {
      pendingDeathAnimationIds.add(id);
    } else if (!defeated) {
      pendingDeathAnimationIds.delete(id);
      proceduralDeathAnimations.delete(id);
    }
    if (defeated && !hasRiggedDeathPose) target.y += 0.18;
    if (gameState.players[id].spectreOnBoxId) target.y += 1.4;
    const targetKey = cellLabel(cell);
    const previousKey = lastVisualCells.get(id);
    const recordedMovement = gameState.players[id].visualMovement;
    const deferMovementUntilCombatImpact = previousKey !== undefined
      && previousKey !== targetKey
      && recordedMovement?.sourceCardId === 'knee-blast'
      && combatImpactUiDeferred();
    const deferMovementUntilBarrier = previousKey !== undefined
      && previousKey !== targetKey
      && waitingBarrier?.arcaneBarrier?.targetPlayerId === id
      && !waitingBarrier.collided;
    const fastLightbringerSwap = previousKey !== undefined
      && previousKey !== targetKey
      && gameState.players[id].visualMovement?.kind === 'lightbringer-swap';
    if (deferMovementUntilCombatImpact || deferMovementUntilBarrier) {
      // Knee Blast changes the authoritative Square during combat resolution,
      // but its visible push must begin on Da Orkk's authored hit frame.
      // Arcane Barrier likewise waits for the attack's after-combat visuals.
    } else if (character === 'wreckna' && !entombed && !wasVisible) {
      group.position.copy(target);
      movementAnimations.delete(id);
    } else if (fastLightbringerSwap) {
      movementAnimations.set(id, { from: group.position.clone(), to: target.clone(), startedAt: performance.now(), duration: LIGHTBRINGER_SWAP_MS, teleport: true });
    } else if (!previousKey) {
      group.position.copy(target);
      faceCharacterTowardNearestOpponent(group, id);
    } else if (previousKey !== targetKey || (recordedMovement?.sourceCardId === 'pyrodash' && recordedMovement.animationId !== group.userData.lastPyrodashAnimationId)) {
      fadePerkUseLabelForMovement(id, targetKey, gameState.players[id].visualMovementCause, gameState.players[id].visualMovement?.sourceCardId);
      const movementCancelled = gameState.players[id].visualMovementCause === 'movement-cancelled';
      const previousCell = { x: previousKey.charCodeAt(0) - 64, y: Number(previousKey.slice(1)) - 1 };
      const recordedPathMatches = recordedMovement
        && cellLabel(recordedMovement.from) === previousKey
        && recordedMovement.path.length > 0
        && cellLabel(recordedMovement.path[recordedMovement.path.length - 1]) === targetKey;
      const cancellationPath = movementCancelled && recordedPathMatches
        ? movementCancellationVisualPath(id, previousCell, recordedMovement.path)
        : [];
      if (character === 'shinobi' && (movementCancelled || pendingMovementCancellationTargets.get(id) === targetKey)) {
        const existingReturn = movementAnimations.get(id);
        if (existingReturn?.obiWanReturn) existingReturn.to.copy(target);
        else beginObiWanCancellationReturn(id, cell, cancellationPath);
        pendingMovementCancellationTargets.delete(id);
        delete gameState.players[id].visualMovementCause;
      } else {
        const from = group.position.clone();
        const shouldFollowWalkingPath = !movementCancelled && id === gameState.activePlayerId && (gameState.phase === 'active' || gameState.phase === 'dashing');
        const walkingPath = recordedPathMatches ? recordedMovement.path : shouldFollowWalkingPath ? movementPath(gameState, { ...gameState.players[id], position: previousCell }, cell) : [];
        const visualPath = movementCancelled ? cancellationPath : walkingPath.map(worldPosition);
        const travelSquares = Math.max(1, visualPath.length || distanceFromWorld(from, target));
        const slideSegmentIndex = recordedPathMatches && recordedMovement ? automaticSlideSegmentIndex(recordedMovement) : undefined;
        const forced = gameState.players[id].visualMovementCause === 'enemy-ability';
        // Capture the gait from the recorded move: Dash may already have ended the turn.
        const fastRun = !forced && Boolean(recordedPathMatches && recordedMovement?.fastRun);
        const replicatePull = recordedMovement?.kind === 'replicate-pull';
        const spectreRelocate = character === 'spectre' && recordedMovement?.kind === 'relocate';
        const portalTeleport = Boolean(recordedPathMatches && recordedMovement?.sourceCardId && portalStyleTeleportCards.has(recordedMovement.sourceCardId));
        const danceThrough = character === 'shinobi' && Boolean(recordedPathMatches) && isObiWanDanceThroughMovement(recordedMovement?.sourceCardId);
        const flip = character === 'shinobi' && !forced && Boolean(recordedPathMatches) && isObiWanFlipMovement(recordedMovement?.sourceCardId)
          ? obiWanFlipSegment(recordedMovement?.doubleJumpStep ?? (gameState.doubleJump?.stepsRemaining === 1 ? 1 : 2))
          : undefined;
        const shizzle = character === 'magician' && !forced && Boolean(recordedPathMatches) && recordedMovement?.sourceCardId === 'shizzle';
        const pyrodash = Boolean(recordedPathMatches && recordedMovement?.sourceCardId === 'pyrodash');
        if (pyrodash) group.userData.lastPyrodashAnimationId = recordedMovement?.animationId;
        const fullRouteLocomotionDuration = pyrodash ? recordedMovement?.durationMs ?? (220 + travelSquares * 180) * 2 : flip ? flip.durationMs : shizzle ? shizzleMovementDuration(travelSquares) : portalTeleport ? PORTAL_TELEPORT_MS : replicatePull
          ? recordedMovement.durationMs ?? 1000
          : spectreRelocate
            ? recordedMovement?.durationMs ?? SPECTRE_RELOCATE_SWAP_MS
          : !forced && character === 'shinobi'
            ? obiWanMovementDuration(travelSquares, fastRun)
          : !forced && character === 'merylin'
            ? merylinMovementDuration(travelSquares, fastRun)
          : !forced && character === 'magician'
            ? archmageMovementDuration(travelSquares, fastRun)
          : !forced && character === 'orkk'
              ? orkkMovementDuration(travelSquares, fastRun)
              : !forced && character === 'spectre'
                ? spectreMovementDuration(travelSquares, fastRun)
              : !forced && character === 'john-christ'
                ? gameState.players[id].spiritForm ? johnSpiritMovementDuration(travelSquares) : johnMovementDuration(travelSquares, fastRun)
              : 320 + travelSquares * 150;
        const locomotionDuration = slideSegmentIndex === undefined
          ? fullRouteLocomotionDuration
          : flip ? fullRouteLocomotionDuration : fullRouteLocomotionDuration * slideSegmentIndex / travelSquares;
        const directSlide = slideSegmentIndex === 1;
        const slideStartsAtMs = slideSegmentIndex === undefined ? undefined : directSlide ? 0 : Math.max(0, locomotionDuration - SLIDE_EARLY_TRIGGER_MS);
        const slideSteps = slideSegmentIndex === undefined ? 0 : travelSquares - slideSegmentIndex;
        const duration = slideStartsAtMs === undefined ? locomotionDuration
          : directSlide ? DIRECT_SLIDE_GLIDE_DURATION_MS + Math.max(0, slideSteps - 1) * SLIDE_GLIDE_DURATION_MS
            : slideStartsAtMs + slideSteps * SLIDE_GLIDE_DURATION_MS;
        const movement = { pyrodash, animationId: pyrodash ? recordedMovement?.animationId : undefined, playerId: id, from, to: target.clone(), duration, dash: Boolean(recordedPathMatches && recordedMovement?.dash), path: visualPath.length > 0 ? visualPath : undefined, travelSquares, fastRun, forced, teleport: spectreRelocate || portalTeleport, danceThrough, flip, shizzle, slideSegmentIndex, slideStartsAtMs };
        if (recordedMovement?.triggerAnimationId) {
          const queued = impactTriggeredCharacterMovements.get(recordedMovement.triggerAnimationId) ?? [];
          queued.push({ ...movement, triggerRouteProgress: recordedMovement.triggerRouteProgress });
          impactTriggeredCharacterMovements.set(recordedMovement.triggerAnimationId, queued);
        }
        else {
          const pullDelay = replicatePull ? recordedMovement.delayMs ?? 0 : 0;
          const movementQueuedAt = performance.now() + pullDelay;
          const turnDuration = flip ? OBI_WAN_FLIP_TURN_MS : danceThrough ? OBI_WAN_DANCE_THROUGH_TURN_MS : 0;
          const movementStartedAt = movementQueuedAt + turnDuration;
          const firstMovementTarget = visualPath[0] ?? target;
          const turnDx = firstMovementTarget.x - group.position.x;
          const turnDz = firstMovementTarget.z - group.position.z;
          const turnToRotation = (danceThrough || flip) && Math.abs(turnDx) + Math.abs(turnDz) > 0.0001
            ? characterFacingRotation(group, turnDx, turnDz)
            : undefined;
          const pullSource = replicatePull && recordedMovement.source ? worldPosition(recordedMovement.source) : undefined;
          movementAnimations.set(id, {
            ...movement,
            startedAt: movementStartedAt,
            turnStartedAt: danceThrough || flip ? movementQueuedAt : undefined,
            turnFromRotation: danceThrough || flip ? group.rotation.y : undefined,
            turnToRotation,
            faceToward: pullSource,
          });
          if (replicatePull && recordedMovement.source && recordedMovement.sourcePlayerId) {
            spawnReplicatePullTether(id, recordedMovement.tetherSource ?? recordedMovement.source, recordedMovement.sourceObjectId, movementStartedAt, duration);
          }
          if (spectreRelocate && recordedMovement.sourceObjectId) {
            spawnSpectreRelocateTether(id, recordedMovement.sourceObjectId);
          }
          if (portalTeleport) {
            if (recordedMovement?.sourceCardId === 'preparation') {
              loganAttackVisuals.push(new PreparationVisual(scene, from, movementStartedAt, 1, undefined, target));
            }
            portalTeleports.get(id)?.visual.dispose();
            portalTeleports.set(id, { movement: movementAnimations.get(id)!, visual: new PortalTeleport(group, from, target.clone(), scene), character: group });
          }
        }
        delete gameState.players[id].visualMovementCause;
      }
    } else if (!movementAnimations.has(id) && Math.abs(group.position.y - target.y) > 0.001) {
      movementAnimations.set(id, { from: group.position.clone(), to: target.clone(), startedAt: performance.now(), duration: 280, verticalOnly: true });
    }
    if (!deferMovementUntilCombatImpact && !deferMovementUntilBarrier) lastVisualCells.set(id, targetKey);
    group.userData.defeated = defeated;
    if (!defeated) group.rotation.z = 0;
    else if (!hasRiggedDeathPose && !pendingDeathAnimationIds.has(id) && !proceduralDeathAnimations.has(id)) group.rotation.z = Math.PI / 2;
    const equippedShield = group.getObjectByName('EquippedShield');
    const recallInFlight = gameState.objectPushAnimations.some((event) => event.equipPlayerId === id && (!processedObjectPushAnimations.has(event.id) || objectMovementAnimations.has(event.objectId)));
    const throwInFlight = gameState.objectPushAnimations.some((event) => event.id.includes('-arkane-arow-')
      && gameState.objects.some((object) => object.id === event.objectId && object.ownerId === id)
      && (!processedObjectPushAnimations.has(event.id) || objectMovementAnimations.has(event.objectId)));
    if (equippedShield) equippedShield.visible = (gameState.players[id].shieldEquipped && !recallInFlight) || throwInFlight;
    if (character === 'shinobi') updateSwiftformVisual(group, obiWanHologramActive(group, id));
    updateSpiritFormVisual(group, gameState.players[id].spiritForm);
    updateStoicShellAura(group, displayedStoicShell(id, gameState.players[id].stoicShell));
    syncCarianGuard(scene, group, !defeated && character === 'merylin' && Boolean(gameState.players[id].merylinSummonActive) && (gameState.players[id].merylinSummonedDefenseBonus ?? 0) > 0);
    syncFearSigilVisual(group, (gameState.players[id].panicAnimationSourceIds?.length ?? 0) > 0);
    updateOrkkRageCoreGlow(group, gameState.players[id].rageStacks);
    syncManaOrbVisual(group, gameState.players[id]);
    syncObiWanLightsaberVisual(group, gameState.players[id]);
    syncWrecknaPhylacteryVisuals(group, id);
    syncManaConsumeAnimation(id, group);
    group.traverse((child) => { child.userData.playerId = id; });
  });
  syncCaptureTheFlagVisual();
  syncHotPotatoVisual();
  appleObjects.sync(scene, gameState.appleObjects ?? [], worldPosition);
  const currentObjectIds = new Set(gameState.objects.map((object) => object.id));
  const animatedRemovalIds = new Set(gameState.objectPushAnimations.filter((event) => event.removeOnComplete && (!processedObjectPushAnimations.has(event.id) || objectMovementAnimations.has(event.objectId))).map((event) => event.objectId));
  objectGroups.forEach((group, id) => {
    if (!currentObjectIds.has(id)) {
      const lichIcon = group.getObjectByName('WrecknaTombLichIcon');
      if (lichIcon) lichIcon.visible = false;
    }
    if (!currentObjectIds.has(id) && !animatedRemovalIds.has(id)) { if (group.userData.objectKind === 'lens') disposeLens(group); scene.remove(group); if (group.userData.objectKind === 'spirit-guardian') disposeSpiritGuardianVisuals(group); objectGroups.delete(id); lastObjectVisualCells.delete(id); objectMovementAnimations.delete(id); }
  });
  gameState.objects.forEach((object) => {
    let group = objectGroups.get(object.id);
    const expectedPillarVariant = visualArena().id === 'nagrand' ? 'nagrand' : visualArena().id === 'pipe' ? 'pipe' : 'lordaeron';
    if (group && object.kind === 'wall-pillar' && group.userData.pillarVariant !== expectedPillarVariant) {
      // Arena definitions may reuse obstacle IDs. Never retain a Trench model
      // when switching to another arena, including while its asset is loading.
      group.userData.destroying = true;
      scene.remove(group);
      objectGroups.delete(object.id);
      lastObjectVisualCells.delete(object.id);
      group = undefined;
    }
    if (!group) { group = object.kind === 'spirit-guardian' ? createSpiritGuardian(object.guardianLevel ?? 1) : object.kind === 'spectre-replica' ? createSpectre(object.ownerId === 'P2' ? 0xff5d68 : object.ownerId === 'P3' ? 0xa06cff : 0x169bd3, true) : object.kind === 'orkk-shield' ? createOrkkShieldObject() : object.kind === 'wall-pillar' ? createArenaPillar() : object.kind === 'pipe-button' ? createPipeButton() : object.kind === 'tomb' ? createWrecknaTomb() : object.kind === 'lens' ? createLens() : createWoodenBox(); group.userData.objectKind = object.kind; objectGroups.set(object.id, group); scene.add(group); }
    if (object.kind === 'wall-pillar' && visualArena().id === 'pipe') group.rotation.y = object.position.x === 1 ? 0 : Math.PI;
    if (object.kind === 'lens') orientLens(group, object.lensFacing);
    group.userData.objectId = object.id;
    if (object.kind === 'tomb') syncWrecknaTombLichIcon(group, object.id);
    if (object.kind === 'orkk-shield') group.userData.ownerId = object.ownerId;
    if (object.kind === 'spectre-replica') {
      ensureCharacterHitArea(group);
      group.userData.ownerId = object.ownerId;
      const owner = object.ownerId ? dummyGroups.get(object.ownerId) : undefined;
      if (!lastObjectVisualCells.has(object.id) && owner) group.rotation.y = owner.rotation.y;
    }
    let phylacteryAura = group.getObjectByName('PhylacteryAura') as THREE.Mesh | undefined;
    if (object.phylacteryType && !phylacteryAura) {
      const colors = { might: 0xff5d68, wisdom: 0x65cfff, ritual: 0xb178ff };
      phylacteryAura = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.035, 8, 40), new THREE.MeshBasicMaterial({ color: colors[object.phylacteryType], transparent: true, opacity: 0.82 }));
      phylacteryAura.name = 'PhylacteryAura'; phylacteryAura.rotation.x = Math.PI / 2; phylacteryAura.position.y = 0.18; group.add(phylacteryAura);
    } else if (!object.phylacteryType && phylacteryAura) group.remove(phylacteryAura);
    const target = worldPosition(object.position);
    if (object.kind === 'spectre-replica' && object.spectreOnBoxId) target.y += 1.4;
    const targetKey = cellLabel(object.position);
    const previousKey = lastObjectVisualCells.get(object.id);
    const deferObjectUntilBarrier = previousKey !== undefined
      && previousKey !== targetKey
      && waitingBarrier?.arcaneBarrier?.targetObjectId === object.id
      && !waitingBarrier.collided;
    if (!previousKey) {
      if (object.kind === 'orkk-shield') settleOrkkShieldAtRest(group, object.ownerId, target);
      else group.position.copy(target);
    }
    else if (deferObjectUntilBarrier) {
      // Keep an attacking replica in the AoE until the attack visual finishes.
    }
    else if (previousKey !== targetKey) {
      const from = group.position.clone(); from.y = target.y;
      const travelSquares = Math.max(1, distanceFromWorld(from, target));
      objectMovementAnimations.set(object.id, { from, to: target.clone(), startedAt: performance.now(), duration: 380 + travelSquares * 180, collided: false, dx: 0, dy: 0 });
    }
    else if (!objectMovementAnimations.has(object.id)) {
      if (object.kind === 'orkk-shield') settleOrkkShieldAtRest(group, object.ownerId, target);
      else group.position.y = target.y;
    }
    if (!deferObjectUntilBarrier) lastObjectVisualCells.set(object.id, targetKey);
    group.traverse((child) => { child.userData.objectId = object.id; });
  });
  gameState.objectPushAnimations.forEach((event) => {
    if (processedObjectPushAnimations.has(event.id)) return;
    if (event.waitForAnimationId && !completedObjectMovementAnimationIds.has(event.waitForAnimationId)) return;
    if (event.swiftness) {
      if (!gameState.combatReveal) playPendingSwiftness();
      return;
    }
    if (event.thorns) {
      if (!gameState.combatReveal) playPendingThorns();
      return;
    }
    if (event.attackCardId === 'knee-blast' && combatImpactUiDeferred()) return;
    const shieldBashRecall = event.id.includes('-shield-bash-') && Boolean(event.removeOnComplete && event.equipPlayerId);
    if (shieldBashRecall && gameState.combatReveal) return;
    if (event.arcaneBarrier) {
      // Attack effects resolve first. Release the ward alongside the push.
      if (arcaneBarrierWaiting(event)) return;
      processedObjectPushAnimations.add(event.id);
      spawnArcaneBarrier(scene, worldPosition(event.arcaneBarrier.defenderPosition), worldPosition(event.from), worldPosition(event.to), event.collided);
      return;
    }
    if (waitingBarrier?.arcaneBarrier?.targetObjectId === event.objectId && event.id.includes('-arcane-barrier-')) return;
    if (event.callout) {
      processedObjectPushAnimations.add(event.id);
      spawnCharacterCalloutBubble(event.callout.playerId, event.callout.text);
      return;
    }
    if (event.objectCallout && !event.destroy) {
      // A surviving Redirect target (currently an indestructible Column) has no
      // destruction animation to route through the deferred branch below. Keep
      // its label queued while the combat summary is open, just like the
      // destruction callouts for Boxes and Shields.
      if (gameState.combatReveal || combatAnimationImpactPending()) return;
      processedObjectPushAnimations.add(event.id);
      const attackPlayer = event.attackAnimationPlayerId ? gameState.players[event.attackAnimationPlayerId] : undefined;
      const obiWanClip = attackPlayer ? obiWanAttackClip(attackPlayer.character, attackPlayer.lightsaberBuff, event.attackCardId) : null;
      if (event.attackAnimationPlayerId && obiWanClip) {
        const target = worldPosition(event.from);
        const attacker = dummyGroups.get(event.attackAnimationPlayerId);
        if (attacker) attacker.rotation.y = obiWanAttackFacingRotation(attacker, target.x-attacker.position.x, target.z-attacker.position.z, obiWanClip);
        playObiWanAttack(event.attackAnimationPlayerId, obiWanClip, () => spawnObjectCalloutBubble(event.objectId, event.objectCallout!.text));
        return;
      }
      spawnObjectCalloutBubble(event.objectId, event.objectCallout.text);
      return;
    }
    if (event.sweetPotato) {
      processedObjectPushAnimations.add(event.id);
      const { playerId, choice } = event.sweetPotato;
      spawnSweetPotatoEffect(scene, worldPosition(event.from), choice, dummyGroups.get(playerId));
      if (choice === 'cleanse') spawnEffectMessage(playerId, 'Dispel', 'positive');
      return;
    }
    if (event.healing) {
      processedObjectPushAnimations.add(event.id);
      spawnHealingVisual(event.healing.playerId, event.healing.amount);
      return;
    }
    if (event.statEffect) {
      if (gameState.combatReveal || combatAnimationImpactPending()) return;
      processedObjectPushAnimations.add(event.id);
      spawnStatEffectVisual(event.statEffect.playerId, event.statEffect.amount, event.statEffect.stat);
      return;
    }
    if (event.damage) {
      if (event.afterBarrierAnimationId && !processedObjectPushAnimations.has(event.afterBarrierAnimationId)) return;
      // Combat damage is calculated before the reveal dialog opens. Keep its
      // counter queued so it appears over the victim only after confirmation.
      const belongsToDeferredShieldBashRecall = event.damage.triggerAnimationId === deferredOrkkCombatAttack?.recallAnimationId;
      if (combatDamageEventIds.has(event.id)) {
        processedObjectPushAnimations.add(event.id);
        pendingCombatDamageVisuals.push({ playerId: event.damage.playerId, amount: event.damage.amount, collision: event.damage.collision, fatal: event.damage.fatal, effect: event.damage.effect, presentationTiming: event.damage.presentationTiming });
        return;
      }
      if (gameState.combatReveal || (combatAnimationImpactPending() && !belongsToDeferredShieldBashRecall && event.damage.presentationTiming !== 'flurry')) return;
      processedObjectPushAnimations.add(event.id);
      const pendingDamage = { playerId: event.damage.playerId, amount: event.damage.amount, collision: event.damage.collision, fatal: event.damage.fatal, effect: event.damage.effect, triggerRouteProgress: event.damage.triggerRouteProgress };
      if (event.damage.triggerAnimationId) {
        pendingDamageVisuals.set(event.damage.triggerAnimationId, [...(pendingDamageVisuals.get(event.damage.triggerAnimationId) ?? []), pendingDamage]);
      } else spawnDamageVisual(event.damage.playerId, event.damage.amount, event.damage.collision, event.damage.fatal, event.damage.effect);
      return;
    }
    // The rules event is already present while the modal is open so the Box
    // stays visually intact. Do not consume it until the decision closes.
    if (merylinObjectSwingDeferredByChoice(gameState.phase,event.attackCardId)) return;
    // Redirect and other combat effects can destroy an Object before the combat
    // result is acknowledged. Leave the event unprocessed so the intact visual
    // remains on the Board and the break animation begins when the summary closes.
    if (event.destroy && (gameState.combatReveal || combatAnimationImpactPending())) return;
    if (event.destroy && event.triggerAnimationId &&
      (destructionRouteProgress.get(event.triggerAnimationId) ?? 0) < (event.triggerRouteProgress ?? 1)) return;
    if (event.instantSwap) {
      processedObjectPushAnimations.add(event.id);
      const group = objectGroups.get(event.objectId);
      if (group) group.position.copy(worldPosition(event.to));
      objectMovementAnimations.delete(event.objectId);
      lastObjectVisualCells.set(event.objectId,cellLabel(event.to));
      return;
    }
    if (event.fastSwap) {
      processedObjectPushAnimations.add(event.id);
      const group = objectGroups.get(event.objectId);
      if (group) objectMovementAnimations.set(event.objectId, {
        animationId: event.id, from: group.position.clone(), to: worldPosition(event.to), startedAt: performance.now(), duration: LIGHTBRINGER_SWAP_MS,
        collided: false, dx: 0, dy: 0, preserveQuaternion: group.quaternion.clone(),
      });
      lastObjectVisualCells.set(event.objectId, cellLabel(event.to));
      return;
    }
    if (event.teleport) {
      processedObjectPushAnimations.add(event.id);
      spawnTeleportSquareVisual(event.from);
      spawnTeleportSquareVisual(event.to);
      const group = objectGroups.get(event.objectId);
      if (group) group.position.copy(worldPosition(event.to));
      objectMovementAnimations.delete(event.objectId);
      lastObjectVisualCells.set(event.objectId, cellLabel(event.to));
      return;
    }
    let group = objectGroups.get(event.objectId);
    const reconstructedRecallShield = !group && event.removeOnComplete && event.equipPlayerId;
    if (reconstructedRecallShield) { group = createOrkkShieldObject(); objectGroups.set(event.objectId, group); scene.add(group); }
    if (!group) return;
    if (event.destroy && group.userData.objectKind === 'tomb' && !group.userData.debrisPrepared) {
      group.userData.debrisPrepared = true;
      const stone = new THREE.MeshStandardMaterial({ color: 0x59636b, roughness: 0.96 });
      const bone = new THREE.MeshStandardMaterial({ color: 0xc5cbbd, roughness: 0.88 });
      for (let index = 0; index < 14; index++) {
        const debris = new THREE.Mesh(index % 4 === 0 ? new THREE.CylinderGeometry(0.025, 0.04, 0.34, 6) : new THREE.BoxGeometry(0.12 + Math.random() * 0.2, 0.1 + Math.random() * 0.18, 0.1 + Math.random() * 0.2), index % 4 === 0 ? bone : stone);
        debris.name = 'TombDebris'; debris.position.set((Math.random() - 0.5) * 0.7, 0.3 + Math.random() * 1.7, (Math.random() - 0.5) * 0.35); debris.userData.origin = debris.position.clone(); debris.userData.velocity = new THREE.Vector3((Math.random() - 0.5) * 2.4, -0.25 - Math.random() * 0.55, (Math.random() - 0.5) * 2.4); debris.userData.arc = 0.45 + Math.random() * 0.8; debris.castShadow = true; group.add(debris);
      }
    }
    processedObjectPushAnimations.add(event.id);
    const logicalFrom = worldPosition(event.from); const logicalTo = worldPosition(event.to);
    if (event.attackAnimationPlayerId && !event.destroy) {
      const attacker = dummyGroups.get(event.attackAnimationPlayerId);
      if (attacker) {
        const dx = logicalFrom.x - attacker.position.x;
        const dz = logicalFrom.z - attacker.position.z;
        const attackPlayer = gameState.players[event.attackAnimationPlayerId];
        const obiWanClip = attackPlayer ? obiWanAttackClip(attackPlayer.character, attackPlayer.lightsaberBuff, event.attackCardId) : null;
        if (Math.abs(dx) + Math.abs(dz) > 0.0001) attacker.rotation.y = obiWanClip
          ? obiWanAttackFacingRotation(attacker, dx, dz, obiWanClip)
          : characterFacingRotation(attacker, dx, dz);
      }
      playBoxAttack(event.attackAnimationPlayerId, undefined, event.attackCardId, logicalFrom, event.attackerWasInSpiritForm);
      return;
    }
    const isOrkkRecall = (event.id.includes('-arm-da-wiz-') || event.id.includes('-arcane-shield-') || event.id.includes('-shield-bash-') || event.id.includes('-mana-baryer-')) && Boolean(event.removeOnComplete && event.equipPlayerId);
    const recallOrkkGroup = isOrkkRecall && event.equipPlayerId ? dummyGroups.get(event.equipPlayerId) : undefined;
    if (recallOrkkGroup) {
      const approachCell = event.path && event.path.length > 1 ? event.path[event.path.length - 2] : event.from;
      const approach = worldPosition(approachCell);
      const dx = approach.x - recallOrkkGroup.position.x;
      const dz = approach.z - recallOrkkGroup.position.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.0001) recallOrkkGroup.rotation.y = characterFacingRotation(recallOrkkGroup, dx, dz);
      recallOrkkGroup.updateWorldMatrix(true, true);
    }
    // A thrown Shield's root is offset from its logical cell so that the visible
    // mesh rests on the floor. Preserve that offset during Recall; snapping the
    // root back to the cell center can put the mesh beside or below the Board.
    const from = event.destroy || (isOrkkRecall && !reconstructedRecallShield) ? group.position.clone() : logicalFrom.clone();
    const recallRootOffset = from.clone().sub(logicalFrom);
    let to = event.destroy ? from.clone() : isOrkkRecall ? logicalTo.clone().add(recallRootOffset) : logicalTo.clone();
    const recallSocket = isOrkkRecall && event.equipPlayerId
      ? recallOrkkGroup?.getObjectByName('Shield_Release_Socket')
      : undefined;
    let recallTargetQuaternion: THREE.Quaternion | undefined;
    if (recallSocket) {
      recallSocket.updateWorldMatrix(true, false);
      to = recallSocket.getWorldPosition(new THREE.Vector3());
      recallTargetQuaternion = recallSocket.getWorldQuaternion(new THREE.Quaternion());
    }
    if (event.parachute) {
      from.y += 12;
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf2d28b, roughness: .82, side: THREE.DoubleSide }));
      canopy.name = 'RespawnParachute'; canopy.position.y = 2.2; canopy.scale.y = .55; group.add(canopy);
    }
    group.position.copy(from);
    group.visible = true;
    if (isOrkkRecall && event.equipPlayerId) group.userData.ownerId = event.equipPlayerId;
    const visualDestination = event.collided && event.collisionAt ? event.collisionAt : event.to;
    const travelSquares = Math.max(1, distance(event.from, visualDestination));
    const ownerId = (group.userData.ownerId ?? event.equipPlayerId) as PlayerId | undefined;
    const orkkState = ownerId ? dummyGroups.get(ownerId)?.userData.orkkAnimation as OrkkAnimationState | undefined : undefined;
    const orkkGroup = ownerId ? dummyGroups.get(ownerId) : undefined;
    const shieldThrow = event.id.includes('-arkane-arow-') ? orkkGroup?.getObjectByName('Shield_Release_Socket') : undefined;
    const idleWorldQuaternion = shieldThrow
      ? ((group.userData.shieldRestQuaternion as THREE.Quaternion | undefined) ?? group.quaternion).clone()
      : undefined;
    const boxAttacker = event.attackAnimationPlayerId ? dummyGroups.get(event.attackAnimationPlayerId) : undefined;
    let boxAttackDelay = 0;
    if (boxAttacker && event.destroy && event.attackAnimationPlayerId) {
      const dx = logicalFrom.x - boxAttacker.position.x;
      const dz = logicalFrom.z - boxAttacker.position.z;
      const attackPlayer = gameState.players[event.attackAnimationPlayerId];
      const obiWanClip = attackPlayer ? obiWanAttackClip(attackPlayer.character, attackPlayer.lightsaberBuff, event.attackCardId) : null;
      if (Math.abs(dx) + Math.abs(dz) > 0.0001) boxAttacker.rotation.y = obiWanClip
        ? obiWanAttackFacingRotation(boxAttacker, dx, dz, obiWanClip)
        : characterFacingRotation(boxAttacker, dx, dz);
      boxAttackDelay = playBoxAttack(event.attackAnimationPlayerId, () => {
        const animation = objectMovementAnimations.get(event.objectId);
        if (animation?.animationId === event.id) {
          animation.startedAt = performance.now();
          animation.delay = 0;
        }
      }, event.attackCardId, logicalFrom, event.attackerWasInSpiritForm);
    }
    const duration = event.id.includes('-spectre-relocate-') ? SPECTRE_RELOCATE_SWAP_MS : shieldThrow ? 110 + travelSquares * 72 : isOrkkRecall ? 210 + travelSquares * 115 : event.destroy ? 900 : event.parachute ? 2600 : 440 + (event.path?.length ?? travelSquares) * 190;
    const impactDamage = pendingDamageVisuals.get(event.id);
    pendingDamageVisuals.delete(event.id);
    const visualPath = event.path?.map((cell) => {
      if (isOrkkRecall && cell.x === event.to.x && cell.y === event.to.y) return to.clone();
      const point = worldPosition(cell);
      return isOrkkRecall ? point.add(recallRootOffset) : point;
    });
    const animationDelay = shieldThrow ? (orkkState?.shieldThrowReleaseMs ?? 1000) + 16 : isOrkkRecall ? 180 : boxAttackDelay;
    if (gameState.objectPushAnimations.some((effect) => effect.destroy && effect.triggerAnimationId === event.id)) {
      destructionRouteProgress.set(event.id, 0);
    }
    objectMovementAnimations.set(event.objectId, { animationId: event.id, from, to, startedAt: performance.now(), delay: animationDelay, duration, collided: event.collided, dx: event.dx, dy: event.dy, path: visualPath, collisionAt: event.collisionAt ? worldPosition(event.collisionAt) : undefined, collisionTargetKind: event.collisionTargetKind, collisionTargetId: event.collisionTargetId, impactDamage, preserveQuaternion: isOrkkRecall ? group.quaternion.clone() : undefined, targetQuaternion: recallTargetQuaternion, removeOnComplete: event.removeOnComplete, destroy: event.destroy, shadowDissolve: event.shadowDissolve, baseScale: group.scale.clone(), equipPlayerId: event.equipPlayerId, parachute: event.parachute, releaseSource: shieldThrow, idleQuaternion: idleWorldQuaternion, landingShakeDuration: shieldThrow && !event.collided ? 320 : 0, collisionBounceDuration: shieldThrow && event.collided ? 230 : 0 });
    if (event.objectCallout) spawnObjectCalloutBubble(event.objectId, event.objectCallout.text, animationDelay);
    lastObjectVisualCells.set(event.objectId, cellLabel(event.to));
  });
  syncSpellProjectiles();
  syncStoicShellHealAnimations();
}

function createHotPotatoModel() {
  const root = new THREE.Group();
  const floating = new THREE.Group();
  floating.name = 'HotPotatoFloating';
  root.add(floating);
  const geometry = new THREE.SphereGeometry(.38, 48, 32);
  const positions = geometry.attributes.position;
  const colors = [];
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index), y = positions.getY(index), z = positions.getZ(index);
    const grain = Math.sin(x * 43 + y * 29) * Math.cos(z * 37 - y * 19);
    const bulge = 1 + .045 * Math.sin(x * 12 + y * 8) * Math.cos(z * 11);
    // Bend the long axis and taper the ends into an organic tuber silhouette.
    const along = x / .38;
    const taper = 1 - .2 * Math.pow(Math.abs(along), 1.4);
    const bend = .075 * along * along + .035 * along;
    const dimples = [[-.2, .12, .3], [.1, -.13, .32], [.23, .16, .2], [-.25, -.05, -.26]];
    let dent = 1;
    for (const [dx, dy, dz] of dimples) {
      const distanceSquared = (x - dx) ** 2 + (y - dy) ** 2 + (z - dz) ** 2;
      dent -= .075 * Math.exp(-distanceSquared / .0025);
    }
    positions.setXYZ(index, x * bulge, y * bulge * taper * dent + bend, z * bulge * taper * dent);
    const color = new THREE.Color(0xc77b3d).lerp(new THREE.Color(0x75401f), .22 + grain * .15);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const potato = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, emissive: 0xa83c0c, emissiveIntensity: .18 }));
  potato.scale.set(1.35, .87, .94);
  potato.rotation.z = -.22;
  potato.castShadow = true;
  floating.add(potato);
  const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x653518, roughness: .95 });
  for (const [x, y, z] of [[-.22, .12, .31], [.12, -.12, .33], [.29, .15, .21], [-.34, -.05, -.25], [.13, .2, -.26]] as [number, number, number][]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.026, 10, 8), eyeMaterial);
    eye.position.set(x, y, z);
    floating.add(eye);
  }
  const halo = new THREE.Mesh(new THREE.RingGeometry(.48, .56, 64), new THREE.MeshBasicMaterial({ color: 0xffbf61, transparent: true, opacity: .4, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.name = 'HotPotatoHalo';
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = .025;
  root.add(halo);
  const emberMaterial = new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending });
  const emberGeometry = new THREE.SphereGeometry(.025, 8, 6);
  const embers = new THREE.Group();
  embers.name = 'HotPotatoEmbers';
  for (let index = 0; index < 7; index++) embers.add(new THREE.Mesh(emberGeometry, emberMaterial));
  root.add(embers);
  return root;
}

function animateHotPotato(time: number) {
  if (!hotPotatoModel?.parent) return;
  const seconds = time / 1000;
  const floating = hotPotatoModel.getObjectByName('HotPotatoFloating')!;
  if (hotPotatoCarrier) {
    const character = dummyGroups.get(hotPotatoCarrier);
    if (!character) return;
    if (hotPotatoPickup?.waitForTile) {
      const anchor = (gameState as GameStateWithQuestPhases).questPhases?.hotPotato?.anchor;
      const x = character.position.x / 1.92 + (visualBoardWidth() + 1) / 2;
      const y = character.position.z / 1.92 + (visualBoardHeight() - 1) / 2;
      const reachedTile = anchor && x >= Math.floor(anchor.x) - .5 && x <= Math.ceil(anchor.x) + .5
        && y >= Math.floor(anchor.y) - .5 && y <= Math.ceil(anchor.y) + .5;
      const queued = [...impactTriggeredCharacterMovements.values()].some((entries) => entries.some((entry) => entry.playerId === hotPotatoCarrier));
      if (reachedTile || (!movementAnimations.has(hotPotatoCarrier) && !queued)) hotPotatoPickup.waitForTile = false;
    }
    if (!hotPotatoPickup?.waitForTile) {
      const target = hotPotatoHeadPosition(hotPotatoCarrier, character);
      if (hotPotatoPickup) {
        if (hotPotatoPickup.startedAt === null) {
          hotPotatoPickup.startedAt = time;
          floating.getWorldPosition(hotPotatoPickup.from);
        }
        const progress = THREE.MathUtils.clamp((time - hotPotatoPickup.startedAt) / 620, 0, 1);
        const eased = THREE.MathUtils.smoothstep(progress, 0, 1);
        hotPotatoModel.position.lerpVectors(hotPotatoPickup.from, target, eased);
        hotPotatoModel.position.y += Math.sin(progress * Math.PI) * .4;
        hotPotatoModel.scale.setScalar(THREE.MathUtils.lerp(hotPotatoPickup.fromScale, .36, eased));
        if (progress === 1) hotPotatoPickup = null;
      } else {
        hotPotatoModel.position.copy(target);
        hotPotatoModel.scale.setScalar(.36);
      }
      floating.position.y = 0;
      floating.rotation.y = seconds * .8;
      floating.rotation.x = Math.sin(seconds * 1.4) * .06;
      hotPotatoModel.getObjectByName('HotPotatoHalo')!.visible = false;
      hotPotatoModel.getObjectByName('HotPotatoEmbers')!.visible = false;
      return;
    }
  }
  floating.position.y = .72 + Math.sin(seconds * 2) * .075;
  floating.rotation.y = seconds * .45;
  floating.rotation.x = Math.sin(seconds * 1.4) * .06;
  const halo = hotPotatoModel.getObjectByName('HotPotatoHalo')!;
  halo.scale.setScalar(1 + Math.sin(seconds * 2) * .06);
  hotPotatoModel.getObjectByName('HotPotatoEmbers')!.children.forEach((ember, index) => {
    const phase = (seconds * .24 + index / 7) % 1;
    const angle = index * 2.4 + seconds * .35;
    const radius = .43 + phase * .12;
    ember.position.set(Math.cos(angle) * radius, .18 + phase * .95, Math.sin(angle) * radius);
    ember.scale.setScalar(Math.sin(phase * Math.PI));
  });
}

function hotPotatoHeadPosition(playerId: PlayerId, character: THREE.Group) {
  const healthBar = characterHealthBars.get(playerId);
  const anchor = healthBar?.position.clone() ?? character.position.clone().setY(visibleCharacterTop(character) + .4);
  // Use screen-up so orbiting/zooming cannot project the potato onto the HUD strip.
  const depth = Math.max(.1, anchor.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())));
  const pixelsPerUnit = renderer.domElement.clientHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * depth);
  const row = overheadStatusRows.get(playerId);
  const statusScale = THREE.MathUtils.clamp(pixelsPerUnit * .46 / 64, .28, 1.15);
  const stripHeight = healthBarsVisible && row && row.childElementCount > 0 ? 9 + 71 * statusScale : 0;
  const clearancePixels = Math.max(stripHeight, .275 * pixelsPerUnit / 2) + 10 + .24 * pixelsPerUnit;
  return anchor.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1), clearancePixels / Math.max(1, pixelsPerUnit));
}

function syncHotPotatoVisual() {
  const potato = (gameState as GameState & { questPhases?: { hotPotato?: { anchor: { x: number; y: number }; carrierId: PlayerId | null } | null } }).questPhases?.hotPotato;
  if (!potato) {
    hotPotatoModel?.removeFromParent();
    hotPotatoCarrier = null;
    hotPotatoPickup = null;
    return;
  }
  const wasVisible = hotPotatoModel?.parent === scene;
  hotPotatoModel ??= createHotPotatoModel();
  if (hotPotatoModel.parent !== scene) scene.add(hotPotatoModel);
  if (potato.carrierId) {
    if (potato.carrierId !== hotPotatoCarrier) {
      hotPotatoPickup = wasVisible ? {
        waitForTile: hotPotatoCarrier === null,
        startedAt: null,
        from: new THREE.Vector3(),
        fromScale: hotPotatoModel.scale.x,
      } : null;
      hotPotatoCarrier = potato.carrierId;
    }
    return;
  }
  hotPotatoCarrier = null;
  hotPotatoPickup = null;
  hotPotatoModel.scale.setScalar(1);
  hotPotatoModel.getObjectByName('HotPotatoHalo')!.visible = true;
  hotPotatoModel.getObjectByName('HotPotatoEmbers')!.visible = true;
  const surfaceY = visualArena().id === 'lordaeron' ? LORDAERON_HIGHGROUND_ENTITY_Y : .08;
  hotPotatoModel.position.set((potato.anchor.x - (visualBoardWidth() + 1) / 2) * 1.92, surfaceY, (potato.anchor.y - (visualBoardHeight() - 1) / 2) * 1.92);
  animateHotPotato(performance.now());
}

function syncCaptureTheFlagVisual() {
  type VisualFlag = { id: string; ownerId: PlayerId; homeAnchor: { x: number; y: number }; status: 'home' | 'carried' | 'dropped' | 'captured'; carrierId: PlayerId | null; droppedAt: Cell | null };
  const capture = (gameState as GameState & { questPhases?: { captureTheFlag?: { flags: VisualFlag[] } | null } }).questPhases?.captureTheFlag;
  const flags = capture?.flags ?? [];
  const activeIds = new Set(flags.filter(flag => flag.status !== 'captured').map(flag => flag.id));
  for (const [id, model] of questFlagModels) {
    if (activeIds.has(id)) continue;
    disposeQuestFlag(model);
    questFlagModels.delete(id);
    questFlagPresentations.delete(id);
  }
  const carrierCounts = new Map<PlayerId, number>();
  for (const flag of flags) {
    if (flag.status === 'captured') continue;
    let model = questFlagModels.get(flag.id);
    const previous = questFlagPresentations.get(flag.id);
    if (!model) {
      model = createQuestFlag(flag.ownerId === 'P1' ? 0x45c8ff : flag.ownerId === 'P2' ? 0xff5d68 : 0xa06cff);
      questFlagModels.set(flag.id, model);
      scene.add(model);
    }
    const carrierId = flag.status === 'carried' ? flag.carrierId : null;
    const location = flag.status === 'dropped' && flag.droppedAt ? flag.droppedAt : flag.homeAnchor;
    const index = carrierId ? carrierCounts.get(carrierId) ?? 0 : 0;
    if (carrierId) carrierCounts.set(carrierId, index + 1);
    const pickup = carrierId && previous && previous.carrierId !== carrierId
      ? { from: model.position.clone(), rotation: model.quaternion.clone(), scale: model.scale.x, startedAt: null, location: previous.location }
      : carrierId ? previous?.pickup : undefined;
    questFlagPresentations.set(flag.id, { carrierId, index, pickup, location });
    if (!carrierId) {
      model.visible = true;
      const surfaceY = visualArena().id === 'lordaeron' ? LORDAERON_HIGHGROUND_ENTITY_Y : .08;
      model.position.set((location.x - (visualBoardWidth() + 1) / 2) * 1.92, surfaceY, (location.y - (visualBoardHeight() - 1) / 2) * 1.92);
      model.rotation.set(0, 0, 0);
      model.scale.setScalar(1);
    }
  }
}

const questFlagTorsoFrames = new WeakMap<THREE.Bone, THREE.Quaternion>();

function animateQuestFlags(time: number) {
  for (const [id, model] of questFlagModels) {
    const presentation = questFlagPresentations.get(id)!;
    const { carrierId, index, pickup } = presentation;
    const moving = Boolean(carrierId && movementAnimations.has(carrierId));
    flutterQuestFlag(model, time / 1000 + index, moving);
    if (!carrierId) continue;
    const carrier = dummyGroups.get(carrierId);
    model.visible = Boolean(carrier?.visible);
    if (!carrier) continue;
    if (pickup && pickup.startedAt === null) {
      const x = carrier.position.x / 1.92 + (visualBoardWidth() + 1) / 2;
      const y = carrier.position.z / 1.92 + (visualBoardHeight() - 1) / 2;
      const reached = x >= Math.floor(pickup.location.x) - .5 && x <= Math.ceil(pickup.location.x) + .5
        && y >= Math.floor(pickup.location.y) - .5 && y <= Math.ceil(pickup.location.y) + .5;
      const queued = [...impactTriggeredCharacterMovements.values()].some(entries => entries.some(entry => entry.playerId === carrierId));
      if (!reached && (moving || queued)) continue;
      pickup.startedAt = time;
    }
    // Imported characters have different forward axes; mount opposite their forward direction.
    const rear = carrier.userData.facingSide === 'negative-z' ? 1 : -1;
    const body = carrier.children[0] ?? carrier;
    carrier.updateWorldMatrix(true, true);
    const target = body.localToWorld(new THREE.Vector3(index ? -.22 : .22, .95, rear * .34));
    const frame = body.getWorldQuaternion(new THREE.Quaternion());
    // Follow the animated torso position without inheriting the imported rig's scale.
    let spine: THREE.Bone | undefined;
    body.traverse(part => {
      if (!spine && part instanceof THREE.Bone && /(?:chest|spine[_]?0?[123]|spine)$/i.test(part.name)) spine = part;
    });
    if (spine) {
      const boneRotation = spine.getWorldQuaternion(new THREE.Quaternion());
      let correction = questFlagTorsoFrames.get(spine);
      if (!correction) {
        correction = boneRotation.clone().invert().multiply(frame);
        questFlagTorsoFrames.set(spine, correction);
      }
      frame.copy(boneRotation).multiply(correction);
      target.copy(spine.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(index ? -.22 : .22, -.3, rear * .34).applyQuaternion(frame));
    }
    const rotation = frame.multiply(new THREE.Quaternion().setFromEuler(
      new THREE.Euler(rear * -.09 + (moving ? Math.sin(time * .012) * .035 : 0), rear === 1 ? Math.PI : 0, (index ? .12 : -.12) + (moving ? Math.sin(time * .009) * .045 : 0)),
    ));
    const progress = pickup ? THREE.MathUtils.clamp((time - pickup.startedAt!) / 620, 0, 1) : 1;
    const eased = THREE.MathUtils.smoothstep(progress, 0, 1);
    model.position.copy(target);
    model.quaternion.copy(rotation);
    model.scale.setScalar(.72);
    if (pickup) {
      model.position.lerpVectors(pickup.from, target, eased);
      model.position.y += Math.sin(progress * Math.PI) * .8;
      model.quaternion.slerpQuaternions(pickup.rotation, rotation, eased);
      model.scale.setScalar(THREE.MathUtils.lerp(pickup.scale, .72, eased));
      if (progress === 1) presentation.pickup = undefined;
    }
  }
}

function updateSwiftformVisual(group: THREE.Group, active: boolean) {
  const wasActive = group.userData.swiftformHologramActive === true;
  if (!active && !wasActive) return;
  const model = group.userData.character === 'magician'
    ? group.getObjectByName('LongHatLoganImportedModel') ?? group.getObjectByName('LongHatLoganBody')
    : group.getObjectByName('ObiWanImportedModel') ?? group.getObjectByName('ObiWanBody');
  if (model) applyCharacterHologram(model, active, characterHologramMaterials);
  group.userData.swiftformHologramActive = active;
  const oldGlow = group.getObjectByName('SwiftformGlow') as THREE.PointLight | undefined;
  if (oldGlow) oldGlow.intensity = 0;
}

function updateSpiritFormVisual(group: THREE.Group, active: boolean) {
  const body = group.getObjectByName('JohnBody');
  if (!body) return;
  const normal = group.userData.johnNormalAnimation as JohnAnimationState | undefined;
  const spirit = group.userData.johnSpiritAnimation as JohnAnimationState | undefined;
  const playerId = group.userData.playerId as PlayerId | undefined;
  if (playerId) {
    const player = gameState.players[playerId];
    const pending = pendingSpiritVisualAttack(playerId);
    active = spiritVisualDesired(
      active,
      player.hp <= 0,
      pending?.cardInstanceId,
      Boolean(pending),
      completedCombatVisualAttackId ?? undefined,
      johnSpiritAttackDefersNormalVisual(group, playerId),
    );
    if (active && johnRepentRaiseDefersSpiritVisual(group, playerId)) active = false;
  }
  // Combat damage updates game state while its reveal still covers the board.
  // Hold the currently displayed form until the same post-combat gate used by
  // death animations opens, then let the form transition begin.
  active = resolveSpiritVisualTarget(Boolean(group.userData.spiritVisualTarget), active, performance.now(), postCombatVisualNotBefore);
  if (spirit?.deathEndsAt !== undefined && playerId && gameState.players[playerId]?.hp > 0) {
    spirit.death?.stop(); spirit.deathEndsAt = undefined;
    spirit.actions.Idle.reset().play(); spirit.current = 'Idle';
  }
  const selected = active && spirit ? spirit : normal;
  group.userData.spiritVisualTarget = active;
  if (selected) {
    if (!spirit && normal) normal.model.visible = true;
    group.userData.johnAnimation = selected;
  }
  if (normal && spirit) {
    let glow = group.getObjectByName('SpiritFormGlow') as THREE.PointLight | undefined;
    if (!glow) { glow = new THREE.PointLight(0xffd84d, 0, 5); glow.name = 'SpiritFormGlow'; glow.position.set(0, 1.25, 0); group.add(glow); }
    applySpiritBlend(normal.model, spirit.model, body, group.userData.spiritVisualBlend ?? 0);
    return;
  }
  body.scale.setScalar(1);
  const bulk = group.getObjectByName('SpiritBulk');
  if (bulk) bulk.scale.set(active ? 1.2 : 1, active ? 1.08 : 1, active ? 1.16 : 1);
  const leftArm = group.getObjectByName('JohnArmLeft');
  const rightArm = group.getObjectByName('JohnArmRight');
  if (leftArm) {
    leftArm.rotation.z = active ? Math.PI / 2 : 0.16;
    leftArm.position.set(-0.57, active ? 1.34 : 1.04, 0);
  }
  if (rightArm) {
    rightArm.rotation.z = active ? -Math.PI / 2 : -0.4;
    rightArm.position.set(0.57, active ? 1.34 : 1.04, 0);
  }
  body.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return;
      if (!material.userData.spiritOriginal) material.userData.spiritOriginal = { transparent: material.transparent, opacity: material.opacity, depthWrite: material.depthWrite, emissive: material.emissive.getHex(), emissiveIntensity: material.emissiveIntensity };
      const original = material.userData.spiritOriginal as { transparent: boolean; opacity: number; depthWrite: boolean; emissive: number; emissiveIntensity: number };
      setJohnSpiritTransparency(material, active);
      material.emissive.setHex(active && !spirit ? 0xffd84d : original.emissive); material.emissiveIntensity = active && !spirit ? 1.25 : original.emissiveIntensity; material.needsUpdate = true;
    });
  });
  let glow = group.getObjectByName('SpiritFormGlow') as THREE.PointLight | undefined;
  if (!glow) { glow = new THREE.PointLight(0xffd84d, 0, 5); glow.name = 'SpiritFormGlow'; glow.position.set(0, 1.25, 0); group.add(glow); }
  glow.intensity = active ? 4.8 : 0;
}

function syncFearSigilVisual(group: THREE.Group, active: boolean) {
  let sigil = group.getObjectByName('SpectreFearSigil') as THREE.Group | undefined;
  if (!sigil) {
    sigil = new THREE.Group();
    sigil.name = 'SpectreFearSigil';
    const glowMaterial = new THREE.MeshBasicMaterial({ color: 0x8c72ff, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 10, 64), glowMaterial);
    outerRing.name = 'FearSigilOuterRing';
    outerRing.rotation.x = Math.PI / 2;
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.018, 8, 48), glowMaterial.clone());
    innerRing.name = 'FearSigilInnerRing';
    innerRing.rotation.x = Math.PI / 2;
    sigil.add(outerRing, innerRing);
    for (let index = 0; index < 12; index += 1) {
      const angle = index / 12 * Math.PI * 2;
      const rune = new THREE.Mesh(index % 3 === 0 ? new THREE.TetrahedronGeometry(0.075, 0) : new THREE.BoxGeometry(0.12, 0.025, 0.045), glowMaterial.clone());
      rune.name = `FearRune${index}`;
      rune.position.set(Math.cos(angle) * 0.72, 0, Math.sin(angle) * 0.72);
      rune.rotation.y = -angle;
      sigil.add(rune);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 12), new THREE.MeshBasicMaterial({ color: 0xd9d0ff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    core.name = 'FearSigilCore';
    core.scale.set(0.82, 0.42, 1);
    const light = new THREE.PointLight(0x765cff, 2.8, 3.6);
    light.name = 'FearSigilLight';
    sigil.add(core, light);
    group.add(sigil);
  }
  const character = group.userData.character as string | undefined;
  sigil.position.y = character === 'orkk' ? 3.35 : character === 'magician' ? 3.15 : character === 'wreckna' ? 2.9 : 2.7;
  sigil.visible = active;
}

function animateFearSigil(group: THREE.Group, time: number) {
  const sigil = group.getObjectByName('SpectreFearSigil') as THREE.Group | undefined;
  if (!sigil?.visible) return;
  sigil.rotation.y = time * 0.0011;
  const pulse = 1 + Math.sin(time * 0.006) * 0.09;
  sigil.scale.setScalar(pulse);
  const innerRing = sigil.getObjectByName('FearSigilInnerRing');
  if (innerRing) innerRing.rotation.z = -time * 0.0017;
  const light = sigil.getObjectByName('FearSigilLight') as THREE.PointLight | undefined;
  if (light) light.intensity = 2.5 + Math.sin(time * 0.009) * 0.8;
}

function distanceFromWorld(from: THREE.Vector3, to: THREE.Vector3) {
  return Math.max(Math.abs(from.x - to.x), Math.abs(from.z - to.z)) / 1.92;
}

function spectreAttackOriginForTarget(attacker: GameState['players'][PlayerId], target: Cell, cardId?: CardTypeId): 'spectre' | 'replica' | null {
  if (attacker.character !== 'spectre') return null;
  const selected = selection.getSnapshot().context.selection;
  const attackCardId = cardId ?? (selected.kind === 'attack' ? attacker.hand.find((card) => card.instanceId === selected.cardInstanceId)?.cardId : undefined);
  const candidates: Array<{ origin: 'spectre' | 'replica'; position: Cell; range: number }> = [
    { origin: 'spectre', position: attacker.position, range: effectiveAttackRange(gameState, attacker) },
    ...(!attacker.traitBlocked ? spectreReplicas(gameState, attacker.id).map((replica) => ({ origin: 'replica' as const, position: replica.position, range: 1 })) : []),
  ];
  return candidates.find(({ position, range }) => distance(position, target) <= range && (attackCardId !== 'dragon-claws' || distance(position, target) === 1) && hasLineOfSight(gameState, position, target) && canAttackTargetSquare(gameState, position, target))?.origin ?? null;
}

function selectedAttackCanReach(attacker: GameState['players'][PlayerId], selectedCard: GameState['players'][PlayerId]['hand'][number] | null | undefined, target: Cell): boolean {
  if (attacker.character === 'spectre') return Boolean(spectreAttackOriginForTarget(attacker, target, selectedCard?.cardId));
  return Boolean(selectedCard)
    && attackCardTargetInRange(gameState, attacker, selectedCard!.cardId, target)
    && hasLineOfSight(gameState, attacker.position, target)
    && canAttackTargetSquare(gameState, attacker.position, target);
}

function highlightCells() {
  targetHighlightsDirty = true;
  const lensTargets = lensAttackTargets(gameState);
  movementPreviewRoutes.clear();
  shieldPreviewRoutes.clear();
  if (gameState.phase === 'choosing-arm-da-wiz-target' && gameState.armDaWiz && canLocalAct(gameState.armDaWiz.casterId)) {
    for (const shield of gameState.objects.filter((object) => object.kind === 'orkk-shield' && object.ownerId === gameState.armDaWiz!.casterId)) {
      const recall = armDaWizPreview(gameState, shield.id);
      if (recall) shieldPreviewRoutes.set(shield.id, { kind: 'shield', recall,
        points: [shield.position, ...recall.path].map((cell) => worldPosition(cell).add(new THREE.Vector3(0, 0.16, 0))) });
    }
  }
  const selected = selection.getSnapshot().context.selection;
  const movementPlayerId = gameState.phase === 'double-jump' ? gameState.doubleJump!.playerId
    : (gameState.phase as string) === 'choosing-yamato-move' ? (gameState as GameState & { yamato?: { defenderId: PlayerId } }).yamato?.defenderId ?? gameState.activePlayerId
    : gameState.activePlayerId;
  const actor = gameState.players[movementPlayerId];
  const activePlayer = gameState.players[gameState.activePlayerId];
  const selectedCard = (selected.kind === 'attack' || selected.kind === 'perk') ? activePlayer.hand.find((card) => card.instanceId === selected.cardInstanceId) : null;
  cellMeshes.forEach((mesh) => {
    const cell = mesh.userData.cell as Cell;
    if (gameState.phase === 'choosing-ray-of-fire-square') {
      const valid = canLocalAct(actor.id) && rayOfFirePath(gameState, actor.id, cell) !== null;
      if (valid) movementPreviewRoutes.set(mesh, { kind: 'ability', command: { type: 'ray-of-fire-square', playerId: actor.id, to: cell } });
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.emissive.set(valid ? 0xff6622 : 0x000000); material.emissiveIntensity = valid ? .8 : 0;
      return;
    }
    if (gameState.lensPerk) {
      const casterId = gameState.lensPerk.casterId;
      const valid = canLocalAct(casterId) && (gameState.phase === 'choosing-lens-square' ? lensSummonSquareEligible(gameState, casterId, cell) : lensPushSquareEligible(gameState, casterId, cell));
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.emissive.set(valid ? 0xffd45a : 0x000000); material.emissiveIntensity = valid ? .8 : 0;
      return;
    }
    const pyrodashHeading = canLocalAct(actor.id) ? pyrodashDirectionAt(gameState, cell) : undefined;
    const lensTargetValid = Boolean(gameState.lensSelection && canLocalAct(gameState.lensSelection.playerId) && lensTargets.some((body) => cellLabel(body.position) === cellLabel(cell)));
    const playerOnCell = Object.values(gameState.players).find((player) => player.hp > 0 && player.position.x === cell.x && player.position.y === cell.y);
    const objectsOnCell = gameState.objects.filter((object) => object.position.x === cell.x && object.position.y === cell.y);
    const objectOnCell = objectsOnCell[0];
    const movableObjectOnCell = Boolean(objectOnCell) && !isFixedWallObject(objectOnCell!);
    const replicaOnCell = objectOnCell?.kind === 'spectre-replica' ? objectOnCell : null;
    const replicaOwnerOnCell = replicaOnCell?.ownerId ? gameState.players[replicaOnCell.ownerId] : null;
    const enemyBodyOwnerOnCell = playerOnCell ?? replicaOwnerOnCell;
    const occupiedByPlayer = Boolean(playerOnCell && playerOnCell.id !== actor.id);
    const occupiedByObject = Boolean(objectOnCell);
    const occupiedByEnemy = occupiedByPlayer || occupiedByObject;
    const specialSteps = gameState.phase === 'double-jump' ? (gameState.doubleJump?.stepsRemaining ?? 0) : (gameState.danceThrough?.stepsRemaining ?? 0);
    const diagonalBlocked = diagonalMovementBlockedByObject(gameState, actor.position, cell);
    const forbiddenSlideAscent = isForbiddenSlideAscent(gameState, actor.position, cell);
    const forbiddenTraversalAscent = isForbiddenSlideAscentForPlayer(gameState, actor, actor.position, cell);
    const yamatoMoveValid = (gameState.phase as string) === 'choosing-yamato-move' && distance(actor.position, cell) === 1 && !occupiedByEnemy && !diagonalBlocked && !forbiddenSlideAscent;
    const danceValid = gameState.phase === 'dance-through' && distance(actor.position, cell) === 1 && !forbiddenTraversalAscent && (!occupiedByEnemy || specialSteps > 1);
    const doubleJumpValid = gameState.phase === 'double-jump' && distance(actor.position, cell) === 1 && !diagonalBlocked && !forbiddenTraversalAscent && (!occupiedByEnemy || specialSteps > 1);
    const shizzleStepValid = gameState.phase === 'shizzle-move' && distance(actor.position, cell) === 1 && !forbiddenTraversalAscent && (!occupiedByObject || (gameState.shizzle?.stepsRemaining ?? 0) > 1) && (!occupiedByPlayer || (gameState.shizzle?.stepsRemaining ?? 0) > 1);
    const regularPath = movementPath(gameState, actor, cell);
    const regularDistance = movementCost(gameState, actor, regularPath);
    const swiftformPassSquare = occupiedByPlayer && actor.swiftformCanPassEnemies && regularDistance < actor.movementRemaining;
    const spiritPassSquare = (occupiedByPlayer || occupiedByObject) && actor.spiritForm && regularDistance <= actor.movementRemaining;
    const shadowBoxDestination = actor.character === 'spectre' && objectOnCell?.kind === 'wooden-box' && regularPath.length > 0 && isSpectreShadowTrailCell(gameState, actor, cell);
    const shadowTransitDestination = actor.character === 'spectre' && isSpectreShadowTrailCell(gameState, actor, cell) && (occupiedByPlayer || Boolean(objectOnCell && objectOnCell.kind !== 'wooden-box'));
    const currentWrecknaTomb = actor.wrecknaInsideTombId ? gameState.objects.find((object) => object.id === actor.wrecknaInsideTombId && object.kind === 'tomb') : null;
    const freeTombTransfer = actor.character === 'wreckna' && Boolean(currentWrecknaTomb) && objectOnCell?.kind === 'tomb' && objectOnCell.id !== currentWrecknaTomb!.id && distance(currentWrecknaTomb!.position, cell) === 1;
    const wrecknaTombEntry = actor.character === 'wreckna' && objectOnCell?.kind === 'tomb' && distance(actor.position, cell) === 1 && (actor.movementRemaining >= 2 || freeTombTransfer);
    const regularValid = (objectOnCell?.kind !== 'pipe-button' || (actor.spiritForm && !actor.traitBlocked)) && gameState.phase !== 'dance-through' && gameState.phase !== 'double-jump' && (!occupiedByObject || spiritPassSquare || wrecknaTombEntry || shadowBoxDestination || shadowTransitDestination) && (!occupiedByPlayer || swiftformPassSquare || spiritPassSquare || shadowTransitDestination) && (freeTombTransfer || (regularPath.length >= 1 && (wrecknaTombEntry ? actor.movementRemaining >= 2 : regularDistance <= actor.movementRemaining)));
    const force = gameState.forceThrow;
    const forceTarget = force?.targetKind === 'player' ? gameState.players[force.targetId as PlayerId] : gameState.objects.find((object) => object.id === force?.targetId);
    const forceDx = forceTarget ? cell.x - forceTarget.position.x : 0; const forceDy = forceTarget ? cell.y - forceTarget.position.y : 0;
    const awayX = forceTarget ? forceTarget.position.x - gameState.players[force!.casterId].position.x : 0; const awayY = forceTarget ? forceTarget.position.y - gameState.players[force!.casterId].position.y : 0;
    const forceDirectionDistance = Math.max(Math.abs(forceDx), Math.abs(forceDy));
    const forceDirectionLinear = forceDx === 0 || forceDy === 0 || Math.abs(forceDx) === Math.abs(forceDy);
    const forceDirectionValid = gameState.phase === 'choosing-force-throw-direction' && forceDirectionDistance >= 1 && forceDirectionDistance <= (force?.distance ?? 0) && forceDirectionLinear && forceDx * awayX + forceDy * awayY >= 0;
    const magic = gameState.magicHand;
    const magicDirectionValid = magicHandDestinationValid(gameState, cell);
    const forceCollisionWarning = forceDirectionValid && Object.values(gameState.players).some((player) => player.position.x === cell.x && player.position.y === cell.y);
    const kykTarget = gameState.phase === 'choosing-kyk-direction' && gameState.forceThrow?.targetKind && gameState.forceThrow.targetId
      ? (gameState.forceThrow.targetKind === 'object' ? gameState.objects.find((object) => object.id === gameState.forceThrow!.targetId) : gameState.players[gameState.forceThrow.targetId as PlayerId])
      : null;
    const kykDirectionValid = Boolean(kykTarget) && kykDirectionAllowed(gameState.players[gameState.forceThrow!.casterId].position, kykTarget!.position, cell);
    const arkane = gameState.arkaneArow;
    const arkaneValid = gameState.phase === 'choosing-arkane-arow-target' && Boolean(arkane) && arkaneArowPath(gameState, gameState.players[arkane!.casterId], cell, arkane!.range).length > 0;
    const shadow = (gameState as any).spectreShadow as { casterId: PlayerId; originPosition?: Cell } | undefined;
    const shadowOrigin = shadow ? shadow.originPosition ?? gameState.players[shadow.casterId].position : null;
    const shadowDx = shadowOrigin ? cell.x - shadowOrigin.x : 0; const shadowDy = shadowOrigin ? cell.y - shadowOrigin.y : 0;
    const shadowDirectionValid = gameState.phase === 'choosing-arkane-arow-target' && Boolean(shadowOrigin) && (shadowDx !== 0 || shadowDy !== 0)
      && (shadowDx === 0 || shadowDy === 0 || Math.abs(shadowDx) === Math.abs(shadowDy));
    const teleportCaster = gameState.phase === 'choosing-preparation-teleport' ? gameState.players[gameState.preparation!.casterId]
      : gameState.phase === 'choosing-blink-teleport' ? gameState.players[gameState.pendingAttack!.defenderId]
      : gameState.phase === 'choosing-portal-target' ? gameState.players[(gameState as any).portal.casterId as PlayerId]
      : null;
    const preparationValid = gameState.phase === 'choosing-preparation-teleport' && Boolean(teleportCaster) && Boolean(objectOnCell) && !isFixedWallObject(objectOnCell!) && hasLineOfSight(gameState, teleportCaster!.position, cell);
    const teleportDestinationValid = (gameState.phase === 'choosing-portal-target' || gameState.phase === 'choosing-blink-teleport') && Boolean(teleportCaster) && !playerOnCell && !occupiedByObject
      && hasLineOfSight(gameState, teleportCaster!.position, cell);
    const shizzle = gameState.shizzle;
    const shizzleDx = cell.x - actor.position.x; const shizzleDy = cell.y - actor.position.y;
    const shizzleDistance = Math.max(Math.abs(shizzleDx), Math.abs(shizzleDy));
    const shizzleLinear = shizzleDx === 0 || shizzleDy === 0 || Math.abs(shizzleDx) === Math.abs(shizzleDy);
    const shizzleAscentBlocked = gameState.phase === 'choosing-shizzle-destination' && shizzleLinear && Array.from({ length: shizzleDistance }, (_, index) => ({ x: actor.position.x + Math.sign(shizzleDx) * (index + 1), y: actor.position.y + Math.sign(shizzleDy) * (index + 1) })).some((position, index, path) => isForbiddenSlideAscentForPlayer(gameState, actor, index === 0 ? actor.position : path[index - 1], position));
    const shizzleDestinationValid = gameState.phase === 'choosing-shizzle-destination' && shizzleDistance >= 1 && shizzleDistance <= (shizzle?.stepsRemaining ?? 0) && shizzleLinear && !shizzleAscentBlocked && !occupiedByPlayer && !occupiedByObject;
    const boxTeleportValid = Boolean(selectedTestObjectId) && !occupiedByPlayer && !occupiedByObject;
    const guardianPending = (gameState as GameState & { spiritGuardian?: { casterId: PlayerId; level: number } | null }).spiritGuardian;
    const spectrePlacement = (gameState as any).spectreReplicaPlacement as { casterId: PlayerId; range: number; origin?: Cell; source?: 'replicate' | 'split' } | undefined;
    const replacingOwnReplica = spectrePlacement?.source === 'replicate' && objectOnCell?.kind === 'spectre-replica' && objectOnCell.ownerId === spectrePlacement.casterId;
    const replicaCanUseBox = spectrePlacement?.source === 'replicate' && objectsOnCell.every((object) => object.kind === 'wooden-box' || (object.kind === 'spectre-replica' && object.ownerId === spectrePlacement.casterId));
    const guardianPlacementValid = gameState.phase === 'choosing-spirit-guardian-square' && !occupiedByPlayer && (!occupiedByObject || replacingOwnReplica || replicaCanUseBox) && (
      Boolean(guardianPending) && distance(gameState.players[guardianPending!.casterId].position, cell) <= effectiveAttackRange(gameState, gameState.players[guardianPending!.casterId])
      || Boolean(spectrePlacement) && distance(spectrePlacement!.origin ?? gameState.players[spectrePlacement!.casterId].position, cell) <= spectrePlacement!.range && hasReplicaPlacementLineOfSight(gameState, spectrePlacement!.origin ?? gameState.players[spectrePlacement!.casterId].position, cell, Boolean(gameState.players[spectrePlacement!.casterId].spectreOnBoxId) && !spectrePlacement!.origin)
    );
    const dakkoth = (gameState as GameState & { dakkoth?: { casterId: PlayerId } | null }).dakkoth;
    const dakkothCaster = dakkoth ? gameState.players[dakkoth.casterId] : null;
    const dakkothTombSquareValid = (gameState.phase as string) === 'choosing-dakkoth-tomb-square' && Boolean(dakkothCaster) && !occupiedByPlayer && !occupiedByObject
      && distance(dakkothCaster!.position, cell) <= effectiveAttackRange(gameState, dakkothCaster!);
    const sacrificeTomb = (gameState as GameState & { sacrificeTomb?: { casterId: PlayerId } | null }).sacrificeTomb;
    const sacrificeCaster = sacrificeTomb ? gameState.players[sacrificeTomb.casterId] : null;
    const sacrificeTombSquareValid = gameState.phase === 'choosing-sacrifice-tomb-square' && Boolean(sacrificeCaster) && !occupiedByPlayer && !occupiedByObject
      && wrecknaPerkTargetInRange(gameState, sacrificeCaster!, cell);
    const shadowBarter = (gameState as GameState & { shadowBarter?: { attackerId: PlayerId } | null }).shadowBarter;
    const shadowBarterCaster = shadowBarter ? gameState.players[shadowBarter.attackerId] : null;
    const shadowBarterTombSquareValid = gameState.phase === 'choosing-shadow-barter-tomb-square' && Boolean(shadowBarterCaster) && !occupiedByPlayer && !occupiedByObject
      && wrecknaPerkTargetInRange(gameState, shadowBarterCaster!, cell);
    const attackableObject = Boolean(objectOnCell) && (selectedCard?.cardId === 'moonlight' || !isFixedWallObject(objectOnCell!));
    const playerOnCellIsEntombed = Boolean(playerOnCell?.wrecknaInsideTombId && gameState.objects.some((object) => object.id === playerOnCell.wrecknaInsideTombId && object.kind === 'tomb'));
    const attackTargetReachable = selectedAttackCanReach(activePlayer, selectedCard, cell);
    const attackTargetValid = selected.kind === 'attack' && gameState.phase === 'active' && ((Boolean(playerOnCell) && playerOnCell!.id !== activePlayer.id && !playerOnCellIsEntombed) || (attackableObject && !(objectOnCell!.kind === 'spectre-replica' && objectOnCell!.ownerId === activePlayer.id)))
      && attackTargetReachable;
    const forceTargetValid = gameState.phase === 'choosing-force-throw-target' && Boolean(force) && distance(gameState.players[force!.casterId].position, cell) <= force!.targetRange
      && (movableObjectOnCell || (force!.level >= 3 && Boolean(playerOnCell) && playerOnCell!.id !== force!.casterId && hasLineOfSight(gameState, gameState.players[force!.casterId].position, cell)));
    const pullTargetValid = gameState.phase === 'choosing-force-pull-target' && Boolean(gameState.forcePull) && distance(gameState.players[gameState.forcePull!.casterId].position, cell) <= gameState.forcePull!.targetRange
      && (movableObjectOnCell || (Boolean(playerOnCell) && playerOnCell!.id !== gameState.forcePull!.casterId && hasLineOfSight(gameState, gameState.players[gameState.forcePull!.casterId].position, cell)));
    const magicTargetValid = gameState.phase === 'choosing-magic-hand-target' && Boolean(magic)
      && (magic!.level >= 2 || distance(gameState.players[magic!.casterId].position, cell) <= 5)
      && (movableObjectOnCell || (magic!.level >= 3 && Boolean(playerOnCell) && playerOnCell!.id !== magic!.casterId));
    const mindBlast = (gameState as typeof gameState & { mindBlast?: { casterId: PlayerId; level: number } | null }).mindBlast;
    const positionalEnemyBody = enemyBodyOwnerOnCell ? { ...enemyBodyOwnerOnCell, position: cell } : null;
    const arcaneTargetValid = gameState.phase === 'choosing-arcane-missle-target' && Boolean(gameState.arcaneMissle) && Boolean(positionalEnemyBody) && positionalEnemyBody!.id !== gameState.arcaneMissle!.casterId
      && (mindBlast ? mindBlastCanTarget(gameState, gameState.players[mindBlast.casterId], positionalEnemyBody!) : Boolean(arcaneMisslePath(gameState, gameState.players[gameState.arcaneMissle!.casterId], positionalEnemyBody!, gameState.arcaneMissle!.level)));
    const chainTargetValid = gameState.phase === 'choosing-chain-lightning-target' && Boolean(gameState.chainLightning)
      && (objectsOnCell.some((object) => chainLightningCanTarget(gameState, gameState.chainLightning!.casterId, object.id, 'object'))
        || Boolean(playerOnCell && chainLightningCanTarget(gameState, gameState.chainLightning!.casterId, playerOnCell.id, 'player')));
    const fireball = (gameState as any).fireball as { casterId: PlayerId; source?: 'fireball' | 'firebolt' } | undefined;
    const fireballRange = 3;
    const fireballTargetValid = gameState.phase === 'choosing-fireball-target' && Boolean(fireball) && Boolean(positionalEnemyBody) && positionalEnemyBody!.id !== fireball!.casterId
      && distance(gameState.players[fireball!.casterId].position, cell) <= fireballRange && hasLineOfSight(gameState, gameState.players[fireball!.casterId].position, cell);
    const boomerangTargetValid = gameState.phase === 'choosing-boomerang-target' && Boolean(gameState.boomerang) && Boolean(positionalEnemyBody) && positionalEnemyBody!.id !== gameState.boomerang!.casterId
      && distance(gameState.players[gameState.boomerang!.casterId].position, cell) <= 3;
    const armTargetValid = objectsOnCell.some((object) => shieldPreviewRoutes.has(object.id));
    const shieldPreview = objectsOnCell.map((object) => shieldPreviewRoutes.get(object.id)).find(Boolean);
    if (shieldPreview) movementPreviewRoutes.set(mesh, shieldPreview);
    const testPhylacteryPending = (gameState as GameState & { testPhylactery?: { casterId: PlayerId; sacrificeEnemyId?: PlayerId } | null }).testPhylactery;
    const testPhylacteryCaster = testPhylacteryPending ? gameState.players[testPhylacteryPending.casterId] : null;
    const testPhylacteryTargetValid = gameState.phase === 'choosing-test-phylactery-target' && Boolean(testPhylacteryCaster) && Boolean(objectOnCell) && !objectOnCell!.phylacteryType && !isFixedWallObject(objectOnCell!) && objectOnCell!.kind !== 'spirit-guardian' && objectOnCell!.kind !== 'orkk-shield'
      && wrecknaPerkTargetInRange(gameState, testPhylacteryCaster!, cell);
    const lichdom = (gameState as GameState & { lichdom?: { casterId: PlayerId } | null }).lichdom;
    const lichdomCaster = lichdom ? gameState.players[lichdom.casterId] : null;
    const lichdomTargetValid = gameState.phase === 'choosing-lichdom-target' && Boolean(lichdomCaster) && Boolean(objectOnCell) && !objectOnCell!.phylacteryType && !isFixedWallObject(objectOnCell!) && objectOnCell!.kind !== 'spirit-guardian' && objectOnCell!.kind !== 'orkk-shield' && wrecknaPerkTargetInRange(gameState, lichdomCaster!, cell);
    const phylacteryReplacement = (gameState as GameState & { wrecknaPhylacteryChoice?: { casterId: PlayerId } | null }).wrecknaPhylacteryChoice;
    const phylacteryReplacementValid = (gameState.phase as string) === 'choosing-wreckna-phylactery-replace' && Boolean(phylacteryReplacement) && objectOnCell?.phylacteryOwnerId === phylacteryReplacement?.casterId && Boolean(objectOnCell?.phylacteryType);
    const dakkothTombSacrificeValid = (gameState.phase as string) === 'choosing-dakkoth-tomb-sacrifice' && Boolean(dakkothCaster) && objectOnCell?.kind === 'tomb' && objectOnCell.ownerId === dakkoth?.casterId && wrecknaPerkTargetInRange(gameState, dakkothCaster!, cell);
    const dakkothPhylacteryTargetValid = (gameState.phase as string) === 'choosing-dakkoth-phylactery-target' && Boolean(dakkothCaster) && Boolean(objectOnCell) && !objectOnCell!.phylacteryType && !isFixedWallObject(objectOnCell!) && objectOnCell!.kind !== 'spirit-guardian' && objectOnCell!.kind !== 'orkk-shield' && wrecknaPerkTargetInRange(gameState, dakkothCaster!, cell);
    const necronomicon = (gameState as GameState & { necronomicon?: { casterId: PlayerId } | null }).necronomicon;
    const necronomiconCaster = necronomicon ? gameState.players[necronomicon.casterId] : null;
    const necronomiconTombTargetValid = (gameState.phase as string) === 'choosing-necronomicon-tomb' && Boolean(necronomiconCaster) && objectOnCell?.kind === 'tomb' && !objectOnCell.phylacteryType && wrecknaPerkTargetInRange(gameState, necronomiconCaster!, cell);
    const sap = (gameState as GameState & { sap?: { casterId: PlayerId; range: number } | null }).sap;
    const sapCaster = sap ? gameState.players[sap.casterId] : null;
    const sapTargetValid = (gameState.phase as string) === 'choosing-sap-target' && Boolean(sapCaster) && Boolean(positionalEnemyBody) && positionalEnemyBody!.id !== sap!.casterId
      && canLocalAct(sap!.casterId) && wrecknaPerkTargetInRange(gameState, sapCaster!, cell, sap!.range);
    const decay = (gameState as GameState & { decay?: { casterId: PlayerId } | null }).decay;
    const decayCaster = decay ? gameState.players[decay.casterId] : null;
    const decayTargetValid = (gameState.phase as string) === 'choosing-decay-target' && Boolean(decayCaster) && Boolean(positionalEnemyBody) && positionalEnemyBody!.id !== decay!.casterId
      && canLocalAct(decay!.casterId) && wrecknaPerkTargetInRange(gameState, decayCaster!, cell);
    const kykTargetValid = gameState.phase === 'choosing-kyk-target' && Boolean(force) && ((Boolean(objectOnCell) && !isFixedWallObject(objectOnCell!)) || (Boolean(playerOnCell) && playerOnCell!.id !== force!.casterId)) && distance(gameState.players[force!.casterId].position, cell) === 1;
    if (canLocalAct(actingPlayer())) {
      let command: GameCommand | undefined;
      if (pullTargetValid) command = { type: 'force-pull-target', playerId: gameState.forcePull!.casterId, targetKind: movableObjectOnCell ? 'object' : 'player', targetId: movableObjectOnCell ? objectOnCell!.id : playerOnCell!.id };
      else if (arcaneTargetValid && !mindBlast) command = { type: 'arcane-missle-target', playerId: gameState.arcaneMissle!.casterId, targetKind: playerOnCell ? 'player' : 'replica', targetId: playerOnCell?.id ?? replicaOnCell!.id };
      else if (chainTargetValid) command = { type: 'chain-lightning-target', playerId: gameState.chainLightning!.casterId, targetKind: objectOnCell ? 'object' : 'player', targetId: objectOnCell?.id ?? playerOnCell!.id };
      else if (kykDirectionValid) command = { type: 'kyk-direction', playerId: force!.casterId, to: cell };
      else if (arkaneValid) command = { type: 'arkane-arow-target', playerId: arkane!.casterId, to: cell };
      else if (fireballTargetValid) command = { type: 'fireball-target', playerId: fireball!.casterId, targetKind: playerOnCell ? 'player' : 'replica', targetId: playerOnCell?.id ?? replicaOnCell!.id };
      else if (attackTargetValid && selected.kind === 'attack' && (selectedCard?.cardId === 'moonlight' || selectedCard?.cardId === 'shield-bash' || selectedCard?.cardId === 'knee-blast') && objectOnCell && !playerOnCell) command = { type: 'attack', playerId: activePlayer.id, cardInstanceId: selected.cardInstanceId, targetId: objectOnCell.id, targetKind: 'object' };
      if (command) movementPreviewRoutes.set(mesh, { kind: 'ability', command });
    }
    const targetSquareValid = attackTargetValid || forceTargetValid || pullTargetValid || magicTargetValid || arcaneTargetValid || chainTargetValid || fireballTargetValid || boomerangTargetValid || armTargetValid || testPhylacteryTargetValid || lichdomTargetValid || phylacteryReplacementValid || dakkothTombSacrificeValid || dakkothPhylacteryTargetValid || necronomiconTombTargetValid || sapTargetValid || decayTargetValid || kykTargetValid;
    const valid = gameState.phase === 'choosing-lens-target' ? lensTargetValid : gameState.phase === 'choosing-pyrodash-direction' ? Boolean(pyrodashHeading) : yamatoMoveValid || (selected.kind === 'move' && (danceValid || doubleJumpValid || shizzleStepValid || regularValid)) || forceDirectionValid || magicDirectionValid || kykDirectionValid || arkaneValid || shadowDirectionValid || preparationValid || teleportDestinationValid || shizzleDestinationValid || boxTeleportValid || guardianPlacementValid || dakkothTombSquareValid || sacrificeTombSquareValid || shadowBarterTombSquareValid || targetSquareValid;
    const material = mesh.material as THREE.MeshStandardMaterial;
    const highlightColor = gameState.phase === 'choosing-lens-target' ? (lensTargetValid ? 0xffd45a : 0x000000) : gameState.phase === 'choosing-pyrodash-direction' ? (pyrodashHeading ? (pyrodashHeading.x && pyrodashHeading.y ? 0x557dff : 0xff4964) : 0x000000) : forceCollisionWarning ? 0xff2638 : guardianPlacementValid || dakkothTombSquareValid || sacrificeTombSquareValid || shadowBarterTombSquareValid ? 0xffd45a : targetSquareValid ? 0xffb52e : kykDirectionValid ? 0xffb52e : arkaneValid || shadowDirectionValid ? 0xffb52e : teleportDestinationValid ? 0x70f5ff : boxTeleportValid ? 0x45c8ff : valid ? 0x19d3a2 : 0x000000;
    const regularMovementPhase = gameState.phase === 'active' || gameState.phase === 'dashing';
    const stepMovementValid = danceValid || doubleJumpValid || shizzleStepValid || yamatoMoveValid;
    if (highlightColor === 0x19d3a2 && canLocalAct(actor.id)
      && (yamatoMoveValid || shizzleDestinationValid || (selected.kind === 'move' && (stepMovementValid || (regularMovementPhase && regularValid))))) {
      const route = shizzleDestinationValid
        ? Array.from({ length: shizzleDistance }, (_, index) => ({ x: actor.position.x + Math.sign(shizzleDx) * (index + 1), y: actor.position.y + Math.sign(shizzleDy) * (index + 1) }))
        : stepMovementValid || freeTombTransfer ? [cell] : regularPath;
      movementPreviewRoutes.set(mesh, {
        points: [actor.position, ...route].map((position) => worldPosition(position).add(new THREE.Vector3(0, 0.16, 0))),
        cost: regularMovementPhase ? freeTombTransfer ? 0 : wrecknaTombEntry ? 2 : regularDistance : 0,
        command: { type: yamatoMoveValid ? 'yamato-move' : shizzleDestinationValid ? 'shizzle-destination' : 'move', playerId: actor.id, to: cell },
      });
    }
    material.emissive.set(highlightColor); material.emissiveIntensity = gameState.phase === 'choosing-lens-target' ? (lensTargetValid ? .8 : 0) : gameState.phase === 'choosing-pyrodash-direction' ? (pyrodashHeading ? .8 : 0) : forceCollisionWarning ? 0.9 : guardianPlacementValid || dakkothTombSquareValid || sacrificeTombSquareValid || shadowBarterTombSquareValid ? 0.72 : targetSquareValid ? 0.68 : kykDirectionValid ? 0.7 : arkaneValid || shadowDirectionValid ? 0.62 : teleportDestinationValid ? 0.72 : boxTeleportValid ? 0.7 : valid ? 0.38 : 0;
    const slideRamp = mesh.getObjectByName('SlideDirectionArrow')?.parent;
    if (slideRamp) {
      slideRamp.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        if (child.name === 'SlideDirectionArrow') {
          const arrowMaterial = child.material as THREE.MeshBasicMaterial;
          arrowMaterial.color.setHex(valid ? highlightColor : 0x67e8d1);
          arrowMaterial.opacity = valid ? 1 : 0.9;
          arrowMaterial.needsUpdate = true;
          return;
        }
        if (!(child.material instanceof THREE.MeshStandardMaterial)) return;
        child.material.emissive.setHex(highlightColor);
        child.material.emissiveIntensity = valid ? Math.max(0.42, material.emissiveIntensity) : 0;
        child.material.needsUpdate = true;
      });
    }
    const tombHighlight = mesh.userData.tombHighlight as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
    if (tombHighlight) {
      tombHighlight.visible = valid;
      tombHighlight.material.color.setHex(highlightColor);
    }
  });
  updateTargetHighlights(performance.now());
  updateMovementPathPreview();
}

function updateMovementPathPreview() {
  let preview: MovementPreview | undefined;
  const showMovement = movementPreviewEnabled || movementPreviewAltKeys.size > 0;
  const wantsPreview = showMovement || shieldPreviewRoutes.size > 0 || [...movementPreviewRoutes.values()].some(entry => entry.kind === 'ability' || (entry.kind !== 'shield' && entry.command.type === 'shizzle-destination'));
  if (wantsPreview && boardPointerPosition && !cameraGrab && !touchCameraPan && !game.classList.contains('hidden') && movementPreviewRoutes.size > 0) {
    const rect = renderer.domElement.getBoundingClientRect();
    const { clientX, clientY } = boardPointerPosition;
    if (clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom) {
      pointer.set((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      // Only test tile surfaces: avoid CPU skinning character meshes during hover.
      const tile = raycaster.intersectObjects(cellMeshes, false)[0]?.object as THREE.Mesh | undefined;
      if (tile) preview = movementPreviewRoutes.get(tile);
      const hasAbilityPreview = [...movementPreviewRoutes.values()].some((entry) => entry.kind === 'ability');
      const bodyHit = hasAbilityPreview ? intersectBoardTargets(raycaster, [...dummyGroups.values(), ...objectGroups.values()])[0] : undefined;
      if (bodyHit) {
        const id = hitUserData<string>(bodyHit, 'objectId');
        const playerId = hitUserData<PlayerId>(bodyHit, 'playerId');
        const cell = (id ? gameState.objects.find((object) => object.id === id)?.position : undefined) ?? (playerId ? gameState.players[playerId]?.position : undefined);
        const bodyTile = cell && cellMeshes.find((entry) => cellLabel(entry.userData.cell) === cellLabel(cell));
        if (bodyTile && movementPreviewRoutes.has(bodyTile)) preview = movementPreviewRoutes.get(bodyTile);
      }
      if (shieldPreviewRoutes.size) {
        const shields = [...shieldPreviewRoutes.keys()].flatMap((id) => objectGroups.get(id) ? [objectGroups.get(id)!] : []);
        const hit = intersectBoardTargets(raycaster, shields)[0];
        const id = hit ? hitUserData<string>(hit, 'objectId') : undefined;
        if (id) preview = shieldPreviewRoutes.get(id);
      }
    }
  }
  if (preview?.kind !== 'shield' && preview?.kind !== 'ability' && !showMovement && preview?.command.type !== 'shizzle-destination') preview = undefined;
  movementPreviewGroup.visible = Boolean(preview);
  if (preview === movementPreviewRoute && movementPreviewLabels.length === 0) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const updateLabels = () => {
    for (const { element, position } of movementPreviewLabels) {
      const projected = position.clone().project(camera);
      element.hidden = !preview || projected.z < -1 || projected.z > 1;
      element.style.left = `${(projected.x + 1) * 0.5 * rect.width}px`;
      element.style.top = `${(1 - projected.y) * 0.5 * rect.height}px`;
    }
  };
  if (preview === movementPreviewRoute) { updateLabels(); return; }
  movementPreviewRoute = preview;
  for (const label of movementPreviewLabels.splice(0)) label.element.remove();
  for (const child of [...movementPreviewGroup.children]) {
    if (child instanceof THREE.Mesh) child.geometry.dispose();
    movementPreviewGroup.remove(child);
  }
  if (!preview) return;
  if (preview.kind === 'ability') {
    preview.forecast ??= forecastAbility(gameState, preview.command);
    if (!preview.forecast) return;
    for (const path of preview.forecast.paths) {
      if (path.length < 2) continue;
      const points = path.map((cell) => worldPosition(cell).add(new THREE.Vector3(0, 0.2, 0)));
      const curve = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < points.length; i++) curve.add(new THREE.LineCurve3(points[i - 1], points[i]));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 8), 0.035, 6, false), movementPreviewMaterial);
      mesh.renderOrder = 95; mesh.raycast = () => {}; movementPreviewGroup.add(mesh);
    }
    for (const effect of preview.forecast.effects) {
      const element = document.createElement('div');
      element.className = 'movement-preview-label collision'; element.textContent = effect.label;
      overheadStatusLayer.appendChild(element);
      movementPreviewLabels.push({ element, position: worldPosition(effect.cell).add(new THREE.Vector3(0, 1.5, 0)) });
      if (effect.destination) {
        const from = worldPosition(effect.cell).add(new THREE.Vector3(0, 0.22, 0));
        const to = worldPosition(effect.destination).add(new THREE.Vector3(0, 0.22, 0));
        const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 8, 0.035, 6, false), movementCollisionMaterial);
        mesh.renderOrder = 95; mesh.raycast = () => {}; movementPreviewGroup.add(mesh);
        const marker = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.34, 16), movementCollisionMaterial);
        marker.position.copy(to); marker.rotation.x = -Math.PI / 2; marker.renderOrder = 95; marker.raycast = () => {}; movementPreviewGroup.add(marker);
      }
    }
    updateLabels(); return;
  }
  if (preview.kind !== 'shield') {
    preview.forecast ??= forecastMovement(gameState, preview.command);
    if (!preview.forecast) { movementPreviewGroup.visible = false; return; }
  }
  const route = preview.kind === 'shield' ? preview.points
    : [preview.points[0], ...preview.forecast!.path.map((cell) => worldPosition(cell).add(new THREE.Vector3(0, 0.16, 0)))];
  if (route.length < 2) return;
  const addLabel = (text: string, position: THREE.Vector3, warning = false) => {
    const element = document.createElement('div');
    element.className = `movement-preview-label${warning ? ' collision' : ''}`;
    element.textContent = text;
    overheadStatusLayer.appendChild(element);
    movementPreviewLabels.push({ element, position: position.clone().add(new THREE.Vector3(0, 0.35, 0)) });
  };
  const addMesh = (geometry: THREE.BufferGeometry, warning = false) => {
    const mesh = new THREE.Mesh(geometry, warning ? movementCollisionMaterial : movementPreviewMaterial);
    mesh.renderOrder = 95;
    mesh.raycast = () => {}; // The preview must never intercept board clicks.
    movementPreviewGroup.add(mesh);
    return mesh;
  };
  if (preview.kind === 'shield') {
    for (let index = 1; index < route.length; index++) {
      const from = route[index - 1]; const to = route[index];
      const startHit = preview.recall.hits.some((hit) => hit.pathIndex + 1 === index - 1);
      const endHit = preview.recall.hits.some((hit) => hit.pathIndex + 1 === index);
      // Clip the orange portion to the tile footprint (1.72 wide), including diagonals.
      const tileFraction = Math.min(0.5, 0.86 / Math.max(Math.abs(to.x - from.x), Math.abs(to.z - from.z)));
      const cuts = [0, ...(startHit ? [tileFraction] : []), ...(endHit ? [1 - tileFraction] : []), 1];
      for (let part = 1; part < cuts.length; part++) {
        const midpoint = (cuts[part - 1] + cuts[part]) / 2;
        const damagingSection = (startHit && midpoint < tileFraction) || (endHit && midpoint > 1 - tileFraction);
        addMesh(new THREE.TubeGeometry(new THREE.LineCurve3(from.clone().lerp(to, cuts[part - 1]), from.clone().lerp(to, cuts[part])), 4, 0.035, 6, false), damagingSection);
      }
    }
  } else {
    const curve = new THREE.CurvePath<THREE.Vector3>();
    for (let index = 1; index < route.length; index++) curve.add(new THREE.LineCurve3(route[index - 1], route[index]));
    addMesh(new THREE.TubeGeometry(curve, Math.max(16, route.length * 8), 0.035, 6, false));
  }
  for (const point of route.slice(1, -1)) {
    const marker = addMesh(new THREE.SphereGeometry(0.075, 8, 6));
    marker.position.copy(point);
  }
  const end = route[route.length - 1];
  const direction = end.clone().sub(route[route.length - 2]).normalize();
  const arrow = addMesh(new THREE.ConeGeometry(0.15, 0.38, 10));
  arrow.position.copy(end).addScaledVector(direction, -0.19);
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  if (preview.kind === 'shield') {
    for (const hit of preview.recall.hits) {
      const point = route[hit.pathIndex + 1];
      const effects = [
        hit.destroysTomb ? 'Break Tomb' : '',
        hit.damage > 0 ? `−${hit.damage} HP` : '',
        hit.pulls ? 'Pull' : '',
      ];
      addLabel(effects.filter(Boolean).join(' · '), point, true);
      const ring = addMesh(new THREE.RingGeometry(0.26, 0.34, 16), true);
      ring.position.copy(point); ring.rotation.x = -Math.PI / 2;
    }
    updateLabels();
    return;
  }
  addLabel(`${preview.cost} MOV${preview.forecast!.collision ? ' · Blocked' : ''}`, end, preview.forecast!.collision);
  for (const effect of preview.forecast!.effects) {
    const from = worldPosition(effect.cell).add(new THREE.Vector3(0, 0.22, 0));
    addLabel(effect.label, from, true);
    const ring = addMesh(new THREE.RingGeometry(0.26, 0.34, 16), true);
    ring.position.copy(from); ring.rotation.x = -Math.PI / 2;
    if (effect.destination) {
      const to = worldPosition(effect.destination).add(new THREE.Vector3(0, 0.22, 0));
      addMesh(new THREE.TubeGeometry(new THREE.LineCurve3(from, to), 8, 0.025, 6, false), true);
    }
  }
  updateLabels();
}

function updateTargetHighlights(time: number) {
  const selected = selection.getSnapshot().context.selection;
  if (!targetHighlightsDirty && targetHighlightState === gameState && targetHighlightSelection === selected) {
    animateTargetHighlights(time);
    updateTargetCursor();
    return;
  }
  targetHighlightsDirty = false;
  targetHighlightState = gameState;
  targetHighlightSelection = selected;
  const lensTargets = gameState.lensSelection ? lensAttackTargets(gameState) : [];
  const attacker = gameState.players[gameState.activePlayerId];
  const canTarget = selected.kind === 'attack' && gameState.phase === 'active' && canLocalAct(attacker.id);
  const narrative = (gameState as GameStateWithNarrative).narrativeChoice;
  const narrativeTargetsOnBoard = gameState.phase === 'choosing-narrative-target' && narrative?.selectedEffect && canLocalAct(narrative.kazkaId)
    ? narrativeTargets(gameState, narrative.kazkaId, narrative.selectedEffect) : [];
  const selectedAttack = selected.kind === 'attack' ? attacker.hand.find((card) => card.instanceId === selected.cardInstanceId) : null;
  const pull = gameState.forcePull;
  const canPullTarget = gameState.phase === 'choosing-force-pull-target' && Boolean(pull) && canLocalAct(pull!.casterId);
  const canArmTarget = gameState.phase === 'choosing-arm-da-wiz-target' && Boolean(gameState.armDaWiz) && canLocalAct(gameState.armDaWiz!.casterId);
  const testPhylactery = (gameState as GameState & { testPhylactery?: { casterId: PlayerId } | null }).testPhylactery;
  const canTestPhylacteryTarget = gameState.phase === 'choosing-test-phylactery-target' && Boolean(testPhylactery) && canLocalAct(testPhylactery!.casterId);
  const wrecknaObjectTargeting = (() => {
    const extended = gameState as GameState & {
      lichdom?: { casterId: PlayerId } | null;
      dakkoth?: { casterId: PlayerId } | null;
      necronomicon?: { casterId: PlayerId } | null;
    };
    if (gameState.phase === 'choosing-lichdom-target') return extended.lichdom ?? null;
    if ((gameState.phase as string).startsWith('choosing-dakkoth-') && (gameState.phase as string) !== 'choosing-dakkoth-tomb-square') return extended.dakkoth ?? null;
    if ((gameState.phase as string) === 'choosing-necronomicon-tomb') return extended.necronomicon ?? null;
    return null;
  })();
  const canKykTarget = gameState.phase === 'choosing-kyk-target' && Boolean(gameState.forceThrow) && canLocalAct(gameState.forceThrow!.casterId);
  const arcane = gameState.arcaneMissle;
  const mindBlast = (gameState as typeof gameState & { mindBlast?: { casterId: PlayerId; level: number } | null }).mindBlast;
  const canArcaneTarget = gameState.phase === 'choosing-arcane-missle-target' && Boolean(arcane) && canLocalAct(arcane!.casterId);
  const chain = gameState.chainLightning;
  const canChainTarget = gameState.phase === 'choosing-chain-lightning-target' && Boolean(chain) && canLocalAct(chain!.casterId);
  const magic = gameState.magicHand;
  const canMagicTarget = gameState.phase === 'choosing-magic-hand-target' && Boolean(magic) && canLocalAct(magic!.casterId);
  const fireballTargeting = (gameState as any).fireball as { casterId: PlayerId } | undefined;
  const canFireballTarget = gameState.phase === 'choosing-fireball-target' && Boolean(fireballTargeting) && canLocalAct(fireballTargeting!.casterId);
  const shadow = (gameState as any).spectreShadow as { casterId: PlayerId } | undefined;
  const canShadowDirection = gameState.phase === 'choosing-arkane-arow-target' && Boolean(shadow) && canLocalAct(shadow!.casterId);
  const spectreOriginChoice = (gameState as any).spectrePerkOrigin as { casterId: PlayerId; perkId: 'shadow-dagger' | 'relocate' | 'devour'; origin: 'spectre' | 'replica'; replicaId: string | null } | undefined;
  const canSpectreOriginChoice = gameState.phase === 'choosing-spectre-perk-origin' && Boolean(spectreOriginChoice) && canLocalAct(spectreOriginChoice!.casterId);
  const sap = (gameState as GameState & { sap?: { casterId: PlayerId; range: number } | null }).sap;
  const canSapTarget = (gameState.phase as string) === 'choosing-sap-target' && Boolean(sap) && canLocalAct(sap!.casterId);
  const decay = (gameState as GameState & { decay?: { casterId: PlayerId } | null }).decay;
  const canDecayTarget = (gameState.phase as string) === 'choosing-decay-target' && Boolean(decay) && canLocalAct(decay!.casterId);
  dummyGroups.forEach((group, playerId) => {
    const target = gameState.players[playerId];
    if (target.hp <= 0) {
      const ring = group.getObjectByName('TargetRing') as THREE.Mesh | undefined;
      if (ring) ring.visible = false;
      return;
    }
    const targetIsEntombed = Boolean(target.wrecknaInsideTombId && gameState.objects.some((object) => object.id === target.wrecknaInsideTombId && object.kind === 'tomb'));
    const perkProtected = isShadowCloakedPerkTarget(gameState, 'player', playerId);
    const attackTargetReachable = canTarget && selectedAttackCanReach(attacker, selectedAttack, target.position);
    const validAttack = canTarget && playerId !== attacker.id && !targetIsEntombed && attackTargetReachable;
    const pullCaster = pull ? gameState.players[pull.casterId] : null;
    const validPull = canPullTarget && !perkProtected && playerId !== pull!.casterId && distance(pullCaster!.position, target.position) <= pull!.targetRange && hasLineOfSight(gameState, pullCaster!.position, target.position);
    const validArcane = canArcaneTarget && !perkProtected && playerId !== arcane!.casterId && (mindBlast ? mindBlastCanTarget(gameState, gameState.players[mindBlast.casterId], target) : Boolean(arcaneMisslePath(gameState, gameState.players[arcane!.casterId], target, arcane!.level)));
    const chainCaster = chain ? gameState.players[chain.casterId] : null;
    const validChain = canChainTarget && !perkProtected && playerId !== chain!.casterId && distance(chainCaster!.position, target.position) <= effectiveAttackRange(gameState, chainCaster!) && hasLineOfSight(gameState, chainCaster!.position, target.position);
    const magicCaster = magic ? gameState.players[magic.casterId] : null;
    const validMagic = canMagicTarget && !perkProtected && magic!.level >= 3 && playerId !== magic!.casterId && distance(magicCaster!.position, target.position) <= magicCaster!.attackRange && hasLineOfSight(gameState, magicCaster!.position, target.position);
    const sapCaster = sap ? gameState.players[sap.casterId] : null;
    const validSap = canSapTarget && !perkProtected && playerId !== sap!.casterId && wrecknaPerkTargetInRange(gameState, sapCaster!, target.position, sap!.range);
    const decayCaster = decay ? gameState.players[decay.casterId] : null;
    const validDecay = canDecayTarget && !perkProtected && playerId !== decay!.casterId && wrecknaPerkTargetInRange(gameState, decayCaster!, target.position);
    const validSpectreOrigin = canSpectreOriginChoice && spectreOriginChoice!.perkId === 'shadow-dagger' && playerId === spectreOriginChoice!.casterId;
    const validNarrative = narrativeTargetsOnBoard.includes(playerId);
    const validLensTarget = Boolean(gameState.lensSelection && canLocalAct(gameState.lensSelection.playerId) && lensTargets.some((body) => body.kind === 'player' && body.ownerId === playerId));
    const valid = validLensTarget || validAttack || validPull || validArcane || validChain || validMagic || validSap || validDecay || validSpectreOrigin || validNarrative;
    const ring = group.getObjectByName('TargetRing') as THREE.Mesh | undefined;
    if (!ring) return;
    const showRing = target.character === 'spectre' ? validLensTarget || validSpectreOrigin || validNarrative : valid;
    ring.visible = showRing;
    if (showRing) {
      const pulse = 1 + Math.sin(time * 0.006) * 0.08;
      ring.scale.setScalar(pulse);
      const selectedSpectreOrigin = validSpectreOrigin && spectreOriginChoice!.origin === 'spectre';
      const ringMaterial = ring.material as THREE.MeshBasicMaterial;
      if (target.character === 'spectre') ringMaterial.color.setHex(0x9b77ff);
      ringMaterial.opacity = validSpectreOrigin ? (selectedSpectreOrigin ? 0.96 : 0.34) : 0.68 + Math.sin(time * 0.006) * 0.22;
    }
  });
  objectGroups.forEach((group, objectId) => {
    const object = gameState.objects.find((entry) => entry.id === objectId);
    const validLensTarget = Boolean(gameState.lensSelection && canLocalAct(gameState.lensSelection.playerId) && lensTargets.some((body) => body.kind === 'replica' && body.id === objectId));
    const attackObjectReachable = canTarget && object && selectedAttackCanReach(attacker, selectedAttack, object.position);
    const validAttackObject = canTarget && Boolean(object) && (selectedAttack?.cardId === 'moonlight' || !isFixedWallObject(object!))
      && !(object!.kind === 'spectre-replica' && object!.ownerId === attacker.id) && Boolean(attackObjectReachable);
    const validShield = canArmTarget && shieldPreviewRoutes.has(objectId);
    const testPhylacteryCaster = testPhylactery ? gameState.players[testPhylactery.casterId] : null;
    const validTestPhylacteryObject = canTestPhylacteryTarget && Boolean(testPhylacteryCaster) && Boolean(object) && !object!.phylacteryType && !isFixedWallObject(object!) && object!.kind !== 'spirit-guardian' && object!.kind !== 'orkk-shield' && wrecknaPerkTargetInRange(gameState, testPhylacteryCaster!, object!.position);
    const wrecknaObjectCaster = wrecknaObjectTargeting ? gameState.players[wrecknaObjectTargeting.casterId] : null;
    const validWrecknaObject = Boolean(object && wrecknaObjectCaster && canLocalAct(wrecknaObjectCaster.id) && wrecknaPerkTargetInRange(gameState, wrecknaObjectCaster, object.position) && (
      (gameState.phase === 'choosing-lichdom-target' && !object.phylacteryType && !isFixedWallObject(object) && object.kind !== 'spirit-guardian' && object.kind !== 'orkk-shield')
      || ((gameState.phase as string) === 'choosing-dakkoth-tomb-sacrifice' && object.kind === 'tomb' && object.ownerId === wrecknaObjectCaster.id)
      || ((gameState.phase as string) === 'choosing-dakkoth-phylactery-target' && !object.phylacteryType && !isFixedWallObject(object) && object.kind !== 'spirit-guardian' && object.kind !== 'orkk-shield')
      || ((gameState.phase as string) === 'choosing-necronomicon-tomb' && object.kind === 'tomb' && !object.phylacteryType)
    ));
    const validReplacementPhylactery = (gameState.phase as string) === 'choosing-wreckna-phylactery-replace' && object?.phylacteryOwnerId === (gameState as GameState & { wrecknaPhylacteryChoice?: { casterId: PlayerId } | null }).wrecknaPhylacteryChoice?.casterId && Boolean(object?.phylacteryType);
    const validKykObject = canKykTarget && Boolean(object) && !isFixedWallObject(object!) && distance(object!.position, gameState.players[gameState.forceThrow!.casterId].position) === 1;
    const validMagicObject = canMagicTarget && Boolean(object) && !isFixedWallObject(object!) && (magic!.level >= 2 || distance(object!.position, gameState.players[magic!.casterId].position) <= 5);
    const replicaOwner = object?.kind === 'spectre-replica' && object.ownerId ? gameState.players[object.ownerId] : null;
    const replicaPerkProtected = Boolean(object && isShadowCloakedPerkTarget(gameState, 'object', object.id));
    const positionalReplicaOwner = replicaOwner && object ? { ...replicaOwner, position: object.position } : null;
    const validArcaneReplica = canArcaneTarget && Boolean(object && positionalReplicaOwner && replicaOwner!.id !== arcane!.casterId)
      && (mindBlast ? mindBlastCanTarget(gameState, gameState.players[mindBlast.casterId], positionalReplicaOwner!) : Boolean(arcaneMisslePath(gameState, gameState.players[arcane!.casterId], positionalReplicaOwner!, arcane!.level)));
    const validChainObject = canChainTarget && Boolean(object && chainLightningCanTarget(gameState, chain!.casterId, object.id, 'object'));
    const validFireballReplica = canFireballTarget && Boolean(object && replicaOwner && replicaOwner.id !== fireballTargeting!.casterId)
      && distance(gameState.players[fireballTargeting!.casterId].position, object!.position) <= 3 && hasLineOfSight(gameState, gameState.players[fireballTargeting!.casterId].position, object!.position);
    const validSapReplica = canSapTarget && Boolean(object && replicaOwner && replicaOwner.id !== sap!.casterId) && wrecknaPerkTargetInRange(gameState, gameState.players[sap!.casterId], object!.position, sap!.range);
    const validDecayReplica = canDecayTarget && Boolean(object && replicaOwner && replicaOwner.id !== decay!.casterId) && wrecknaPerkTargetInRange(gameState, gameState.players[decay!.casterId], object!.position);
    const validReplicaEffect = !replicaPerkProtected && (validArcaneReplica || validFireballReplica || validSapReplica || validDecayReplica);
    const validSpectreOriginObject = canSpectreOriginChoice && object?.kind === 'spectre-replica' && object.ownerId === spectreOriginChoice!.casterId;
    const selectedSpectreOriginObject = validSpectreOriginObject && spectreOriginChoice!.origin === 'replica' && spectreOriginChoice!.replicaId === objectId;
    const originRing = group.getObjectByName('TargetRing') as THREE.Mesh | undefined;
    if (originRing) {
      originRing.visible = validSpectreOriginObject || validLensTarget;
      if (validSpectreOriginObject) {
        (originRing.material as THREE.MeshBasicMaterial).opacity = selectedSpectreOriginObject ? 0.96 : 0.34;
        originRing.scale.setScalar(selectedSpectreOriginObject ? 1 + Math.sin(time * 0.006) * 0.08 : 1);
      }
    }
    group.traverse((child) => {
      if (!(child instanceof THREE.Mesh) || !(child.material instanceof THREE.MeshStandardMaterial)) return;
      child.material.emissive.set(validSpectreOriginObject ? 0x8b5cff : validLensTarget || validAttackObject || validShield || validTestPhylacteryObject || validWrecknaObject || validReplacementPhylactery || validKykObject || validMagicObject || validChainObject || validReplicaEffect ? 0xffb52e : 0x000000);
      child.material.emissiveIntensity = validSpectreOriginObject ? (selectedSpectreOriginObject ? 0.8 : 0.25) : validLensTarget || validAttackObject || validShield || validTestPhylacteryObject || validWrecknaObject || validReplacementPhylactery || validKykObject || validMagicObject || validChainObject || validReplicaEffect ? 0.55 : 0;
    });
  });
  targetCursorCrosshair = canTarget || canPullTarget || canArmTarget || canTestPhylacteryTarget || canKykTarget || canArcaneTarget || canChainTarget || canFireballTarget || canMagicTarget || canShadowDirection || canSpectreOriginChoice || canSapTarget || canDecayTarget || narrativeTargetsOnBoard.length > 0;
  updateTargetCursor();
}

/** Validity changes with state/selection; only ring pulsing needs frame updates. */
function animateTargetHighlights(time: number) {
  const choice = gameState.phase === 'choosing-spectre-perk-origin'
    ? (gameState as GameState & { spectrePerkOrigin?: { casterId: PlayerId; perkId: string; origin: string; replicaId: string | null } }).spectrePerkOrigin : undefined;
  for (const [id, group] of dummyGroups) {
    const ring = group.getObjectByName('TargetRing') as THREE.Mesh | undefined;
    if (!ring?.visible) continue;
    ring.scale.setScalar(1 + Math.sin(time * 0.006) * 0.08);
    (ring.material as THREE.MeshBasicMaterial).opacity = choice?.perkId === 'shadow-dagger' && choice.casterId === id
      ? choice.origin === 'spectre' ? 0.96 : 0.34
      : 0.68 + Math.sin(time * 0.006) * 0.22;
  }
  if (gameState.phase === 'choosing-spectre-perk-origin' && choice) {
    for (const [id, group] of objectGroups) {
      const ring = group.getObjectByName('TargetRing');
      if (ring?.visible) ring.scale.setScalar(choice.origin === 'replica' && choice.replicaId === id ? 1 + Math.sin(time * 0.006) * 0.08 : 1);
    }
  }
}

function updateTargetCursor() {
  const selected = selection.getSnapshot().context.selection;
  const quickAttackShortcutAvailable = selected.kind === 'none' || selected.kind === 'move';
  const hoveredQuickAttackTarget = quickAttackShortcutAvailable && !pendingQuickAttackTargetId ? quickAttackTargetAtPointer() : null;
  renderer.domElement.style.cursor = cameraGrab
    ? 'grabbing'
    : targetCursorCrosshair
      ? 'crosshair'
      : hoveredQuickAttackTarget ? ATTACK_SWORD_CURSOR : 'grab';
}


const quickAttackHoverBox = new THREE.Box3();
const quickAttackHoverPoint = new THREE.Vector3();
function quickAttackTargetAtPointer(): PlayerId | null {
  if (!boardPointerPosition || cameraGrab || gameState.phase !== 'active') return null;
  const rect = renderer.domElement.getBoundingClientRect();
  if (boardPointerPosition.clientX < rect.left || boardPointerPosition.clientX > rect.right || boardPointerPosition.clientY < rect.top || boardPointerPosition.clientY > rect.bottom) return null;
  pointer.set((boardPointerPosition.clientX - rect.left) / rect.width * 2 - 1, -(boardPointerPosition.clientY - rect.top) / rect.height * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  // Hover runs every frame, including camera movement. Mesh raycasting here
  // tests the entire arena and CPU-skins character triangles. Use inexpensive
  // character bounds for the cursor hint; onBoardClick still tests meshes.
  let playerId: PlayerId | null = null;
  let nearestDistance = Infinity;
  dummyGroups.forEach((character, id) => {
    if (!character.visible || gameState.players[id]?.hp <= 0) return;
    const { x, y, z } = character.position;
    const top = Math.max(y + 1, visibleCharacterTop(character));
    const radius = Math.max(0.55, (top - y) * 0.25);
    quickAttackHoverBox.min.set(x - radius, y, z - radius);
    quickAttackHoverBox.max.set(x + radius, top, z + radius);
    if (!raycaster.ray.intersectBox(quickAttackHoverBox, quickAttackHoverPoint)) return;
    const distance = raycaster.ray.origin.distanceToSquared(quickAttackHoverPoint);
    if (distance < nearestDistance) { nearestDistance = distance; playerId = id; }
  });
  return playerId && availableQuickAttackCards(playerId).length > 0 ? playerId : null;
}

function onBoardClick(event: MouseEvent) {
  if (!canLocalAct(interactionPlayer(gameState)) || hasPendingPerkChoice(gameState)) return;
  if (suppressTouchBoardSelection) return;
  if (suppressNextBoardClick) { suppressNextBoardClick = false; return; }
  if (event.button !== 0) return;
  if (pendingObjectAttackConfirmation) closeObjectAttackConfirmation();
  const hits = boardHitsAt(event.clientX, event.clientY);
  const selected = selection.getSnapshot().context.selection;
  if (gameState.phase === 'choosing-ray-of-fire-square') {
    const hit = hits.find((item) => item.object.userData.cell);
    const playerId = gameState.activePlayerId;
    if (hit && canLocalAct(playerId)) dispatch({ type: 'ray-of-fire-square', playerId, to: hit.object.userData.cell });
    return;
  }
  if (gameState.phase === 'choosing-lens-target' && gameState.lensSelection) {
    const targets = lensAttackTargets(gameState);
    const hitPlayer = hits.map((hit) => hitUserData<PlayerId>(hit, 'playerId')).find(Boolean);
    const hitObject = hits.map((hit) => hitUserData<string>(hit, 'objectId')).find(Boolean);
    const cellHit = hits.find((hit) => hit.object.userData.cell)?.object.userData.cell as Cell | undefined;
    const target = targets.find((body) => body.kind === 'player' && body.id === hitPlayer)
      ?? targets.find((body) => body.kind === 'replica' && body.id === hitObject)
      ?? (cellHit ? targets.find((body) => cellLabel(body.position) === cellLabel(cellHit)) : undefined);
    if (target && canLocalAct(gameState.lensSelection.playerId)) dispatch({ type: 'lens-target', playerId: gameState.lensSelection.playerId, targetId: target.id, targetKind: target.kind });
    return;
  }
  if (gameState.lensPerk) {
    const hit = hits.find((item) => item.object.userData.cell);
    const playerId = gameState.lensPerk.casterId;
    if (hit && canLocalAct(playerId)) dispatch({ type: gameState.phase === 'choosing-lens-square' ? 'lens-square' : 'lens-push', playerId, to: hit.object.userData.cell });
    return;
  }
  if (gameState.phase === 'choosing-pyrodash-direction' && gameState.pyrodash) {
    const dash = gameState.pyrodash;
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    const heading = cellHit ? pyrodashDirectionAt(gameState, cellHit.object.userData.cell) : undefined;
    if (heading && canLocalAct(dash.playerId)) dispatch({ type: 'pyrodash-direction', playerId: dash.playerId, dx: heading.x, dy: heading.y });
    return;
  }
  if (gameState.phase === 'active' && (selected.kind === 'none' || selected.kind === 'move')) {
    const quickAttackTarget = hits.map((hit) => hitUserData<PlayerId>(hit, 'playerId')).find(Boolean);
    if (quickAttackTarget && availableQuickAttackCards(quickAttackTarget).length > 0) {
      showQuickAttackPopup(event, quickAttackTarget);
      return;
    }
  }
  if (gameState.phase === 'choosing-narrative-target') {
    const pending = (gameState as GameStateWithNarrative).narrativeChoice;
    const targetId = hits.map((hit) => hitUserData<PlayerId>(hit, 'playerId')).find((id) => id && pending?.selectedEffect && narrativeTargets(gameState, pending.kazkaId, pending.selectedEffect).includes(id));
    if (pending?.selectedEffect && targetId && canLocalAct(pending.kazkaId)) dispatch({ type: 'narrative-choice', playerId: pending.kazkaId, effect: pending.selectedEffect, targetId });
  } else if (selectedTestObjectId) {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) {
      const objectId = selectedTestObjectId; selectedTestObjectId = null;
      dispatch({ type: 'debug-teleport-object', playerId: gameState.activePlayerId, objectId, to: cellHit.object.userData.cell });
    }
  } else if (gameState.phase === 'choosing-spectre-perk-origin') {
    const pending = (gameState as any).spectrePerkOrigin as { casterId: PlayerId; perkId: 'shadow-dagger' | 'relocate' | 'devour' } | undefined;
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const object = gameState.objects.find((entry) => entry.id === objectHit);
    if (pending?.perkId === 'shadow-dagger' && playerHit === pending.casterId) dispatch({ type: 'spectre-perk-origin-select', playerId: pending.casterId, origin: 'spectre', replicaId: null });
    else if (pending && object?.kind === 'spectre-replica' && object.ownerId === pending.casterId) dispatch({ type: 'spectre-perk-origin-select', playerId: pending.casterId, origin: 'replica', replicaId: object.id });
  } else if ((gameState.phase as string) === 'choosing-yamato-move') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    const yamato = (gameState as GameState & { yamato?: { defenderId: PlayerId } }).yamato;
    if (cellHit && yamato) dispatch({ type: 'yamato-move', playerId: yamato.defenderId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-base-placement') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) dispatch({ type: 'place-character', playerId: gameState.activePlayerId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-spirit-guardian-square') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    const spectrePlacement = (gameState as any).spectreReplicaPlacement as { casterId: PlayerId } | undefined;
    const guardian = (gameState as GameState & { spiritGuardian?: { casterId: PlayerId } }).spiritGuardian;
    if (cellHit && spectrePlacement) dispatch({ type: 'spectre-replica-square', playerId: spectrePlacement.casterId, to: cellHit.object.userData.cell });
    else if (cellHit && guardian) dispatch({ type: 'spirit-guardian-square', playerId: guardian.casterId, to: cellHit.object.userData.cell });
  } else if ((gameState.phase as string) === 'choosing-dakkoth-tomb-square') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    const dakkoth = (gameState as GameState & { dakkoth?: { casterId: PlayerId } | null }).dakkoth;
    if (cellHit && dakkoth) dispatch({ type: 'dakkoth-tomb-square', playerId: dakkoth.casterId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-sacrifice-tomb-square') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    const sacrificeTomb = (gameState as GameState & { sacrificeTomb?: { casterId: PlayerId } | null }).sacrificeTomb;
    if (cellHit && sacrificeTomb) dispatch({ type: 'sacrifice-tomb-square', playerId: sacrificeTomb.casterId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-shadow-barter-tomb-square') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    const shadowBarter = (gameState as GameState & { shadowBarter?: { attackerId: PlayerId } | null }).shadowBarter;
    if (cellHit && shadowBarter) dispatch({ type: 'shadow-barter-tomb-square', playerId: shadowBarter.attackerId, to: cellHit.object.userData.cell });
  } else if ((gameState.phase as string) === 'choosing-dakkoth-tomb-sacrifice') {
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const dakkoth = (gameState as GameState & { dakkoth?: { casterId: PlayerId } | null }).dakkoth;
    if (objectHit && dakkoth) dispatch({ type: 'dakkoth-tomb-sacrifice', playerId: dakkoth.casterId, objectId: objectHit });
  } else if ((gameState.phase as string) === 'choosing-dakkoth-phylactery-target') {
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const dakkoth = (gameState as GameState & { dakkoth?: { casterId: PlayerId } | null }).dakkoth;
    if (objectHit && dakkoth) dispatch({ type: 'dakkoth-phylactery-target', playerId: dakkoth.casterId, objectId: objectHit });
  } else if ((gameState.phase as string) === 'choosing-wreckna-phylactery-replace') {
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const choice = (gameState as GameState & { wrecknaPhylacteryChoice?: { casterId: PlayerId } | null }).wrecknaPhylacteryChoice;
    if (objectHit && choice) dispatch({ type: 'wreckna-phylactery-replace', playerId: choice.casterId, objectId: objectHit });
  } else if ((gameState.phase as string) === 'choosing-necronomicon-tomb') {
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const necronomicon = (gameState as GameState & { necronomicon?: { casterId: PlayerId } | null }).necronomicon;
    if (objectHit && necronomicon) dispatch({ type: 'necronomicon-tomb-target', playerId: necronomicon.casterId, objectId: objectHit });
  } else if (gameState.phase === 'choosing-preparation-teleport') {
    const objectId = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    if (objectId) dispatch({ type: 'preparation-teleport', playerId: gameState.preparation!.casterId, objectId });
  } else if (gameState.phase === 'choosing-blink-teleport') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) dispatch({ type: 'blink-teleport', playerId: gameState.pendingAttack!.defenderId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-arcane-missle-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const replicaHit = gameState.objects.find((object) => object.id === objectHit && object.kind === 'spectre-replica');
    if (replicaHit) dispatch({ type: 'arcane-missle-target', playerId: gameState.arcaneMissle!.casterId, targetKind: 'replica', targetId: replicaHit.id });
    else if (playerHit) dispatch({ type: 'arcane-missle-target', playerId: gameState.arcaneMissle!.casterId, targetKind: 'player', targetId: playerHit });
  } else if (gameState.phase === 'choosing-fireball-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const replicaHit = gameState.objects.find((object) => object.id === objectHit && object.kind === 'spectre-replica');
    if (replicaHit) dispatch({ type: 'fireball-target', playerId: (gameState as any).fireball.casterId, targetKind: 'replica', targetId: replicaHit.id });
    else if (playerHit) dispatch({ type: 'fireball-target', playerId: (gameState as any).fireball.casterId, targetKind: 'player', targetId: playerHit });
  } else if (gameState.phase === 'choosing-portal-target') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) dispatch({ type: 'portal-teleport', playerId: (gameState as any).portal.casterId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-chain-lightning-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    if (objectHit) dispatch({ type: 'chain-lightning-target', playerId: gameState.chainLightning!.casterId, targetKind: 'object', targetId: objectHit });
    else if (playerHit) dispatch({ type: 'chain-lightning-target', playerId: gameState.chainLightning!.casterId, targetKind: 'player', targetId: playerHit });
  } else if ((gameState.phase as string) === 'choosing-sap-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const replicaHit = gameState.objects.find((object) => object.id === objectHit && object.kind === 'spectre-replica');
    const sap = (gameState as GameState & { sap?: { casterId: PlayerId } | null }).sap;
    if (replicaHit && sap && replicaHit.ownerId !== sap.casterId) dispatch({ type: 'sap-target', playerId: sap.casterId, targetKind: 'replica', targetId: replicaHit.id });
    else if (playerHit && sap && playerHit !== sap.casterId) dispatch({ type: 'sap-target', playerId: sap.casterId, targetKind: 'player', targetId: playerHit });
  } else if ((gameState.phase as string) === 'choosing-decay-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const replicaHit = gameState.objects.find((object) => object.id === objectHit && object.kind === 'spectre-replica');
    const decay = (gameState as GameState & { decay?: { casterId: PlayerId } | null }).decay;
    if (replicaHit && decay && replicaHit.ownerId !== decay.casterId) dispatch({ type: 'decay-target', playerId: decay.casterId, targetKind: 'replica', targetId: replicaHit.id });
    else if (playerHit && decay && playerHit !== decay.casterId) dispatch({ type: 'decay-target', playerId: decay.casterId, targetKind: 'player', targetId: playerHit });
  } else if (gameState.phase === 'choosing-magic-hand-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    if (objectHit) dispatch({ type: 'magic-hand-target', playerId: gameState.magicHand!.casterId, targetKind: 'object', targetId: objectHit });
    else if (playerHit && playerHit !== gameState.magicHand!.casterId) dispatch({ type: 'magic-hand-target', playerId: gameState.magicHand!.casterId, targetKind: 'player', targetId: playerHit });
  } else if (gameState.phase === 'choosing-magic-hand-direction') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) dispatch({ type: 'magic-hand-direction', playerId: gameState.magicHand!.casterId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-shizzle-destination') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) dispatch({ type: 'shizzle-destination', playerId: gameState.shizzle!.casterId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-force-throw-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    if (objectHit) dispatch({ type: 'force-throw-target', playerId: gameState.forceThrow!.casterId, targetKind: 'object', targetId: objectHit });
    else if (playerHit) dispatch({ type: 'force-throw-target', playerId: gameState.forceThrow!.casterId, targetKind: 'player', targetId: playerHit });
  } else if (gameState.phase === 'choosing-force-pull-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    if (objectHit) dispatch({ type: 'force-pull-target', playerId: gameState.forcePull!.casterId, targetKind: 'object', targetId: objectHit });
    else if (playerHit) dispatch({ type: 'force-pull-target', playerId: gameState.forcePull!.casterId, targetKind: 'player', targetId: playerHit });
  } else if (gameState.phase === 'choosing-force-throw-direction') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) dispatch({ type: 'force-throw-direction', playerId: gameState.forceThrow!.casterId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-arkane-arow-target') {
    const cell = hits.find((hit) => hit.object.userData.cell)?.object.userData.cell as Cell | undefined;
    const shadow = (gameState as any).spectreShadow as { casterId: PlayerId } | undefined;
    if (shadow) {
      if (cell) dispatch({ type: 'spectre-shadow-direction', playerId: shadow.casterId, to: cell });
    } else if (gameState.arkaneArow) {
      const objectHit = hits.find((hit) => hitUserData<string>(hit, 'objectId'));
      const objectId = objectHit ? hitUserData<string>(objectHit, 'objectId') : undefined;
      const tomb = gameState.objects.find((object) => object.id === objectId && object.kind === 'tomb');
      const to = tomb?.position ?? cell;
      if (to) dispatch({ type: 'arkane-arow-target', playerId: gameState.arkaneArow.casterId, to });
    }
  } else if (gameState.phase === 'choosing-arm-da-wiz-target') {
    const arm = gameState.armDaWiz;
    if (!arm || !canLocalAct(arm.casterId)) return;
    const objectHit = hits.map((hit) => hitUserData<string>(hit, 'objectId')).find((id) => id && shieldPreviewRoutes.has(id));
    const cellHit = hits.find((hit) => hit.object.userData.cell)?.object.userData.cell as Cell | undefined;
    const shieldId = objectHit ?? (cellHit ? gameState.objects.find((object) => shieldPreviewRoutes.has(object.id)
      && object.position.x === cellHit.x && object.position.y === cellHit.y)?.id : undefined);
    if (shieldId) dispatch({ type: 'arm-da-wiz-target', playerId: arm.casterId, objectId: shieldId });
  } else if (gameState.phase === 'choosing-test-phylactery-target') {
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const pending = (gameState as GameState & { testPhylactery?: { casterId: PlayerId } | null }).testPhylactery;
    if (objectHit && pending) dispatch({ type: 'test-phylactery-target', playerId: pending.casterId, objectId: objectHit });
  } else if (gameState.phase === 'choosing-lichdom-target') {
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const pending = (gameState as GameState & { lichdom?: { casterId: PlayerId } | null }).lichdom;
    if (objectHit && pending) dispatch({ type: 'lichdom-target', playerId: pending.casterId, objectId: objectHit });
  } else if (gameState.phase === 'choosing-kyk-target') {
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    if (objectHit || playerHit) dispatch({ type: 'kyk-target', playerId: gameState.forceThrow!.casterId, objectId: objectHit ?? playerHit! });
  } else if (gameState.phase === 'choosing-kyk-direction') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) dispatch({ type: 'kyk-direction', playerId: gameState.forceThrow!.casterId, to: cellHit.object.userData.cell });
  } else if (gameState.phase === 'choosing-boomerang-target') {
    const playerHit = hits.find((hit) => hit.object.userData.playerId)?.object.userData.playerId as PlayerId | undefined;
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const replicaHit = gameState.objects.find((object) => object.id === objectHit && object.kind === 'spectre-replica');
    if (playerHit || replicaHit) {
      const casterId = gameState.boomerang!.casterId;
      const caster = gameState.players[casterId];
      const targetPosition = replicaHit?.position ?? gameState.players[playerHit!]?.position;
      const targetOwnerId = replicaHit?.ownerId ?? playerHit;
      const meleeUse = targetOwnerId !== casterId && Boolean(targetPosition) && distance(caster.position, targetPosition!) === 1;
      if (!meleeUse || window.confirm('Are you sure? Using Boomerang at melee Range spends 1 Action, deals 2 Damage, and Removes the Card.')) {
        if (replicaHit) dispatch({ type: 'boomerang-target', playerId: casterId, targetKind: 'replica', targetId: replicaHit.id });
        else dispatch({ type: 'boomerang-target', playerId: casterId, targetKind: 'player', targetId: playerHit! });
      }
    }
  } else if (selected.kind === 'perk') {
    // Hand Perks require an explicit destination before board targeting.
    return;
  } else if (selected.kind === 'move') {
    const cellHit = hits.find((hit) => hit.object.userData.cell);
    if (cellHit) dispatch({ type: 'move', playerId: gameState.phase === 'double-jump' ? gameState.doubleJump!.playerId : gameState.phase === 'shizzle-move' ? gameState.shizzle!.casterId : gameState.activePlayerId, to: cellHit.object.userData.cell });
  } else if (selected.kind === 'attack') {
    const playerHit = attackPlayerFromHits(hits);
    const objectHit = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
    const attacker = gameState.players[gameState.activePlayerId];
    const selectedAttackCard = attacker.hand.find((card) => card.instanceId === selected.cardInstanceId);
    if (playerHit === attacker.id && attacker.character !== 'spectre') return;
    const hitObject = gameState.objects.find((entry) => entry.id === objectHit);
    const entombedPlayer = playerHit ? gameState.players[playerHit] : undefined;
    const occupiedTomb = entombedPlayer?.wrecknaInsideTombId
      ? gameState.objects.find((object) => object.id === entombedPlayer.wrecknaInsideTombId && object.kind === 'tomb')
      : undefined;
    if (playerHit === attacker.id && attacker.character === 'spectre') {
      selectedSpectreAttackOrigin = 'spectre';
      notify('Attack origin: Spectre. Now select an enemy body.');
      renderUI();
    } else if (hitObject?.kind === 'spectre-replica' && hitObject.ownerId === attacker.id && attacker.character === 'spectre') {
      selectedSpectreAttackOrigin = 'replica';
      notify('Attack origin: Replica. Now select an enemy body.');
      renderUI();
    } else if (occupiedTomb && selectedAttackCanReach(attacker, selectedAttackCard, occupiedTomb.position)) {
      if (attacker.character === 'spectre') {
        const origin = spectreAttackOriginForTarget(attacker, occupiedTomb.position);
        if (origin) { selectedSpectreAttackOrigin = origin; dispatch({ type: 'spectre-attack', playerId: attacker.id, cardInstanceId: selected.cardInstanceId, origin, targetId: occupiedTomb.id, targetKind: 'object' }); }
      } else dispatch({ type: 'attack', playerId: attacker.id, cardInstanceId: selected.cardInstanceId, targetId: occupiedTomb.id, targetKind: 'object' });
    } else if (playerHit && attacker.character === 'spectre' && selectedAttackCanReach(attacker, selectedAttackCard, gameState.players[playerHit].position)) {
      const origin = spectreAttackOriginForTarget(attacker, gameState.players[playerHit].position);
      if (origin) { selectedSpectreAttackOrigin = origin; dispatch({ type: 'spectre-attack', playerId: attacker.id, cardInstanceId: selected.cardInstanceId, origin, targetId: playerHit, targetKind: 'player' }); }
    }
    else if (hitObject?.kind === 'spectre-replica' && hitObject.ownerId !== attacker.id && selectedAttackCanReach(attacker, selectedAttackCard, hitObject.position)) {
      const origin = attacker.character === 'spectre' ? spectreAttackOriginForTarget(attacker, hitObject.position) : 'spectre';
      if (origin) { if (attacker.character === 'spectre') selectedSpectreAttackOrigin = origin; dispatch({ type: 'spectre-attack', playerId: attacker.id, cardInstanceId: selected.cardInstanceId, origin, targetId: hitObject.id, targetKind: 'replica' }); }
    }
    else if (playerHit && selectedAttackCanReach(attacker, selectedAttackCard, gameState.players[playerHit].position)) dispatch({ type: 'attack', playerId: attacker.id, cardInstanceId: selected.cardInstanceId, targetId: playerHit, targetKind: 'player' });
    else if (objectHit) {
      const object = hitObject;
      const moonlightCanTargetWall = selectedAttackCard?.cardId === 'moonlight';
      const normallyAttackable = Boolean(object && !isFixedWallObject(object));
      if (object && (normallyAttackable || moonlightCanTargetWall) && selectedAttackCanReach(attacker, selectedAttackCard, object.position)) {
        const targetsWall = moonlightCanTargetWall && (isFixedWallObject(object) || object.kind === 'orkk-shield');
        const message = object.kind === 'pipe-button' ? 'The button remains intact and floods or drains a Trench zone. Attack Card effects still resolve.' : targetsWall
          ? 'Moonlight leaves this Wall Object standing and creates the moonwave behind it.'
          : 'This destructible Object will be destroyed by the Attack Card.';
        const attack = () => {
          if (attacker.character === 'spectre') {
            const origin = spectreAttackOriginForTarget(attacker, object.position);
            if (origin) { selectedSpectreAttackOrigin = origin; dispatch({ type: 'spectre-attack', playerId: attacker.id, cardInstanceId: selected.cardInstanceId, origin, targetId: object.id, targetKind: 'object' }); }
          }
          else dispatch({ type: 'attack', playerId: attacker.id, cardInstanceId: selected.cardInstanceId, targetId: object.id, targetKind: 'object' });
        };
        if (object.kind === 'lens' && attacker.character === 'fyrebanks' && selectedAttackCard?.cardId !== 'dragon-claws') attack();
        else showObjectAttackConfirmation(event, `${object.name} · ${cellLabel(object.position)}`, message, attack);
      }
    }
  }
}

function onCameraRotateStart(event: PointerEvent) {
  cameraMotion.input(() => beginCameraGrab(event));
}

function beginCameraGrab(event: PointerEvent) {
  if (event.pointerType === 'touch') {
    // Own touch input so OrbitControls cannot rotate during a two-finger pan.
    event.stopImmediatePropagation();
    if (cameraTouches.size === 0) {
      touchCameraPan = false;
      suppressTouchBoardSelection = false;
      suppressNextBoardClick = false;
    }
    cameraTouches.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY));
    renderer.domElement.setPointerCapture(event.pointerId);
    if (cameraTouches.size >= 2) {
      touchCameraPan = true;
      suppressTouchBoardSelection = true;
      suppressNextBoardClick = true;
      startTouchCameraPan();
      event.preventDefault();
      return;
    }
  } else {
    if (cameraGrab || cameraTouches.size > 0) return;
    suppressTouchBoardSelection = false;
    suppressNextBoardClick = false;
  }
  if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
  const pivot = controls.target.clone();
  cameraGrab = {
    pointerId: event.pointerId,
    pivot,
    lastX: event.clientX,
    lastY: event.clientY,
    mode: event.button === 1 ? 'pan' : 'orbit',
    dragDistance: 0,
  };
  renderer.domElement.setPointerCapture(event.pointerId);
  renderer.domElement.style.cursor = 'grabbing';
  if (event.button !== 0) event.preventDefault();
}

function touchCameraCenter() {
  const [first, second] = [...cameraTouches.values()];
  return first.clone().add(second).multiplyScalar(0.5);
}

function touchDistance() {
  const [first, second] = [...cameraTouches.values()];
  return first.distanceTo(second);
}

function startTouchCameraPan() {
  const center = touchCameraCenter();
  touchPinchDistance = touchDistance();
  cameraGrab = {
    pointerId: cameraTouches.keys().next().value!,
    pivot: controls.target.clone(),
    lastX: center.x,
    lastY: center.y,
    mode: 'pan',
    dragDistance: 0,
  };
  renderer.domElement.style.cursor = 'grabbing';
}

function zoomCameraByScale(scale: number) {
  const offset = camera.position.clone().sub(controls.target);
  const distance = offset.length();
  const clampedDistance = THREE.MathUtils.clamp(distance * scale, controls.minDistance, controls.maxDistance);
  offset.normalize().multiplyScalar(clampedDistance);
  camera.position.copy(controls.target).add(offset);
}

function onCameraGrabMove(event: PointerEvent) {
  if (!cameraGrab && !cameraTouches.has(event.pointerId)) return;
  cameraMotion.input(() => moveCameraGrab(event));
}

function moveCameraGrab(event: PointerEvent) {
  if (touchCameraPan && event.pointerType !== 'touch') return;
  let x = event.clientX;
  let y = event.clientY;
  if (event.pointerType === 'touch') {
    event.stopImmediatePropagation();
    const touch = cameraTouches.get(event.pointerId);
    if (!touch) return;
    touch.set(x, y);
    if (touchCameraPan) {
      event.preventDefault();
      if (cameraTouches.size < 2) return;
      const center = touchCameraCenter();
      x = center.x;
      y = center.y;
      const distance = touchDistance();
      if (touchPinchDistance > 0 && distance > 0) zoomCameraByScale(touchPinchDistance / distance);
      touchPinchDistance = distance;
    }
  }
  if (!cameraGrab || (!touchCameraPan && cameraGrab.pointerId !== event.pointerId)) return;
  const dx = x - cameraGrab.lastX;
  const dy = y - cameraGrab.lastY;
  cameraGrab.dragDistance += Math.hypot(dx, dy);
  cameraGrab.lastX = x;
  cameraGrab.lastY = y;
  if (dx === 0 && dy === 0) return;

  if (cameraGrab.mode === 'pan') {
    const forward = camera.getWorldDirection(new THREE.Vector3());
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
    const unitsPerPixel = 2 * camera.position.distanceTo(controls.target)
      * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
      / Math.max(1, renderer.domElement.clientHeight);
    translateCamera(right.multiplyScalar(-dx * unitsPerPixel).addScaledVector(forward, dy * unitsPerPixel));
    camera.updateMatrixWorld(true);
    event.preventDefault();
    return;
  }

  const offset = camera.position.clone().sub(cameraGrab.pivot);
  const spherical = new THREE.Spherical().setFromVector3(offset);
  if (cameraGrab.mode === 'orbit') {
    spherical.theta -= dx * .005;
    spherical.phi = THREE.MathUtils.clamp(spherical.phi - dy * .004, controls.minPolarAngle, controls.maxPolarAngle);
  } else {
    spherical.phi = THREE.MathUtils.clamp(spherical.phi - dy * .004, controls.minPolarAngle, controls.maxPolarAngle);
  }
  camera.position.copy(cameraGrab.pivot).add(new THREE.Vector3().setFromSpherical(spherical));
  camera.up.set(0, 1, 0);
  camera.lookAt(cameraGrab.pivot);
  camera.updateMatrixWorld(true);
  event.preventDefault();
}

function rotateCameraPoseAroundPivot(rotation: THREE.Quaternion, pivot: THREE.Vector3) {
  camera.position.sub(pivot).applyQuaternion(rotation).add(pivot);
  camera.quaternion.premultiply(rotation).normalize();
}

function levelCameraHorizon() {
  const forward = camera.getWorldDirection(new THREE.Vector3());
  camera.up.set(0, 1, 0);
  camera.lookAt(camera.position.clone().add(forward));
}

function finishCameraGrab(event: PointerEvent) {
  cameraMotion.input(() => endCameraGrab(event));
}

function endCameraGrab(event: PointerEvent) {
  if (event.pointerType === 'touch') {
    event.stopImmediatePropagation();
    if (!cameraTouches.delete(event.pointerId)) return;
    if (touchCameraPan) {
      cameraGrab = null;
      if (cameraTouches.size >= 2) startTouchCameraPan();
      else {
        controls.update();
        renderer.domElement.style.cursor = 'grab';
      }
      if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
      // Keep the remaining finger from tilting or selecting until all fingers lift.
      if (cameraTouches.size === 0) touchCameraPan = false;
      return;
    }
  }
  if (!cameraGrab || cameraGrab.pointerId !== event.pointerId) return;
  const suppressClick = cameraGrab.mode !== 'pan' && cameraGrab.dragDistance > 4;
  controls.target.copy(cameraGrab.pivot);
  cameraGrab = null;
  levelCameraHorizon();
  controls.update();
  if (renderer.domElement.hasPointerCapture(event.pointerId)) renderer.domElement.releasePointerCapture(event.pointerId);
  renderer.domElement.style.cursor = 'grab';
  if (suppressClick) {
    suppressNextBoardClick = true;
    window.setTimeout(() => { suppressNextBoardClick = false; }, 0);
  }
}

function onBoardDoubleClick(event: MouseEvent) {
  if (!canLocalAct(interactionPlayer(gameState)) || hasPendingPerkChoice(gameState)) return;
  if (suppressNextBoardClick || suppressTouchBoardSelection || touchCameraPan) return;
  if (gameState.phase !== 'active') return;
  const hits = boardHitsAt(event.clientX, event.clientY);
  const objectId = hits.find((hit) => hit.object.userData.objectId)?.object.userData.objectId as string | undefined;
  const object = gameState.objects.find((entry) => entry.id === objectId && entry.name === 'Wooden Box');
  if (!object) return;
  selectedTestObjectId = object.id; selection.send({ type: 'CLEAR' }); renderUI();
  notify('Wooden Box selected. Click an empty Square to teleport it.');
}

function resize() {
  const width = boardEl.clientWidth; const height = boardEl.clientHeight;
  if (width < 1 || height < 1) return;
  if (width === renderedBoardWidth && height === renderedBoardHeight) return;
  renderedBoardWidth = width;
  renderedBoardHeight = height;
  renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix();
  fitCameraToArena(visualBoardWidth(), visualBoardHeight(), true);
}

let browserCharacter: SelectableCharacter = CHARACTER_BROWSER_ORDER[0];
let browserPerkIndex = 0;
let browserCardKind: 'attack' | 'defend' | 'perk' | 'status' | 'blessings' | 'combat' = 'attack';
let characterPreviewRenderer: THREE.WebGLRenderer | null = null;
let characterPreviewScene: THREE.Scene | null = null;
let characterPreviewCamera: THREE.PerspectiveCamera | null = null;
let characterPreviewControls: OrbitControls | null = null;
let characterPreviewModel: THREE.Group | null = null;
let characterPreviewComposer: EffectComposer | null = null;
const characterPreviewModels = new Map<SelectableCharacter, THREE.Group>();
const CHARACTER_PREVIEW_FORM_INTERVAL_MS = 10_000;
const MERYLIN_PREVIEW_PHASE_INTERVAL_MS = 5_000;

function initializeCharacterBrowser() {
  const tabs = byId('characterBrowserTabs');
  tabs.innerHTML = CHARACTER_BROWSER_ORDER.map((character) => `<button type="button" data-browser-character="${character}">${escapeHtml(CHARACTER_SELECT_INFO[character].name)}</button>`).join('');
  tabs.querySelectorAll<HTMLButtonElement>('[data-browser-character]').forEach((button) => button.addEventListener('click', () => selectBrowserCharacter(button.dataset.browserCharacter as SelectableCharacter)));
  byId('characterCardCategories').querySelectorAll<HTMLButtonElement>('[data-browser-card-kind]').forEach((button) => button.addEventListener('click', () => {
    browserCardKind = button.dataset.browserCardKind as typeof browserCardKind;
    browserPerkIndex = 0;
    renderCharacterBrowserCards();
  }));
  byId('previousPerk').addEventListener('click', () => showBrowserPerk(browserPerkIndex - 1));
  byId('nextPerk').addEventListener('click', () => showBrowserPerk(browserPerkIndex + 1));
  const perkTrack = byId('perkBrowserTrack');
  perkTrack.addEventListener('scroll', () => {
    const cards = perkTrack.querySelectorAll<HTMLElement>('.character-perk-card');
    if (!cards.length) return;
    const firstOffset = cards[0].offsetLeft;
    const nearest = [...cards].reduce((best, card, index) => Math.abs(card.offsetLeft - firstOffset - perkTrack.scrollLeft) < Math.abs(cards[best].offsetLeft - firstOffset - perkTrack.scrollLeft) ? index : best, 0);
    if (nearest !== browserPerkIndex) { browserPerkIndex = nearest; updatePerkBrowserControls(); }
  }, { passive: true });
  perkTrack.addEventListener('wheel', (event) => {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || perkTrack.scrollWidth <= perkTrack.clientWidth) return;
    event.preventDefault();
    perkTrack.scrollLeft += event.deltaY;
  }, { passive: false });
  // Bootstrap prepares the preview models and renderer before revealing the menu.
}

function selectBrowserCharacter(character: SelectableCharacter) {
  browserCharacter = character;
  browserPerkIndex = 0;
  browserCardKind = 'attack';
  document.querySelectorAll<HTMLButtonElement>('[data-browser-character]').forEach((button) => {
    const active = button.dataset.browserCharacter === character;
    button.classList.toggle('active', active);
    button.setAttribute('aria-current', active ? 'true' : 'false');
  });
  renderCharacterBrowserProfile();
  renderCharacterBrowserCards();
  showCharacterPreviewModel(character);
}

function renderCharacterBrowserProfile() {
  const info = CHARACTER_SELECT_INFO[browserCharacter];
  const trait = info.trait ? `<section class="character-browser-trait"><header><span>${gameIcon(info.traitIcon)}</span><div><small>CHARACTER TRAIT</small><strong>${escapeHtml(info.trait)}</strong></div></header><p>${escapeHtml(info.traitDescription)}</p></section>` : '<p class="character-perk-empty">Traits and Cards will be added later.</p>';
  byId('characterBrowserProfile').innerHTML = `<h3>${escapeHtml(info.name)}${info.title ? ` · ${escapeHtml(info.title)}` : ''}</h3><div class="character-browser-stats"><span><b>${info.hp}</b>MAX HP</span><span><b>${info.movement}</b>MOV</span><span><b>${info.attackRange}</b>ATT RANGE</span></div>${trait}`;
}

function characterBrowserCards(character: SelectableCharacter, kind: typeof browserCardKind) {
  if (kind === 'status') return characterStatusCards(character);
  if (kind === 'blessings') return character === 'john-christ' ? CARDS.filter((card) => card.id.startsWith('blessing-')) : [];
  if (character === 'kazka') return CARDS.filter((card) => ['once-upon-a-time', 'qombucha', 'heated-debate', 'escalation', 'mockingjay', 'attack-2', 'attack-3', 'defend-1'].includes(card.id) && card.kind === kind);
  if (character === 'fyrebanks') return CARDS.filter((card) => ['arch-beam', 'dragon-claws', 'pyrodash', 'pocket-lens', 'evocation', 'flame-ward', 'lens', 'block-with-flames', 'fire-shield', 'counterflame', 'wall-of-fire', 'breezy', 'immolate-improved', 'fyrestarter', 'ray-of-fire'].includes(card.id) && card.kind === kind);
  if (character === 'merylin' && kind === 'combat') return CARDS.filter((card) => card.id === 'overpower');
  const definition = STARTING_DECKS[character];
  const ids = [...definition.defaults, ...definition.attackFocus, ...definition.defendFocus, ...definition.perkPhase, ...(character === 'john-christ' ? ['judgement' as const] : [])];
  return ids.flatMap((id) => {
    const card = CARDS.find((candidate) => candidate.id === id);
    return card?.kind === kind ? [card] : [];
  });
}

function renderCharacterBrowserCards() {
  const cards = characterBrowserCards(browserCharacter, browserCardKind);
  byId('characterCardCategories').querySelectorAll<HTMLButtonElement>('[data-browser-card-kind]').forEach((button) => {
    button.classList.toggle('hidden', button.dataset.browserCardKind === 'blessings' && browserCharacter !== 'john-christ');
    if (button.dataset.browserCardKind === 'combat') button.classList.toggle('hidden', browserCharacter !== 'kazka' && browserCharacter !== 'merylin');
    button.classList.toggle('active', button.dataset.browserCardKind === browserCardKind);
    button.setAttribute('aria-pressed', String(button.dataset.browserCardKind === browserCardKind));
  });
  byId('perkBrowserTrack').innerHTML = cards.length === 0 ? '<p class="character-perk-empty">No Cards yet.</p>' : cards.map((card, index) => {
    const levels = 'levelEffects' in card && card.levelEffects ? card.levelEffects : [];
    const effectText = 'effectText' in card && card.effectText ? card.effectText : '';
    const consumeText = 'consumeText' in card && card.consumeText ? card.consumeText : '';
    const specialText = card.specialEffectText ?? '';
    const levelCopy = levels.length ? levels.map((description, level) => `<p><b>LV ${level + 1}</b><span>${cardTextHtml(description)}</span></p>`).join('') : '<p class="character-perk-empty">This Perk has a single direct effect.</p>';
    const typeCopy = card.kind === 'attack' ? (card.narrative ? 'ACTION · NARRATION & ATTACK CARD' : 'ACTION · ATTACK CARD') : card.kind === 'defend' ? 'REACTION · BLOCK CARD' : card.kind === 'combat' ? (card.narrative ? 'NARRATION · COMBAT CARD' : 'COMBAT CARD') : card.kind === 'status' ? (card.id.startsWith('blessing-') ? 'STATUS · BLESSING CARD' : 'STATUS CARD') : card.narrative ? 'ACTION: NARRATIVE PERK · ONCE PER TURN' : 'ACTION: PERK · ONCE PER TURN';
    const valueCopy = card.kind === 'attack' ? 'ATTACK VALUE' : card.kind === 'defend' ? 'BLOCK VALUE' : card.kind === 'combat' ? '' : card.kind === 'status' ? 'CARD VALUE' : 'PERK VALUE';
    const extraInfo = card.extraInfo ? cardTextHtml(card.extraInfo) : '';
    const perkFooter = [effectText ? cardTextHtml(effectText) : '', extraInfo].filter(Boolean).join('<br>');
<<<<<<< Updated upstream
    const rules = card.kind === 'perk' ? `<div class="character-perk-levels">${levelCopy}</div>${perkFooter ? `<p class="character-perk-extra">${perkFooter}</p>` : ''}` : `<p class="character-perk-extra character-card-description${consumeText || specialText ? ' has-consume' : ''}">${cardTextHtml(effectText || 'No additional effect.')}</p>${consumeText ? `<p class="character-perk-extra character-consume-description">${cardTextHtml(consumeText)}</p>` : ''}${specialText ? `<p class="character-perk-extra character-consume-description"><em>${cardTextHtml(specialText)}</em></p>` : ''}${extraInfo ? `<p class="character-perk-extra">${extraInfo}</p>` : ''}`;
    return `<article class="character-perk-card ${cardVisualClass(card)}" data-browser-perk="${index}"><span>${typeCopy}</span><h4>${cardNameHtml(card)}</h4>${card.kind === 'combat' ? '' : `<small>${card.value} ${valueCopy}</small>`}${rules}</article>`;
||||||| Stash base
    const rules = card.kind === 'perk' ? `<div class="character-perk-levels">${levelCopy}</div>${perkFooter ? `<p class="character-perk-extra">${perkFooter}</p>` : ''}` : `<p class="character-perk-extra character-card-description${consumeText || specialText ? ' has-consume' : ''}">${cardTextHtml(effectText || 'No additional effect.')}</p>${consumeText ? `<p class="character-perk-extra character-consume-description">${cardTextHtml(consumeText)}</p>` : ''}${specialText ? `<p class="character-perk-extra character-consume-description"><em>${cardTextHtml(specialText)}</em></p>` : ''}${extraInfo ? `<p class="character-perk-extra">${extraInfo}</p>` : ''}`;
    return `<article class="character-perk-card ${card.kind}" data-browser-perk="${index}"><span>${typeCopy}</span><h4>${cardNameHtml(card)}</h4>${card.kind === 'combat' ? '' : `<small>${card.value} ${valueCopy}</small>`}${rules}</article>`;
=======
    const rules = card.kind === 'perk' ? `<div class="character-perk-levels">${levelCopy}</div>${perkFooter ? `<p class="character-perk-extra">${perkFooter}</p>` : ''}` : `<p class="character-perk-extra character-card-description">${cardTextHtml(effectText || 'No additional effect.')}</p>${consumeText ? `<p class="character-perk-extra character-consume-description">${cardTextHtml(consumeText)}</p>` : ''}${specialText ? `<p class="character-perk-extra character-consume-description"><em>${cardTextHtml(specialText)}</em></p>` : ''}${extraInfo ? `<p class="character-perk-extra">${extraInfo}</p>` : ''}`;
    return `<article class="character-perk-card ${card.kind}" data-browser-perk="${index}"><span>${typeCopy}</span><h4>${cardNameHtml(card)}</h4>${card.kind === 'combat' ? '' : `<small>${card.value} ${valueCopy}</small>`}${rules}</article>`;
>>>>>>> Stashed changes
  }).join('');
  byId('perkBrowserTrack').scrollLeft = 0;
  updatePerkBrowserControls();
}

function showBrowserPerk(index: number) {
  const track = byId('perkBrowserTrack');
  const cards = track.querySelectorAll<HTMLElement>('.character-perk-card');
  if (!cards.length) return;
  browserPerkIndex = THREE.MathUtils.clamp(index, 0, cards.length - 1);
  track.scrollTo({ left: cards[browserPerkIndex].offsetLeft - cards[0].offsetLeft, behavior: 'smooth' });
  updatePerkBrowserControls();
}

function updatePerkBrowserControls() {
  const count = characterBrowserCards(browserCharacter, browserCardKind).length;
  (byId('previousPerk') as HTMLButtonElement).disabled = browserPerkIndex <= 0;
  (byId('nextPerk') as HTMLButtonElement).disabled = browserPerkIndex >= count - 1;
  byId('perkPosition').textContent = `${count ? browserPerkIndex + 1 : 0} / ${count}`;
}

function resizeCharacterPreview() {
  if (!characterPreviewRenderer || !characterPreviewCamera) return;
  const host = byId('characterPreviewCanvas');
  const width = host.clientWidth;
  const height = host.clientHeight;
  if (width < 1 || height < 1) return;
  characterPreviewRenderer.setSize(width, height, false);
  characterPreviewComposer?.setSize(width, height);
  characterPreviewCamera.aspect = width / height;
  characterPreviewCamera.updateProjectionMatrix();
}

function setupCharacterPreview() {
  const host = byId('characterPreviewCanvas');
  characterPreviewScene = new THREE.Scene();
  characterPreviewCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
  characterPreviewCamera.position.set(0, 1.55, 5.4);
  characterPreviewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  characterPreviewRenderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  characterPreviewRenderer.outputColorSpace = THREE.SRGBColorSpace;
  characterPreviewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  characterPreviewRenderer.toneMappingExposure = 1.08;
  characterPreviewRenderer.shadowMap.enabled = true;
  characterPreviewRenderer.shadowMap.type = THREE.PCFShadowMap;
  characterPreviewComposer = new EffectComposer(characterPreviewRenderer);
  characterPreviewComposer.addPass(new RenderPass(characterPreviewScene, characterPreviewCamera));
  characterPreviewComposer.addPass(new OutputPass());
  host.appendChild(characterPreviewRenderer.domElement);
  characterPreviewControls = new OrbitControls(characterPreviewCamera, characterPreviewRenderer.domElement);
  characterPreviewControls.enableDamping = true;
  characterPreviewControls.dampingFactor = 0.075;
  characterPreviewControls.enablePan = false;
  characterPreviewControls.minDistance = 3.2;
  characterPreviewControls.maxDistance = 7.2;
  characterPreviewControls.minPolarAngle = Math.PI * .28;
  characterPreviewControls.maxPolarAngle = Math.PI * .58;
  characterPreviewControls.target.set(0, 1.35, 0);
  characterPreviewControls.update();
  characterPreviewScene.add(new THREE.HemisphereLight(0xcfffee, 0x07100e, 2.4));
  const key = new THREE.DirectionalLight(0xffffff, 4.2); key.position.set(3.5, 5, 4); key.castShadow = true; characterPreviewScene.add(key);
  const rim = new THREE.DirectionalLight(0x50e5c2, 3.1); rim.position.set(-4, 2.8, -3); characterPreviewScene.add(rim);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, .2, 48), new THREE.MeshStandardMaterial({ color: 0x10251f, metalness: .64, roughness: .34 }));
  pedestal.position.y = -.11; pedestal.receiveShadow = true; characterPreviewScene.add(pedestal);
  const glowRing = new THREE.Mesh(new THREE.RingGeometry(.8, 1.02, 64), new THREE.MeshBasicMaterial({ color: 0x72f6d7, transparent: true, opacity: .38, side: THREE.DoubleSide }));
  glowRing.rotation.x = -Math.PI / 2; glowRing.position.y = .002; characterPreviewScene.add(glowRing);
  new ResizeObserver(resizeCharacterPreview).observe(host);
  resizeCharacterPreview();
  let previousTime = performance.now();
  characterPreviewRenderer.setAnimationLoop((time) => {
    if (!characterPreviewRenderer || !characterPreviewScene || !characterPreviewCamera || !characterPreviewControls || isScenePrewarming(characterPreviewScene) || document.querySelector('.character-browser')?.classList.contains('hidden')) { previousTime = time; return; }
    const delta = Math.min((time - previousTime) / 1000, .05); previousTime = time;
    characterPreviewControls.update();
    const orkkState = characterPreviewModel?.userData.orkkAnimation as OrkkAnimationState | undefined;
    const wizardState = characterPreviewModel?.userData.wizardAnimation as WizardAnimationState | undefined;
    const obiWanState = characterPreviewModel?.userData.obiWanAnimation as ObiWanAnimationState | undefined;
    orkkState?.mixer.update(delta); wizardState?.update(delta); obiWanState?.mixer.update(delta);
    if (characterPreviewModel?.userData.character === 'shinobi') updateObiWanMeditation(characterPreviewModel, delta, false, time);
    if (characterPreviewModel?.userData.merylinAnimation) {
      let previewWeapon: MerylinWeapon | undefined;
      if (characterPreviewModel.userData.character === 'merylin') {
        const elapsed = Math.max(0, time - characterPreviewMerylinCycleStartedAt);
        const cycle = Math.floor(elapsed / (MERYLIN_PREVIEW_PHASE_INTERVAL_MS * characterPreviewMerylinWeapons.length * 2));
        if (cycle !== characterPreviewMerylinCycle) {
          characterPreviewMerylinCycle = cycle;
          characterPreviewMerylinWeapons = nextCharacterPreviewMerylinShuffle(characterPreviewMerylinWeapons.at(-1));
        }
        const phase = Math.floor(elapsed / MERYLIN_PREVIEW_PHASE_INTERVAL_MS) % (characterPreviewMerylinWeapons.length * 2);
        if (phase % 2 === 1) previewWeapon = characterPreviewMerylinWeapons[Math.floor(phase / 2)];
      }
      updateMerylinAnimation(characterPreviewModel, undefined, delta, false, previewWeapon);
    }
    if (characterPreviewModel?.userData.character === 'orkk') updateOrkkRageCoreAnimation(characterPreviewModel, time);
    if (characterPreviewModel?.userData.character === 'fyrebanks') {
      const phase = Math.floor(time / 3500) % 3;
      updateFyrebanksAnimation(characterPreviewModel, time, phase === 1 ? 'attack' : phase === 2 ? 'defend' : 'idle');
    }
    if (characterPreviewModel?.userData.character === 'kazka') {
      const phase = Math.floor(time / 3500) % 3;
      updateKazkaAnimation(characterPreviewModel, time, phase === 1 ? 'attack' : phase === 2 ? 'defend' : 'idle');
    }
    if (characterPreviewModel?.userData.spectreAnimation) updateSpectreAnimation(characterPreviewModel, undefined, delta);
    if (characterPreviewModel?.userData.character === 'john-christ') {
      const johnNormal = characterPreviewModel.userData.johnNormalAnimation as JohnAnimationState | undefined;
      const johnSpirit = characterPreviewModel.userData.johnSpiritAnimation as JohnAnimationState | undefined;
      if (johnNormal && johnSpirit) {
        const elapsed = Math.max(0, time - characterPreviewJohnCycleStartedAt);
        const previewSpirit = Math.floor(elapsed / CHARACTER_PREVIEW_FORM_INTERVAL_MS) % 2 === 1;
        if (Boolean(characterPreviewModel.userData.spiritVisualTarget) !== previewSpirit) updateSpiritFormVisual(characterPreviewModel, previewSpirit);
      }
      if (characterPreviewModel.userData.johnAnimation) updateJohnAnimation(characterPreviewModel, undefined, delta);
    }
    characterPreviewComposer?.render();
  });
}

function characterHologramMaterial(source: THREE.Material) {
  const material = new THREE.MeshStandardMaterial({
    name: `${source.name || 'Character'}_PreviewHologram`,
    color: 0x78f7ff,
    emissive: 0x35e5ef,
    emissiveIntensity: 2.4,
    roughness: 0.22,
    metalness: 0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexColors: source.vertexColors,
  });
  material.forceSinglePass = true;
  material.toneMapped = false;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.obiWanHologramTime = hologramShaderTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vObiWanHologramY;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvObiWanHologramY = transformed.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float obiWanHologramTime;\nvarying float vObiWanHologramY;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float obiWanRim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.15);
        float obiWanScan = pow(max(0.0, sin(vObiWanHologramY * 58.0 - obiWanHologramTime * 6.0)), 18.0);
        float obiWanPulse = 0.9 + 0.1 * sin(obiWanHologramTime * 3.1 + vObiWanHologramY * 4.0);
        vec3 obiWanHologramColor = vec3(0.32, 0.95, 1.0) * (0.42 + obiWanRim * 1.75 + obiWanScan * 0.7) * obiWanPulse;
        gl_FragColor = vec4(obiWanHologramColor, clamp(0.18 + obiWanRim * 0.5 + obiWanScan * 0.18, 0.0, 0.78));`);
  };
  material.customProgramCacheKey = () => 'character-preview-hologram-v1';
  return material;
}

function characterHologramMaterials(source: THREE.Material | THREE.Material[]) {
  return Array.isArray(source) ? source.map(characterHologramMaterial) : characterHologramMaterial(source);
}

function weaverHologramMaterials(source: THREE.Material | THREE.Material[]) {
  // Layered imported meshes can saturate additive blending into solid white planes.
  // A bounded cyan tint keeps the whole turn-start silhouette legible.
  const make = (original: THREE.Material) => new THREE.MeshBasicMaterial({
    name: `${original.name || 'Character'}_PreviewHologram`,
    color: 0x70efff,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: original.side,
    blending: THREE.NormalBlending,
    map: 'map' in original && original.map instanceof THREE.Texture ? original.map : null,
    alphaMap: 'alphaMap' in original && original.alphaMap instanceof THREE.Texture ? original.alphaMap : null,
  });
  return Array.isArray(source) ? source.map(make) : make(source);
}

function makeWeaverHpLabel(hp: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = 'rgba(5, 31, 35, .88)';
  context.strokeStyle = '#83f4fa';
  context.lineWidth = 5;
  context.beginPath(); context.roundRect(8, 12, 240, 104, 22); context.fill(); context.stroke();
  context.textAlign = 'center';
  context.fillStyle = '#c6ffff';
  context.font = 'bold 76px sans-serif';
  context.fillText(String(hp), 128, 91);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
  label.position.set(0, 2.68, 0);
  label.scale.set(0.83, 0.43, 1);
  label.renderOrder = 112;
  return label;
}

function disposeWeaverHologram(id: PlayerId): void {
  const entry = weaverHolograms.get(id);
  if (!entry) return;
  scene.remove(entry.group);
  entry.group.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) if (material.name.endsWith('_PreviewHologram')) material.dispose();
  });
  (entry.label.material.map as THREE.Texture | null)?.dispose();
  entry.label.material.dispose();
  weaverHolograms.delete(id);
}

function syncWeaverHolograms(time: number): void {
  const active = Object.values(gameState.players).some((player) => player.character === 'kazka' && player.hp > 0);
  if (!active) { for (const id of weaverHolograms.keys()) disposeWeaverHologram(id); return; }
  for (const id of Object.keys(gameState.players) as PlayerId[]) {
    const player = gameState.players[id];
    const record = player.turnStartRecord;
    const model = dummyGroups.get(id);
    const source = model?.children[0];
    if (!record || !model || !source || player.hp <= 0 || player.weaverHologramExpired) { disposeWeaverHologram(id); continue; }
    const recordKey = `${player.character}:${record.position.x},${record.position.y}:${record.hp}:${record.round}`;
    const sourceVersion = `${source.children.length}:${model.userData.characterModelLoadSettled}`;
    let entry = weaverHolograms.get(id);
    if (entry && (entry.source !== source || entry.sourceVersion !== sourceVersion || entry.recordKey !== recordKey)) {
      disposeWeaverHologram(id);
      entry = undefined;
    }
    const away = player.position.x !== record.position.x || player.position.y !== record.position.y;
    if (!entry && away) {
      const group = new THREE.Group();
      group.name = `WeaverTurnStartHologram-${id}`;
      const clone = cloneSkeleton(source);
      clone.traverse((child) => {
        if (child instanceof THREE.Light || child instanceof THREE.Sprite || child.userData.characterEffect || child.name === 'TargetRing') child.visible = false;
        // Holograms are visual markers; clicks must pass through to live characters.
        if (child instanceof THREE.Mesh) child.raycast = () => {};
      });
      applyCharacterHologram(clone, true, weaverHologramMaterials);
      group.add(clone);
      group.position.copy(worldPosition(record.position));
      group.rotation.copy(model.rotation);
      group.scale.copy(model.scale);
      const label = makeWeaverHpLabel(record.hp);
      group.add(label);
      scene.add(group);
      entry = { group, source, sourceVersion, recordKey, label, baseScale: model.scale.clone(), startedAt: time };
      weaverHolograms.set(id, entry);
    }
    if (!entry) continue;
    if (away && !entry.group.visible) entry.startedAt = time;
    entry.group.visible = away;
    if (away) entry.group.scale.copy(entry.baseScale).multiplyScalar(1 + Math.sin((time - entry.startedAt) * .004) * .014);
  }
  for (const id of [...weaverHolograms.keys()]) if (!gameState.players[id]) disposeWeaverHologram(id);
}

function showCharacterPreviewModel(character: SelectableCharacter) {
  if (!characterPreviewScene) return;
  if (characterPreviewModel) characterPreviewScene.remove(characterPreviewModel);
  const model = getCharacterPreviewModel(character);
  characterPreviewModel = model;
  if (character === 'shinobi') resetObiWanMeditation(model);
  if (character === 'john-christ') characterPreviewJohnCycleStartedAt = performance.now();
  if (character === 'merylin') resetCharacterPreviewMerylinCycle();
  model.position.set(0, 0, 0);
  // The board camera views these roots from the opposite side; invert that
  // game-facing convention so an archive preview starts face-forward.
  model.rotation.set(0, model.userData.facingSide === 'positive-z' ? 0 : Math.PI, 0);
  characterPreviewScene.add(model);
  characterPreviewCamera?.position.set(0, 1.55, character === 'magician' ? 6.1 : 5.4);
  characterPreviewControls?.target.set(0, character === 'magician' ? 1.55 : 1.35, 0);
  characterPreviewControls?.update();
}

function getCharacterPreviewModel(character: SelectableCharacter) {
  let model = characterPreviewModels.get(character);
  if (!model) {
    model = character === 'shinobi' ? createObiWanShinobi(0xffffff, true)
      : character === 'orkk' ? createDaOrkk(0xff5d68, 8)
        : character === 'magician' ? createLongHatLogan(0x9b7cff)
          : character === 'john-christ' ? createJohnChrist(0xffd166)
            : character === 'spectre' ? createSpectre(0xa06cff)
              : character === 'wreckna' ? createWreckna(0x72d8ff)
                : character === 'merylin' ? createMerylin(0xb069ff) : character === 'fyrebanks' ? createFyrebanks() : createKazka();
    model.userData.character = character;
    model.traverse((child) => { if (child.name === 'TargetRing') child.visible = false; });
    characterPreviewModels.set(character, model);
  }
  return model;
}

function resetCharacterPreviewMerylinCycle() {
  characterPreviewMerylinCycleStartedAt = performance.now();
  characterPreviewMerylinCycle = 0;
  characterPreviewMerylinWeapons = nextCharacterPreviewMerylinShuffle();
}

function nextCharacterPreviewMerylinShuffle(previous?: MerylinWeapon) {
  const weapons = shuffledMerylinWeapons();
  if (previous && weapons[0] === previous) {
    const replacement = weapons.findIndex((weapon) => weapon !== previous);
    [weapons[0], weapons[replacement]] = [weapons[replacement], weapons[0]];
  }
  return weapons;
}

// Independent roots keep lobby previews from moving the archive or board models.
const lobbyModelPreviews = new Map<PlayerId, {
  host: HTMLElement;
  caption: HTMLElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  models: Map<OnlineCharacter, THREE.Group>;
  ready: boolean;
  disposed: boolean;
  current?: THREE.Group;
}>();

function renderLobbyModelPreviews() {
  if (!game.classList.contains('hidden')) return;
  if (!localSeat || !onlineLobbyState) return;
  const panel = byId('onlineWaiting');
  const seats = (['P1', 'P2', 'P3'] as PlayerId[]).slice(0, onlineLobbyState.requiredPlayerCount);
  const opponents = seats.filter((seat) => seat !== localSeat);
  for (const seat of seats) {
    let preview = lobbyModelPreviews.get(seat);
    if (!preview) {
      const host = document.createElement('aside');
      const caption = document.createElement('div');
      caption.className = 'lobby-model-caption';
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, .1, 60);
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      scene.add(new THREE.HemisphereLight(0xcfffee, 0x17251f, 2.4));
      const key = new THREE.DirectionalLight(0xffffff, 4.2);
      key.position.set(3, 5, 4); scene.add(key);
      const rim = new THREE.DirectionalLight(seat === localSeat ? 0x45c8ff : 0xff5d68, 3);
      rim.position.set(-3, 3, -3); scene.add(rim);
      host.append(renderer.domElement, caption);
      const entry = { host, caption, scene, camera, renderer, models: new Map<OnlineCharacter, THREE.Group>(), ready: false, disposed: false, current: undefined as THREE.Group | undefined };
      preview = entry;
      lobbyModelPreviews.set(seat, entry);
      renderer.domElement.style.visibility = 'hidden';
      const slot = seat === localSeat ? 0 : opponents.indexOf(seat) + 1;
      const warmScene = scene.clone(false);
      for (const light of scene.children) warmScene.add(light.clone());
      renderer.setSize(1, 1, false);
      void (async () => {
        for (const character of STARTUP_CHARACTERS) {
          if (entry.disposed) return;
          if (character === 'kazka') continue;
          const model = getLobbyCharacterModel(character, slot);
          warmScene.add(model);
          initializeSceneTextures(renderer, warmScene);
          await prewarmPointLightVariants(renderer, warmScene, camera, 0);
          if (entry.disposed) { warmScene.remove(model); return; }
          renderer.render(warmScene, camera);
          warmScene.remove(model);
        }
        if (entry.current) scene.add(entry.current);
        entry.ready = true;
        renderer.domElement.style.visibility = '';
      })().catch(error => reportDiagnosticError('Could not prepare character previews.', error));
      let previousTime = performance.now();
      renderer.setAnimationLoop((time) => {
        const delta = Math.min((time - previousTime) / 1000, .05); previousTime = time;
        if (!entry.ready || !host.isConnected || !host.getClientRects().length || document.hidden) return;
        const width = host.clientWidth, height = Math.max(1, host.clientHeight - caption.offsetHeight);
        if (width < 1) return;
        const size = renderer.getSize(new THREE.Vector2());
        if (size.x !== width || size.y !== height) {
          renderer.setSize(width, height, false);
          camera.aspect = width / height; camera.updateProjectionMatrix();
        }
        const model = entry.current;
        if (model) {
          (model.userData.orkkAnimation as OrkkAnimationState | undefined)?.mixer.update(delta);
          (model.userData.wizardAnimation as WizardAnimationState | undefined)?.update(delta);
          (model.userData.obiWanAnimation as ObiWanAnimationState | undefined)?.mixer.update(delta);
          if (model.userData.merylinAnimation) updateMerylinAnimation(model, undefined, delta);
          if (model.userData.spectreAnimation) updateSpectreAnimation(model, undefined, delta);
          if (model.userData.character === 'orkk') updateOrkkRageCoreAnimation(model, time);
          if (model.userData.character === 'fyrebanks') updateFyrebanksAnimation(model, time, 'idle');
          model.rotation.y = (model.userData.facingSide === 'positive-z' ? 0 : Math.PI) + (seat === localSeat ? -.2 : .2);
        }
        // Maintain full-body framing on narrow screens and after imported models load.
        const distance = Math.max(6.1, 3.3 / camera.aspect);
        camera.position.set(0, 1.6, distance); camera.lookAt(0, 1.35, 0);
        renderer.render(scene, camera);
      });
    }
    const own = seat === localSeat;
    preview.host.className = `lobby-model-preview ${own ? 'local' : 'opponent'}${!own && opponents.length > 1 ? ' multiple opponent-' + opponents.indexOf(seat) : ''}`;
    panel.appendChild(preview.host);
    const character = onlineLobbyState.characters[seat] ?? onlineLobbyState.selections?.[seat];
    const confirmed = Boolean(onlineLobbyState.characters[seat]);
    preview.caption.textContent = `${own ? 'YOU' : seat} · ${character ? CHARACTER_SELECT_INFO[character].name + (confirmed ? ' · READY' : '') : 'Highlight a character'}`;
    preview.renderer.domElement.setAttribute('aria-label', preview.caption.textContent);
    const currentCharacter = preview.current?.userData.character;
    if (currentCharacter === character) continue;
    if (preview.current) preview.scene.remove(preview.current);
    preview.current = undefined;
    if (!character) continue;
    const slot = own ? 0 : opponents.indexOf(seat) + 1;
    const model = getLobbyCharacterModel(character, slot);
    preview.models.set(character, model);
    preview.current = model;
    preview.scene.add(model);
  }
  for (const [seat, preview] of lobbyModelPreviews) if (!seats.includes(seat)) preview.host.remove();
}

const lobbyCharacterModels = new Map<string, THREE.Group>();
function getLobbyCharacterModel(character: OnlineCharacter, slot: number) {
  const key = slot + ':' + character;
  let model = lobbyCharacterModels.get(key);
  if (!model) {
    const color = slot === 0 ? 0x45c8ff : 0xff5d68;
      model = character === 'shinobi' ? createObiWanShinobi(color, true)
        : character === 'orkk' ? createDaOrkk(color, 8)
          : character === 'magician' ? createLongHatLogan(color)
            : character === 'john-christ' ? createJohnChrist(color)
              : character === 'spectre' ? createSpectre(color)
                : character === 'wreckna' ? createWreckna(color) : character === 'fyrebanks' ? createFyrebanks() : createMerylin(color);
      model.userData.character = character;
      model.traverse((child) => { if (child.name === 'TargetRing') child.visible = false; });
    lobbyCharacterModels.set(key, model);
  }
  return model;
}

function disposeLobbyModelPreviews() {
  for (const preview of lobbyModelPreviews.values()) {
    preview.disposed = true;
    preview.renderer.setAnimationLoop(null);
    preview.renderer.dispose();
    preview.renderer.forceContextLoss();
    preview.host.remove();
    preview.scene.clear();
    preview.models.clear();
  }
  lobbyModelPreviews.clear();
}

initializeCharacterBrowser();


/** Instantiate visible previews before hover, including nested alternate forms and weapons. */
export async function prepareStartupGameGraphics() {
  setAssetPreparationStatus('Preparing characters and animations…');
  wrecknaLichTexture = await loadGameArtworkTexture(wrecknaLichIconSource);
  wrecknaLichTexture.colorSpace = THREE.SRGBColorSpace;
  renderer.initTexture(wrecknaLichTexture);
  for (const character of STARTUP_CHARACTERS) {
    getCharacterPreviewModel(character);
    if (character !== 'kazka') {
      for (let slot = 0; slot < 3; slot++) getLobbyCharacterModel(character, slot);
    }
    await settleGameAssetPreparations();
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  setupCharacterPreview();
  const previewScene = characterPreviewScene!, previewRenderer = characterPreviewRenderer!, previewCamera = characterPreviewCamera!;
  previewRenderer.setSize(1, 1, false);
  for (const model of characterPreviewModels.values()) {
    previewScene.add(model);
    initializeSceneTextures(previewRenderer, previewScene);
    await prewarmPointLightVariants(previewRenderer, previewScene, previewCamera, 0);
    previewRenderer.render(previewScene, previewCamera);
    previewScene.remove(model);
  }
  setAssetPreparationStatus();
  queueMicrotask(joinRoomFromUrl);
}

let arenaGraphicsPreparation: Promise<void> | undefined;

function prepareArenaGraphics() {
  arenaGraphicsPreparation ??= (async () => {
    resize();
    targetHighlightsDirty = true;
    updateTargetHighlights(performance.now());
    initializeSceneTextures(renderer, scene);
    const roster = Object.values(gameState.players);
    const hasJohnChrist = roster.some(player => player.character === 'john-christ');
    const logans = roster.filter(player => player.character === 'magician').length;
    const roots = [
      ...(hasJohnChrist ? [...johnBlessedBeamPools.light.reserve(1), ...johnBlessedBeamPools.might.reserve(1)] : []),
      ...(logans ? [
        ...loganBoltPool.reserve(2), // Mana Barrage starts its second bolt during the first one's impact.
        ...grimoireCleansePool.reserve(1),
        ...snowballPool.reserve(1),
        ...manaShieldPool.reserve(logans + 1), // Stored wards plus the current combat burst.
      ] : []),
    ];
    // A Blessed beam adds two lights and can overlap the three previously covered spell lights.
    const extraLightVariants = hasJohnChrist ? 5 : 3;
    const warmStartedAt = performance.now(), programsBefore = renderer.info.programs?.length ?? 0;
    await withCombatVisualsForWarmup(scene, roots, async () => {
      await prewarmPointLightVariants(renderer, scene, camera, extraLightVariants);
      if (roots.length) renderer.render(scene, camera);
    });
    debugRecorder.event('render.shader-warmup', { durationMs: Math.round((performance.now() - warmStartedAt) * 100) / 100,
      addedPrograms: Math.max(0, (renderer.info.programs?.length ?? 0) - programsBefore), extraLightVariants, effectObjects: roots.length });
    renderer.render(scene, camera);
  })().finally(() => { arenaGraphicsPreparation = undefined; });
  return arenaGraphicsPreparation;
}

/** Compile and submit a hidden first frame before the loading screen opens. */
export async function prepareVisibleGameGraphics() {
  const jobs: Promise<unknown>[] = [];
  if (!game.classList.contains('hidden')) jobs.push(prepareArenaGraphics());
  if (characterPreviewRenderer && characterPreviewScene && characterPreviewCamera
    && !document.querySelector('.character-browser')?.classList.contains('hidden')) {
    const previewRenderer = characterPreviewRenderer, previewScene = characterPreviewScene, previewCamera = characterPreviewCamera;
    initializeSceneTextures(previewRenderer, previewScene);
    jobs.push(prewarmPointLightVariants(previewRenderer, previewScene, previewCamera, 0).then(() => characterPreviewComposer?.render()));
  }
  for (const preview of lobbyModelPreviews.values()) {
    if (preview.ready && !preview.disposed && preview.host.isConnected && preview.host.getClientRects().length) {
      jobs.push(preview.renderer.compileAsync(preview.scene, preview.camera).then(() => preview.renderer.render(preview.scene, preview.camera)));
    }
  }
  await Promise.all(jobs);
}
