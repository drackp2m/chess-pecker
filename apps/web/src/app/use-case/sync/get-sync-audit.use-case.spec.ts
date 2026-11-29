import { TestBed } from '@angular/core/testing';
import {
	IDBCursor,
	IDBDatabase,
	IDBFactory,
	IDBIndex,
	IDBKeyRange,
	IDBObjectStore,
	IDBRequest,
	IDBTransaction,
} from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { TRAINING, UPDATED, goal, training } from '@app/testing/training-push.harness';
import { GetSyncAuditUseCase } from '@app/use-case/sync/get-sync-audit.use-case';
import { born, rejected } from '@app/util/sync/local-record';

const REFUSED_AT = new Date('2026-08-18T09:20:00.000Z');

const CURSOR = '2026-08-18T09:30:00.000Z';

function configure() {
	Object.assign(globalThis, {
		indexedDB: new IDBFactory(),
		IDBCursor,
		IDBDatabase,
		IDBIndex,
		IDBKeyRange,
		IDBObjectStore,
		IDBRequest,
		IDBTransaction,
	});

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({});

	return {
		repository: TestBed.inject(LocalDataRepository),
		cursors: TestBed.inject(SyncCursorRepository),
		audit: TestBed.inject(GetSyncAuditUseCase),
	};
}

describe('GetSyncAuditUseCase', () => {
	let repository: LocalDataRepository;
	let cursors: SyncCursorRepository;
	let audit: GetSyncAuditUseCase;

	beforeEach(() => {
		({ repository, cursors, audit } = configure());
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('answers nothing waiting and nothing refused on a device that holds nothing', async () => {
		const report = await audit.execute();

		expect(report).toMatchObject({ pending: 0, rejected: 0, rejections: [] });
		expect(report.entities.map((status) => status.entity)).toEqual(SYNC_ENTITIES);
		expect(report.entities[0]).toMatchObject({
			rows: 0,
			waitingSince: null,
			cursor: null,
			remoteCount: null,
			syncedAt: null,
			isStale: false,
		});
	});

	it('calls a table stale once a row has waited longer than the policy allows', async () => {
		vi.spyOn(Date, 'now').mockReturnValue(UPDATED.getTime() + SyncPolicy.staleAfterMs + 1);
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		const report = await audit.execute();

		expect(report.entities.find(({ entity }) => 'trainingGoal' === entity)).toMatchObject({
			pending: 1,
			waitingSince: UPDATED,
			isStale: true,
		});
	});

	it('names each refusal with its table and its reason', async () => {
		await repository.upsert(
			'trainingGoal',
			rejected(born(goal('goal-1')), REFUSED_AT, 'sync/unknown puzzle'),
		);

		await expect(audit.execute()).resolves.toMatchObject({
			rejected: 1,
			rejections: [
				{
					entity: 'trainingGoal',
					uuid: 'goal-1',
					rejectedAt: REFUSED_AT,
					reason: 'sync/unknown puzzle',
				},
			],
		});
	});

	it('shows only a sample of the refusals per table, though it counts them all', async () => {
		const total = SyncPolicy.rejectionSampleSize + 2;

		await repository.upsertMany(
			'trainingGoal',
			Array.from({ length: total }, (_unused, index) =>
				rejected(born(goal(`goal-${index.toString()}`)), REFUSED_AT, 'sync/refused'),
			),
		);

		const report = await audit.execute();

		expect(report.rejected).toBe(total);
		expect(report.rejections).toHaveLength(SyncPolicy.rejectionSampleSize);
	});

	it('adds up what waits across tables and reads how far each pull reached', async () => {
		await repository.upsert('training', born(training(TRAINING)));
		await repository.upsert('trainingGoal', born(goal('goal-1')));
		await cursors.upsertCursor('training', { cursor: CURSOR, count: 4 });

		const report = await audit.execute();

		expect(report.pending).toBe(2);
		expect(report.entities.find(({ entity }) => 'training' === entity)).toMatchObject({
			rows: 1,
			pending: 1,
			cursor: new Date(CURSOR),
			remoteCount: 4,
			syncedAt: expect.any(Date),
		});
	});
});
