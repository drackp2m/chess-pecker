import { createRequire } from 'node:module';

const WEB_ROOT = new URL('../../apps/web/', import.meta.url);

const TYPELESS_PACKAGE = 'MODULE_TYPELESS_PACKAGE_JSON';

const printers = process.listeners('warning');

process.removeAllListeners('warning');
process.on('warning', (warning) => {
	if (TYPELESS_PACKAGE !== warning.code) {
		printers.forEach((print) => print.call(process, warning));
	}
});

const require = createRequire(new URL('package.json', WEB_ROOT));

export const {
	OFFERED_TIME_CONTROLS,
	SOCKET_PATH,
	SOCKET_UNAUTHORIZED,
	gameClockAt,
	oppositeColor,
	parseTimeControl,
	plyClocks,
	timeControlLabel,
	undoLog,
	undoRefusal,
} = require('@chesspecker/api-definitions');

export const { ChessNotation, ChessRecord } = require('@chesspecker/chess');

export const { io } = require('socket.io-client');

export const STOCKFISH_PATH = require.resolve('stockfish/bin/stockfish-18-lite-single.js');

export const { NATIVE_ELO_FLOOR, humanizedProfile, pickHumanizedMove, readCandidates } =
	await import(new URL('src/app/page/play/service/stockfish-humanizer.ts', WEB_ROOT).href);
