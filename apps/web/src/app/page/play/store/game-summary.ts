import type { PieceColor } from '@chesspecker/chess';

import type { TranslationRef } from '@app/definition/i18n.type';
import type { GameView } from '@app/definition/lineage.type';
import { I18n, i18nRef } from '@app/i18n';
import { GameRow } from '@app/repository/definition/game-schema.interface';

export function latestFirst(games: readonly GameRow[]): GameRow[] {
	return [...games].sort((first, second) => second.updatedAt.getTime() - first.updatedAt.getTime());
}

export function neutralOutcome(game: Pick<GameView, 'status' | 'result'>): TranslationRef {
	if ('playing' === game.status) {
		return i18nRef(I18n.match.ONGOING);
	}

	if ('1/2-1/2' === game.result) {
		return i18nRef(I18n.match.RESULT_DRAWN);
	}

	return i18nRef(I18n.match.LOCAL_WINNER, { side: winnerOf(game.result) });
}

export function outcomeLabel(game: GameRow): TranslationRef {
	if ('playing' === game.status || '1/2-1/2' === game.result || 'local' === game.kind) {
		return neutralOutcome(game);
	}

	return i18nRef(
		winnerOf(game.result) === game.playerColor ? I18n.match.RESULT_WON : I18n.match.RESULT_LOST,
	);
}

function winnerOf(result: GameView['result']): PieceColor {
	return '1-0' === result ? 'white' : 'black';
}
