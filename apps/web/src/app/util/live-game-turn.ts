import { oppositeColor, undoLog } from '@chesspecker/api-definitions';
import type { GameColor, LiveGame } from '@chesspecker/api-definitions';
import { ChessFen } from '@chesspecker/chess';

import { hasClock } from '@app/util/has-clock';

type TurnGame = Pick<LiveGame, 'white' | 'startFen' | 'record' | 'timeControl'>;

export function turnOf(game: Pick<LiveGame, 'startFen' | 'record'>): GameColor {
	const { turn: startTurn } = ChessFen.parse(game.startFen);
	const { plies, pending } = undoLog({ startTurn, record: game.record });

	if (undefined !== pending) {
		return oppositeColor(pending.by);
	}

	return 0 === plies % 2 ? startTurn : oppositeColor(startTurn);
}

export function colorIn(
	{ white }: Pick<LiveGame, 'white'>,
	userUuid: string | undefined,
): GameColor {
	return userUuid === white?.uuid ? 'white' : 'black';
}

export function isTurnOf(
	game: Pick<LiveGame, 'white' | 'startFen' | 'record'>,
	userUuid: string | undefined,
): boolean {
	return colorIn(game, userUuid) === turnOf(game);
}

export function mostUrgentFirst<G extends TurnGame>(
	games: readonly G[],
	userUuid: string | undefined,
): readonly G[] {
	const rankOf = (game: G): number => {
		if (hasClock(game.timeControl)) {
			return 0;
		}

		return isTurnOf(game, userUuid) ? 1 : 2;
	};

	return [...games].sort((one, other) => rankOf(one) - rankOf(other));
}
