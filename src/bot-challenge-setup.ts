import { BOT_CHALLENGE_NAME_LIMIT, challengeName } from '../shared/bot-challenge.ts';
import type { HotseatCharacterId } from '../shared/game.ts';
import { challengeTester, rememberChallengeTester } from './bot-challenge-client.ts';

export function showChallengeSetup(panel: HTMLElement, roster: readonly HotseatCharacterId[],
  characterButton: (character: HotseatCharacterId) => string, backToHotseat: () => void,
  start: (team: readonly HotseatCharacterId[], tester: string, back: () => void) => void) {
  function showSize() {
    panel.innerHTML = '<p class="eyebrow">Hotseat</p><h2>Bot Challenge</h2><p>Win duels to eliminate the opposing team.</p>'
      + '<div class="character-choices challenge-team-sizes">' + roster.map((_, index) => {
        const size = index + 1;
        return '<button type="button" data-challenge-size="' + size + '"><strong>' + size + ' vs ' + size + '</strong></button>';
      }).join('') + '</div><button class="lobby-back-button" type="button" data-challenge-back>Back</button>';
    panel.querySelectorAll<HTMLButtonElement>('[data-challenge-size]').forEach(button => {
      button.onclick = () => {
        const size = Number(button.dataset.challengeSize);
        if (size === roster.length) showName(roster, showSize);
        else showTeam(size);
      };
    });
    panel.querySelector<HTMLButtonElement>('[data-challenge-back]')!.onclick = backToHotseat;
  }

  function showTeam(size: number, initial: readonly HotseatCharacterId[] = []) {
    panel.innerHTML = '<p class="eyebrow">Bot Challenge · ' + size + ' vs ' + size + '</p><h2>Choose your team</h2>'
      + '<div class="character-choices">' + roster.map(characterButton).join('') + '</div>'
      + '<div class="challenge-setup-actions"><button class="lobby-back-button" type="button" data-challenge-back>Back</button>'
      + '<button type="button" data-challenge-proceed>Continue</button><span role="status" data-challenge-count></span></div>';
    const selected = new Set(initial);
    const cards = [...panel.querySelectorAll<HTMLButtonElement>('[data-hotseat-character]')];
    const proceed = panel.querySelector<HTMLButtonElement>('[data-challenge-proceed]')!;
    const count = panel.querySelector('[data-challenge-count]')!;
    const update = () => {
      for (const card of cards) {
        const picked = selected.has(card.dataset.hotseatCharacter as HotseatCharacterId);
        card.setAttribute('aria-pressed', String(picked));
        card.disabled = !picked && selected.size === size;
      }
      count.textContent = selected.size + ' of ' + size + ' selected';
      proceed.disabled = selected.size !== size;
    };
    for (const card of cards) {
      card.classList.add('challenge-team-card');
      card.onclick = () => {
        const character = card.dataset.hotseatCharacter as HotseatCharacterId;
        if (!selected.delete(character) && selected.size < size) selected.add(character);
        update();
      };
    }
    update();
    proceed.onclick = () => {
      const team = [...selected];
      showName(team, () => showTeam(size, team));
    };
    panel.querySelector<HTMLButtonElement>('[data-challenge-back]')!.onclick = showSize;
  }

  function showName(team: readonly HotseatCharacterId[], back: () => void) {
    const remembered = challengeTester();
    if (remembered) { start(team, remembered, back); return; }
    showNameForm(team, back);
  }

  function showNameForm(team: readonly HotseatCharacterId[], back: () => void, draft = '') {
    panel.innerHTML = '<p class="eyebrow">Bot Challenge</p><h2>Enter your tester name</h2>'
      + '<form class="challenge-name-form"><label>Player Name<input name="tester" required maxlength="' + BOT_CHALLENGE_NAME_LIMIT
      + '" autocomplete="nickname"></label><p>This name is saved in this browser and shown in Bot Challenge Stats.</p>'
      + '<div class="challenge-setup-actions"><button class="lobby-back-button" type="button" data-challenge-back>Back</button>'
      + '<button type="submit">Start Challenge</button></div></form>';
    const form = panel.querySelector<HTMLFormElement>('form')!;
    const input = form.elements.namedItem('tester') as HTMLInputElement;
    input.value = draft;
    input.focus();
    input.oninput = () => input.setCustomValidity('');
    form.onsubmit = event => {
      event.preventDefault();
      const result = challengeName.safeParse(input.value);
      if (!result.success) { input.setCustomValidity('Enter a tester name.'); input.reportValidity(); return; }
      rememberChallengeTester(result.data);
      start(team, result.data, () => showNameForm(team, back, result.data));
    };
    panel.querySelector<HTMLButtonElement>('[data-challenge-back]')!.onclick = back;
  }

  showSize();
}
