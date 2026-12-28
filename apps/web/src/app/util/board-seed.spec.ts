import { describe, expect, it } from 'vitest';

import { normalizeBoardSeed } from '@app/definition/board-seed.constant';
import { boardSeedOf, randomBoardSeed } from '@app/util/board-seed';

describe('randomBoardSeed', () => {
	it('draws seeds the API and the setting accept', () => {
		const seeds = Array.from({ length: 200 }, () => randomBoardSeed());

		expect(seeds.every((seed) => seed === normalizeBoardSeed(seed))).toBe(true);
	});
});

describe('boardSeedOf', () => {
	it('gives the same seed to the same parts', () => {
		expect(boardSeedOf('00008', 7)).toBe(boardSeedOf('00008', 7));
	});

	it('gives another seed as soon as one part changes', () => {
		expect(boardSeedOf('00008', 7)).not.toBe(boardSeedOf('0000D', 7));
		expect(boardSeedOf('00008', 7)).not.toBe(boardSeedOf('00008', 8));
	});

	it('stays within the seeds the setting accepts', () => {
		const seeds = ['a', 'b', 'c', 'd', 'e', 'f'].map((part) => boardSeedOf(part));

		expect(seeds.every((seed) => seed === normalizeBoardSeed(seed))).toBe(true);
	});
});
