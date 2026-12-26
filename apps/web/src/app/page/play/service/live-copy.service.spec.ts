import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { LiveGame } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { LiveCopyService } from '@app/page/play/service/live-copy.service';
import { LiveExplorationService } from '@app/page/play/service/live-exploration.service';
import {
	UnansweredExploration,
	UnansweredMove,
} from '@app/repository/definition/friend-game-schema.interface';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { GAME_UPDATED, SERVER_GAME, liveGame } from '@app/testing/game.harness';
import { SaveFriendGamesUseCase } from '@app/use-case/save-friend-games.use-case';

const MOVE: UnansweredMove = { known: 0, move: 'e2e4', playedAt: GAME_UPDATED };

const EXPLORED: UnansweredExploration = { exploration: { at: 0, events: ['d2d4'] } };

function setup() {
	const game = signal<LiveGame | undefined>(undefined);
	const unansweredMove = signal<UnansweredMove | null>(null);
	const unanswered = signal<readonly UnansweredExploration[]>([]);
	const save = vi.fn((_games: readonly LiveGame[]) => Promise.resolve());
	const keep = vi.fn((_uuid: string, _change: unknown) => Promise.resolve());
	const send = vi.fn(() => Promise.resolve());

	TestBed.configureTestingModule({
		providers: [
			LiveCopyService,
			{ provide: FriendOpponent, useValue: { game, unansweredMove } },
			{ provide: LiveExplorationService, useValue: { unanswered } },
			{ provide: UnansweredPlayStore, useValue: { keep, send } },
			{ provide: SaveFriendGamesUseCase, useValue: { execute: save } },
		],
	});

	TestBed.inject(LiveCopyService).watch(SERVER_GAME);
	TestBed.tick();
	keep.mockClear();

	return { game, unansweredMove, unanswered, save, keep, send };
}

describe('LiveCopyService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('keeps the game only as the server says it is', () => {
		const { game, save, keep } = setup();

		expect(save).not.toHaveBeenCalled();

		game.set(liveGame());
		TestBed.tick();

		expect(save.mock.calls).toEqual([[[liveGame()]]]);
		expect(keep).not.toHaveBeenCalled();
	});

	it('keeps apart what the server has not answered', () => {
		const { unansweredMove, unanswered, save, keep } = setup();

		unansweredMove.set(MOVE);
		TestBed.tick();
		unanswered.set([EXPLORED]);
		TestBed.tick();
		unansweredMove.set(null);
		TestBed.tick();

		expect(keep.mock.calls).toEqual([
			[SERVER_GAME, { move: MOVE }],
			[SERVER_GAME, { explorations: [EXPLORED] }],
			[SERVER_GAME, { move: null }],
		]);
		expect(save).not.toHaveBeenCalled();
	});

	it('hands over what is left when the game is closed', () => {
		const { send } = setup();

		expect(send).not.toHaveBeenCalled();

		TestBed.resetTestingModule();

		expect(send).toHaveBeenCalledTimes(1);
	});
});
