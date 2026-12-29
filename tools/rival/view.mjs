import {
	ChessNotation,
	ChessRecord,
	gameClockAt,
	oppositeColor,
	parseTimeControl,
	undoLog,
} from './packages.mjs';

export function viewOf(game, userUuid, nowMs) {
	const replay = ChessRecord.replay(game.startFen, game.record);

	if ('failure' === replay.kind) {
		throw new Error(`la partida no se puede reproducir (${replay.reason})`);
	}

	const { moves, positions } = replay;
	const position = positions.at(-1);
	const color = userUuid === game.white?.uuid ? 'white' : 'black';
	const clocked = {
		timeControl: game.timeControl,
		startTurn: positions[0].turn,
		record: game.record,
		elapsedMs: game.elapsedMs,
	};

	return {
		color,
		rival: oppositeColor(color),
		clocked,
		control: parseTimeControl(game.timeControl),
		clock: gameClockAt(clocked, nowMs),
		pending: undoLog(clocked).pending,
		plies: moves.length,
		lastSan: moves.at(-1)?.san,
		isMyTurn: color === position.turn,
		line: lineOf(game.startFen, moves, position),
	};
}

function lineOf(startFen, moves, position) {
	return { startFen, moves: moves.map((move) => ChessNotation.describeLong(move)), position };
}

export function sanOf(position, notation) {
	const move = ChessNotation.parse(position, notation);

	return undefined === move ? notation : ChessNotation.describe(position, move);
}
