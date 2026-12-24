import { TestBed } from '@angular/core/testing';
import { SYNC_SCHEMA_VERSION } from '@chesspecker/api-definitions';
import type { SyncEntity, SyncEntitySummary, SyncSummary } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { SyncCursorRow } from '@app/repository/definition/sync-cursor-schema.interface';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { GetSyncSummaryUseCase } from '@app/use-case/sync/get-sync-summary.use-case';

const EMPTY: SyncEntitySummary = { cursor: null, count: 0 };

const EARLY = '2026-11-20T10:00:00.000Z';

const LATE = '2026-11-21T10:00:00.000Z';

function summary(
	entities: Partial<Record<SyncEntity, SyncEntitySummary>> = {},
	schemaVersion = SYNC_SCHEMA_VERSION,
): SyncSummary {
	return {
		serverTime: LATE,
		schemaVersion,
		entities: Object.fromEntries(
			SYNC_ENTITIES.map((entity) => [entity, entities[entity] ?? EMPTY]),
		) as Record<SyncEntity, SyncEntitySummary>,
		catalog: { version: 'v1', total: 0 },
		shares: EMPTY,
		games: EMPTY,
		friendGames: EMPTY,
		positions: EMPTY,
	};
}

function cursor(key: SyncEntity, stamp: string | null, count: number): SyncCursorRow {
	return { key, cursor: stamp, count, updatedAt: new Date(EARLY) };
}

function configure(remoteSummary: SyncSummary = summary(), stored: SyncCursorRow[] = []) {
	const remote = { getSummary: vi.fn((): Promise<SyncSummary> => Promise.resolve(remoteSummary)) };
	const cursors = {
		list: vi.fn((): Promise<SyncCursorRow[]> => Promise.resolve(stored)),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { sync: remote.getSummary } } },
			{ provide: SyncCursorRepository, useValue: cursors },
		],
	});

	return { remote, cursors, useCase: TestBed.inject(GetSyncSummaryUseCase) };
}

describe('GetSyncSummaryUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('fails with the error of a summary the server could not give', async () => {
		const { remote, cursors, useCase } = configure();
		const failure = new Error('offline');

		remote.getSummary.mockRejectedValue(failure);

		await expect(useCase.execute()).rejects.toBe(failure);
		expect(cursors.list).not.toHaveBeenCalled();
	});

	it('fails with the error of cursors this device could not read', async () => {
		const { cursors, useCase } = configure();
		const failure = new Error('blocked');

		cursors.list.mockRejectedValue(failure);

		await expect(useCase.execute()).rejects.toBe(failure);
	});

	it('forbids pushing to a server that runs a newer model', async () => {
		const { useCase } = configure(summary({}, SYNC_SCHEMA_VERSION + 1));

		expect((await useCase.execute()).canPush).toBe(false);
	});

	it('allows pushing to a server that runs this same model', async () => {
		const { useCase } = configure(summary({}, SYNC_SCHEMA_VERSION));

		expect((await useCase.execute()).canPush).toBe(true);
	});

	it('hands back the summary exactly as the server gave it', async () => {
		const remoteSummary = summary({ training: { cursor: LATE, count: 1 } });
		const { useCase } = configure(remoteSummary);

		expect((await useCase.execute()).summary).toBe(remoteSummary);
	});

	it('marks as behind every table whose stamp or count differ from the server', async () => {
		const { useCase } = configure(
			summary({
				training: { cursor: LATE, count: 1 },
				cycle: { cursor: EARLY, count: 3 },
				attempt: { cursor: LATE, count: 10 },
			}),
			[cursor('training', EARLY, 1), cursor('cycle', EARLY, 2), cursor('attempt', LATE, 10)],
		);

		expect((await useCase.execute()).behind).toEqual(['training', 'cycle']);
	});

	it('skips a table the server holds nothing of, even with no cursor here', async () => {
		const { useCase } = configure(summary(), []);

		expect((await useCase.execute()).behind).toEqual([]);
	});

	it('marks as behind a table the server has rows of and this device never pulled', async () => {
		const { useCase } = configure(summary({ trainingGoal: { cursor: EARLY, count: 1 } }), []);

		expect((await useCase.execute()).behind).toEqual(['trainingGoal']);
	});

	it('answers the oldest tree cursor among the tables the server has rows of', async () => {
		const { useCase } = configure(
			summary({
				training: { cursor: LATE, count: 1 },
				cycle: { cursor: LATE, count: 1 },
			}),
			[cursor('training', LATE, 1), cursor('cycle', EARLY, 1)],
		);

		expect((await useCase.execute()).treeCursor).toBe(EARLY);
	});

	it('answers no tree cursor when a tree table with rows on the server has none here', async () => {
		const { useCase } = configure(
			summary({
				training: { cursor: LATE, count: 1 },
				cycle: { cursor: LATE, count: 1 },
			}),
			[cursor('training', LATE, 1)],
		);

		expect((await useCase.execute()).treeCursor).toBeUndefined();
	});

	it('leaves attempts and tables empty on the server out of the tree cursor', async () => {
		const { useCase } = configure(
			summary({
				training: { cursor: LATE, count: 1 },
				attempt: { cursor: EARLY, count: 4 },
			}),
			[cursor('training', LATE, 1), cursor('attempt', EARLY, 4)],
		);

		expect((await useCase.execute()).treeCursor).toBe(LATE);
	});
});
