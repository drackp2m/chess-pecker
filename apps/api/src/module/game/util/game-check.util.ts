import { RECORDED_GAME_KINDS, isEndedByAction } from '@chesspecker/api-definitions';
import type {
	GameEvent,
	GameExploration,
	GameResult,
	GameTermination,
	PushGameNodeParsed,
} from '@chesspecker/api-definitions';
import { ChessGameLine, ChessGameRecord, ChessNotation, MatchStatus } from '@chesspecker/chess';

type GameShape = Pick<
	PushGameNodeParsed,
	| 'kind'
	| 'playerColor'
	| 'startFen'
	| 'record'
	| 'explorations'
	| 'moves'
	| 'clocks'
	| 'status'
	| 'result'
	| 'termination'
	| 'importKey'
>;

export function checkGame(game: GameShape): string | undefined {
	return checkFields(game) ?? checkOutcome(game) ?? checkReplay(game) ?? checkExplorations(game);
}

function checkFields(game: GameShape): string | undefined {
	const isRecorded = RECORDED_GAME_KINDS.includes(game.kind);

	if (isRecorded !== (undefined !== game.record)) {
		return isRecorded ? 'record is required' : 'only a game played here has a record';
	}

	if (undefined !== game.explorations && !isRecorded) {
		return 'only a game played here has explorations';
	}

	if (isRecorded === (null === game.playerColor)) {
		return isRecorded ? 'playerColor is required' : 'an imported game has no playerColor';
	}

	if (undefined !== game.importKey && 'imported' !== game.kind) {
		return 'only an imported game has an importKey';
	}

	if (undefined !== game.clocks && game.clocks.length !== game.moves.length) {
		return 'clocks do not match the moves';
	}

	return undefined;
}

function checkOutcome(game: GameShape): string | undefined {
	if ('playing' === game.status) {
		return null === game.result && null === game.termination
			? undefined
			: 'a game being played has no result';
	}

	if (null === game.result) {
		return 'a finished game has a result';
	}

	return null === game.termination && 'imported' !== game.kind
		? 'a finished game has a termination'
		: undefined;
}

function checkReplay(game: GameShape): string | undefined {
	const replay = ChessGameRecord.replay(game.startFen, game.record ?? game.moves);

	if ('failure' === replay.kind) {
		return `${replay.reason} at ${replay.at.toString()}`;
	}

	const line = replay.moves.map((move) => ChessNotation.describeLong(move));

	if (line.join(' ') !== game.moves.join(' ')) {
		return 'moves do not follow the record';
	}

	return 'imported' === game.kind ? undefined : checkEnding(game, replay);
}

function checkEnding(game: GameShape, line: ChessGameLine): string | undefined {
	const status = ChessGameRecord.status(line);

	if ('playing' === status) {
		return 'playing' === game.status || (isEndedByAction(game) && fitsAction(game))
			? undefined
			: 'the game has not ended by the rules';
	}

	const expected = expectedOutcome(status, line);

	return expected.termination === game.termination && expected.result === game.result
		? undefined
		: `the rules end the game by ${status}`;
}

function fitsAction(game: GameShape): boolean {
	const isDraw = '1/2-1/2' === game.result;

	switch (game.termination) {
		case 'agreement':
			return isDraw;
		case 'resignation':
			return !isDraw;
		default:
			return true;
	}
}

function expectedOutcome(
	status: Exclude<MatchStatus, 'playing'>,
	line: ChessGameLine,
): { termination: GameTermination; result: GameResult } {
	if ('checkmate' !== status) {
		return { termination: status, result: '1/2-1/2' };
	}

	const loser = line.positions.at(-1)?.turn;

	return { termination: 'checkmate', result: 'white' === loser ? '0-1' : '1-0' };
}

function checkExplorations(game: GameShape): string | undefined {
	const record = game.record ?? [];
	const units = ChessGameRecord.units(record);
	let opened = 0;

	for (const [index, exploration] of (game.explorations ?? []).entries()) {
		const reason = checkExploration(game.startFen, record, exploration, { opened, units });

		if (undefined !== reason) {
			return `exploration ${index.toString()} ${reason}`;
		}

		opened = exploration.at;
	}

	return undefined;
}

function checkExploration(
	startFen: string,
	record: readonly GameEvent[],
	exploration: GameExploration,
	bounds: { readonly opened: number; readonly units: number },
): string | undefined {
	if (exploration.at < bounds.opened) {
		return 'opens before the one before it';
	}

	if (bounds.units < exploration.at) {
		return 'opens past the record';
	}

	const entered = ChessGameRecord.cut(record, exploration.at);
	const replay = ChessGameRecord.replay(startFen, [...entered, ...exploration.events]);

	return 'failure' === replay.kind
		? `${replay.reason} at ${(replay.at - entered.length).toString()}`
		: undefined;
}
