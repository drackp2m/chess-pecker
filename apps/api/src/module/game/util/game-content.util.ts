import type { GameContent } from '@chesspecker/api-definitions';

import { optionalField } from '../../../shared/util/optional-field';
import { Game } from '../game.entity';

export function presentGameContent(game: Game): GameContent {
	return {
		startFen: game.startFen,
		record: game.record,
		...optionalField('elapsedMs', game.elapsedMs),
		status: game.status,
		result: game.result ?? null,
		termination: game.termination ?? null,
		...optionalField('timeControl', game.timeControl),
		...optionalField('boardSeed', game.boardSeed),
		...optionalField('headers', game.headers),
		...optionalField('opponentModel', game.opponentModel),
		...optionalField('stockfishElo', game.stockfishElo),
	};
}
