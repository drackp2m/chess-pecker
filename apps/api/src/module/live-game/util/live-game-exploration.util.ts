import { areTooManyExplorations, explorationOrder } from '@chesspecker/api-definitions';
import type { ExploreLiveGameRequest, GameColor } from '@chesspecker/api-definitions';
import { ChessRecord } from '@chesspecker/chess';

import { Game, GameExploration } from '../../game/game.entity';
import { checkExploration } from '../../game/util/game-check.util';

import { LiveGameVerdict, colorOf } from './live-game-rules.util';

export type LiveExploration = Pick<ExploreLiveGameRequest, 'index' | 'exploration'>;

export function explorationsOf(game: Game, color: GameColor): GameExploration[] {
	return (game.explorations ?? []).filter((exploration) => color === exploration.color);
}

export function explore(
	game: Game,
	userUuid: string,
	{ index, exploration }: LiveExploration,
): LiveGameVerdict {
	const color = colorOf(game, userUuid);

	if (undefined === color) {
		return 'not-found';
	}

	const own = explorationsOf(game, color);
	const stored = own[index];
	const order = undefined === stored ? 'ahead' : explorationOrder(stored, exploration);

	if (own.length < index || 'apart' === order) {
		return 'stale';
	}

	if ('ahead' !== order) {
		return 'noted';
	}

	const explored = [...own.slice(0, index), { color, ...exploration }, ...own.slice(index + 1)];
	const bounds = { openedAt: 0, endAt: ChessRecord.endAt(game.record) };

	if (
		areTooManyExplorations(explored) ||
		undefined !== checkExploration(game, exploration, bounds)
	) {
		return 'invalid';
	}

	replaceExplorations(game, color, explored);

	return 'noted';
}

function replaceExplorations(game: Game, color: GameColor, explored: GameExploration[]): void {
	game.explorations = [
		...(game.explorations ?? []).filter((other) => color !== other.color),
		...explored,
	];
}
