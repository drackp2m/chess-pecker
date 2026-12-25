import type {
	AnswerDrawRequest,
	AnswerUndoRequest,
	AskUndoRequest,
	ExploreLiveGameRequest,
	LiveGame,
	LiveGameReply,
	LiveGameRequest,
	OpenLiveGameRequest,
	PlayLiveMoveRequest,
} from './live-game';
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
	'live-game:open': LiveGameMessage<OpenLiveGameRequest>;
	'live-game:move': LiveGameMessage<PlayLiveMoveRequest>;
	'live-game:explore': LiveGameMessage<ExploreLiveGameRequest>;
	'live-game:resign': LiveGameMessage<LiveGameRequest>;
	'live-game:claim': LiveGameMessage<LiveGameRequest>;
	'live-game:offer-draw': LiveGameMessage<LiveGameRequest>;
	'live-game:answer-draw': LiveGameMessage<AnswerDrawRequest>;
	'live-game:ask-undo': LiveGameMessage<AskUndoRequest>;
	'live-game:answer-undo': LiveGameMessage<AnswerUndoRequest>;
	'live-game:leave': (request: LiveGameRequest) => void;
}

export type ClientToServerEvent = keyof ClientToServerEvents;

export type UnansweredEvent = 'live-game:leave';

export type AnsweredEvent = Exclude<ClientToServerEvent, UnansweredEvent>;

export type ClientToServerRequest<E extends ClientToServerEvent> = Parameters<
	ClientToServerEvents[E]
>[0];

export type ServerToClientEvent = keyof ServerToClientEvents;
