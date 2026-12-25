import { canOfferDraw, undoLog } from '@chesspecker/api-definitions';
import type {
	GameColor,
	GameResult,
	GameTermination,
	LiveGameRefusal,
	PlayLiveMoveRequest,
} from '@chesspecker/api-definitions';
import { ChessBoard, ChessRecord } from '@chesspecker/chess';
import type { ChessEvent, ChessPosition, ChessReplay } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';

import { clockOf, clockedGame } from './live-game-clock.util';

export type LiveGameVerdict = 'changed' | 'noted' | LiveGameRefusal;

export type LiveMove = Pick<PlayLiveMoveRequest, 'known' | 'move'>;

export interface LiveClaim {
	readonly nowMs: number;
	readonly claimAtMs: number | null;
}

export function playersOf({ white, black }: Game): User[] {
	return [white, black].flatMap((player) => player ?? []);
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

	if (undefined !== undoLog(clockedGame(game)).pending) {
		return 'undo-pending';
	}

	if (lastPosition(replayOf(game)).turn !== colorOf(game, userUuid)) {
		return 'not-your-turn';
	}

	return writeMove(game, move, nowMs);
}

export function writeMove(game: Game, move: string, nowMs: number): LiveGameVerdict {
	const replay = ChessRecord.replay(game.startFen, [...game.record, move]);

	if ('failure' === replay.kind) {
		return 'illegal-move';
	}

	writeEvent(game, move, nowMs);

	const mover = opposite(lastPosition(replay).turn);

	if ('pending' === game.drawOffer?.status && mover !== game.drawOffer.by) {
		game.drawOffer = { ...game.drawOffer, status: 'declined' };
	}

	const status = ChessRecord.status(replay);

	if ('playing' !== status) {
		finish(game, nowMs, status, 'checkmate' === status ? mover : undefined);
	}

	return 'changed';
}

export function writeEvent(game: Game, event: ChessEvent, atMs: number): void {
	game.record = [...game.record, event];
	game.elapsedMs = [...(game.elapsedMs ?? []), atMs];
}

export function refuseUndo(game: Game, atMs: number): void {
	const last = game.record.at(-1);

	if ('number' === typeof last && 0 > last) {
		writeEvent(game, -last, atMs);
	}

	game.pendingUndo = null;
}

export function resign(game: Game, userUuid: string, nowMs: number): LiveGameVerdict {
	const color = colorOf(game, userUuid);

	if (undefined === color) {
		return 'not-found';
	}

	finish(game, nowMs, 'resignation', opposite(color));

	return 'changed';
}

export function dropFlag(game: Game, nowMs: number): void {
	const clock = clockOf(game, nowMs);

	if (undefined === clock) {
		return;
	}

	const winner = opposite(clock.turn);
	const canMate = ChessBoard.canStillMate(lastPosition(replayOf(game)), winner);

	finish(game, Math.min(nowMs, clock.flagAtMs), 'timeout', canMate ? winner : undefined);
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

	finish(game, nowMs, 'abandonment', color);

	return 'changed';
}

export function offerDraw(game: Game, userUuid: string, nowMs: number): LiveGameVerdict {
	const color = colorOf(game, userUuid);

	if (undefined === color) {
		return 'not-found';
	}

	const offer = game.drawOffer ?? null;
	const plies = ChessRecord.plies(game.record);

	if ('pending' === offer?.status && color !== offer.by) {
		finish(game, nowMs, 'agreement');

		return 'changed';
	}

	if (!canOfferDraw(offer, color, plies)) {
		return 'too-soon';
	}

	game.drawOffer = { by: color, at: plies, status: 'pending' };

	return 'changed';
}

export function answerDraw(
	game: Game,
	userUuid: string,
	isAccepted: boolean,
	nowMs: number,
): LiveGameVerdict {
	const { drawOffer: offer } = game;

	if ('pending' !== offer?.status || colorOf(game, userUuid) === offer.by) {
		return 'no-offer';
	}

	if (isAccepted) {
		finish(game, nowMs, 'agreement');
	} else {
		game.drawOffer = { ...offer, status: 'declined' };
	}

	return 'changed';
}

export function opposite(color: GameColor): GameColor {
	return 'white' === color ? 'black' : 'white';
}

export function replayOf(game: Game): ChessReplay {
	const replay = ChessRecord.replay(game.startFen, game.record);

	if ('failure' === replay.kind) {
		throw new Error(`Game ${game.uuid} does not replay: ${replay.reason}`);
	}

	return replay;
}

function finish(game: Game, atMs: number, termination: GameTermination, winner?: GameColor): void {
	refuseUndo(game, atMs);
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

function lastPosition(replay: ChessReplay): ChessPosition {
	const position = replay.positions.at(-1);

	if (undefined === position) {
		throw new Error('A replay without positions');
	}

	return position;
}
