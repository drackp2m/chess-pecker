import { PLAYED_GAME_KINDS, isEndedByAction } from '@chesspecker/api-definitions';
import type {
	GameExploration,
	GameResult,
	GameTermination,
	PushGameNodeParsed,
} from '@chesspecker/api-definitions';
import { ChessGameLine, ChessGameRecord, MatchStatus } from '@chesspecker/chess';

type GameShape = Pick<
	PushGameNodeParsed,
	| 'kind'
	| 'playerColor'
	| 'startFen'
	| 'record'
	| 'explorations'
	| 'status'
	| 'result'
	| 'termination'
	| 'importKey'
>;

export function checkGame(game: GameShape): string | undefined {
	return checkFields(game) ?? checkOutcome(game) ?? checkReplay(game) ?? checkExplorations(game);
}

function checkFields(game: GameShape): string | undefined {
	const isPlayed = PLAYED_GAME_KINDS.includes(game.kind);

	if (!isPlayed && game.record.some((event) => 'number' === typeof event)) {
		return 'an imported game has no steps';
	}

	if (undefined !== game.explorations && !isPlayed) {
		return 'only a game played here has explorations';
	}

	if (isPlayed === (null === game.playerColor)) {
		return isPlayed ? 'playerColor is required' : 'an imported game has no playerColor';
	}

	if (undefined !== game.importKey && 'imported' !== game.kind) {
		return 'only an imported game has an importKey';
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
	const replay = ChessGameRecord.replay(game.startFen, game.record);

	if ('failure' === replay.kind) {
		return `${replay.reason} at ${replay.at.toString()}`;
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
	const units = ChessGameRecord.units(game.record);
	let opened = 0;

	for (const [index, exploration] of (game.explorations ?? []).entries()) {
		const reason = checkExploration(game, exploration, { opened, units });

		if (undefined !== reason) {
			return `exploration ${index.toString()} ${reason}`;
		}

		opened = exploration.at;
	}

	return undefined;
}

function checkExploration(
	game: Pick<GameShape, 'startFen' | 'record'>,
	exploration: GameExploration,
	bounds: { readonly opened: number; readonly units: number },
): string | undefined {
	if (exploration.at < bounds.opened) {
		return 'opens before the one before it';
	}

	if (bounds.units < exploration.at) {
		return 'opens past the record';
	}

	const entered = ChessGameRecord.cut(game.record, exploration.at);
	const replay = ChessGameRecord.replay(game.startFen, [...entered, ...exploration.events]);

	return 'failure' === replay.kind
		? `${replay.reason} at ${(replay.at - entered.length).toString()}`
		: undefined;
}
