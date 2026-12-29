import { describe, expect, it } from 'vitest';

import {
	DEFAULT_STAGE_RESERVE,
	stageBoardSize,
	stageLayout,
} from '@app/component/board-stage/board-stage-layout';

describe('stageBoardSize', () => {
	it('never asks for less than nothing', () => {
		expect(stageBoardSize({ width: 300, height: 80 }, 120)).toBe(0);
	});

	it('takes the whole width while the height allows it', () => {
		expect(stageBoardSize({ width: 390.6, height: 560 }, 88)).toBe(390);
	});

	it('gives up width for whatever is stacked around the board', () => {
		expect(stageBoardSize({ width: 390, height: 420 }, 88)).toBe(332);
	});
});

describe('stageLayout', () => {
	it.each([
		['nothing measured yet', { width: 0, height: 0 }, false, false, 'panel'],
		['a short phone', { width: 375, height: 543 }, false, false, 'panel'],
		['a tall phone', { width: 390, height: 700 }, false, false, 'row'],
		['a tablet held upright', { width: 768, height: 900 }, false, false, 'inline'],
		['a phone on its side', { width: 844, height: 286 }, true, false, 'row'],
		['a desktop', { width: 1440, height: 800 }, true, true, 'row'],
	] as const)('settles %s', (_name, size, isSplit, isDocked, extraPlace) => {
		expect(stageLayout(size, DEFAULT_STAGE_RESERVE)).toEqual({ isSplit, isDocked, extraPlace });
	});

	it('keeps the extras in the panel when the page needs more room than there is', () => {
		const size = { width: 390, height: 700 };

		expect(stageLayout(size, 320).extraPlace).toBe('panel');
	});
});
