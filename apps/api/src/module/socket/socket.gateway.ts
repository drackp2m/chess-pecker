import { SOCKET_UNAUTHORIZED } from '@chesspecker/api-definitions';
import { Inject } from '@nestjs/common';
import {
	OnGatewayConnection,
	OnGatewayInit,
	WebSocketGateway,
	WebSocketServer,
} from '@nestjs/websockets';

import { AppBroadcast, AppServer, AppSocket } from './definition/socket-server.type';
import { AuthenticateSocketUseCase } from './use-case/authenticate-socket.use-case';
import { userRoom } from './util/socket-room.util';

const MAX_TIMER_DELAY_MS = 2_147_483_647;

@WebSocketGateway()
export class SocketGateway implements OnGatewayInit<AppServer>, OnGatewayConnection<AppSocket> {
	@WebSocketServer()
	private readonly server!: AppServer;

	constructor(
		@Inject(AuthenticateSocketUseCase)
		private readonly authenticateSocket: AuthenticateSocketUseCase,
	) {}

	afterInit(server: AppServer): void {
		server.use((socket, next) => {
			this.authenticateSocket
				.execute(socket.handshake.headers.cookie)
				.then((data) => {
					socket.data = data;
					next();
				})
				.catch(() => {
					next(new Error(SOCKET_UNAUTHORIZED));
				});
		});
	}

	handleConnection(socket: AppSocket): void {
		void socket.join(userRoom(socket.data.userUuid));

		const expiry = setTimeout(() => {
			socket.emit('session:expired');
			socket.disconnect(true);
		}, untilExpiry(socket.data.expiresAt));

		socket.once('disconnect', () => {
			clearTimeout(expiry);
		});
	}

	toUser(userUuid: string): AppBroadcast {
		return this.server.to(userRoom(userUuid));
	}

	isOnline(userUuid: string): boolean {
		return this.server.sockets.adapter.rooms.has(userRoom(userUuid));
	}
}

function untilExpiry(expiresAt: number): number {
	return Math.min(Math.max(expiresAt - Date.now(), 0), MAX_TIMER_DELAY_MS);
}
