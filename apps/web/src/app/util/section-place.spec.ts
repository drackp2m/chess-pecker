import { DefaultUrlSerializer } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { sectionPlace } from '@app/util/section-place';

const placeOf = (url: string) => sectionPlace(new DefaultUrlSerializer().parse(url));

describe('sectionPlace', () => {
	it('finds no section for a page outside the menu', () => {
		expect(placeOf('/puzzles/sample')).toEqual({ index: -1, isRoot: false });
		expect(placeOf('/login')).toEqual({ index: -1, isRoot: false });
	});

	it('takes the start of each section for its root, whatever its query', () => {
		expect(placeOf('/')).toEqual({ index: 0, isRoot: true });
		expect(placeOf('/training?from=home')).toEqual({ index: 2, isRoot: true });
		expect(placeOf('/settings')).toEqual({ index: 4, isRoot: true });
	});

	it('places an inner page in its section', () => {
		expect(placeOf('/play/game/1')).toEqual({ index: 1, isRoot: false });
	});
});
