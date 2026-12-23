import type { LiveGame, LiveGameReply, LiveGameRequest, PlayLiveMoveRequest } from './live-game';
import type { UserNotification } from './notification';

export const SOCKET_PATH = '/socket.io';

export const SOCKET_UNAUTHORIZED = 'unauthorized';

export interface ServerToClientEvents {
	'game-invitation:changed': () => void;
	'live-game:changed': (game: LiveGame) => void;
	'notification:new': (notification: UserNotification) => void;
	'session:expired': () => void;
}

type LiveGameMessage<T> = (request: T, reply: (reply: LiveGameReply) => void) => void;

export interface ClientToServerEvents {
	'live-game:open': LiveGameMessage<LiveGameRequest>;
	'live-game:move': LiveGameMessage<PlayLiveMoveRequest>;
	'live-game:resign': LiveGameMessage<LiveGameRequest>;
}

export type ClientToServerEvent = keyof ClientToServerEvents;

export type ClientToServerRequest<E extends ClientToServerEvent> = Parameters<
	ClientToServerEvents[E]
>[0];

export type ServerToClientEvent = keyof ServerToClientEvents;
