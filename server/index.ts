import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { existsSync } from 'node:fs';
import { HistoryOutbox, buildIdentity } from './history-outbox.ts';
import { DEFAULT_STATS_URL } from '../shared/stats-config.ts';
import { managementCapabilities, statsManagementRouter } from './stats-management.ts';
import { serveClient } from './serve-client.ts';
import { botChallengeMiddleware } from './bot-challenge-store.ts';
import { botGameHistoryMiddleware } from './bot-game-history.ts';
import { GridfallRoom } from './duel-room.ts';

if (existsSync('.env')) process.loadEnvFile('.env');
const historyOutbox = new HistoryOutbox(process.env.GRIDFALL_STATS_OUTBOX || '.gridfall-history', process.env.GRIDFALL_STATS_URL || DEFAULT_STATS_URL, process.env.GRIDFALL_STATS_WRITE_KEY ?? '');
const identity = buildIdentity();
historyOutbox.start();

class DuelRoom extends GridfallRoom {
  protected readonly identity = identity;
  protected readonly historyOutbox = historyOutbox;
}

// Protocol pongs are handled by the browser, including background tabs.
const transport = new WebSocketTransport({ pingInterval: 2000, pingMaxRetries: 2 });
const app = transport.getExpressApp();
const statsManagement = { url: process.env.GRIDFALL_STATS_URL || DEFAULT_STATS_URL,
  importKey: process.env.GRIDFALL_STATS_IMPORT_KEY, adminKey: process.env.GRIDFALL_STATS_ADMIN_KEY };
app.get('/api/stats-config', (request, response) => response.set('Cache-Control', 'no-store').json({ url: statsManagement.url, ...managementCapabilities(request, statsManagement) }));
app.use('/api/stats-management', statsManagementRouter(statsManagement));
app.use(botGameHistoryMiddleware());
app.use(botChallengeMiddleware());
serveClient(app);
const gameServer = new Server({ transport });
gameServer.define('duel', DuelRoom);
const port = Number(process.env.PORT ?? 2567);
await gameServer.listen(port, process.env.GRIDFALL_BIND_HOST || '0.0.0.0');
console.log(`Gridfall is serving the game and multiplayer rooms on port ${port}`);
