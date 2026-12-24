import { canOfferDraw } from '@chesspecker/api-definitions';
import type {
	GameColor,
	GameResult,
	GameTermination,
	LiveGameRefusal,
	PlayLiveMoveRequest,
} from '@chesspecker/api-definitions';
import { ChessBoard, ChessRecord } from '@chesspecker/chess';
import type { ChessPosition, ChessReplay } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';

import { clockOf } from './live-game-clock.util';

export type LiveGameVerdict = 'changed' | LiveGameRefusal;

export type LiveMove = Pick<PlayLiveMoveRequest, 'known' | 'move'>;

export interface LiveClaim {
	readonly nowMs: number;
	readonly claimAtMs: number | null;
}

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

	if ('pending' === game.drawOffer?.status && turn !== game.drawOffer.by) {
		game.drawOffer = { ...game.drawOffer, status: 'declined' };
	}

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
	const canMate = ChessBoard.canStillMate(lastPosition(replayOf(game)), winner);

	finish(game, 'timeout', canMate ? winner : undefined);
}

export function claimVictory(
	game: Game,
	userUuid: string,
	{ nowMs, claimAtMs }: LiveClaim,
): LiveGameVerdict {
	const color = colorOf(game, userUuid);

	if (undefined === color) {
		return 'not-found';
	}

	if (null === claimAtMs || nowMs < claimAtMs) {
		return 'not-claimable';
	}

	finish(game, 'abandonment', color);

	return 'changed';
}

export function offerDraw(game: Game, userUuid: string): LiveGameVerdict {
	const color = colorOf(game, userUuid);

	if (undefined === color) {
		return 'not-found';
	}

	const offer = game.drawOffer ?? null;
	const plies = ChessRecord.plies(game.record);

	if ('pending' === offer?.status && color !== offer.by) {
		finish(game, 'agreement', undefined);

		return 'changed';
	}

	if (!canOfferDraw(offer, color, plies)) {
		return 'too-soon';
	}

	game.drawOffer = { by: color, at: plies, status: 'pending' };

	return 'changed';
}

export function answerDraw(game: Game, userUuid: string, isAccepted: boolean): LiveGameVerdict {
	const { drawOffer: offer } = game;

	if ('pending' !== offer?.status || colorOf(game, userUuid) === offer.by) {
		return 'no-offer';
	}

	if (isAccepted) {
		finish(game, 'agreement', undefined);
	} else {
		game.drawOffer = { ...offer, status: 'declined' };
	}

	return 'changed';
}

export function opposite(color: GameColor): GameColor {
	return 'white' === color ? 'black' : 'white';
}

function finish(game: Game, termination: GameTermination, winner: GameColor | undefined): void {
	game.status = 'over';
	game.termination = termination;
	game.result = resultOf(winner);
	game.drawOffer = null;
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
