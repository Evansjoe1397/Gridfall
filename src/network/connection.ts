import { Client, ErrorCode, type Room } from '@colyseus/sdk';
import type { JoinOptions, ServerMessages } from '../../shared/protocol.ts';
import { trackOnlineSession, type OnlineSessions } from '../online-session.ts';
import { listen } from './messages.ts';

export async function connectRoom(endpoint: string, action: 'create' | 'join', roomId: string, options: JoinOptions,
  sessions: OnlineSessions, failed: (message: string) => void, client = new Client(endpoint)): Promise<Room> {
  if (action === 'create') return client.create('duel', options);
  const token = sessions.read(roomId);
  if (!token) return client.joinById(roomId, { password: options.password });
  if (!token.startsWith(roomId + ':') || token.length === roomId.length + 1) {
    sessions.forget(roomId, token);
    throw new Error('Your saved session is invalid. Join again to request an available seat.');
  }
  try {
    return await client.reconnect(token);
  } catch (error) {
    failed(error instanceof Error ? error.message : String(error));
    const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
    if (code === ErrorCode.MATCHMAKE_EXPIRED || code === ErrorCode.MATCHMAKE_INVALID_ROOM_ID) {
      sessions.forget(roomId, token);
      throw new Error('Your saved session has expired. Join again to request an available seat.', { cause: error });
    }
    // Never silently switch seats during a failed reconnect.
    throw new Error('Could not restore your session. Try the room link again. Your saved session has been kept.', { cause: error });
  }
}

export function subscribeRoom(room: Room, sessions: OnlineSessions, isCurrent: () => boolean) {
  const cleanup: (() => void)[] = [];
  let active = true;
  const current = () => active && isCurrent();
  const stopTracking = trackOnlineSession(room, sessions, current);
  function receive<K extends keyof ServerMessages>(type: K, handler: (data: ServerMessages[K]) => void) {
    cleanup.push(listen(room, type, data => { if (current()) handler(data); }));
  }
  function lifecycle(handlers: {
    error(code: number, message?: string): void;
    drop(code: number, reason?: string): void;
    reconnect(): void;
    leave(code: number, reason?: string): void;
  }) {
    const error = (code: number, message?: string) => { if (current()) handlers.error(code, message); };
    const drop = (code: number, reason?: string) => { if (current()) handlers.drop(code, reason); };
    const reconnect = () => { if (current()) handlers.reconnect(); };
    const leave = (code: number, reason?: string) => { if (current()) handlers.leave(code, reason); };
    room.onError(error);
    room.onDrop(drop);
    room.onReconnect(reconnect);
    room.onLeave(leave);
    cleanup.push(() => {
      room.onError.remove(error);
      room.onDrop.remove(drop);
      room.onReconnect.remove(reconnect);
      room.onLeave.remove(leave);
    });
  }
  function dispose() {
    if (!active) return;
    active = false;
    stopTracking();
    for (const remove of cleanup.splice(0)) remove();
  }
  return { receive, lifecycle, dispose };
}

export async function closeOnlineRoom(leavingRoom: Room) {
  // The SDK's leave promise never resolves for an already closed socket.
  leavingRoom.reconnection.maxRetries = 0;
  if (!leavingRoom.connection.isOpen) return;
  let leaveTimeout: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    leavingRoom.leave().catch(() => undefined),
    new Promise<void>(resolve => { leaveTimeout = setTimeout(resolve, 1500); }),
  ]).finally(() => clearTimeout(leaveTimeout));
}
