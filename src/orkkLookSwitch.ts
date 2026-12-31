import './orkk-look.css';
import classicPortrait from './assets/orkk-looks/classic.webp?url';
import professorPortrait from './assets/orkk-looks/professor.webp?url';
import runebinderPortrait from './assets/orkk-looks/runebinder.webp?url';
import stargazerPortrait from './assets/orkk-looks/stargazer.webp?url';
import { characterProfile } from './character-profiles.ts';
import { ORKK_LOOKS, type OrkkLook } from '../shared/orkk-look.ts';

const storageKey = 'gridfall.orkkLook';
const looks: Record<OrkkLook, { label: string; portrait: string }> = {
  classic: { label: 'Classic', portrait: classicPortrait },
  professor: { label: 'Professor', portrait: professorPortrait },
  stargazer: { label: 'Stargazer', portrait: stargazerPortrait },
  runebinder: { label: 'Runebinder', portrait: runebinderPortrait },
};
let preferred: OrkkLook = 'classic';
try { preferred = ORKK_LOOKS.find(look => look === localStorage.getItem(storageKey)) ?? 'classic'; } catch { /* Storage may be unavailable. */ }

export function preferredOrkkLook() { return preferred; }

/** Shown under Da Orkk's card on every selection screen and in his archive entry. */
export function orkkLookSwitch() {
  return `<div class="orkk-look-switch" role="group" aria-label="Da Orkk's character model">${ORKK_LOOKS.map(look =>
    `<button type="button" data-orkk-look="${look}" aria-pressed="${look === preferred}"><img src="${looks[look].portrait}" alt="" draggable="false"><b>${looks[look].label}</b></button>`).join('')}</div>`;
}

/** One listener serves every screen, since the selection panels are rebuilt often. */
export function initializeOrkkLookSwitch(changed: (look: OrkkLook) => void) {
  document.addEventListener('click', event => {
    const button = (event.target as Element | null)?.closest?.<HTMLButtonElement>('[data-orkk-look]');
    const look = ORKK_LOOKS.find(name => name === button?.dataset.orkkLook);
    if (!look || look === preferred) return;
    preferred = look;
    try { localStorage.setItem(storageKey, look); } catch { /* Keep the session preference. */ }
    document.querySelectorAll<HTMLButtonElement>('[data-orkk-look]').forEach(other =>
      other.setAttribute('aria-pressed', String(other.dataset.orkkLook === look)));
    document.querySelectorAll<HTMLElement>('.character-choice-card[data-profile-character="orkk"]').forEach(card => {
      card.dataset.look = look;
      const portrait = card.querySelector<HTMLImageElement>('.character-choice-portrait img');
      if (portrait) portrait.src = characterProfile('orkk', 'profile', look)!;
    });
    changed(look);
  });
}
