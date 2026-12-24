import { describe, expect, it } from 'vitest';

import { GameUrl } from '@app/util/game-url';

describe('GameUrl.isOpen', () => {
	it.each([
		['/play', false],
		['/play/game/game-10', false],
		['/play/game/game-1', true],
		['/play/game/game-1?from=list', true],
		['/play/game/game-1#moves', true],
	])('in %s says %s', (url, isOpen) => {
		expect(GameUrl.isOpen(url, 'game-1')).toBe(isOpen);
	});
});
