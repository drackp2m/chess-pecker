import { Injectable, InjectionToken, effect, inject, signal, untracked } from '@angular/core';
import { SOCKET_PATH, SOCKET_UNAUTHORIZED } from '@chesspecker/api-definitions';
import type {
	AnsweredEvent,
	ClientToServerEvents,
	ClientToServerRequest,
	LiveGameReply,
	ServerToClientEvent,
	ServerToClientEvents,
	UnansweredEvent,
} from '@chesspecker/api-definitions';
import type { Socket, io } from 'socket.io-client';

import { API_BASE_URL } from '@app/definition/api.constant';
import { SessionStore } from '@app/store/session.store';

export type SocketClient = typeof io;

type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

type SocketListener = (...args: unknown[]) => void;

interface ReplySender {
	emitWithAck(event: string, request: unknown): Promise<LiveGameReply>;
}

const REPLY_TIMEOUT_MS = 5_000;

export const SOCKET_CLIENT = new InjectionToken<() => Promise<SocketClient>>('SOCKET_CLIENT', {
	providedIn: 'root',
	factory: () => async () => (await import('socket.io-client')).io,
});

@Injectable({
	providedIn: 'root',
})
export class ApiSocketService {
	private readonly sessionStore = inject(SessionStore);
	private readonly loadClient = inject(SOCKET_CLIENT);

	private readonly connected = signal(false);
	private readonly listeners = new Map<string, Set<SocketListener>>();

	private socket: AppSocket | null = null;
	private socketReady: Promise<AppSocket> | null = null;
	private hasRenewed = false;
	private isExpired = false;

	readonly isConnected = this.connected.asReadonly();

	constructor() {
		this.watchSession();
		this.watchVisibility();
	}

	on<E extends ServerToClientEvent>(event: E, listener: ServerToClientEvents[E]): () => void {
		const listeners = this.listeners.get(event) ?? new Set<SocketListener>();
		const entry = listener as SocketListener;

		listeners.add(entry);
		this.listeners.set(event, listeners);

		return () => {
			listeners.delete(entry);
		};
	}

	async request<E extends AnsweredEvent>(
		event: E,
		request: ClientToServerRequest<E>,
	): Promise<LiveGameReply> {
		const socket = this.socket;

		if (null === socket || !this.connected()) {
			throw new Error('There is no live connection');
		}

		const sender = socket.timeout(REPLY_TIMEOUT_MS) as unknown as ReplySender;

		return sender.emitWithAck(event, request);
	}

	tell(event: UnansweredEvent, request: ClientToServerRequest<UnansweredEvent>): void {
		if (this.connected()) {
			this.socket?.emit(event, request);
		}
	}

	reconnect(): void {
		if (null === this.socket || this.connected() || !this.sessionStore.isAuthenticated()) {
			return;
		}

		this.hasRenewed = false;
		this.socket.disconnect();
		this.socket.connect();
	}

	private watchSession(): void {
		effect(() => {
			const isAuthenticated = this.sessionStore.isAuthenticated();

			untracked(() => {
				if (isAuthenticated) {
					void this.open();
				} else {
					this.close();
				}
			});
		});
	}

	private watchVisibility(): void {
		document.addEventListener('visibilitychange', () => {
			const socket = this.socket;

			if ('visible' !== document.visibilityState || null === socket || socket.active) {
				return;
			}

			if (this.sessionStore.isAuthenticated()) {
				this.hasRenewed = false;
				socket.connect();
			}
		});
	}

	private async open(): Promise<void> {
		this.socketReady ??= this.create();

		try {
			const socket = await this.socketReady;

			if (this.sessionStore.isAuthenticated()) {
				this.hasRenewed = false;
				socket.connect();
			}
		} catch (error: unknown) {
			this.socketReady = null;
			console.error('Could not open the live connection', error);
		}
	}

	private close(): void {
		this.isExpired = false;
		this.socket?.disconnect();
		this.connected.set(false);
	}

	private async create(): Promise<AppSocket> {
		const connect = await this.loadClient();
		const url = new URL(API_BASE_URL, globalThis.location.href);
		const socket: AppSocket = connect(url.origin, {
			path: `${url.pathname.replace(/\/$/u, '')}${SOCKET_PATH}`,
			withCredentials: true,
			autoConnect: false,
		});

		this.listen(socket);
		this.socket = socket;

		return socket;
	}

	private listen(socket: AppSocket): void {
		socket.on('connect', () => {
			this.hasRenewed = false;
			this.connected.set(true);
		});
		socket.on('disconnect', (reason) => {
			this.onDisconnect(reason);
		});
		socket.on('connect_error', (error) => {
			if (SOCKET_UNAUTHORIZED === error.message) {
				void this.renewAndConnect();
			}
		});
		socket.on('session:expired', () => {
			this.isExpired = true;
		});
		socket.onAny((event: string, ...args: unknown[]) => {
			this.dispatch(event, args);
		});
	}

	private onDisconnect(reason: Socket.DisconnectReason): void {
		this.connected.set(false);

		if ('io server disconnect' === reason && this.isExpired) {
			this.isExpired = false;
			void this.renewAndConnect();
		}
	}

	private async renewAndConnect(): Promise<void> {
		if (this.hasRenewed || !this.sessionStore.isAuthenticated()) {
			return;
		}

		this.hasRenewed = true;

		try {
			await this.sessionStore.refresh();
		} catch {
			return;
		}

		if (this.sessionStore.isAuthenticated()) {
			this.socket?.connect();
		}
	}

	private dispatch(event: string, args: readonly unknown[]): void {
		for (const listener of this.listeners.get(event) ?? []) {
			listener(...args);
		}
	}
}
