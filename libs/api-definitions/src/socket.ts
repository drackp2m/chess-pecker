import type { UserNotification } from './notification';

export const SOCKET_PATH = '/socket.io';

export const SOCKET_UNAUTHORIZED = 'unauthorized';

export interface ServerToClientEvents {
	'game-invitation:changed': () => void;
	'notification:new': (notification: UserNotification) => void;
	'session:expired': () => void;
}

export type ClientToServerEvents = Record<never, never>;

export type ServerToClientEvent = keyof ServerToClientEvents;
