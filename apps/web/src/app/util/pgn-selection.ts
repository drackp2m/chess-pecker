import type { PgnOutline } from '@chesspecker/chess';

import { HeaderFallbacks, ImportSelection } from '@app/definition/game-import.type';
import { PgnHeader } from '@app/util/pgn-header';

interface PlacedGame {
	readonly game: PgnOutline;
	readonly time: number;
}

export abstract class PgnSelection {
	static pick(
		games: readonly PgnOutline[],
		fallbacks: HeaderFallbacks,
		selection: ImportSelection,
	): PgnOutline[] {
		const size = this.sizeOf(games.length, selection);

		if (0 === size) {
			return [];
		}

		const ordered = this.oldestFirst(games, fallbacks);

		return 'first' === selection.scope ? ordered.slice(0, size) : ordered.slice(-size);
	}

	static sizeOf(games: number, { scope, count, room }: ImportSelection): number {
		const most = Math.min(games, room);

		return 'all' === scope ? most : Math.max(0, Math.min(most, Math.trunc(count)));
	}

	static oldestFirst(games: readonly PgnOutline[], fallbacks: HeaderFallbacks): PgnOutline[] {
		const times = games.map((game) => PgnHeader.timeOf(game.headers, fallbacks));
		const known = times.filter((time) => undefined !== time);
		const [first = 0] = known;
		const isNewestFirst = (known.at(-1) ?? 0) < first;
		let last = first;

		const placed = games.map((game, index): PlacedGame => {
			last = times[index] ?? last;

			return { game, time: last };
		});

		return (isNewestFirst ? placed.toReversed() : placed)
			.sort((left, right) => left.time - right.time)
			.map(({ game }) => game);
	}
}
