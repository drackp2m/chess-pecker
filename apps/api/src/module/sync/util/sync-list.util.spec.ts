import { hasRepeats, sameMembers, sameOrder } from './sync-list.util';

describe('hasRepeats', () => {
	it('finds an exercise listed twice', () => {
		expect(hasRepeats(['aaaaa', 'bbbbb', 'aaaaa'])).toBe(true);
	});

	it('finds none in a list where each exercise is once', () => {
		expect(hasRepeats(['aaaaa', 'bbbbb', 'ccccc'])).toBe(false);
	});
});

describe('sameMembers', () => {
	it('tells apart two lists of different length', () => {
		expect(sameMembers(['aaaaa', 'bbbbb'], ['aaaaa'])).toBe(false);
	});

	it('tells apart two lists that differ in one exercise', () => {
		expect(sameMembers(['aaaaa', 'bbbbb'], ['aaaaa', 'ccccc'])).toBe(false);
	});

	it('tells apart a list that repeats an exercise from one that does not', () => {
		expect(sameMembers(['aaaaa', 'bbbbb'], ['aaaaa', 'aaaaa'])).toBe(false);
	});

	it('takes the same exercises in another order as the same list', () => {
		expect(sameMembers(['aaaaa', 'bbbbb', 'ccccc'], ['ccccc', 'aaaaa', 'bbbbb'])).toBe(true);
	});
});

describe('sameOrder', () => {
	it('tells apart two lists of different length', () => {
		expect(sameOrder(['aaaaa', 'bbbbb'], ['aaaaa'])).toBe(false);
	});

	it('tells apart the same exercises in another order', () => {
		expect(sameOrder(['aaaaa', 'bbbbb'], ['bbbbb', 'aaaaa'])).toBe(false);
	});

	it('takes the same exercises in the same order as the same list', () => {
		expect(sameOrder(['aaaaa', 'bbbbb'], ['aaaaa', 'bbbbb'])).toBe(true);
	});
});
