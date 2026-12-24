import { describe, expect, it } from 'vitest';

import {
	clockedGameOf,
	pendingNames,
	undoCostMs,
	undoStanding,
} from '@app/page/play/store/live-undo';
import { liveGame } from '@app/testing/game.harness';

describe('undoStanding', () => {
	it('has nothing to say while nobody asks', () => {
		expect(undoStanding(liveGame(), 'white')).toBeUndefined();
		expect(undoStanding(liveGame({ record: ['e2e4', 'e7e5'] }), 'white')).toBeUndefined();
	});

	it('tells who asked from who has to answer', () => {
		const game = liveGame({ record: ['e2e4', -1] });

		expect(undoStanding(game, 'white')).toBe('sent');
		expect(undoStanding(game, 'black')).toBe('received');
	});

	it('tells only whoever asked that it was refused, until somebody moves', () => {
		const refused = liveGame({ record: ['e2e4', -1, 1] });
		const moved = liveGame({ record: ['e2e4', -1, 1, 'e7e5'] });

		expect(undoStanding(refused, 'white')).toBe('refused');
		expect(undoStanding(refused, 'black')).toBeUndefined();
		expect(undoStanding(moved, 'white')).toBeUndefined();
	});
});

describe('pendingNames', () => {
	it('names the move that is undone, and the new one only to whoever knows it', () => {
		const record = ['e2e4', 'e7e5', 'g1f3', 'b8c6', -2];

		expect(pendingNames(liveGame({ record, pendingUndo: 'f1c4' }))).toEqual({
			original: 'Nf3',
			san: 'Bc4',
		});
		expect(pendingNames(liveGame({ record }))).toEqual({ original: 'Nf3', san: '' });
	});
});

describe('undoCostMs', () => {
	it('is what the own clock goes down if it is accepted', () => {
		const game = liveGame({ record: ['e2e4', 'e7e5'], elapsedMs: [3_000, 10_000] });

		expect(undoCostMs(clockedGameOf(game), 'white', 2, 12_000)).toBe(7_000);
	});

	it('does not count the increment, which the new move gives back', () => {
		const game = liveGame({ timeControl: '600+2', record: ['e2e4'], elapsedMs: [3_000] });

		expect(undoCostMs(clockedGameOf(game), 'white', 1, 5_000)).toBe(2_000);
	});

	it('costs nothing when each move has its own deadline', () => {
		const game = liveGame({ timeControl: '1/86400', record: ['e2e4'], elapsedMs: [3_000] });

		expect(undoCostMs(clockedGameOf(game), 'white', 1, 9_000)).toBe(0);
	});
});
