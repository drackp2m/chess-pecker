import { timeControlLabel } from './packages.mjs';
import { Seat } from './seat.mjs';
import { log } from './util.mjs';

export class Table {
	#context;
	#onOver;
	#seats = new Map();

	constructor({ onOver, ...context }) {
		this.#context = context;
		this.#onOver = onOver;
	}

	has(uuid) {
		return this.#seats.has(uuid);
	}

	receive(game) {
		this.#seats.get(game.uuid)?.receive(game);
	}

	async follow(uuids) {
		for (const uuid of new Set([...this.#seats.keys(), ...uuids])) {
			const { game } = await this.#context.api.ask('live-game:open', { uuid, isWatching: true });

			if (undefined === game) {
				this.#seats.delete(uuid);
			} else if (this.has(uuid) || 'playing' === game.status) {
				this.#seatAt(game).receive(game);
			}
		}
	}

	#seatAt(game) {
		const { uuid } = game;
		const seat =
			this.#seats.get(uuid) ??
			new Seat(uuid, { ...this.#context, onOver: (over) => this.#leave(over) });

		if (!this.has(uuid)) {
			const color = this.#context.me.uuid === game.white?.uuid ? 'blancas' : 'negras';

			log(
				`[${uuid.slice(-4)}] me siento a jugar con ${color} a ${timeControlLabel(game.timeControl)}`,
			);
			this.#seats.set(uuid, seat);
		}

		return seat;
	}

	#leave(game) {
		this.#seats.delete(game.uuid);
		this.#context.api.tell('live-game:leave', { uuid: game.uuid });
		this.#onOver(game);
	}
}
