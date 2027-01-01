import './merylin-look.css';
import classicPortrait from './assets/merylin-looks/classic.webp?url';
import starweaverPortrait from './assets/merylin-looks/starweaver.webp?url';
import { MERYLIN_LOOKS, type MerylinLook } from '../shared/merylin-look.ts';
import { MERYLIN_RIGS } from './merylinRig.ts';

const storageKey = 'gridfall.merylinLook';
const portraits: Record<MerylinLook, string> = { classic: classicPortrait, starweaver: starweaverPortrait };
let preferred: MerylinLook = 'classic';
try { if (localStorage.getItem(storageKey) === 'starweaver') preferred = 'starweaver'; } catch { /* Storage may be unavailable. */ }

export function preferredMerylinLook() { return preferred; }

/** Shown under Merylin's card on every selection screen and in her archive entry. */
export function merylinLookSwitch() {
  return `<div class="merylin-look-switch" role="group" aria-label="Merylin's character model"><span>MODEL</span>${MERYLIN_LOOKS.map(look =>
    `<button type="button" data-merylin-look="${look}" aria-pressed="${look === preferred}"><img src="${portraits[look]}" alt="" draggable="false"><b>${MERYLIN_RIGS[look].label}</b></button>`).join('')}</div>`;
}

/** One listener serves every screen, since the selection panels are rebuilt often. */
export function initializeMerylinLookSwitch(changed: (look: MerylinLook) => void) {
  document.addEventListener('click', event => {
    const button = (event.target as Element | null)?.closest?.<HTMLButtonElement>('[data-merylin-look]');
    const look = MERYLIN_LOOKS.find(name => name === button?.dataset.merylinLook);
    if (!look || look === preferred) return;
    preferred = look;
    try { localStorage.setItem(storageKey, look); } catch { /* Keep the session preference. */ }
    document.querySelectorAll<HTMLButtonElement>('[data-merylin-look]').forEach(other =>
      other.setAttribute('aria-pressed', String(other.dataset.merylinLook === look)));
    changed(look);
  });
}
