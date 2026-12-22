import type { GameContent, GameTimeControl } from '@chesspecker/api-definitions';

import { optionalField } from '../../../shared/util/optional-field';
import { Game } from '../game.entity';

export function presentGameContent(game: Game): GameContent {
	return {
		startFen: game.startFen,
		record: game.record,
		status: game.status,
		result: game.result ?? null,
		termination: game.termination ?? null,
		...optionalField('timeControl', timeControlOf(game)),
		...optionalField('boardSeed', game.boardSeed),
		...optionalField('headers', game.headers),
		...optionalField('opponentModel', game.opponentModel),
		...optionalField('stockfishElo', game.stockfishElo),
	};
}

function timeControlOf(game: Game): GameTimeControl | undefined {
	const initialMs = game.timeControlInitialMs ?? undefined;
	const incrementMs = game.timeControlIncrementMs ?? undefined;

	return undefined === initialMs || undefined === incrementMs
		? undefined
		: { initialMs, incrementMs };
}
