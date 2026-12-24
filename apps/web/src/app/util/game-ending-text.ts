import type { GameEnding, GameTermination } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';

export abstract class GameEndingText {
	static of(ending: GameEnding | null, username: string): TranslationRef {
		if (null === ending) {
			return i18nRef(I18n.common.GAME_OVER_ENDED, { username });
		}

		const { outcome, termination } = ending;

		switch (outcome) {
			case 'won':
				return i18nRef(wonKey(termination), { username });
			case 'lost':
				return i18nRef(lostKey(termination), { username });
			case 'drawn':
				return i18nRef(drawnKey(termination), { username });
		}
	}
}

function wonKey(termination: GameTermination) {
	switch (termination) {
		case 'checkmate':
			return I18n.common.GAME_OVER_CHECKMATE_WON;
		case 'resignation':
			return I18n.common.GAME_OVER_RESIGNED_WON;
		case 'timeout':
			return I18n.common.GAME_OVER_TIMEOUT_WON;
		default:
			return I18n.common.GAME_OVER_WON;
	}
}

function lostKey(termination: GameTermination) {
	switch (termination) {
		case 'checkmate':
			return I18n.common.GAME_OVER_CHECKMATE_LOST;
		case 'timeout':
			return I18n.common.GAME_OVER_TIMEOUT_LOST;
		case 'abandonment':
			return I18n.common.GAME_OVER_ABANDONED_LOST;
		default:
			return I18n.common.GAME_OVER_LOST;
	}
}

function drawnKey(termination: GameTermination) {
	switch (termination) {
		case 'stalemate':
			return I18n.common.GAME_OVER_STALEMATE;
		case 'insufficient-material':
			return I18n.common.GAME_OVER_MATERIAL;
		case 'fifty-move':
			return I18n.common.GAME_OVER_FIFTY_MOVES;
		case 'threefold-repetition':
			return I18n.common.GAME_OVER_REPETITION;
		case 'timeout':
			return I18n.common.GAME_OVER_TIMEOUT_DRAWN;
		default:
			return I18n.common.GAME_OVER_AGREED;
	}
}
