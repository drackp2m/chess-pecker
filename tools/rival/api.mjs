import { setTimeout as sleep } from 'node:timers/promises';

import { SOCKET_PATH, SOCKET_UNAUTHORIZED, io } from './packages.mjs';
import { log, reasonOf } from './util.mjs';

const REQUEST_TIMEOUT_MS = 10_000;
const REPLY_TIMEOUT_MS = 5_000;
const RENEW_PAUSE_MS = 2_000;

export class ApiFailure extends Error {
	constructor(status, detail) {
		super(`${status} ${detail}`);
		this.status = status;
	}
}

export class Api {
	#url;
	#credentials;
	#cookies = new Map();
	#socket;

	constructor({ url, username, password }) {
		this.#url = url.replace(/\/$/u, '');
		this.#credentials = { username, password };
	}

	get isConnected() {
		return true === this.#socket?.connected;
	}

	async login() {
		const response = await this.#fetch('POST', '/auth/login', this.#credentials);

		if (!response.ok) {
			throw await failureOf(response);
		}

		for (const cookie of response.headers.getSetCookie()) {
			const pair = cookie.split(';')[0];
			const at = pair.indexOf('=');

			this.#cookies.set(pair.slice(0, at), pair.slice(at + 1));
		}

		if (undefined !== this.#socket) {
			this.#socket.io.opts.extraHeaders = this.#headers();
		}
	}

	async request(method, path, body) {
		let response = await this.#fetch(method, path, body);

		if (401 === response.status) {
			await this.login();
			response = await this.#fetch(method, path, body);
		}

		if (!response.ok) {
			throw await failureOf(response);
		}

		return 204 === response.status ? undefined : response.json();
	}

	open() {
		const { origin, pathname } = new URL(this.#url);
		const socket = io(origin, {
			path: `${pathname.replace(/\/$/u, '')}${SOCKET_PATH}`,
			transports: ['websocket'],
			extraHeaders: this.#headers(),
			autoConnect: false,
		});

		socket.on('connect_error', (error) => {
			if (SOCKET_UNAUTHORIZED === error.message) {
				void this.#renew();
			}
		});
		socket.on('disconnect', (reason) => {
			if ('io server disconnect' === reason) {
				void this.#renew();
			}
		});

		this.#socket = socket;

		return socket;
	}

	close() {
		this.#socket?.disconnect();
	}

	async ask(event, request) {
		return this.#socket.timeout(REPLY_TIMEOUT_MS).emitWithAck(event, request);
	}

	tell(event, request) {
		this.#socket.emit(event, request);
	}

	async #renew() {
		await sleep(RENEW_PAUSE_MS);

		try {
			await this.login();
		} catch (error) {
			log(`No puedo renovar la sesión: ${reasonOf(error)}`);

			return this.#renew();
		}

		this.#socket.connect();
	}

	#headers() {
		return { cookie: [...this.#cookies].map(([name, value]) => `${name}=${value}`).join('; ') };
	}

	#fetch(method, path, body) {
		return fetch(`${this.#url}${path}`, {
			method,
			headers: {
				...this.#headers(),
				...(undefined === body ? {} : { 'content-type': 'application/json' }),
			},
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
			...(undefined === body ? {} : { body: JSON.stringify(body) }),
		});
	}
}

async function failureOf(response) {
	const text = await response.text();

	try {
		return new ApiFailure(response.status, JSON.stringify(JSON.parse(text).message));
	} catch {
		return new ApiFailure(response.status, text);
	}
}
