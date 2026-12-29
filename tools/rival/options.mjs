import { existsSync, readFileSync } from 'node:fs';
import { parseArgs, parseEnv } from 'node:util';

import { OFFERED_TIME_CONTROLS, timeControlLabel } from './packages.mjs';
import { stop } from './util.mjs';

const CONFIG_FILE = new URL('config.json', import.meta.url);
const ENV_FILE = new URL('../../.env', import.meta.url);

const MIN_ELO = 500;
const MAX_ELO = 3_190;

const CONTROLS = new Map(OFFERED_TIME_CONTROLS.map((value) => [timeControlLabel(value), value]));

const FLAGS = {
	username: { type: 'string', short: 'u' },
	password: { type: 'string', short: 'p' },
	rival: { type: 'string', short: 'r' },
	elo: { type: 'string', short: 'e' },
	time: { type: 'string', short: 't' },
	accept: { type: 'string' },
	regret: { type: 'string' },
	slip: { type: 'string' },
	url: { type: 'string' },
	help: { type: 'boolean', short: 'h' },
};

const DEFAULTS = {
	username: '',
	password: '',
	rival: '',
	elo: 1_500,
	time: '10+5',
	accept: 0.6,
	regret: 0.8,
	slip: 0.08,
	url: '',
};

const USAGE = `Uso: node tools/rival/index.mjs [opciones]

  -u, --username <nombre>   cuenta con la que juega el simulador
  -p, --password <clave>    contraseña de esa cuenta
  -r, --rival <nombre>      usuario contra el que juega (tú)
  -e, --elo <${MIN_ELO}-${MAX_ELO}>      nivel de Stockfish (${DEFAULTS.elo})
  -t, --time <ritmos>       ritmos a los que invita, separados por comas (${DEFAULTS.time})
                            10+5 y 10~5 son minutos y segundos; 1d, 2d y 3d, días por jugada
      --accept <0-1>        probabilidad de aceptar tus cambios de jugada (${DEFAULTS.accept})
      --regret <0-1>        probabilidad de querer cambiar una mala jugada suya (${DEFAULTS.regret})
      --slip <0-1>          probabilidad de fallar adrede para pedir el cambio (${DEFAULTS.slip})
      --url <url>           dirección de la API (la local)
  -h, --help

Las mismas claves valen en tools/rival/config.json (copia config.json.example); lo que se pasa
en el comando manda, y una clave vacía cuenta como si no estuviera.`;

export function readOptions() {
	const flags = readFlags();

	if (true === flags.help) {
		console.log(USAGE);
		process.exit(0);
	}

	const options = { ...DEFAULTS, ...filled(readConfig()), ...filled(flags) };

	for (const key of ['username', 'password', 'rival']) {
		if ('string' !== typeof options[key] || '' === options[key]) {
			stop(`Falta «${key}»: ponlo en tools/rival/config.json o pásalo con --${key}.`);
		}
	}

	if (options.username === options.rival) {
		stop('La cuenta del simulador y la del rival tienen que ser distintas.');
	}

	return {
		...options,
		elo: readElo(options.elo),
		time: readTimes(options.time),
		accept: readChance('accept', options.accept),
		regret: readChance('regret', options.regret),
		slip: readChance('slip', options.slip),
		url: '' === options.url ? localUrl() : options.url,
	};
}

function readFlags() {
	try {
		return parseArgs({ options: FLAGS }).values;
	} catch (error) {
		return stop(`${error.message}\n\n${USAGE}`);
	}
}

function readConfig() {
	if (!existsSync(CONFIG_FILE)) {
		return {};
	}

	try {
		return JSON.parse(readFileSync(CONFIG_FILE, 'utf8'));
	} catch (error) {
		return stop(`No puedo leer tools/rival/config.json: ${error.message}`);
	}
}

function filled(values) {
	return Object.fromEntries(
		Object.entries(values).filter(([, value]) => '' !== String(value ?? '').trim()),
	);
}

function readElo(value) {
	const elo = Number(value);

	return Number.isInteger(elo) && MIN_ELO <= elo && MAX_ELO >= elo
		? elo
		: stop(`«elo» tiene que ser un entero entre ${MIN_ELO} y ${MAX_ELO}.`);
}

function readTimes(value) {
	return String(value)
		.split(',')
		.map((label) => label.trim())
		.map(
			(label) =>
				CONTROLS.get(label) ??
				stop(`«${label}» no es un ritmo de la app. Valen: ${[...CONTROLS.keys()].join(', ')}.`),
		);
}

function readChance(key, value) {
	const chance = Number(value);

	return 0 <= chance && 1 >= chance ? chance : stop(`«${key}» tiene que estar entre 0 y 1.`);
}

function localUrl() {
	const env = existsSync(ENV_FILE) ? parseEnv(readFileSync(ENV_FILE, 'utf8')) : {};

	return `${env.API_PROTOCOL ?? 'https'}://localhost:3000${env.API_PREFIX ?? '/api'}`;
}
