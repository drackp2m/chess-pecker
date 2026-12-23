import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { UnauthorizedException } from '../../shared/exception/unauthorized-exception.exception';

import { SocketData } from './definition/socket-data.interface';
import { AppBroadcast, AppServer, AppSocket } from './definition/socket-server.type';
import { SocketGateway } from './socket.gateway';
import { AuthenticateSocketUseCase } from './use-case/authenticate-socket.use-case';

type Middleware = Parameters<AppServer['use']>[0];

const NOW = new Date('2026-12-02T10:00:00.000Z');

function connectedSocket(data: SocketData): AppSocket {
	const socket = mock<AppSocket>({ data });

	socket.once.mockReturnValue(socket);

	return socket;
}

function disconnectHandler(socket: AppSocket): () => void {
	const call = vi.mocked(socket.once).mock.calls.find(([event]) => 'disconnect' === event);

	return call?.[1] as () => void;
}

describe('SocketGateway', () => {
	let gateway: SocketGateway;

	const authenticateSocket = mock<AuthenticateSocketUseCase>();
	const server = mock<AppServer>();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				SocketGateway,
				{ provide: AuthenticateSocketUseCase, useValue: authenticateSocket },
			],
		}).compile();

		gateway = module.get(SocketGateway);
		Object.assign(gateway, { server });
	});

	beforeEach(() => {
		vi.useFakeTimers({ now: NOW });
		mockReset(authenticateSocket);
		mockReset(server);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe('afterInit', () => {
		function installedMiddleware(): Middleware {
			gateway.afterInit(server);

			const [call] = server.use.mock.calls;

			if (undefined === call) {
				throw new Error('afterInit installed no middleware');
			}

			return call[0];
		}

		it('refuses the handshake as unauthorized when the session does not check out', async () => {
			const socket = mock<AppSocket>({ handshake: { headers: {} } });
			const next = vi.fn();

			authenticateSocket.execute.mockRejectedValue(
				new UnauthorizedException('missing access token', 'socket'),
			);
			installedMiddleware()(socket, next);
			await vi.waitFor(() => {
				expect(next).toHaveBeenCalled();
			});

			expect(next).toHaveBeenCalledWith(new Error('unauthorized'));
		});

		it('lets the handshake through with whoever owns the cookie', async () => {
			const socket = mock<AppSocket>({ handshake: { headers: { cookie: 'session' } } });
			const next = vi.fn();
			const data: SocketData = { userUuid: 'ada', expiresAt: NOW.getTime() + 1000 };

			authenticateSocket.execute.mockResolvedValue(data);
			installedMiddleware()(socket, next);
			await vi.waitFor(() => {
				expect(next).toHaveBeenCalled();
			});

			expect(authenticateSocket.execute).toHaveBeenCalledWith('session');
			expect(socket.data).toEqual(data);
			expect(next).toHaveBeenCalledWith();
		});
	});

	describe('handleConnection', () => {
		it('joins the room of its owner', () => {
			const socket = connectedSocket({ userUuid: 'ada', expiresAt: NOW.getTime() + 1000 });

			gateway.handleConnection(socket);

			expect(socket.join).toHaveBeenCalledWith('user:ada');
		});

		it('says the session expired and disconnects when the token does', () => {
			const socket = connectedSocket({ userUuid: 'ada', expiresAt: NOW.getTime() + 1000 });

			gateway.handleConnection(socket);
			vi.advanceTimersByTime(999);

			expect(socket.disconnect).not.toHaveBeenCalled();

			vi.advanceTimersByTime(1);

			expect(socket.emit).toHaveBeenCalledWith('session:expired');
			expect(socket.disconnect).toHaveBeenCalledWith(true);
		});

		it('disconnects at once a token that is already past its expiry', () => {
			const socket = connectedSocket({ userUuid: 'ada', expiresAt: NOW.getTime() - 1000 });

			gateway.handleConnection(socket);
			vi.advanceTimersByTime(0);

			expect(socket.disconnect).toHaveBeenCalledWith(true);
		});

		it('forgets the expiry of a socket that already left', () => {
			const socket = connectedSocket({ userUuid: 'ada', expiresAt: NOW.getTime() + 1000 });

			gateway.handleConnection(socket);
			disconnectHandler(socket)();
			vi.advanceTimersByTime(1000);

			expect(socket.emit).not.toHaveBeenCalled();
			expect(socket.disconnect).not.toHaveBeenCalled();
		});
	});

	describe('toUser', () => {
		it('broadcasts to the room of that user', () => {
			const broadcast = mock<AppBroadcast>();

			server.to.mockReturnValue(broadcast);

			expect(gateway.toUser('ada')).toBe(broadcast);
			expect(server.to).toHaveBeenCalledWith('user:ada');
		});
	});

	describe('isOnline', () => {
		it('knows who has a socket open', () => {
			const rooms = new Map([['user:ada', new Set(['socket-1'])]]);

			Object.assign(server, { sockets: { adapter: { rooms } } });

			expect(gateway.isOnline('ada')).toBe(true);
			expect(gateway.isOnline('bob')).toBe(false);
		});
	});
});
