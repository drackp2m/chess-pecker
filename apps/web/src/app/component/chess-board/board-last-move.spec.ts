import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SLIDE_DURATION } from '@app/definition/move-speed.type';
import { mountBoard, restoreAnimations } from '@app/testing/board-presenter.harness';

const REPLY = '4k3/8/8/8/8/8/3r4/4K1N1 b - - 0 1';

describe('the last move on the board', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		restoreAnimations();
		TestBed.resetTestingModule();
	});

	it('goes out while a piece is picked up and comes back when it is let go', () => {
		const board = mountBoard(REPLY);

		board.play('d2a2');
		board.advance(SLIDE_DURATION);

		expect([board.isLastMove('d2'), board.isLastMove('a2')]).toEqual([true, true]);

		board.presenter.selected.set('g1');
		board.render();

		expect([board.isLastMove('d2'), board.isLastMove('a2')]).toEqual([false, false]);

		board.presenter.selected.set(undefined);
		board.render();

		expect([board.isLastMove('d2'), board.isLastMove('a2')]).toEqual([true, true]);
	});

	it('goes out too for a piece held while the opponent is still crossing', () => {
		const board = mountBoard(REPLY);

		board.play('d2a2');
		board.click('g1');

		expect(board.isSelected('g1')).toBe(true);
		expect(board.isLastMove('a2')).toBe(false);
	});
});
