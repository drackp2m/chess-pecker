import type { PieceColor } from '@chesspecker/chess';

import type { TranslationRef } from '@app/definition/i18n.type';
import type { GameView } from '@app/definition/lineage.type';
import { I18n, i18nRef } from '@app/i18n';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { PgnHeader } from '@app/util/pgn-header';

export function latestFirst(games: readonly GameRow[]): GameRow[] {
	return games.toSorted((first, second) => {
		const difference = second.updatedAt.getTime() - first.updatedAt.getTime();

		return 0 === difference ? timeOf(second) - timeOf(first) : difference;
	});
}

export function isUnfinished(game: Pick<GameRow, 'kind' | 'status'>): boolean {
	return 'imported' !== game.kind && 'playing' === game.status;
}

export function neutralOutcome(game: Pick<GameView, 'kind' | 'status' | 'result'>): TranslationRef {
	if ('playing' === game.status) {
		return i18nRef('imported' === game.kind ? I18n.match.RESULT_UNKNOWN : I18n.match.ONGOING);
	}

	if ('1/2-1/2' === game.result) {
		return i18nRef(I18n.match.RESULT_DRAWN);
	}

	return i18nRef(I18n.match.LOCAL_WINNER, { side: winnerOf(game.result) });
}

export function outcomeLabel(game: GameRow): TranslationRef {
	const isNeutral = 'local' === game.kind || 'imported' === game.kind;

	if (isNeutral || 'playing' === game.status || '1/2-1/2' === game.result) {
		return neutralOutcome(game);
	}

	return i18nRef(
		winnerOf(game.result) === game.playerColor ? I18n.match.RESULT_WON : I18n.match.RESULT_LOST,
	);
}

function timeOf(game: GameRow): number {
	return PgnHeader.timeOf(game.headers ?? {}) ?? 0;
}

function winnerOf(result: GameView['result']): PieceColor {
	return '1-0' === result ? 'white' : 'black';
}
