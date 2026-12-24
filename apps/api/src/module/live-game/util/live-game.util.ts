import { variantLog } from '@chesspecker/api-definitions';
import type { FriendGame, GameColor, LiveGame, LivePresence } from '@chesspecker/api-definitions';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';
import { presentUserSummary } from '../../user/util/user-summary.util';

import { clockOf, clockedGame, elapsedNow, lastEventAt } from './live-game-clock.util';
import { colorOf } from './live-game-rules.util';

export function presentLiveGame(
	game: Game,
	presence: Record<GameColor, LivePresence>,
	userUuid: string | undefined,
): LiveGame {
	return {
		...presentFriendGame(game),
		drawOffer: game.drawOffer ?? null,
		pendingVariant: variantFor(game, userUuid),
		presence,
	};
}

export function presentFriendGame(game: Game): FriendGame {
	return {
		uuid: game.uuid,
		white: presentPlayer(game.white),
		black: presentPlayer(game.black),
		startFen: game.startFen,
		timeControl: game.timeControl ?? '',
		record: game.record,
		elapsedMs: game.elapsedMs ?? [],
		nowMs: shownAt(game),
		status: game.status,
		result: game.result ?? null,
		termination: game.termination ?? null,
		createdAt: toIsoDate(game.createdAt),
		updatedAt: toIsoDate(game.updatedAt),
	};
}

function variantFor(game: Game, userUuid: string | undefined): string | null {
	const { pending } = variantLog(clockedGame(game));
	const hasAsked =
		undefined !== pending && undefined !== userUuid && pending.by === colorOf(game, userUuid);

	return hasAsked ? (game.pendingVariant ?? null) : null;
}

function presentPlayer(user: User | null | undefined): FriendGame['white'] {
	return null === user || undefined === user ? null : presentUserSummary(user);
}

function shownAt(game: Game): number {
	if ('playing' === game.status) {
		return elapsedNow(game);
	}

	const last = lastEventAt(game);

	return 'timeout' === game.termination ? (clockOf(game, last)?.flagAtMs ?? last) : last;
}
