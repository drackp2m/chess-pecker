import { describe, expect, it } from 'vitest';

import { sameMembers, sameOrder } from '@app/util/training/lichess-list';

describe('sameMembers', () => {
	it('tells apart two lists of different length', () => {
		expect(sameMembers(['AAA11', 'BBB22'], ['AAA11'])).toBe(false);
	});

	it('tells apart two lists naming another exercise', () => {
		expect(sameMembers(['AAA11', 'BBB22'], ['AAA11', 'CCC33'])).toBe(false);
	});

	it('takes the same exercises in another order as the same set', () => {
		expect(sameMembers(['AAA11', 'BBB22'], ['BBB22', 'AAA11'])).toBe(true);
	});
});

describe('sameOrder', () => {
	it('tells apart two lists of different length', () => {
		expect(sameOrder(['AAA11'], ['AAA11', 'BBB22'])).toBe(false);
	});

	it('tells apart the same exercises in another order', () => {
		expect(sameOrder(['AAA11', 'BBB22'], ['BBB22', 'AAA11'])).toBe(false);
	});

	it('takes the same exercises in the same order as the same order', () => {
		expect(sameOrder(['AAA11', 'BBB22'], ['AAA11', 'BBB22'])).toBe(true);
	});
});
