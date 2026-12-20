import { FINAL_CHAMPION_DESCRIPTION, FINAL_CHAMPION_STATUS, type HotseatCharacterId } from '../shared/game.ts';
import type { MortalKombatDuel, MortalKombatRun } from '../shared/mortal-kombat.ts';

export function mortalKombatLadderMarkup(run: MortalKombatRun, duel: MortalKombatDuel, previousIndex: number | undefined,
  profile: (character: HotseatCharacterId) => { name: string; portrait?: string }, arena: string) {
  const player = profile(run.human), opponent = profile(duel.bot);
  const row = run.duels.length - duel.index;
  const climbing = previousIndex !== undefined && previousIndex < duel.index;
  const portrait = (source: string | undefined) => source ? `<img src="${source}" alt="" draggable="false">` : '';
  const rungs = run.duels.map(match => {
    const bot = profile(match.bot);
    const current = match.index === duel.index;
    return `<li class="ladder-rung${match.index < run.wins ? ' defeated' : ''}${match.final ? ' final' : ''}"
      style="--rung:${run.duels.length - match.index}" ${current ? 'aria-current="step"' : ''}>
      ${portrait(bot.portrait)}<div><strong>${bot.name}</strong>
      <small>${match.index < run.wins ? 'Defeated' : match.final ? 'Final opponent' : current ? 'Next opponent' : ''}</small></div></li>`;
  }).join('');
  return `<section class="mortal-kombat-panel">
    <div class="ladder-copy"><p class="eyebrow">Hotseat Duel</p><h2 id="mortalKombatTitle">Mortal Kombat</h2>
      <p class="ladder-progress">Duel ${duel.index + 1} of ${run.duels.length}</p>
      <h3>${opponent.name}</h3><p>${arena}</p>
      ${duel.final ? `<p class="ladder-champion"><strong>${FINAL_CHAMPION_STATUS}</strong> ${FINAL_CHAMPION_DESCRIPTION}</p>` : ''}
      <div class="ladder-actions"><button type="button" data-ladder-fight>Fight</button><button type="button" data-ladder-back>${previousIndex === undefined ? 'Back to Character Select' : 'Back to Results'}</button></div>
      <p class="ladder-loading" role="status" data-ladder-loading></p>
    </div>
    <div class="ladder-track">
      <ol aria-label="Opponents in duel order">${rungs}</ol>
      <div class="ladder-player${climbing ? ' climbing' : ''}" style="--rung:${row}" aria-label="${player.name}, your character">
        ${portrait(player.portrait)}<span>You</span>
      </div>
    </div>
  </section>`;
}
