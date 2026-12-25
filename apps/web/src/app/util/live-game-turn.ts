import { oppositeColor, undoLog } from '@chesspecker/api-definitions';
import type { GameColor, LiveGame } from '@chesspecker/api-definitions';
import { ChessFen } from '@chesspecker/chess';

import { hasClock } from '@app/util/has-clock';

export function turnOf(game: Pick<LiveGame, 'startFen' | 'record'>): GameColor {
	const { turn: startTurn } = ChessFen.parse(game.startFen);
	const { plies, pending } = undoLog({ startTurn, record: game.record });

	if (undefined !== pending) {
		return oppositeColor(pending.by);
	}

	return 0 === plies % 2 ? startTurn : oppositeColor(startTurn);
}

export function colorIn({ white }: LiveGame, userUuid: string | undefined): GameColor {
	return userUuid === white?.uuid ? 'white' : 'black';
}

export function isTurnOf(game: LiveGame, userUuid: string | undefined): boolean {
	return colorIn(game, userUuid) === turnOf(game);
}

export function mostUrgentFirst(
	games: readonly LiveGame[],
	userUuid: string | undefined,
): readonly LiveGame[] {
	const rankOf = (game: LiveGame): number => {
		if (hasClock(game.timeControl)) {
			return 0;
		}

		return isTurnOf(game, userUuid) ? 1 : 2;
	};

	return [...games].sort((one, other) => rankOf(one) - rankOf(other));
}
