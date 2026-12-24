import { TestBed } from '@angular/core/testing';
import type { SyncEntitySummary, SyncFriendGame } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncCursorRow } from '@app/repository/definition/sync-cursor-schema.interface';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { GAME_CREATED, GAME_RECEIVED, syncFriendGame } from '@app/testing/game.harness';
import { SaveFriendGamesUseCase } from '@app/use-case/save-friend-games.use-case';
import { PullFriendGamesUseCase } from '@app/use-case/sync/pull-friend-games.use-case';

const SUMMARY: SyncEntitySummary = { cursor: GAME_RECEIVED, count: 1 };

function configure(cursor?: SyncCursorRow) {
	const feed = vi.fn((_route: string, _request: unknown) => Promise.resolve([syncFriendGame()]));
	const save = vi.fn((_games: readonly SyncFriendGame[]) => Promise.resolve());
	const upsertCursor = vi.fn((_key: string, _state: unknown) => Promise.resolve());

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { sync: feed } } },
			{
				provide: SyncCursorRepository,
				useValue: { find: () => Promise.resolve(cursor), upsertCursor },
			},
			{ provide: SaveFriendGamesUseCase, useValue: { execute: save } },
		],
	});

	return { feed, save, upsertCursor, pull: TestBed.inject(PullFriendGamesUseCase) };
}

describe('PullFriendGamesUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('does not take the summary as reached when the games cannot be kept', async () => {
		const { pull, save, upsertCursor } = configure();

		save.mockRejectedValueOnce(new Error('the database is closed'));

		await expect(pull.execute(SUMMARY)).rejects.toThrow('the database is closed');
		expect(upsertCursor).not.toHaveBeenCalled();
	});

	it('asks for nothing when the copy already matches the summary', async () => {
		const { pull, feed } = configure({ key: 'friendGame', ...SUMMARY, updatedAt: GAME_CREATED });

		await pull.execute(SUMMARY);

		expect(feed).not.toHaveBeenCalled();
	});

	it('keeps what it lacks and takes the summary as reached', async () => {
		const { pull, feed, save, upsertCursor } = configure();

		await pull.execute(SUMMARY);

		expect(feed).toHaveBeenCalledExactlyOnceWith('/friend-game', {
			query: { limit: 200 },
			cancellable: false,
		});
		expect(save).toHaveBeenCalledExactlyOnceWith([syncFriendGame()]);
		expect(upsertCursor).toHaveBeenCalledExactlyOnceWith('friendGame', SUMMARY);
	});
});
