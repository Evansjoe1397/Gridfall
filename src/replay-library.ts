import { isMatchReplay, ReplayChunkAssembler, type MatchReplay, type ReplayChunk, type ReplaySummary } from '../shared/match-replay.ts';
import './replay.css';

export const isReplayViewer = window.parent !== window && new URLSearchParams(location.search).get('replay-viewer') === '1';

async function replayTransaction<T>(stores: string[], mode: IDBTransactionMode, operation: (tx: IDBTransaction) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('gridfall-replays', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('matches', { keyPath: 'summary.id' });
      request.result.createObjectStore('summaries', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(stores, mode);
      const request = operation(transaction);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

function saveReplay(replay: MatchReplay) {
  return replayTransaction(['matches', 'summaries'], 'readwrite', transaction => {
    transaction.objectStore('summaries').put(replay.summary);
    return transaction.objectStore('matches').put(replay);
  });
}

export function mountReplayLibrary(button: HTMLButtonElement, onSaved: () => void) {
  const savedIds = new Set<string>();
  const pendingSaves = new Map<string, Promise<void>>();
  const viewer = document.createElement('dialog');
  viewer.className = 'replay-dialog replay-player';
  viewer.setAttribute('aria-label', 'Match replay');
  viewer.innerHTML = `<header><strong>Match Replay</strong><div class="replay-player-actions">
    <button type="button" data-replay-save>Save Replay</button><button type="button" data-replay-back autofocus>Back</button></div>
    <p class="replay-save-status" role="status" hidden></p></header>`;
  const saveButton = viewer.querySelector<HTMLButtonElement>('[data-replay-save]')!;
  const saveStatus = viewer.querySelector<HTMLElement>('.replay-save-status')!;
  const viewerBack = viewer.querySelector<HTMLButtonElement>('[data-replay-back]')!;
  viewerBack.onclick = () => viewer.close();
  document.body.append(viewer);

  const library = document.createElement('dialog');
  library.className = 'replay-dialog replay-library';
  library.setAttribute('aria-labelledby', 'replayLibraryTitle');
  library.innerHTML = '<header><h2 id="replayLibraryTitle">Saved Replays</h2><button type="button" autofocus>Back to Main Menu</button></header><div aria-live="polite"></div>';
  const list = library.querySelector('div')!;
  library.querySelector('button')!.onclick = () => library.close();
  document.body.append(library);

  let current: { frame: HTMLIFrameElement; replay: MatchReplay; focus: HTMLElement | null } | undefined;
  function updateSaveButton() {
    const id = current?.replay.summary.id;
    const saved = Boolean(id && savedIds.has(id));
    const saving = Boolean(id && pendingSaves.has(id));
    saveButton.disabled = saved || saving;
    saveButton.textContent = saved ? 'Replay Saved' : saving ? 'Saving…' : 'Save Replay';
  }

  async function persist(replay: MatchReplay) {
    const { id } = replay.summary;
    if (savedIds.has(id)) return;
    const pending = pendingSaves.get(id);
    if (pending) return pending;
    const operation = saveReplay(replay).then(() => {
      savedIds.add(id);
      onSaved();
    }).finally(() => {
      pendingSaves.delete(id);
      updateSaveButton();
    });
    pendingSaves.set(id, operation);
    updateSaveButton();
    return operation;
  }

  saveButton.onclick = async () => {
    const opened = current;
    if (!opened) return;
    saveStatus.hidden = true;
    try {
      await persist(opened.replay);
    } catch (error) {
      console.error('Could not save replay.', error);
      if (current !== opened || !viewer.open) return;
      saveStatus.textContent = 'Could not save the replay. Check browser storage and try again.';
      saveStatus.hidden = false;
    }
  };

  window.addEventListener('message', event => {
    if (!current || !viewer.open || event.origin !== location.origin || event.source !== current.frame.contentWindow) return;
    if (event.data === 'gridfall-replay-ready') {
      current.frame.contentWindow?.postMessage({ type: 'gridfall-replay', replay: current.replay }, location.origin);
    }
    if (event.data === 'gridfall-replay-exit') viewer.close();
  });
  viewer.addEventListener('close', () => {
    if (viewer.open) return;
    current?.frame.remove();
    current?.focus?.focus();
    current = undefined;
  });

  function play(replay: MatchReplay, focus = document.activeElement as HTMLElement | null) {
    if (viewer.open) return;
    current?.frame.remove();
    const frame = document.createElement('iframe');
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('replay-viewer', '1');
    frame.src = url.toString();
    frame.title = 'Gridfall cinematic replay';
    current = { frame, replay, focus };
    viewerBack.textContent = library.open ? 'Back to Saved Replays' : 'Back to Match Results';
    saveStatus.hidden = true;
    updateSaveButton();
    viewer.append(frame);
    viewer.showModal();
  }

  button.onclick = async () => {
    if (library.open) return;
    list.textContent = 'Loading saved replays…';
    library.showModal();
    try {
      const matches: ReplaySummary[] = await replayTransaction(['summaries'], 'readonly', tx => tx.objectStore('summaries').getAll());
      matches.sort((a, b) => b.endedAt - a.endedAt);
      list.replaceChildren();
      if (!matches.length) list.textContent = 'No saved replays. You can save one from the match results.';
      for (const summary of matches) {
        savedIds.add(summary.id);
        const row = document.createElement('button');
        row.className = 'replay-library-match';
        row.type = 'button';
        const title = document.createElement('strong');
        title.textContent = summary.players.map(player => player.name).join(' vs. ');
        const details = document.createElement('small');
        const winner = summary.players.find(player => player.id === summary.winner);
        details.textContent = [new Date(summary.endedAt).toLocaleString(), summary.mode === 'online' ? 'Multiplayer' : 'Hotseat',
          summary.arena[0]?.toUpperCase() + summary.arena.slice(1), summary.battle && `Match ${summary.battle}`,
          winner ? `${winner.name} won` : 'Draw'].filter(Boolean).join(' · ');
        row.append(title, details);
        row.onclick = async () => {
          row.disabled = true;
          try {
            const replay: unknown = await replayTransaction(['matches'], 'readonly', tx => tx.objectStore('matches').get(summary.id));
            if (!isMatchReplay(replay)) throw new Error('Unsupported replay format.');
            if (library.open) {
              row.disabled = false;
              row.focus();
              play(replay);
            }
          } catch {
            details.textContent = 'Could not open this saved replay.';
          } finally {
            row.disabled = false;
          }
        };
        list.append(row);
      }
    } catch {
      list.textContent = 'Could not load saved replays from this browser.';
    }
  };

  return { play, persist, isSaved: (id: string) => savedIds.has(id),
    get active() { return viewer.open; }, get dialogOpen() { return viewer.open || library.open; } };
}

export class OnlineReplayDownload {
  private transfer?: { id: string; assembler: ReplayChunkAssembler; timer: number;
    promise: Promise<MatchReplay>; resolve: (replay: MatchReplay) => void; reject: (error: Error) => void };

  request(summary: ReplaySummary, send: (id: string) => void): Promise<MatchReplay> {
    if (this.transfer?.id === summary.id) return this.transfer.promise;
    this.cancel();
    let resolve!: (replay: MatchReplay) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<MatchReplay>((finish, fail) => { resolve = finish; reject = fail; });
    this.transfer = { id: summary.id, assembler: new ReplayChunkAssembler(summary.id), promise, resolve, reject,
      timer: window.setTimeout(() => this.cancel(), 20_000) };
    try { send(summary.id); } catch { this.cancel(); }
    return promise;
  }

  receive(chunk: ReplayChunk) {
    const pending = this.transfer;
    if (!pending) return;
    try {
      const replay = pending.assembler.receive(chunk);
      if (!replay) return;
      window.clearTimeout(pending.timer);
      this.transfer = undefined;
      pending.resolve(replay);
    } catch {
      this.cancel(pending.id);
    }
  }

  cancel(id?: string) {
    const pending = this.transfer;
    if (!pending || id && id !== pending.id) return;
    window.clearTimeout(pending.timer);
    this.transfer = undefined;
    pending.reject(new Error('The match replay is unavailable. Try again while connected to the room.'));
  }
}
