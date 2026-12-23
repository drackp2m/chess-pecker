import type {
	GameColor,
	GameResult,
	GameTermination,
	LiveGameRefusal,
	PlayLiveMoveRequest,
} from '@chesspecker/api-definitions';
import { ChessRecord } from '@chesspecker/chess';
import type { ChessPosition, ChessReplay } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';

import { clockOf } from './live-game-clock.util';

export type LiveGameVerdict = 'changed' | LiveGameRefusal;

export type LiveMove = Pick<PlayLiveMoveRequest, 'known' | 'move'>;

export function colorOf(game: Game, userUuid: string): GameColor | undefined {
	if (userUuid === game.white?.uuid) {
		return 'white';
	}

	return userUuid === game.black?.uuid ? 'black' : undefined;
}

export function playMove(
	game: Game,
	userUuid: string,
	{ known, move }: LiveMove,
	nowMs: number,
): LiveGameVerdict {
	if (known !== game.record.length) {
		return 'stale';
	}

	const { turn } = lastPosition(replayOf(game));

	if (turn !== colorOf(game, userUuid)) {
		return 'not-your-turn';
	}

	const record = [...game.record, move];
	const replay = ChessRecord.replay(game.startFen, record);

	if ('failure' === replay.kind) {
		return 'illegal-move';
	}

	game.record = record;
	game.elapsedMs = [...(game.elapsedMs ?? []), nowMs];

	const status = ChessRecord.status(replay);

	if ('playing' !== status) {
		finish(game, status, 'checkmate' === status ? turn : undefined);
	}

	return 'changed';
}

export function resign(game: Game, userUuid: string): LiveGameVerdict {
	const color = colorOf(game, userUuid);

	if (undefined === color) {
		return 'not-found';
	}

	finish(game, 'resignation', opposite(color));

	return 'changed';
}

export function dropFlag(game: Game, nowMs: number): void {
	const clock = clockOf(game, nowMs);

	if (undefined === clock) {
		return;
	}

	const winner = opposite(clock.turn);

	finish(game, 'timeout', hasLoneKing(lastPosition(replayOf(game)), winner) ? undefined : winner);
}

function finish(game: Game, termination: GameTermination, winner: GameColor | undefined): void {
	game.status = 'over';
	game.termination = termination;
	game.result = resultOf(winner);
}

function resultOf(winner: GameColor | undefined): GameResult {
	if (undefined === winner) {
		return '1/2-1/2';
	}

	return 'white' === winner ? '1-0' : '0-1';
}

function replayOf(game: Game): ChessReplay {
	const replay = ChessRecord.replay(game.startFen, game.record);

	if ('failure' === replay.kind) {
		throw new Error(`Game ${game.uuid} does not replay: ${replay.reason}`);
	}

	return replay;
}

function lastPosition(replay: ChessReplay): ChessPosition {
	const position = replay.positions.at(-1);

	if (undefined === position) {
		throw new Error('A replay without positions');
	}

	return position;
}

function hasLoneKing(position: ChessPosition, color: GameColor): boolean {
	return 1 === position.board.filter((piece) => color === piece?.color).length;
}

function opposite(color: GameColor): GameColor {
	return 'white' === color ? 'black' : 'white';
}
