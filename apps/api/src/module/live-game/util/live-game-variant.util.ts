import { variantLog, variantRefusal } from '@chesspecker/api-definitions';
import type { AnswerVariantRequest, AskVariantRequest } from '@chesspecker/api-definitions';
import { ChessNotation, ChessRecord } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';

import { clockOf, clockedGame } from './live-game-clock.util';
import {
	LiveGameVerdict,
	colorOf,
	opposite,
	refuseVariant,
	replayOf,
	writeEvent,
	writeMove,
} from './live-game-rules.util';

export type LiveVariant = Omit<AskVariantRequest, 'uuid'>;

export type LiveVariantAnswer = Omit<AnswerVariantRequest, 'uuid'>;

export function askVariant(
	game: Game,
	userUuid: string,
	{ known, back, move }: LiveVariant,
	nowMs: number,
): LiveGameVerdict {
	const by = colorOf(game, userUuid);

	if (undefined === by) {
		return 'not-found';
	}

	if (known !== game.record.length) {
		return 'stale';
	}

	const refusal = variantRefusal(clockedGame(game), { by, back, nowMs });

	if (undefined !== refusal) {
		return refusal;
	}

	if (!isAnotherMove(game, back, move)) {
		return 'illegal-move';
	}

	writeEvent(game, -back, nowMs);
	game.pendingVariant = move;

	return 'changed';
}

export function answerVariant(
	game: Game,
	userUuid: string,
	{ known, isAccepted }: LiveVariantAnswer,
	nowMs: number,
): LiveGameVerdict {
	if (known !== game.record.length) {
		return 'stale';
	}

	const { pending } = variantLog(clockedGame(game));
	const move = game.pendingVariant ?? undefined;

	if (
		undefined === pending ||
		undefined === move ||
		colorOf(game, userUuid) !== opposite(pending.by)
	) {
		return 'no-variant';
	}

	if (!isAccepted) {
		refuseVariant(game, nowMs);

		return 'changed';
	}

	game.pendingVariant = null;

	return writeMove(game, move, nowMs);
}

export function lapseVariant(game: Game, nowMs: number): boolean {
	const answerByMs = 'playing' === game.status ? clockOf(game, nowMs)?.answerByMs : undefined;

	if (undefined === answerByMs || nowMs < answerByMs) {
		return false;
	}

	refuseVariant(game, answerByMs);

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
