import type { ClientToServerEvents, ServerToClientEvents } from '@chesspecker/api-definitions';
import type { BroadcastOperator, Server, Socket } from 'socket.io';

import { SocketData } from './socket-data.interface';

export type AppServer = Server<
	ClientToServerEvents,
	ServerToClientEvents,
	Record<never, never>,
	SocketData
>;

export type AppSocket = Socket<
	ClientToServerEvents,
	ServerToClientEvents,
	Record<never, never>,
	SocketData
>;

export type AppBroadcast = BroadcastOperator<ServerToClientEvents, SocketData>;
