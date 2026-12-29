import { setTimeout as sleep } from 'node:timers/promises';

import { isMistake, slipFrom } from './mistake.mjs';
import { thinkMs } from './pace.mjs';
import { undoRefusal } from './packages.mjs';
import { between, log, reasonOf, seconds } from './util.mjs';
import { sanOf, viewOf } from './view.mjs';

const RETRY_MS = 5_000;
const MOST_SEARCH_MS = 1_000;
const MOST_UNDO_WINDOW_MS = 30_000;
const PLIES_BETWEEN_UNDOS = 8;
const LATE_REGRET_CHANCE = 0.5;

const DRAW_LOSING_SCORE = -150;
const DRAW_LEVEL_SCORE = 60;
const DRAW_LEVEL_PLIES = 60;

export class Seat {
	#uuid;
	#api;
	#engine;
	#options;
	#me;
	#onOver;

	#game;
	#key;
	#receivedAt = 0;
	#regret;
	#askedAt = -Infinity;

	constructor(uuid, { api, engine, options, me, onOver }) {
		this.#uuid = uuid;
		this.#api = api;
		this.#engine = engine;
		this.#options = options;
		this.#me = me;
		this.#onOver = onOver;
	}

	receive(game) {
		const before = this.#game;

		if (undefined !== before && isOlder(game, before)) {
			return;
		}

		this.#game = game;
		this.#receivedAt = performance.now();

		const key = keyOf(game);

		if (key === this.#key) {
			return;
		}

		this.#key = key;
		void this.#react(key, before);
	}

	async #react(key, before) {
		try {
			const view = viewOf(this.#game, this.#me.uuid, this.#now());

			if (undefined !== before && before.record.length < this.#game.record.length) {
				this.#narrate(view, viewOf(before, this.#me.uuid, before.nowMs).pending?.by);
			}

			await this.#act(key, view);
		} catch (error) {
			this.#log(`algo ha fallado, lo reintento: ${reasonOf(error)}`);
			await sleep(RETRY_MS);

			if (key === this.#key) {
				void this.#react(key);
			}
		}
	}

	async #act(key, view) {
		const { drawOffer, status } = this.#game;

		if ('over' === status) {
			this.#log(`terminada: ${this.#game.result} (${this.#game.termination})`);
			this.#onOver(this.#game);
		} else if (undefined !== view.pending) {
			if (view.rival === view.pending.by) {
				await this.#answerUndo(key, view);
			}
		} else if ('pending' === drawOffer?.status && view.rival === drawOffer.by) {
			await this.#answerDraw(key, view);
		} else if (!(await this.#askUndo(key, view)) && view.isMyTurn) {
			await this.#play(key, view);
		}
	}

	async #play(key, view) {
		const targetMs = thinkMs(view);
		const { move, better } = await this.#pickMove(view, Math.min(MOST_SEARCH_MS, targetMs / 2));

		if (!(await this.#pause(Math.max(0, targetMs - this.#sinceLastEvent()), key))) {
			return;
		}

		this.#regret =
			undefined === better
				? undefined
				: { ply: view.plies + 1, better, isLate: Math.random() < LATE_REGRET_CHANCE };
		this.#log(
			`juego ${sanOf(view.line.position, move)} en ${seconds(this.#sinceLastEvent())}` +
				(undefined === better ? '' : ', y ya me estoy arrepintiendo'),
		);

		await this.#send(key, 'live-game:move', { known: this.#game.record.length, move });
	}

	async #pickMove(view, searchMs) {
		const { regret, slip } = this.#options;
		const move = await this.#engine.choose(view.line, searchMs);

		if (!this.#couldRegret(view, move)) {
			return { move };
		}

		const weighed = await this.#engine.weigh(view.line);
		const slipped = Math.random() < slip ? slipFrom(weighed) : undefined;

		if (undefined !== slipped) {
			return { move: slipped, better: weighed[0].move };
		}

		return isMistake(weighed, move) && Math.random() < regret
			? { move, better: weighed[0].move }
			: { move };
	}

	#couldRegret({ clocked, color, plies }, move) {
		const nowMs = this.#now();
		const played = {
			...clocked,
			record: [...clocked.record, move],
			elapsedMs: [...clocked.elapsedMs, nowMs],
		};

		return (
			PLIES_BETWEEN_UNDOS <= plies - this.#askedAt &&
			undefined === undoRefusal(played, { by: color, back: 1, nowMs })
		);
	}

	async #askUndo(key, view) {
		const regret = this.#regret;

		if (undefined === regret) {
			return false;
		}

		const back = view.plies - regret.ply + 1;

		if (1 === back && regret.isLate) {
			return false;
		}

		if (!this.#canUndo(view, back)) {
			this.#regret = undefined;

			return false;
		}

		if (!(await this.#pause(between(2_000, 5_000), key))) {
			return true;
		}

		this.#regret = undefined;

		if (!this.#canUndo(view, back)) {
			return false;
		}

		this.#askedAt = view.plies;
		this.#log(`pido cambiar mi jugada por ${regret.better}`);
		await this.#send(key, 'live-game:ask-undo', {
			known: this.#game.record.length,
			back,
			move: regret.better,
		});

		return true;
	}

	#canUndo({ clocked, color }, back) {
		return undefined === undoRefusal(clocked, { by: color, back, nowMs: this.#now() });
	}

	async #answerUndo(key, { clock }) {
		const leftMs = (clock.answerByMs ?? Infinity) - this.#now();
		const windowMs = Math.max(0, Math.min(MOST_UNDO_WINDOW_MS, leftMs));

		if (!(await this.#pause(windowMs * between(0.15, 0.6), key))) {
			return;
		}

		const isAccepted = Math.random() < this.#options.accept;

		this.#log(`me piden cambiar una jugada: ${isAccepted ? 'acepto' : 'no acepto'}`);
		await this.#send(key, 'live-game:answer-undo', {
			known: this.#game.record.length,
			isAccepted,
		});
	}

	async #answerDraw(key, view) {
		const [best] = await this.#engine.weigh(view.line);
		const score = view.isMyTurn ? best.score : -best.score;
		const isAccepted =
			DRAW_LOSING_SCORE >= score ||
			(DRAW_LEVEL_PLIES <= view.plies && DRAW_LEVEL_SCORE >= Math.abs(score));

		if (!(await this.#pause(Math.min(between(2_000, 6_000), view.clock[view.color] / 20), key))) {
			return;
		}

		this.#log(`me ofrecen tablas: ${isAccepted ? 'acepto' : 'no acepto'}`);
		await this.#send(key, 'live-game:answer-draw', { isAccepted });
	}

	async #send(key, event, request) {
		const reply = await this.#api.ask(event, { uuid: this.#uuid, ...request });

		if (undefined !== reply.game) {
			this.receive(reply.game);
		}

		if ('refused' === reply.kind && key === this.#key) {
			throw new Error(`${event} → ${reply.reason}`);
		}
	}

	async #pause(ms, key) {
		await sleep(ms);

		return key === this.#key;
	}

	#narrate({ color, isMyTurn, lastSan }, askedBy) {
		const event = this.#game.record.at(-1);

		if ('number' === typeof event && 0 > event) {
			return;
		}

		if (color === askedBy) {
			this.#log(
				'string' === typeof event
					? `cambio aceptado: ahora es ${lastSan}`
					: 'cambio rechazado o sin respuesta',
			);
		} else if ('string' === typeof event && isMyTurn) {
			this.#log(`${this.#options.rival} juega ${lastSan}`);
		}
	}

	#now() {
		return 'playing' === this.#game.status
			? this.#game.nowMs + performance.now() - this.#receivedAt
			: this.#game.nowMs;
	}

	#sinceLastEvent() {
		return this.#now() - (this.#game.elapsedMs.at(-1) ?? 0);
	}

	#log(message) {
		log(`[${this.#uuid.slice(-4)}] ${message}`);
	}
}

function keyOf({ drawOffer, record, status }) {
	const offer = null === drawOffer ? '' : `${drawOffer.by}${drawOffer.at}${drawOffer.status}`;

	return `${status}:${record.length}:${offer}`;
}

function isOlder(game, current) {
	return (
		game.record.length < current.record.length ||
		('playing' === game.status && 'over' === current.status)
	);
}
