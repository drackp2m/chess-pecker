import { describe, expect, it } from 'vitest';

import { TIME_BASES, baseOf, changeBase, withBonusOf } from '@app/page/play/store/time-choice';

describe('TIME_BASES', () => {
	it('lists each time once, with nothing added to it', () => {
		expect(TIME_BASES).toEqual([
			'60',
			'120',
			'180',
			'300',
			'600',
			'900',
			'1200',
			'1800',
			'2700',
			'3600',
			'7200',
			'1/86400',
			'1/172800',
			'1/259200',
		]);
	});
});

describe('baseOf', () => {
	it.each([
		['600', '600'],
		['600+2', '600'],
		['600~3', '600'],
		['1/86400', '1/86400'],
	])('takes what is added off %s', (timeControl, base) => {
		expect(baseOf(timeControl)).toBe(base);
	});
});

describe('withBonusOf', () => {
	it('has nothing to add to a deadline per move', () => {
		expect(withBonusOf('1/86400')).toEqual([]);
	});

	it('offers the increments and delays of a clock, and not those of a longer one', () => {
		expect(withBonusOf('60')).toEqual(['60+1', '60+2', '60+3', '60~1', '60~2', '60~3']);
	});
});

describe('changeBase', () => {
	it('drops a bonus the new time does not offer', () => {
		expect(changeBase('60+1', '600')).toBe('600');
		expect(changeBase('600+2', '1/86400')).toBe('1/86400');
	});

	it('keeps a bonus the new time offers too', () => {
		expect(changeBase('60~3', '600')).toBe('600~3');
	});
});
