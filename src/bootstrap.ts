import { onGameAssetActivity, prepareGameResources } from './game-assets.ts';
import { STARTUP_CHARACTERS } from './game-asset-catalog.ts';

const replayView = window.parent !== window && new URLSearchParams(location.search).get('replay-viewer') === '1';

const screen = document.getElementById('assetLoading')!;
const progress = document.getElementById('assetProgress') as HTMLProgressElement;
const status = document.getElementById('assetStatus')!;
const retry = document.getElementById('assetRetry') as HTMLButtonElement;
const app = document.getElementById('app')!;
let mainStarted = false;
let main: typeof import('./main.ts') | undefined;
let generation = 0;
let preparationFailed = false;
let pendingAssets = 0;
let blockingAssets = 0;
let startupReady = false;
const waitingForAssets = () => main?.isOnlineGame() ? blockingAssets : pendingAssets;

document.addEventListener('keydown', event => {
  if (!screen.hidden) event.stopImmediatePropagation();
}, { capture: true });

function failed(error: unknown) {
  preparationFailed = true;
  console.error('Game preparation failed.', error);
  screen.hidden = false;
  app.inert = true;
  screen.setAttribute('aria-busy', 'false');
  status.textContent = 'Could not prepare the game. Check your connection and try again.';
  retry.hidden = false;
}

async function revealWhenReady(token: number) {
  // Flush nested attachment promises (weapons, spirit forms, textures) first.
  await new Promise(resolve => setTimeout(resolve, 0));
  if (token !== generation || !main || !startupReady || preparationFailed || waitingForAssets() > 0) return;
  try {
    await main.prepareVisibleGameGraphics();
    if (token === generation && !preparationFailed && waitingForAssets() === 0) {
      screen.hidden = true;
      app.inert = false;
      screen.setAttribute('aria-busy', 'false');
    }
  } catch (error) { failed(error); }
}

async function start() {
  app.inert = true;
  preparationFailed = false;
  retry.hidden = true;
  screen.setAttribute('aria-busy', 'true');
  try {
    progress.removeAttribute('value');
    status.textContent = 'Starting Gridfall…';
    onGameAssetActivity(({ pending, blocking, error, progress: resources, status: message }) => {
      pendingAssets = pending;
      blockingAssets = blocking;
      const token = ++generation;
      if (error && (!startupReady || (!screen.hidden && !main?.isOnlineGame()))) {
        // Setup menus handle their own loading failures so Retry and Back remain available.
        failed(error);
        return;
      }
      if (waitingForAssets() > 0) {
        // Attaching an already parsed model is not a new loading screen.
        if (screen.hidden && blocking === 0) return;
        screen.hidden = false;
        app.inert = true;
        screen.setAttribute('aria-busy', 'true');
        if (message) {
          progress.removeAttribute('value');
          status.textContent = message;
        } else if (resources?.totalBytes) {
          progress.max = resources.totalBytes;
          progress.value = resources.loadedBytes;
          status.textContent = `Preparing resources · ${resources.completed}/${resources.total} · ${(resources.loadedBytes / 1048576).toFixed(1)} / ${(resources.totalBytes / 1048576).toFixed(1)} MiB`;
        } else {
          progress.removeAttribute('value');
          status.textContent = 'Preparing models and textures…';
        }
      } else if (!screen.hidden) void revealWhenReady(token);
    });
    if (!replayView) await prepareGameResources(undefined, STARTUP_CHARACTERS);
    mainStarted = true;
    main = await import('./main.ts');
    await main.prepareStartupGameGraphics();
    startupReady = true;
    void revealWhenReady(generation);
  } catch (error) {
    failed(error);
  }
}

retry.addEventListener('click', () => {
  if (mainStarted) location.reload();
  else void start();
});
void start();
