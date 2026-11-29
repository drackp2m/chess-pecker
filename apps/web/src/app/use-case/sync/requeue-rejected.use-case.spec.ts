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
import { TRAINING, UPDATED, goal, training } from '@app/testing/training-push.harness';
import { RequeueRejectedUseCase } from '@app/use-case/sync/requeue-rejected.use-case';
import { born, rejected } from '@app/util/sync/local-record';

const REFUSED_AT = new Date('2026-08-18T09:20:00.000Z');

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
		requeue: TestBed.inject(RequeueRejectedUseCase),
	};
}

describe('RequeueRejectedUseCase', () => {
	let repository: LocalDataRepository;
	let requeue: RequeueRejectedUseCase;

	beforeEach(() => {
		({ repository, requeue } = configure());
	});

	it('requeues nothing when nothing was refused', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		await expect(requeue.execute()).resolves.toBe(0);
		await expect(repository.find('trainingGoal', 'goal-1')).resolves.toMatchObject({
			pendingSince: UPDATED,
		});
	});

	it('leaves alone a row that was only waiting', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));
		await repository.upsert(
			'trainingGoal',
			rejected(born(goal('goal-2')), REFUSED_AT, 'sync/refused'),
		);

		await expect(requeue.execute()).resolves.toBe(1);
		await expect(repository.find('trainingGoal', 'goal-1')).resolves.toMatchObject({
			pendingSince: UPDATED,
		});
	});

	it('puts every refused row back in the queue, forgetting why it was refused', async () => {
		await repository.upsert(
			'training',
			rejected(born(training(TRAINING)), REFUSED_AT, 'sync/refused'),
		);
		await repository.upsert(
			'trainingGoal',
			rejected(born(goal('goal-1')), REFUSED_AT, 'sync/unknown puzzle'),
		);

		await expect(requeue.execute()).resolves.toBe(2);

		const row = await repository.find('trainingGoal', 'goal-1');

		expect(row?.rejectedAt).toBeUndefined();
		expect(row?.rejectedReason).toBeUndefined();
		expect(row?.pendingSince).toBeInstanceOf(Date);
	});
});
