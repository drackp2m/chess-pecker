import { gameClockAt } from '@chesspecker/api-definitions';
import type { GameClock } from '@chesspecker/api-definitions';
import { ChessFen } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';

export function lastEventAt(game: Game): number {
	return game.elapsedMs?.at(-1) ?? 0;
}

export function elapsedNow(game: Game): number {
	return Math.max(lastEventAt(game), Date.now() - game.createdAt.getTime());
}

export function clockOf(game: Game, nowMs: number): GameClock | undefined {
	return gameClockAt(
		{
			timeControl: game.timeControl ?? '',
			startTurn: ChessFen.parse(game.startFen).turn,
			elapsedMs: game.elapsedMs ?? [],
		},
		nowMs,
	);
}

export function hasFlagFallen(game: Game, nowMs: number): boolean {
	const clock = clockOf(game, nowMs);

	return 'playing' === game.status && undefined !== clock && clock.flagAtMs <= nowMs;
}
