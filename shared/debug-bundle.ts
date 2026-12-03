import { projectDebugState } from './debug-recording.ts';
export const DEBUG_DUMP_LIMIT_BYTES = 5 * 1024 * 1024;
const byteSize = (text: string) => new TextEncoder().encode(text).length;
export type IndexEntry = { source: string; n: number; k: string; t: number };
export type ServerResult = { status: string; text?: string; error?: string };

/** A separate state appendix is expendable; chronological gameplay must never be cut silently. */
export function buildDebugBundle(client: string, summary: unknown, server: ServerResult, state: unknown,
  index: IndexEntry[] = [], limitBytes = DEBUG_DUMP_LIMIT_BYTES): string {
  const omitted: string[] = [];
  let serverSummary: Record<string, unknown> | undefined;
  const allIndex = [...index];
  if (server.text) {
    try {
      const headerLine = server.text.slice(0, server.text.indexOf('\n'));
      serverSummary = JSON.parse(headerLine);
      for (const line of server.text.split('\n')) {
        if (allIndex.length >= 512) break;
        if (!/"k":"[^"]*(?:error|issue|drop|reconnect|leave|left|failed|rejected)/.test(line)) continue;
        const event = JSON.parse(line);
        if (typeof event.n === 'number') allIndex.push({ source: 'server', n: event.n, k: event.k, t: event.t });
      }
    } catch { serverSummary = { incomplete: true, error: 'Invalid server recording header' }; }
  }
  const header = JSON.stringify({ k: 'dump', version: 1, exportedAt: new Date().toISOString(),
    limitBytes, client: summary, server: { status: server.status, summary: serverSummary ? { incomplete: serverSummary.incomplete, events: serverSummary.events, dropped: serverSummary.dropped } : undefined,
      ...(server.error ? { error: server.error } : {}) },
    index: allIndex, reading: 'Read the index first, then each source timeline sequentially. Client/server clocks are relative to their own recording starts; network.debug-meta correlates authoritative revisions. State appendix is current at export request. performance.sample.delta changes use the same JSON Pointer/splice format as state.delta.' }) + '\n';
  const reserve = 4096;
  let text = header;
  const addSection = (source: string, content: string) => {
    const section = JSON.stringify({ k: 'section', source }) + '\n' + content;
    if (byteSize(text) + byteSize(section) > limitBytes - reserve) { omitted.push(source); return; }
    text += section;
  };
  addSection('client', client);
  if (server.text) addSection('server', server.text);
  else if (server.status !== 'offline') omitted.push('server');
  const stateLine = JSON.stringify({ k: 'current-state', d: projectDebugState(state) }) + '\n';
  if (byteSize(text) + byteSize(stateLine) <= limitBytes - reserve) text += stateLine;
  else omitted.push('current-state');
  const clientIncomplete = !!(summary && typeof summary === 'object' && 'incomplete' in summary && summary.incomplete);
  const intentionalGaps = !!(summary && typeof summary === 'object' && 'intentionalGaps' in summary && summary.intentionalGaps);
  text += JSON.stringify({ k: 'dump.end', incomplete: clientIncomplete || intentionalGaps || !!serverSummary?.incomplete || omitted.length > 0,
    omitted, note: 'Missing server diagnostics are expected for offline games. Recorder headers/footers declare dropped telemetry and any incomplete gameplay prefix.' }) + '\n';
  // Protect callers supplying an unexpectedly huge header or malicious peer metadata.
  if (byteSize(text) > limitBytes) return JSON.stringify({ k: 'dump', version: 1, limitBytes }) + '\n' +
    JSON.stringify({ k: 'dump.end', incomplete: true, omitted: ['client', 'server', 'current-state'], error: 'Export envelope exceeds size limit' }) + '\n';
  return text;
}

