import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { LiveGameReply, UserNotification } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { API_BASE_URL } from '@app/definition/api.constant';
import { ApiSocketService, SOCKET_CLIENT, SocketClient } from '@app/service/api-socket.service';
import { SessionStore } from '@app/store/session.store';

type Handler = (...args: unknown[]) => void;

const REPLY: LiveGameReply = { kind: 'refused', reason: 'over' };

class FakeSocket {
	active = false;

	readonly connect = vi.fn(() => {
		this.active = true;
	});

	readonly disconnect = vi.fn(() => {
		this.active = false;
	});

	readonly emit = vi.fn((_event: string, _request: unknown) => this);

	readonly emitWithAck = vi.fn((_event: string, _request: unknown) => Promise.resolve(REPLY));

	readonly timeout = vi.fn((_delay: number) => ({ emitWithAck: this.emitWithAck }));

	private readonly handlers = new Map<string, Handler>();
	private anyHandler: Handler | null = null;

	on(event: string, handler: Handler): this {
		this.handlers.set(event, handler);

		return this;
	}

	onAny(handler: Handler): this {
		this.anyHandler = handler;

		return this;
	}

	fire(event: string, ...args: unknown[]): void {
		this.handlers.get(event)?.(...args);
	}

	receive(event: string, ...args: unknown[]): void {
		this.handlers.get(event)?.(...args);
		this.anyHandler?.(event, ...args);
	}
}

const notification: UserNotification = {
	uuid: 'notification-uuid',
	type: 'puzzle-share-received',
	actor: { uuid: 'ada', username: 'ada' },
	shareUuid: 'share-uuid',
	gameUuid: null,
	ending: null,
	readAt: null,
	createdAt: '2026-12-02T10:00:00.000Z',
};

const settle = (): Promise<void> =>
	new Promise((resolve) => {
		setTimeout(resolve, 0);
	});

function setup() {
	const socket = new FakeSocket();
	const client = vi.fn(() => socket);
	const sessionStore = {
		isAuthenticated: signal(false),
		refresh: vi.fn(() => Promise.resolve()),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: SessionStore, useValue: sessionStore },
			{
				provide: SOCKET_CLIENT,
				useValue: () => Promise.resolve(client as unknown as SocketClient),
			},
		],
	});

	const service = TestBed.inject(ApiSocketService);

	const signIn = async (): Promise<void> => {
		sessionStore.isAuthenticated.set(true);
		TestBed.tick();
		await settle();
	};

	return { service, socket, client, sessionStore, signIn };
}

describe('ApiSocketService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('stays closed while nobody is signed in', async () => {
		const { client } = setup();

		TestBed.tick();
		await settle();

		expect(client).not.toHaveBeenCalled();
	});

	it('connects under the API prefix, carrying the session cookies, once signed in', async () => {
		const { client, socket, signIn } = setup();
		const api = new URL(API_BASE_URL, globalThis.location.href);

		await signIn();

		expect(client).toHaveBeenCalledWith(api.origin, {
			path: `${api.pathname.replace(/\/$/u, '')}/socket.io`,
			withCredentials: true,
			autoConnect: false,
		});
		expect(socket.connect).toHaveBeenCalledTimes(1);
	});

	it('closes the connection when the session ends', async () => {
		const { socket, sessionStore, signIn } = setup();

		await signIn();
		sessionStore.isAuthenticated.set(false);
		TestBed.tick();

		expect(socket.disconnect).toHaveBeenCalledTimes(1);
	});

	it('reuses the same socket when the session comes back', async () => {
		const { client, socket, sessionStore, signIn } = setup();

		await signIn();
		sessionStore.isAuthenticated.set(false);
		TestBed.tick();
		await signIn();

		expect(client).toHaveBeenCalledTimes(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);
	});

	it('says it is connected only between connecting and disconnecting', async () => {
		const { service, socket, signIn } = setup();

		await signIn();

		expect(service.isConnected()).toBe(false);

		socket.fire('connect');

		expect(service.isConnected()).toBe(true);

		socket.fire('disconnect', 'transport close');

		expect(service.isConnected()).toBe(false);
	});

	it('hands each event to its listeners until they leave', async () => {
		const { service, socket, signIn } = setup();
		const listener = vi.fn();
		const leave = service.on('notification:new', listener);

		await signIn();
		socket.receive('notification:new', notification);
		leave();
		socket.receive('notification:new', notification);

		expect(listener).toHaveBeenCalledTimes(1);
		expect(listener).toHaveBeenCalledWith(notification);
	});

	it('refuses to send anything while there is no connection', async () => {
		const { service, socket, signIn } = setup();

		await signIn();

		await expect(service.request('live-game:resign', { uuid: 'game-1' })).rejects.toThrow();
		expect(socket.emitWithAck).not.toHaveBeenCalled();
	});

	it('sends a request and waits for its answer, but not forever', async () => {
		const { service, socket, signIn } = setup();

		await signIn();
		socket.fire('connect');

		await expect(service.request('live-game:resign', { uuid: 'game-1' })).resolves.toEqual(REPLY);
		expect(socket.timeout).toHaveBeenCalledWith(5_000);
		expect(socket.emitWithAck).toHaveBeenCalledWith('live-game:resign', { uuid: 'game-1' });
	});

	it('tells something without waiting, and only while there is a connection', async () => {
		const { service, socket, signIn } = setup();

		await signIn();
		service.tell('live-game:leave', { uuid: 'game-1' });

		expect(socket.emit).not.toHaveBeenCalled();

		socket.fire('connect');
		service.tell('live-game:leave', { uuid: 'game-1' });

		expect(socket.emit).toHaveBeenCalledWith('live-game:leave', { uuid: 'game-1' });
	});

	it('leaves any other failed handshake to the client, which retries on its own', async () => {
		const { socket, sessionStore, signIn } = setup();

		await signIn();
		socket.fire('connect_error', new Error('xhr poll error'));
		await settle();

		expect(sessionStore.refresh).not.toHaveBeenCalled();
		expect(socket.connect).toHaveBeenCalledTimes(1);
	});

	it('does not force a connection that is up, nor one for nobody', async () => {
		const { service, socket, sessionStore, signIn } = setup();

		await signIn();
		socket.fire('connect');
		service.reconnect();
		socket.fire('disconnect', 'transport close');
		sessionStore.isAuthenticated.set(false);
		service.reconnect();

		expect(socket.connect).toHaveBeenCalledTimes(1);
	});

	it('drops the wait between retries when it is asked to connect now', async () => {
		const { service, socket, signIn } = setup();

		await signIn();
		socket.fire('connect');
		socket.fire('disconnect', 'transport close');
		service.reconnect();

		expect(socket.disconnect).toHaveBeenCalledTimes(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);
		expect(socket.disconnect.mock.invocationCallOrder[0]).toBeLessThan(
			socket.connect.mock.invocationCallOrder[1] ?? 0,
		);
	});

	it('renews the session and connects again when the handshake is refused', async () => {
		const { socket, sessionStore, signIn } = setup();

		await signIn();
		socket.fire('connect_error', new Error('unauthorized'));
		await settle();

		expect(sessionStore.refresh).toHaveBeenCalledTimes(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);
	});

	it('stays down when the renewal is refused too', async () => {
		const { socket, sessionStore, signIn } = setup();

		sessionStore.refresh.mockRejectedValue(new Error('refused'));
		await signIn();
		socket.fire('connect_error', new Error('unauthorized'));
		await settle();

		expect(socket.connect).toHaveBeenCalledTimes(1);
	});

	it('renews only once until a connection gets through', async () => {
		const { socket, sessionStore, signIn } = setup();

		await signIn();
		socket.fire('connect_error', new Error('unauthorized'));
		await settle();
		socket.fire('connect_error', new Error('unauthorized'));
		await settle();

		expect(sessionStore.refresh).toHaveBeenCalledTimes(1);

		socket.fire('connect');
		socket.fire('connect_error', new Error('unauthorized'));
		await settle();

		expect(sessionStore.refresh).toHaveBeenCalledTimes(2);
	});

	it('tries again when the tab comes back to a connection that gave up', async () => {
		const { socket, signIn } = setup();

		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
		await signIn();
		socket.active = false;
		document.dispatchEvent(new Event('visibilitychange'));

		expect(socket.connect).toHaveBeenCalledTimes(2);
	});

	it('leaves a live connection alone when the tab comes back', async () => {
		const { socket, signIn } = setup();

		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
		await signIn();
		document.dispatchEvent(new Event('visibilitychange'));

		expect(socket.connect).toHaveBeenCalledTimes(1);
	});

	it('renews and reconnects when the server closes an expired session', async () => {
		const { socket, sessionStore, signIn } = setup();

		await signIn();
		socket.fire('connect');
		socket.receive('session:expired');
		socket.fire('disconnect', 'io server disconnect');
		await settle();

		expect(sessionStore.refresh).toHaveBeenCalledTimes(1);
		expect(socket.connect).toHaveBeenCalledTimes(2);
	});

	it('stays down when the server closes the connection for any other reason', async () => {
		const { socket, sessionStore, signIn } = setup();

		await signIn();
		socket.fire('connect');
		socket.fire('disconnect', 'io server disconnect');
		await settle();

		expect(sessionStore.refresh).not.toHaveBeenCalled();
		expect(socket.connect).toHaveBeenCalledTimes(1);
	});
});
