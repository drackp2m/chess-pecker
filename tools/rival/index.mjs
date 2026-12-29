#!/usr/bin/env node
import { setTimeout as sleep } from 'node:timers/promises';

import { Api, ApiFailure } from './api.mjs';
import { Engine } from './engine.mjs';
import { Matchmaker } from './matchmaker.mjs';
import { readOptions } from './options.mjs';
import { log, reasonOf, stop } from './util.mjs';

const RETRY_MS = 5_000;

const options = readOptions();
const api = new Api(options);
const engine = new Engine(options.elo);

for (const signal of ['SIGINT', 'SIGTERM']) {
	process.on(signal, () => {
		api.close();
		engine.stop();
		process.exit(0);
	});
}

const me = await logIn();

log(`${me.username} (Stockfish ${options.elo}) busca partida contra ${options.rival}`);
new Matchmaker({ api, engine, options, me }).start();

async function logIn() {
	try {
		await api.login();

		return await api.request('GET', '/auth/me');
	} catch (error) {
		if (error instanceof ApiFailure && [401, 404].includes(error.status)) {
			stop(`No puedo entrar como «${options.username}»: ${error.message}`);
		}

		log(`Espero a la API en ${options.url}: ${reasonOf(error)}`);
		await sleep(RETRY_MS);

		return logIn();
	}
}
