import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

import {
	NATIVE_ELO_FLOOR,
	STOCKFISH_PATH,
	humanizedProfile,
	pickHumanizedMove,
	readCandidates,
} from './packages.mjs';

const ALL_MOVES = 256;

export class Engine {
	#elo;
	#process;
	#search;
	#queue = Promise.resolve();

	constructor(elo) {
		this.#elo = elo;
	}

	choose(line, movetimeMs) {
		return this.#enqueue(() =>
			this.#elo < NATIVE_ELO_FLOOR
				? this.#chooseHumanized(line)
				: this.#chooseNative(line, movetimeMs),
		);
	}

	weigh(line) {
		return this.#enqueue(async () => {
			const lines = await this.#think(
				line,
				['UCI_LimitStrength value false', `MultiPV value ${ALL_MOVES}`],
				'go depth 10 movetime 1500',
			);

			return readCandidates(lines).sort((left, right) => right.score - left.score);
		});
	}

	stop() {
		this.#process?.kill();
	}

	async #chooseHumanized(line) {
		const profile = humanizedProfile(this.#elo);
		const lines = await this.#think(
			line,
			['UCI_LimitStrength value false', `MultiPV value ${profile.candidates}`],
			`go depth ${profile.depth}`,
		);

		return pickHumanizedMove(line.position, readCandidates(lines), profile);
	}

	async #chooseNative(line, movetimeMs) {
		const lines = await this.#think(
			line,
			['MultiPV value 1', 'UCI_LimitStrength value true', `UCI_Elo value ${this.#elo}`],
			`go movetime ${Math.round(movetimeMs)}`,
		);

		return lines.at(-1).split(' ')[1];
	}

	#enqueue(task) {
		const answer = this.#queue.then(task);

		this.#queue = answer.catch(() => undefined);

		return answer;
	}

	async #think({ startFen, moves }, options, command) {
		await this.#start();

		for (const option of options) {
			this.#write(`setoption name ${option}`);
		}

		const played = 0 === moves.length ? '' : ` moves ${moves.join(' ')}`;

		this.#write(`position fen ${startFen}${played}`);

		return this.#ask(command, 'bestmove');
	}

	async #start() {
		if (undefined !== this.#process) {
			return;
		}

		const child = spawn(process.execPath, [STOCKFISH_PATH], {
			stdio: ['pipe', 'pipe', 'inherit'],
		});

		this.#process = child;
		child.stdin.on('error', () => undefined);
		child.once('exit', () => {
			this.#process = undefined;
			this.#search?.reject(new Error('Stockfish se ha cerrado'));
			this.#search = undefined;
		});
		createInterface({ input: child.stdout }).on('line', (line) => {
			this.#read(line.trim());
		});

		await this.#ask('uci', 'uciok');
	}

	#ask(command, answer) {
		return new Promise((resolve, reject) => {
			if (undefined === this.#process) {
				reject(new Error('Stockfish se ha cerrado'));

				return;
			}

			this.#search = { answer, lines: [], resolve, reject };
			this.#write(command);
		});
	}

	#read(line) {
		const search = this.#search;

		search?.lines.push(line);

		if (undefined !== search && line.startsWith(search.answer)) {
			this.#search = undefined;
			search.resolve(search.lines);
		}
	}

	#write(command) {
		this.#process?.stdin.write(`${command}\n`);
	}
}
