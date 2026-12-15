import { defineConfig } from 'vite';
import { execFileSync } from 'node:child_process';
import { gameAssetsPlugin } from './build/game-assets-plugin.ts';
import { botChallengeMiddleware } from './server/bot-challenge-store.ts';
import { botGameHistoryMiddleware } from './server/bot-game-history.ts';

function diagnosticBuildIdentity() {
  const builtAt = new Date().toISOString();
  try {
    return {
      commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      dirty: Boolean(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()),
      builtAt,
    };
  } catch { return { commit: null, dirty: null, builtAt }; }
}

export default defineConfig({
  plugins: [gameAssetsPlugin(), { name: 'local-bot-game-history', configResolved(config) {
    config.server.fs.deny.push('**/.gridfall-bot-games/**', '**/.gridfall-bot-challenges/**');
  }, configureServer(server) {
    server.middlewares.use(botGameHistoryMiddleware());
    server.middlewares.use(botChallengeMiddleware());
  }, configurePreviewServer(server) {
    server.middlewares.use(botChallengeMiddleware());
  } }],
  define: { __GRIDFALL_BUILD__: JSON.stringify(diagnosticBuildIdentity()) },
  server: {
    proxy: {
      '/api/stats-config': { target: 'http://127.0.0.1:2567', changeOrigin: false },
      '/api/stats-management': { target: 'http://127.0.0.1:2567', changeOrigin: false },
    },
  },
});
