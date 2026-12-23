import { Route } from '@angular/router';
import { describe, expect, it } from 'vitest';

import PLAY_ROUTES from '@app/page/play/play.routes';

function backOf(path: string): unknown {
	const route: Route | undefined = PLAY_ROUTES.find((candidate) => path === candidate.path);

	return route?.data?.['back'];
}

describe('PLAY_ROUTES back links', () => {
	it('sends a new game and the list of games back to the start of the section', () => {
		expect(backOf('new')).toBe('/play');
		expect(backOf('games')).toBe('/play');
	});

	it('sends a game back to the list of games', () => {
		expect(backOf('game/:uuid')).toBe('/play/games');
	});

	it('sends the saved positions back to the start of the section, and one of them to the list', () => {
		expect(backOf('positions')).toBe('/play');
		expect(backOf('positions/:uuid')).toBe('/play/positions');
	});

	it('sends the import back to the saved positions, and never takes it for one of them', () => {
		const paths = PLAY_ROUTES.map(({ path }) => path);

		expect(backOf('positions/import')).toBe('/play/positions');
		expect(paths.indexOf('positions/import')).toBeLessThan(paths.indexOf('positions/:uuid'));
	});

	it('leaves the start of the section, a root of the menu, without a back link', () => {
		expect(backOf('')).toBeUndefined();
	});
});
