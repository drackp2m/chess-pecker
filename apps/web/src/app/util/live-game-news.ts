import { oppositeColor, undoLog } from '@chesspecker/api-definitions';
import type { GameColor, LiveGame } from '@chesspecker/api-definitions';
import { ChessFen, ChessRecord } from '@chesspecker/chess';

export type LiveGameNews =
	| { readonly kind: 'moved'; readonly san: string }
	| { readonly kind: 'draw-offered' }
	| { readonly kind: 'draw-declined' }
	| { readonly kind: 'undo-asked'; readonly san: string }
	| { readonly kind: 'undo-accepted' }
	| { readonly kind: 'undo-declined' };

export type FollowedGame = Pick<LiveGame, 'startFen' | 'record' | 'drawOffer'>;

export function hasGoneOn(before: FollowedGame, after: FollowedGame): boolean {
	return (
		before.record.length !== after.record.length ||
		before.drawOffer?.at !== after.drawOffer?.at ||
		before.drawOffer?.status !== after.drawOffer?.status
	);
}

export function newsOf(
	before: FollowedGame,
	after: FollowedGame,
	color: GameColor,
): LiveGameNews | undefined {
	return newsOfRival(before, after, oppositeColor(color)) ?? answerTo(before, after, color);
}

function newsOfRival(
	before: FollowedGame,
	after: FollowedGame,
	rival: GameColor,
): LiveGameNews | undefined {
	const hasNewEvents = before.record.length < after.record.length;
	const offeredAt = offerOf(after, rival);

	if (hasNewEvents && rival === undoAskedBy(after)) {
		return { kind: 'undo-asked', san: sanOf(after, 0) };
	}

	if (undefined !== offeredAt && offeredAt !== offerOf(before, rival)) {
		return { kind: 'draw-offered' };
	}

	return hasNewEvents && rival === lastMover(after)
		? { kind: 'moved', san: sanOf(after, -1) }
		: undefined;
}

function answerTo(
	before: FollowedGame,
	after: FollowedGame,
	color: GameColor,
): LiveGameNews | undefined {
	const answer = after.record[before.record.length];

	if (undefined !== answer && color === undoAskedBy(before)) {
		return { kind: 'string' === typeof answer ? 'undo-accepted' : 'undo-declined' };
	}

	return undefined !== offerOf(before, color) && 'declined' === after.drawOffer?.status
		? { kind: 'draw-declined' }
		: undefined;
}

function undoAskedBy({ startFen, record }: FollowedGame): GameColor | undefined {
	return undoLog({ startTurn: ChessFen.parse(startFen).turn, record }).pending?.by;
}

function lastMover({ startFen, record }: FollowedGame): GameColor | undefined {
	const { turn } = ChessFen.parse(startFen);

	if ('string' !== typeof record.at(-1)) {
		return undefined;
	}

	return 0 === ChessRecord.plies(record) % 2 ? oppositeColor(turn) : turn;
}

function offerOf({ drawOffer }: FollowedGame, color: GameColor): number | undefined {
	return 'pending' === drawOffer?.status && color === drawOffer.by ? drawOffer.at : undefined;
}

function sanOf({ startFen, record }: FollowedGame, offset: number): string {
	const replay = ChessRecord.replay(startFen, record);

	return 'failure' === replay.kind ? '' : (replay.moves[replay.cursor + offset]?.san ?? '');
}
