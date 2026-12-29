import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncProgress, SyncReport } from '@app/definition/sync-progress.type';
import { I18n } from '@app/i18n';
import { CatalogCursorRepository } from '@app/repository/catalog-cursor.repository';
import { LocalDataRepository, NO_PENDING } from '@app/repository/local-data.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { SessionStore } from '@app/store/session.store';
import { GetSyncSummaryUseCase } from '@app/use-case/sync/get-sync-summary.use-case';
import { OrphanRepairUseCase } from '@app/use-case/sync/orphan-repair.use-case';
import { PullBookmarksUseCase } from '@app/use-case/sync/pull-bookmarks.use-case';
import { PullFriendGamesUseCase } from '@app/use-case/sync/pull-friend-games.use-case';
import { PullGamesUseCase } from '@app/use-case/sync/pull-games.use-case';
import { PullPositionsUseCase } from '@app/use-case/sync/pull-positions.use-case';
import { PullPuzzleCatalogUseCase } from '@app/use-case/sync/pull-puzzle-catalog.use-case';
import { PullSharesUseCase } from '@app/use-case/sync/pull-shares.use-case';
import { PullTrainingsUseCase } from '@app/use-case/sync/pull-trainings.use-case';
import { PushAllOutcome, PushAllUseCase } from '@app/use-case/sync/push-all.use-case';
import { RunSyncUseCase } from '@app/use-case/sync/run-sync.use-case';
import { SYNC_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';

const CATALOG = { version: 'v1', total: 2 };

const GAMES = { cursor: '2026-12-03T09:00:00.000Z', count: 4 };

const FRIEND_GAMES = { cursor: '2026-12-03T11:00:00.000Z', count: 3 };

const POSITIONS = { cursor: '2026-12-03T10:00:00.000Z', count: 2 };

interface Gate {
	readonly promise: Promise<void>;
	readonly open: () => void;
}

interface Options {
	readonly authenticated?: boolean;
	readonly unreachable?: boolean;
	readonly canPush?: boolean;
	readonly pushed?: PushAllOutcome;
	readonly summary?: () => Promise<unknown>;
	readonly sweep?: Gate;
	readonly gamesFail?: boolean;
	readonly friendGamesFail?: boolean;
	readonly positionsFail?: boolean;
}

function gate(): Gate {
	let open: () => void = () => undefined;
	const promise = new Promise<void>((resolve) => {
		open = resolve;
	});

	return {
		promise,
		open: () => {
			open();
		},
	};
}

function answeredWith(status: number): HttpErrorResponse {
	return new HttpErrorResponse({ status, error: null });
}

function syncStatus(canPush: boolean) {
	return {
		summary: {
			catalog: CATALOG,
			shares: { cursor: null, count: 0 },
			games: GAMES,
			friendGames: FRIEND_GAMES,
			positions: POSITIONS,
		},
		canPush,
		behind: ['training'],
		treeCursor: undefined,
	};
}

function configure(options: Options = {}) {
	const calls: string[] = [];
	const catalog = {
		execute: vi.fn(() => options.sweep?.promise ?? Promise.resolve()),
	};
	const pushAll = {
		execute: vi.fn(() => {
			calls.push('push');

			return Promise.resolve(options.pushed ?? 'done');
		}),
	};
	const pullTrainings = {
		execute: vi.fn(() => {
			calls.push('pull');

			return Promise.resolve({ trainings: 0, rows: 0, interrupted: false });
		}),
	};
	const pullGames = {
		execute: vi.fn((_summary: unknown) => {
			calls.push('pull-games');

			return true === options.gamesFail ? Promise.reject(new Error('offline')) : Promise.resolve();
		}),
	};
	const pullPositions = {
		execute: vi.fn((_summary: unknown) => {
			calls.push('pull-positions');

			return true === options.positionsFail
				? Promise.reject(new Error('offline'))
				: Promise.resolve();
		}),
	};
	const pullFriendGames = {
		execute: vi.fn((_summary: unknown) => {
			calls.push('pull-friend-games');

			return true === options.friendGamesFail
				? Promise.reject(new Error('offline'))
				: Promise.resolve();
		}),
	};
	const countPendingByEntity = vi.fn(() => Promise.resolve(NO_PENDING));
	const summary = options.summary ?? (() => Promise.resolve(syncStatus(options.canPush ?? true)));

	TestBed.configureTestingModule({
		providers: [
			{
				provide: SessionStore,
				useValue: {
					isAuthenticated: () => options.authenticated ?? true,
					isUnreachable: () => options.unreachable ?? false,
				},
			},
			{ provide: GetSyncSummaryUseCase, useValue: { execute: summary } },
			{ provide: PushAllUseCase, useValue: pushAll },
			{ provide: PullTrainingsUseCase, useValue: pullTrainings },
			{ provide: PullPuzzleCatalogUseCase, useValue: catalog },
			{ provide: CatalogCursorRepository, useValue: { find: () => Promise.resolve(undefined) } },
			{ provide: PuzzleRepository, useValue: { countCatalog: () => Promise.resolve(0) } },
			{ provide: OrphanRepairUseCase, useValue: { execute: () => Promise.resolve(0) } },
			{ provide: PullSharesUseCase, useValue: { execute: () => Promise.resolve() } },
			{ provide: PullGamesUseCase, useValue: pullGames },
			{ provide: PullPositionsUseCase, useValue: pullPositions },
			{ provide: PullFriendGamesUseCase, useValue: pullFriendGames },
			{
				provide: PullBookmarksUseCase,
				useValue: { execute: () => Promise.resolve({ rows: [], isChanged: false }) },
			},
			{ provide: LocalDataRepository, useValue: { countPendingByEntity } },
		],
	});

	return {
		calls,
		catalog,
		pushAll,
		pullGames,
		pullPositions,
		pullFriendGames,
		countPendingByEntity,
		runSync: TestBed.inject(RunSyncUseCase),
	};
}

function collect(): { reports: Partial<SyncProgress>[]; report: SyncReport } {
	const reports: Partial<SyncProgress>[] = [];

	return {
		reports,
		report: (progress) => {
			reports.push(progress);
		},
	};
}

describe('RunSyncUseCase', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('ends offline without asking for anything when the session never answered', async () => {
		const { runSync, catalog, pushAll } = configure({ authenticated: false, unreachable: true });

		await expect(runSync.execute(() => undefined)).resolves.toBe('offline');
		expect(pushAll.execute).not.toHaveBeenCalled();
		expect(catalog.execute).not.toHaveBeenCalled();
	});

	it('ends offline without pushing when the summary never answers', async () => {
		const { runSync, pushAll } = configure({ summary: () => Promise.reject(answeredWith(503)) });
		const { reports, report } = collect();

		await expect(runSync.execute(report)).resolves.toBe('offline');
		expect(pushAll.execute).not.toHaveBeenCalled();
		expect(reports).toContainEqual({ error: expect.anything() });
	});

	it('ends failed without pushing when the server refuses the summary', async () => {
		const { runSync, pushAll } = configure({ summary: () => Promise.reject(answeredWith(401)) });

		await expect(runSync.execute(() => undefined)).resolves.toBe('failed');
		expect(pushAll.execute).not.toHaveBeenCalled();
	});

	it('ends failed and says so when something it did not expect breaks the pass', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { runSync, countPendingByEntity } = configure();
		const { reports, report } = collect();

		countPendingByEntity.mockRejectedValueOnce(new Error('the database is closed'));

		await expect(runSync.execute(report)).resolves.toBe('failed');
		expect(reports.at(-1)).toEqual({
			error: expect.objectContaining({ key: I18n.common.SYNC_FAILED }),
		});
		expect(logged).toHaveBeenCalled();
	});

	it('neither pushes to nor pulls trees from a server on a newer model', async () => {
		const { runSync, calls } = configure({ canPush: false });
		const { reports, report } = collect();

		await expect(runSync.execute(report)).resolves.toBe('ready');
		expect(calls).toEqual([]);
		expect(reports).not.toContainEqual(expect.objectContaining({ behind: [] }));
	});

	it('pulls no trees once the push finds the server on a newer model', async () => {
		const { runSync, calls } = configure({ pushed: 'outdated' });
		const { reports, report } = collect();

		await expect(runSync.execute(report)).resolves.toBe('ready');
		expect(calls).toEqual(['push']);
		expect(reports).not.toContainEqual(expect.objectContaining({ behind: [] }));
	});

	it('pushes before it pulls', async () => {
		const { runSync, calls } = configure();

		await expect(runSync.execute(() => undefined)).resolves.toBe('ready');
		expect(calls).toEqual(['push', 'pull', 'pull-games', 'pull-positions', 'pull-friend-games']);
	});

	it('pulls the games after the trees, against their line in the summary', async () => {
		const { runSync, pullGames } = configure();

		await runSync.execute(() => undefined);

		expect(pullGames.execute).toHaveBeenCalledWith(GAMES);
	});

	it('pulls the positions after the games, against their line in the summary', async () => {
		const { runSync, pullPositions } = configure();

		await runSync.execute(() => undefined);

		expect(pullPositions.execute).toHaveBeenCalledWith(POSITIONS);
	});

	it('pulls the games played with friends against their line in the summary', async () => {
		const { runSync, pullFriendGames } = configure();

		await runSync.execute(() => undefined);

		expect(pullFriendGames.execute).toHaveBeenCalledWith(FRIEND_GAMES);
	});

	it('carries on, positions included, when the games cannot be pulled', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { runSync, calls } = configure({ gamesFail: true });

		await expect(runSync.execute(() => undefined)).resolves.toBe('ready');
		expect(logged).toHaveBeenCalledWith('Could not pull the games', expect.any(Error));
		expect(calls).toContain('pull-positions');
	});

	it('carries on when the positions cannot be pulled', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { runSync } = configure({ positionsFail: true });

		await expect(runSync.execute(() => undefined)).resolves.toBe('ready');
		expect(logged).toHaveBeenCalledWith('Could not pull the positions', expect.any(Error));
	});

	it('carries on when the games played with friends cannot be pulled', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { runSync } = configure({ friendGamesFail: true });

		await expect(runSync.execute(() => undefined)).resolves.toBe('ready');
		expect(logged).toHaveBeenCalledWith(
			'Could not pull the games played with friends',
			expect.any(Error),
		);
	});
});

describe('RunSyncUseCase, while the catalogue is being swept', () => {
	let sweep = gate();

	afterEach(() => {
		sweep.open();
		sweep = gate();
		TestBed.resetTestingModule();
	});

	it.each([
		{ label: 'with a session', authenticated: true },
		{ label: 'without a session', authenticated: false },
	])('lets the sync lock go before sweeping the catalogue, $label', async ({ authenticated }) => {
		const { catalog, runSync } = configure({ authenticated, sweep });
		let entered = false;

		void runSync.execute(() => undefined);

		await vi.waitFor(() => {
			expect(catalog.execute).toHaveBeenCalledTimes(1);
		});

		void withExclusiveLock(SYNC_LOCK, () => {
			entered = true;

			return Promise.resolve();
		});

		await vi.waitFor(() => {
			expect(entered).toBe(true);
		});
	});
});
