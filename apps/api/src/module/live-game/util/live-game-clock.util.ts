import { gameClockAt } from '@chesspecker/api-definitions';
import type { ClockedGame, GameClock } from '@chesspecker/api-definitions';
import { ChessFen } from '@chesspecker/chess';

import { Game } from '../../game/game.entity';

export function lastEventAt(game: Game): number {
	return game.elapsedMs?.at(-1) ?? 0;
}

export function elapsedNow(game: Game): number {
	return Math.max(lastEventAt(game), Date.now() - game.createdAt.getTime());
}

export function clockedGame(game: Game): ClockedGame {
	return {
		timeControl: game.timeControl ?? '',
		startTurn: ChessFen.parse(game.startFen).turn,
		record: game.record,
		elapsedMs: game.elapsedMs ?? [],
	};
}

export function clockOf(game: Game, nowMs: number): GameClock | undefined {
	return gameClockAt(clockedGame(game), nowMs);
}

export function deadlineOf(game: Game): number | undefined {
	const clock = 'playing' === game.status ? clockOf(game, lastEventAt(game)) : undefined;

	return undefined === clock ? undefined : Math.min(clock.flagAtMs, clock.answerByMs ?? Infinity);
}

export function isOverdue(game: Game, nowMs: number): boolean {
	return (deadlineOf(game) ?? Infinity) <= nowMs;
}

export function hasFlagFallen(game: Game, nowMs: number): boolean {
	const clock = clockOf(game, nowMs);

	return 'playing' === game.status && undefined !== clock && clock.flagAtMs <= nowMs;
}
