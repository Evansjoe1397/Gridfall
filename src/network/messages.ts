import type { Room } from '@colyseus/sdk';
import type { ClientArgs, ClientMessages, ServerMessages } from '../../shared/protocol.ts';

export function send<K extends keyof ClientMessages>(room: Room, type: K, ...args: ClientArgs<K>) {
  room.send(type, args[0]);
}

export function listen<K extends keyof ServerMessages>(room: Room, type: K, handler: (data: ServerMessages[K]) => void) {
  return room.onMessage<ServerMessages[K]>(type, handler);
}
