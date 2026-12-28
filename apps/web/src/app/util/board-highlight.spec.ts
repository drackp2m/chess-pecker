import { describe, expect, it } from 'vitest';

import {
	HIGHLIGHT_KINDS,
	MIN_HIGHLIGHT_DISTANCE,
	MIN_HIGHLIGHT_GAP,
	MISTAKE_HIGHLIGHTS,
	MOVE_HIGHLIGHTS,
} from '@app/definition/board-highlight.constant';
import {
	BoardSquares,
	highlightColors,
	highlightDistance,
	highlightReplacements,
	highlightVariables,
	visibleHighlights,
} from '@app/util/board-highlight';
import { labOfColor } from '@app/util/oklab';

function squaresOf(light: string, dark: string): BoardSquares {
	const lightLab = labOfColor(light);
	const darkLab = labOfColor(dark);

	if (undefined === lightLab || undefined === darkLab) {
		throw new Error(`Cannot read ${light} or ${dark}`);
	}

	return { light: lightLab, dark: darkLab };
}

const GRANITE = squaresOf('rgb(247, 245, 242)', 'rgb(138, 138, 144)');

const WOOD = squaresOf('rgb(250, 225, 194)', 'rgb(148, 94, 68)');

const MARBLE = squaresOf('rgb(255, 249, 248)', 'rgb(242, 187, 192)');

const GREEN = squaresOf('rgb(235, 236, 208)', 'rgb(115, 149, 82)');

const PINK = squaresOf('rgb(250, 235, 248)', 'rgb(170, 96, 169)');

const BOARDS = [GRANITE, WOOD, MARBLE, GREEN, PINK];

describe('visibleHighlights', () => {
	it('moves on to the next colour that shows when the chosen one gets lost on the board', () => {
		expect(visibleHighlights({ move: 'green', mistake: 'red' }, GREEN)).toEqual({
			move: 'yellow',
			mistake: 'red',
		});
		expect(visibleHighlights({ move: 'yellow', mistake: 'red' }, MARBLE)).toEqual({
			move: 'yellow',
			mistake: 'violet',
		});
	});

	it('never shows green and red together, even where red would show', () => {
		expect(highlightDistance('red', GRANITE)).toBeGreaterThan(MIN_HIGHLIGHT_DISTANCE);
		expect(visibleHighlights({ move: 'green', mistake: 'red' }, GRANITE)).toEqual({
			move: 'green',
			mistake: 'fuchsia',
		});
	});

	it('never shows blue and violet together, even where violet would show', () => {
		expect(highlightDistance('violet', WOOD)).toBeGreaterThan(MIN_HIGHLIGHT_DISTANCE);
		expect(visibleHighlights({ move: 'blue', mistake: 'violet' }, WOOD)).toEqual({
			move: 'blue',
			mistake: 'red',
		});
	});

	it('gives up a colour whose light tone looks like a dark square of the board', () => {
		expect(visibleHighlights({ move: 'blue', mistake: 'red' }, MARBLE)).toEqual({
			move: 'blue',
			mistake: 'fuchsia',
		});
	});

	it('takes the clearest colour when none of them shows well', () => {
		for (const mistake of ['fuchsia', 'violet'] as const) {
			expect(highlightDistance(mistake, PINK)).toBeLessThan(MIN_HIGHLIGHT_DISTANCE);
			expect(visibleHighlights({ move: 'green', mistake }, PINK).mistake).toBe('fuchsia');
		}
	});

	it('keeps the chosen colours when they show', () => {
		for (const board of [GRANITE, WOOD]) {
			expect(visibleHighlights({ move: 'yellow', mistake: 'red' }, board)).toEqual({
				move: 'yellow',
				mistake: 'red',
			});
		}
	});
});

describe('highlightReplacements', () => {
	it('names the colours that cannot be used and the ones that take their place', () => {
		expect(highlightReplacements({ move: 'yellow', mistake: 'red' }, MARBLE)).toEqual({
			red: 'violet',
			fuchsia: 'violet',
		});
		expect(highlightReplacements({ move: 'blue', mistake: 'red' }, GREEN)).toEqual({
			green: 'yellow',
			violet: 'red',
		});
	});

	it('is empty when every colour can be used', () => {
		expect(highlightReplacements({ move: 'yellow', mistake: 'violet' }, WOOD)).toEqual({});
	});
});

describe('highlightVariables', () => {
	it('names a colour for each kind of square', () => {
		const variables = highlightVariables({ move: 'yellow', mistake: 'red' }, GRANITE);

		expect(Object.keys(variables)).toEqual([
			'--board-move-light',
			'--board-move-dark',
			'--board-mistake-light',
			'--board-mistake-dark',
		]);
		expect(new Set(Object.values(variables)).size).toBe(4);
	});

	it('stays near the light square and clearly apart from the dark tone', () => {
		for (const board of BOARDS) {
			for (const [index, mistake] of MISTAKE_HIGHLIGHTS.entries()) {
				const move = MOVE_HIGHLIGHTS[index] ?? 'yellow';
				const variables = highlightVariables({ move, mistake }, board);

				for (const kind of HIGHLIGHT_KINDS) {
					const light = lightnessOf(variables[`--board-${kind}-light`]);
					const dark = lightnessOf(variables[`--board-${kind}-dark`]);

					expect(board.light.lightness - light).toBeLessThan(0.12);
					expect(light - dark).toBeGreaterThan(MIN_HIGHLIGHT_GAP - 0.005);
				}
			}
		}
	});
});

describe('highlightColors', () => {
	it('lists the same colours, the light one of each kind before the dark one', () => {
		const highlights = { move: 'blue', mistake: 'violet' } as const;

		expect(highlightColors(highlights, WOOD)).toEqual(
			Object.values(highlightVariables(highlights, WOOD)),
		);
	});
});

function lightnessOf(color = ''): number {
	return labOfColor(color)?.lightness ?? Number.NaN;
}
