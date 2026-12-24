import { describe, expect, it } from 'vitest';

import {
	clockedGameOf,
	pendingNames,
	variantCostMs,
	variantStanding,
} from '@app/page/play/store/live-variant';
import { liveGame } from '@app/testing/game.harness';

describe('variantStanding', () => {
	it('has nothing to say while nobody asks', () => {
		expect(variantStanding(liveGame(), 'white')).toBeUndefined();
		expect(variantStanding(liveGame({ record: ['e2e4', 'e7e5'] }), 'white')).toBeUndefined();
	});

	it('tells who asked from who has to answer', () => {
		const game = liveGame({ record: ['e2e4', -1] });

		expect(variantStanding(game, 'white')).toBe('sent');
		expect(variantStanding(game, 'black')).toBe('received');
	});

	it('tells only whoever asked that it was refused, until somebody moves', () => {
		const refused = liveGame({ record: ['e2e4', -1, 1] });
		const moved = liveGame({ record: ['e2e4', -1, 1, 'e7e5'] });

		expect(variantStanding(refused, 'white')).toBe('refused');
		expect(variantStanding(refused, 'black')).toBeUndefined();
		expect(variantStanding(moved, 'white')).toBeUndefined();
	});
});

describe('pendingNames', () => {
	it('names the move that is undone, and the new one only to whoever knows it', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', 'b8c6', -2];

		expect(pendingNames(liveGame({ record, pendingVariant: 'f1c4' }))).toEqual({
			original: 'Nf3',
			san: 'Bc4',
		});
		expect(pendingNames(liveGame({ record }))).toEqual({ original: 'Nf3', san: '' });
	});
});

describe('variantCostMs', () => {
	it('is what the own clock goes down if it is accepted', () => {
		const game = liveGame({ record: ['e2e4', 'e7e5'], elapsedMs: [3_000, 10_000] });

		expect(variantCostMs(clockedGameOf(game), 'white', 2, 12_000)).toBe(7_000);
	});

	it('does not count the increment, which the variant gives back', () => {
		const game = liveGame({ timeControl: '600+2', record: ['e2e4'], elapsedMs: [3_000] });

		expect(variantCostMs(clockedGameOf(game), 'white', 1, 5_000)).toBe(2_000);
	});

	it('costs nothing when each move has its own deadline', () => {
		const game = liveGame({ timeControl: '1/86400', record: ['e2e4'], elapsedMs: [3_000] });

		expect(variantCostMs(clockedGameOf(game), 'white', 1, 9_000)).toBe(0);
	});
});
