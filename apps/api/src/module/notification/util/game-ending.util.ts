import type { GameEnding } from '@chesspecker/api-definitions';

import { Game } from '../../game/game.entity';

export function endingFor(game: Game, userUuid: string): GameEnding | null {
	const result = game.result ?? undefined;
	const termination = game.termination ?? undefined;

	if (undefined === result || undefined === termination) {
		return null;
	}

	if ('1/2-1/2' === result) {
		return { outcome: 'drawn', termination };
	}

	const winner = '1-0' === result ? game.white : game.black;

	return { outcome: userUuid === winner?.uuid ? 'won' : 'lost', termination };
}
