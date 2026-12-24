import { undoLog, undoRefusal } from '@chesspecker/api-definitions';
import type { AnswerUndoRequest, AskUndoRequest } from '@chesspecker/api-definitions';
import { ChessNotation, ChessRecord } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';

import { clockOf, clockedGame } from './live-game-clock.util';
import {
	LiveGameVerdict,
	colorOf,
	opposite,
	refuseUndo,
	replayOf,
	writeEvent,
	writeMove,
} from './live-game-rules.util';

export type LiveUndo = Omit<AskUndoRequest, 'uuid'>;

export type LiveUndoAnswer = Omit<AnswerUndoRequest, 'uuid'>;

export function askUndo(
	game: Game,
	userUuid: string,
	{ known, back, move }: LiveUndo,
	nowMs: number,
): LiveGameVerdict {
	const by = colorOf(game, userUuid);

	if (undefined === by) {
		return 'not-found';
	}

	if (known !== game.record.length) {
		return 'stale';
	}

	const refusal = undoRefusal(clockedGame(game), { by, back, nowMs });

	if (undefined !== refusal) {
		return refusal;
	}

	if (!isAnotherMove(game, back, move)) {
		return 'illegal-move';
	}

	writeEvent(game, -back, nowMs);
	game.pendingUndo = move;

	return 'changed';
}

export function answerUndo(
	game: Game,
	userUuid: string,
	{ known, isAccepted }: LiveUndoAnswer,
	nowMs: number,
): LiveGameVerdict {
	if (known !== game.record.length) {
		return 'stale';
	}

	const { pending } = undoLog(clockedGame(game));
	const move = game.pendingUndo ?? undefined;

	if (
		undefined === pending ||
		undefined === move ||
		colorOf(game, userUuid) !== opposite(pending.by)
	) {
		return 'no-undo';
	}

	if (!isAccepted) {
		refuseUndo(game, nowMs);

		return 'changed';
	}

	game.pendingUndo = null;

	return writeMove(game, move, nowMs);
}

export function lapseUndo(game: Game, nowMs: number): boolean {
	const answerByMs = 'playing' === game.status ? clockOf(game, nowMs)?.answerByMs : undefined;

	if (undefined === answerByMs || nowMs < answerByMs) {
		return false;
	}

	refuseUndo(game, answerByMs);

	return true;
}

function isAnotherMove(game: Game, back: number, move: string): boolean {
	const original = replayOf(game).moves.at(-back);
	const replay = ChessRecord.replay(game.startFen, [...game.record, -back, move]);

	return (
		'replay' === replay.kind &&
		undefined !== original &&
		move !== ChessNotation.describeLong(original)
	);
}
