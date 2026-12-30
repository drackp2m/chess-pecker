import { describe, expect, it } from 'vitest';

import { PageStop, pathOf, turnDirection } from '@app/util/page-stop';

const ROOT: PageStop = { path: '/play', back: null, isRoot: true };
const GAMES: PageStop = { path: '/play/games', back: '/play', isRoot: false };
const GAME: PageStop = { path: '/play/game/1', back: '/play/games', isRoot: false };
const REMATCH: PageStop = { path: '/play/game/2', back: '/play/games', isRoot: false };

describe('pathOf', () => {
	it('leaves the query and the fragment out', () => {
		expect(pathOf('/play/game/1?via=3#board')).toBe('/play/game/1');
	});
});

describe('turnDirection', () => {
	it('goes back to the start of the section from any page', () => {
		expect(turnDirection(GAME, ROOT, false)).toBe('back');
	});

	it('goes back to the page the back button names, kept or not', () => {
		expect(turnDirection(GAME, GAMES, false)).toBe('back');
		expect(turnDirection(GAME, GAMES, true)).toBe('back');
	});

	it('goes back to a page that was kept further down', () => {
		expect(turnDirection({ ...GAME, back: '/play/other' }, GAMES, true)).toBe('back');
	});

	it('goes forward from the start of the section', () => {
		expect(turnDirection(ROOT, GAME, false)).toBe('forward');
	});

	it('goes forward to a page that leads back here, even when it was kept', () => {
		expect(turnDirection(GAMES, GAME, true)).toBe('forward');
	});

	it('goes forward between two pages with the same way back', () => {
		expect(turnDirection(GAME, REMATCH, false)).toBe('forward');
	});
});
