import { describe, expect, it } from 'vitest';

import { I18n } from '@app/i18n';
import { GameEndingText } from '@app/util/game-ending-text';

describe('GameEndingText.of', () => {
	it('says no more than that it is over when nobody knows how', () => {
		expect(GameEndingText.of(null, 'bob')).toEqual({
			key: I18n.common.GAME_OVER_ENDED,
			params: { username: 'bob' },
		});
	});

	it.each([
		['won', 'checkmate', I18n.common.GAME_OVER_CHECKMATE_WON],
		['won', 'resignation', I18n.common.GAME_OVER_RESIGNED_WON],
		['won', 'timeout', I18n.common.GAME_OVER_TIMEOUT_WON],
		['won', 'abandonment', I18n.common.GAME_OVER_WON],
		['lost', 'checkmate', I18n.common.GAME_OVER_CHECKMATE_LOST],
		['lost', 'timeout', I18n.common.GAME_OVER_TIMEOUT_LOST],
		['lost', 'abandonment', I18n.common.GAME_OVER_ABANDONED_LOST],
		['lost', 'resignation', I18n.common.GAME_OVER_LOST],
		['drawn', 'stalemate', I18n.common.GAME_OVER_STALEMATE],
		['drawn', 'insufficient-material', I18n.common.GAME_OVER_MATERIAL],
		['drawn', 'fifty-move', I18n.common.GAME_OVER_FIFTY_MOVES],
		['drawn', 'threefold-repetition', I18n.common.GAME_OVER_REPETITION],
		['drawn', 'timeout', I18n.common.GAME_OVER_TIMEOUT_DRAWN],
		['drawn', 'agreement', I18n.common.GAME_OVER_AGREED],
	] as const)('has its words for a game %s by %s', (outcome, termination, key) => {
		expect(GameEndingText.of({ outcome, termination }, 'bob')).toEqual({
			key,
			params: { username: 'bob' },
		});
	});
});
