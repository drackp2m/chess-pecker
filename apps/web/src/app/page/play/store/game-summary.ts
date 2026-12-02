import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { GameRow } from '@app/repository/definition/game-schema.interface';

export function latestFirst(games: readonly GameRow[]): GameRow[] {
	return [...games].sort((first, second) => second.updatedAt.getTime() - first.updatedAt.getTime());
}

export function outcomeLabel(game: GameRow): TranslationRef {
	if ('playing' === game.status) {
		return i18nRef(I18n.match.ONGOING);
	}

	if ('1/2-1/2' === game.result) {
		return i18nRef(I18n.match.RESULT_DRAWN);
	}

	const winner = '1-0' === game.result ? 'white' : 'black';

	if ('local' === game.kind) {
		return i18nRef(I18n.match.LOCAL_WINNER, { side: winner });
	}

	return i18nRef(winner === game.playerColor ? I18n.match.RESULT_WON : I18n.match.RESULT_LOST);
}
