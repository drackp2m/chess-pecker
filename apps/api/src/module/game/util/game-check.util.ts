import { PLAYED_GAME_KINDS, isEndedByAction } from '@chesspecker/api-definitions';
import type { GameResult, GameTermination, PushGameNodeParsed } from '@chesspecker/api-definitions';
import { ChessExploration, ChessRecord, ChessReplay, MatchStatus } from '@chesspecker/chess';

type GameShape = Pick<
	PushGameNodeParsed,
	| 'kind'
	| 'playerColor'
	| 'startFen'
	| 'record'
	| 'elapsedMs'
	| 'explorations'
	| 'status'
	| 'result'
	| 'termination'
	| 'importKey'
>;

export function checkGame(game: GameShape): string | undefined {
	return (
		checkFields(game) ??
		checkTimes(game) ??
		checkOutcome(game) ??
		checkReplay(game) ??
		checkExplorations(game)
	);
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

function checkTimes({ kind, record, elapsedMs }: GameShape): string | undefined {
	if (undefined === elapsedMs) {
		return undefined;
	}

	if ('imported' !== kind) {
		return 'only an imported game brings its times';
	}

	if (record.length !== elapsedMs.length) {
		return 'elapsedMs has one time for each event of the record';
	}

	return elapsedMs.some((atMs, index) => atMs < (elapsedMs[index - 1] ?? 0))
		? 'elapsedMs goes back in time'
		: undefined;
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
	const replay = ChessRecord.replay(game.startFen, game.record);

	if ('failure' === replay.kind) {
		return `${replay.reason} at ${replay.index.toString()}`;
	}

	return 'imported' === game.kind ? undefined : checkEnding(game, replay);
}

function checkEnding(game: GameShape, replay: ChessReplay): string | undefined {
	const status = ChessRecord.status(replay);

	if ('playing' === status) {
		return 'playing' === game.status || (isEndedByAction(game) && fitsAction(game))
			? undefined
			: 'the game has not ended by the rules';
	}

	const expected = expectedOutcome(status, replay);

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
	replay: ChessReplay,
): { termination: GameTermination; result: GameResult } {
	if ('checkmate' !== status) {
		return { termination: status, result: '1/2-1/2' };
	}

	const loser = replay.positions.at(-1)?.turn;

	return { termination: 'checkmate', result: 'white' === loser ? '0-1' : '1-0' };
}

function checkExplorations(game: GameShape): string | undefined {
	const endAt = ChessRecord.endAt(game.record);
	let openedAt = 0;

	for (const [index, exploration] of (game.explorations ?? []).entries()) {
		const reason = checkExploration(game, exploration, { openedAt, endAt });

		if (undefined !== reason) {
			return `exploration ${index.toString()} ${reason}`;
		}

		openedAt = exploration.at;
	}

	return undefined;
}

export function checkExploration(
	game: Pick<GameShape, 'startFen' | 'record'>,
	exploration: ChessExploration,
	bounds: { readonly openedAt: number; readonly endAt: number },
): string | undefined {
	if (exploration.at < bounds.openedAt) {
		return 'opens before the one before it';
	}

	if (bounds.endAt < exploration.at) {
		return 'opens past the record';
	}

	const entered = ChessRecord.cut(game.record, exploration.at);
	const replay = ChessRecord.replay(game.startFen, [...entered, ...exploration.events]);

	return 'failure' === replay.kind
		? `${replay.reason} at ${(replay.index - entered.length).toString()}`
		: undefined;
}
