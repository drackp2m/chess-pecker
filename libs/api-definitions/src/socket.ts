import type { UserNotification } from './notification';

export const SOCKET_PATH = '/socket.io';

export const SOCKET_UNAUTHORIZED = 'unauthorized';

export interface ServerToClientEvents {
	'notification:new': (notification: UserNotification) => void;
	'session:expired': () => void;
}

export type ClientToServerEvents = Record<never, never>;

export type ServerToClientEvent = keyof ServerToClientEvents;
