import type { GameDetail, UserSummary } from '@chesspecker/api-definitions';
import type { PieceColor } from '@chesspecker/chess';

import { DRAW_HEADLINE } from '@app/definition/draw-reason.constant';
import type { TranslationRef } from '@app/definition/i18n.type';
import { GameResult, MatchPhase } from '@app/definition/match.type';
import { I18n, i18nRef } from '@app/i18n';
import { UndoStanding } from '@app/page/play/store/live-undo';
import { OpenedGame } from '@app/use-case/open-game.use-case';

export interface LiveSeat {
	readonly game: GameDetail;
	readonly color: PieceColor;
	readonly me: UserSummary;
	readonly rival: UserSummary;
}

export interface LiveStanding {
	readonly status: MatchPhase;
	readonly result: GameResult | null;
	readonly isMyTurn: boolean;
	readonly isConnected: boolean;
	readonly isDrawDeclined: boolean;
	readonly undo: UndoStanding | undefined;
}

export function seatOf(opened: OpenedGame, userUuid: string | undefined): LiveSeat | undefined {
	return 'playing' === opened.game.status ? friendSeatOf(opened, userUuid) : undefined;
}

export function friendSeatOf(
	opened: OpenedGame,
	userUuid: string | undefined,
): LiveSeat | undefined {
	if ('seen' !== opened.kind || 'friend' !== opened.game.kind) {
		return undefined;
	}

	const { game } = opened;
	const color = opened.playerColor ?? colorOf(game, userUuid);

	if (undefined === color) {
		return undefined;
	}

	const me = game[color];
	const rival = game[oppositeOf(color)];

	return 'user' === me.kind && 'user' === rival.kind
		? { game, color, me: me.user, rival: rival.user }
		: undefined;
}

export function oppositeOf(color: PieceColor): PieceColor {
	return 'white' === color ? 'black' : 'white';
}

export function liveHeadline(
	{ color, rival: { username } }: Pick<LiveSeat, 'color' | 'rival'>,
	standing: LiveStanding,
): TranslationRef {
	const { status, result } = standing;
	const hasWon = ('white' === color ? '1-0' : '0-1') === result;

	switch (status) {
		case 'playing':
			return playingHeadline(username, standing);
		case 'checkmate':
			return i18nRef(hasWon ? I18n.match.CHECKMATE_WON : I18n.match.CHECKMATE_LOST);
		case 'resigned':
			return hasWon
				? i18nRef(I18n.match.LIVE_RESIGNED_WON, { username })
				: i18nRef(I18n.match.RESIGNED);
		case 'timeout':
			return timeoutHeadline(username, hasWon, result);
		case 'abandoned':
			return hasWon
				? i18nRef(I18n.match.LIVE_ABANDONED_WON, { username })
				: i18nRef(I18n.match.LIVE_ABANDONED_LOST);
		case 'stalemate':
			return i18nRef(I18n.common.STALEMATE);
		case 'agreed':
			return i18nRef(I18n.match.DRAW_AGREED);
		default:
			return i18nRef(DRAW_HEADLINE[status]);
	}
}

export function endingHeadline(opened: OpenedGame, status: MatchPhase): TranslationRef | undefined {
	if ('seen' !== opened.kind || undefined === opened.playerColor) {
		return undefined;
	}

	const { game, playerColor: color } = opened;
	const rival = game[oppositeOf(color)];

	if ('user' !== rival.kind) {
		return undefined;
	}

	const standing: LiveStanding = {
		status,
		result: game.result,
		isMyTurn: false,
		isConnected: true,
		isDrawDeclined: false,
		undo: undefined,
	};

	return liveHeadline({ color, rival: rival.user }, standing);
}

function colorOf(
	{ white, black }: GameDetail,
	userUuid: string | undefined,
): PieceColor | undefined {
	if ('user' === white.kind && userUuid === white.user.uuid) {
		return 'white';
	}

	return 'user' === black.kind && userUuid === black.user.uuid ? 'black' : undefined;
}

function playingHeadline(
	username: string,
	{ isConnected, isMyTurn, isDrawDeclined, undo }: LiveStanding,
): TranslationRef {
	if (!isConnected) {
		return i18nRef(I18n.match.LIVE_RECONNECTING);
	}

	switch (undo) {
		case 'sent':
			return i18nRef(I18n.match.LIVE_UNDO_SENT, { username });
		case 'received':
			return i18nRef(I18n.match.LIVE_UNDO_RECEIVED);
		case 'refused':
			return i18nRef(I18n.match.LIVE_UNDO_REFUSED, { username });
	}

	if (isDrawDeclined) {
		return i18nRef(I18n.match.LIVE_DRAW_DECLINED, { username });
	}

	return isMyTurn
		? i18nRef(I18n.match.YOUR_MOVE)
		: i18nRef(I18n.match.LIVE_RIVAL_TURN, { username });
}

function timeoutHeadline(
	username: string,
	hasWon: boolean,
	result: GameResult | null,
): TranslationRef {
	if ('1/2-1/2' === result) {
		return i18nRef(I18n.match.LIVE_TIMEOUT_DRAWN);
	}

	return hasWon
		? i18nRef(I18n.match.LIVE_TIMEOUT_WON, { username })
		: i18nRef(I18n.match.LIVE_TIMEOUT_LOST);
}
