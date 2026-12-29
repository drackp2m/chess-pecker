import { setTimeout as sleep } from 'node:timers/promises';

import { ApiFailure } from './api.mjs';
import { parseTimeControl, timeControlLabel } from './packages.mjs';
import { Table } from './table.mjs';
import { between, log, pickOne, reasonOf, stop } from './util.mjs';

const CHECK_EVERY_MS = 10_000;
const ACCEPT_AGAIN_MS = 60_000;
const INVITE_AGAIN_MS = 60_000;
const REMATCH_CHANCE = 0.5;

export class Matchmaker {
	#api;
	#options;
	#table;

	#isChecking = false;
	#isStale = false;
	#lastSaid;
	#hasAskedFriendship = false;
	#acceptAt = new Map();
	#inviteAt = 0;
	#sentUuid;
	#lastGame;

	constructor({ api, engine, options, me }) {
		this.#api = api;
		this.#options = options;
		this.#table = new Table({
			api,
			engine,
			options,
			me,
			onOver: (game) => {
				this.#prepareNext(game);
			},
		});
	}

	start() {
		const socket = this.#api.open();
		const check = () => {
			void this.#check();
		};

		socket.on('connect', () => {
			this.#lastSaid = undefined;
			log('Conectado');
			check();
		});
		socket.on('disconnect', () => {
			log('Conexión perdida');
		});
		socket.on('live-game:changed', (game) => {
			if (this.#table.has(game.uuid)) {
				this.#table.receive(game);
			} else if ('playing' === game.status) {
				check();
			}
		});
		socket.on('game-invitation:changed', check);
		socket.on('notification:new', check);
		setInterval(check, CHECK_EVERY_MS);
		socket.connect();
	}

	async #check() {
		if (this.#isChecking) {
			this.#isStale = true;

			return;
		}

		this.#isChecking = true;

		try {
			do {
				this.#isStale = false;
				await this.#run();
			} while (this.#isStale);
		} catch (error) {
			this.#say(`No puedo hablar con la API: ${reasonOf(error)}`);
		} finally {
			this.#isChecking = false;
		}
	}

	async #run() {
		if (!this.#api.isConnected) {
			return;
		}

		const friend = await this.#findFriend();

		if (undefined === friend) {
			return;
		}

		const { received, sent } = await this.#api.request('GET', '/game-invitation');
		const theirs = received.filter(({ inviter }) => inviter.uuid === friend.uuid);
		const mine = sent.filter(({ invitee }) => invitee.uuid === friend.uuid);
		const live = await this.#api.request('GET', '/live-game');
		const games = live.filter(({ white, black }) =>
			[white?.uuid, black?.uuid].includes(friend.uuid),
		);

		await this.#table.follow(games.map(({ uuid }) => uuid));
		await this.#answerReceived(theirs, games);
		await this.#attendSent(mine, games);

		if (0 === games.length + theirs.length + mine.length && this.#inviteAt <= Date.now()) {
			await this.#invite(friend);
		}
	}

	async #findFriend() {
		const { rival } = this.#options;
		const friends = await this.#api.request('GET', '/friendship');
		const friend = friends.find(({ username }) => username === rival);

		if (undefined !== friend) {
			return friend;
		}

		const { received, sent } = await this.#api.request('GET', '/friendship/request');
		const request = received.find(({ requester }) => requester.username === rival);

		if (undefined !== request) {
			this.#say(`Acepto la solicitud de amistad de ${rival}`);
			await this.#api.request('PATCH', `/friendship/${request.uuid}/accept`);
			this.#isStale = true;
		} else if (sent.some(({ addressee }) => addressee.username === rival)) {
			this.#say(`Espero a que ${rival} acepte mi solicitud de amistad`);
		} else if (this.#hasAskedFriendship) {
			this.#say(`${rival} no ha aceptado la amistad: mándame tú la solicitud o reinícialo`);
		} else {
			await this.#askFriendship(rival);
		}

		return undefined;
	}

	async #askFriendship(username) {
		try {
			await this.#api.request('POST', '/friendship/request', { username });
		} catch (error) {
			if (error instanceof ApiFailure && 404 === error.status) {
				stop(`No existe ningún usuario «${username}».`);
			}

			throw error;
		}

		this.#hasAskedFriendship = true;
		this.#say(`He mandado una solicitud de amistad a ${username}`);
	}

	async #answerReceived(invitations, games) {
		const isBusy = games.some(({ timeControl }) => hasClock(timeControl));

		for (const { uuid, timeControl, confirmWithinMs } of invitations) {
			const isWaiting =
				null !== confirmWithinMs ||
				Date.now() < (this.#acceptAt.get(uuid) ?? 0) ||
				(isBusy && hasClock(timeControl));

			if (isWaiting) {
				continue;
			}

			await sleep(between(2_000, 4_000));
			this.#acceptAt.set(uuid, Date.now() + ACCEPT_AGAIN_MS);
			await this.#attempt(`Acepto la invitación a ${timeControlLabel(timeControl)}`, () =>
				this.#api.request('PATCH', `/game-invitation/${uuid}/accept`),
			);
		}
	}

	async #attendSent(invitations, games) {
		const isPlaying = 0 < games.length;

		if (undefined !== this.#sentUuid && !invitations.some(({ uuid }) => uuid === this.#sentUuid)) {
			this.#sentUuid = undefined;

			if (!isPlaying) {
				this.#inviteAt = Date.now() + INVITE_AGAIN_MS;
				this.#say('Han rechazado mi invitación: insistiré en un minuto');
			}
		}

		for (const { uuid, confirmWithinMs } of invitations) {
			if (null !== confirmWithinMs) {
				await sleep(between(1_000, 3_000));
				await this.#attempt('Confirmo la partida', () =>
					this.#api.request('PATCH', `/game-invitation/${uuid}/confirm`),
				);
			} else if (isPlaying && uuid === this.#sentUuid) {
				await this.#attempt('Ya estamos jugando: retiro mi invitación', () =>
					this.#api.request('DELETE', `/game-invitation/${uuid}`),
				);
			}
		}
	}

	async #invite({ uuid: inviteeUuid }) {
		const last = this.#lastGame;

		this.#lastGame = undefined;
		this.#inviteAt = Date.now() + INVITE_AGAIN_MS;

		if (undefined !== last && Math.random() < REMATCH_CHANCE) {
			const invitation = await this.#attempt('Pido la revancha', () =>
				this.#api.request('POST', '/game-invitation/rematch', { gameUuid: last.uuid }),
			);

			this.#sentUuid = invitation?.uuid;

			return;
		}

		const timeControl = pickOne(this.#options.time);
		const invitation = await this.#attempt(
			`Invito a jugar a ${timeControlLabel(timeControl)}`,
			() =>
				this.#api.request('POST', '/game-invitation', {
					inviteeUuid,
					inviterColor: null,
					timeControl,
				}),
		);

		this.#sentUuid = invitation?.uuid;
	}

	#prepareNext(game) {
		const waitMs = between(8_000, 15_000);

		this.#lastSaid = undefined;
		this.#lastGame = game;
		this.#inviteAt = Date.now() + waitMs;
		setTimeout(() => void this.#check(), waitMs + 100);
	}

	async #attempt(message, send) {
		this.#say(message);

		try {
			return await send();
		} catch (error) {
			if (!(error instanceof ApiFailure)) {
				throw error;
			}

			this.#say(`La API no me deja: ${error.message}`);

			return undefined;
		}
	}

	#say(message) {
		if (message !== this.#lastSaid) {
			this.#lastSaid = message;
			log(message);
		}
	}
}

function hasClock(timeControl) {
	return 'clock' === parseTimeControl(timeControl)?.kind;
}
