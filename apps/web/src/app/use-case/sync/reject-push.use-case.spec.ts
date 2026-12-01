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
import { beforeEach, describe, expect, it } from 'vitest';

import { LocalDataRepository } from '@app/repository/local-data.repository';
import {
	TRAINING,
	UPDATED,
	finishMeanwhile,
	goal,
	inFlight,
	promising,
	sentOpen,
	training,
} from '@app/testing/training-push.harness';
import { BuildTrainingPushUseCase } from '@app/use-case/sync/build-training-push.use-case';
import { RejectPushUseCase } from '@app/use-case/sync/reject-push.use-case';
import { born } from '@app/util/sync/local-record';

function useFakeIndexedDb(): void {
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
}

describe('RejectPushUseCase', () => {
	let repository: LocalDataRepository;
	let rejectPush: RejectPushUseCase;

	beforeEach(() => {
		useFakeIndexedDb();
		repository = TestBed.inject(LocalDataRepository);
		rejectPush = TestBed.inject(RejectPushUseCase);
	});

	it('does not refuse a row that changed while a refused push travelled', async () => {
		await repository.upsert('training', born(training(TRAINING)));

		const push = await inFlight(TestBed.inject(BuildTrainingPushUseCase));

		await finishMeanwhile(repository);
		await rejectPush.execute(push, 'sync/bad request');

		const row = await repository.find('training', TRAINING);

		expect(row?.rejectedAt).toBeUndefined();
		expect(row?.pendingSince).toEqual(UPDATED);
	});

	it('refuses a row that travelled short of what it holds, as it went in the request', async () => {
		await repository.upsert('training', born(training(TRAINING)));

		await expect(
			rejectPush.execute(sentOpen(promising(), 'training', TRAINING), 'sync/bad request'),
		).resolves.toEqual({ confirmed: 0, rejected: 1 });

		const row = await repository.find('training', TRAINING);

		expect(row?.rejectedReason).toEqual('sync/bad request');
		expect(row?.pendingSince).toBeUndefined();
	});

	it('counts only the rows it found', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		await expect(
			rejectPush.execute(promising({ trainingGoal: ['goal-1', 'gone'] }), 'sync/bad request'),
		).resolves.toEqual({ confirmed: 0, rejected: 1 });
	});

	it('leaves a waiting row outside the manifest waiting', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));
		await repository.upsert('trainingGoal', born(goal('goal-2')));

		await rejectPush.execute(promising({ trainingGoal: ['goal-1'] }), 'sync/bad request');

		await expect(repository.find('trainingGoal', 'goal-2')).resolves.toMatchObject({
			pendingSince: UPDATED,
		});
	});

	it('marks every row the manifest promised with the same motive', async () => {
		await repository.upsert('training', born(training(TRAINING)));
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		const settled = await rejectPush.execute(
			promising({ training: [TRAINING], trainingGoal: ['goal-1'] }),
			'sync/bad request',
		);

		expect(settled).toEqual({ confirmed: 0, rejected: 2 });

		const row = await repository.find('trainingGoal', 'goal-1');

		expect(row?.rejectedReason).toEqual('sync/bad request');
		expect(row?.rejectedAt).toBeInstanceOf(Date);
		expect(row?.pendingSince).toBeUndefined();
	});
});
