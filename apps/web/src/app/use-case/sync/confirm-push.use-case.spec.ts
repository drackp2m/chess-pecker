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
	RECEIVED_AT,
	REFUSED_EARLIER,
	SERVER_TRAINING,
	TRAINING,
	UPDATED,
	answer,
	assigned,
	attempt,
	finishMeanwhile,
	goal,
	inFlight,
	promising,
	round,
	sentOpen,
	training,
} from '@app/testing/training-push.harness';
import { BuildTrainingPushUseCase } from '@app/use-case/sync/build-training-push.use-case';
import { ConfirmPushUseCase } from '@app/use-case/sync/confirm-push.use-case';
import { born, rejected } from '@app/util/sync/local-record';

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

describe('ConfirmPushUseCase', () => {
	let repository: LocalDataRepository;
	let confirmPush: ConfirmPushUseCase;

	beforeEach(() => {
		useFakeIndexedDb();
		repository = TestBed.inject(LocalDataRepository);
		confirmPush = TestBed.inject(ConfirmPushUseCase);
	});

	it('counts nothing for a row another tab took away while the push travelled', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		const settled = await confirmPush.execute(
			promising({ trainingGoal: ['goal-1', 'gone'] }),
			answer(),
		);

		expect(settled).toEqual({ confirmed: 1, rejected: 0 });
	});

	it('seals nothing when the manifest promised nothing', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		await expect(confirmPush.execute(promising(), answer())).resolves.toEqual({
			confirmed: 0,
			rejected: 0,
		});
		await expect(repository.find('trainingGoal', 'goal-1')).resolves.toMatchObject({
			pendingSince: UPDATED,
		});
	});

	it('leaves alone a waiting row the manifest did not promise', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));
		await repository.upsert('trainingGoal', born(goal('goal-2')));

		await confirmPush.execute(promising({ trainingGoal: ['goal-1'] }), answer());

		const row = await repository.find('trainingGoal', 'goal-2');

		expect(row?.pendingSince).toEqual(UPDATED);
		expect(row?.syncedAt).toBeUndefined();
	});

	it('marks a refused row with its motive, under the uuid it kept', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		await confirmPush.execute(
			promising({ trainingGoal: ['goal-1'] }),
			answer(assigned(), [
				{ entity: 'trainingGoal', clientRef: 'goal-1', reason: 'sync/unknown puzzle' },
			]),
		);

		const row = await repository.find('trainingGoal', 'goal-1');

		expect(row?.rejectedAt).toEqual(new Date(RECEIVED_AT));
		expect(row?.rejectedReason).toEqual('sync/unknown puzzle');
		expect(row?.pendingSince).toBeUndefined();
		expect(row?.syncedAt).toBeUndefined();
	});

	it('does not read the motive of another table as its own', async () => {
		await repository.upsert('trainingGoal', born(goal('shared-uuid')));

		await confirmPush.execute(
			promising({ trainingGoal: ['shared-uuid'] }),
			answer(assigned(), [
				{ entity: 'calibrationRound', clientRef: 'shared-uuid', reason: 'sync/refused' },
			]),
		);

		await expect(repository.find('trainingGoal', 'shared-uuid')).resolves.toMatchObject({
			syncedAt: new Date(RECEIVED_AT),
		});
	});

	it('seals the row under the uuid the rekey left it in', async () => {
		await repository.upsert('training', born(training(SERVER_TRAINING)));

		await confirmPush.execute(
			promising({ training: [TRAINING] }),
			answer(assigned({ training: { [TRAINING]: SERVER_TRAINING } })),
		);

		const row = await repository.find('training', SERVER_TRAINING);

		expect(row?.syncedAt).toEqual(new Date(RECEIVED_AT));
		expect(row?.pendingSince).toBeUndefined();
	});

	it('seals under its own uuid when the server kept the one it was born with', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		await confirmPush.execute(promising({ trainingGoal: ['goal-1'] }), answer());

		const row = await repository.find('trainingGoal', 'goal-1');

		expect(row?.syncedAt).toEqual(new Date(RECEIVED_AT));
		expect(row?.pendingSince).toBeUndefined();
	});

	it('does not refresh `updatedAt` when it seals', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		await confirmPush.execute(promising({ trainingGoal: ['goal-1'] }), answer());

		await expect(repository.find('trainingGoal', 'goal-1')).resolves.toMatchObject({
			updatedAt: UPDATED,
			clientRef: 'goal-1',
		});
	});

	it('keeps waiting a row that travelled short of what it holds, now known up there', async () => {
		await repository.upsert('training', born(training(TRAINING)));

		const settled = await confirmPush.execute(
			sentOpen(promising(), 'training', TRAINING),
			answer(),
		);

		const row = await repository.find('training', TRAINING);

		expect(settled).toEqual({ confirmed: 1, rejected: 0 });
		expect(row?.syncedAt).toEqual(new Date(RECEIVED_AT));
		expect(row?.pendingSince).toEqual(UPDATED);
	});

	it('clears an earlier motive when the row finally enters', async () => {
		await repository.upsert(
			'trainingGoal',
			rejected(born(goal('goal-1')), REFUSED_EARLIER, 'sync/unknown puzzle'),
		);

		await confirmPush.execute(promising({ trainingGoal: ['goal-1'] }), answer());

		const row = await repository.find('trainingGoal', 'goal-1');

		expect(row?.rejectedAt).toBeUndefined();
		expect(row?.rejectedReason).toBeUndefined();
	});

	it('counts what it sealed and what it refused', async () => {
		await repository.upsert('training', born(training(TRAINING)));
		await repository.upsert('trainingGoal', born(goal('goal-1')));
		await repository.upsert('calibrationRound', born(round('round-1')));
		await repository.upsert('attempt', born(attempt('attempt-1')));

		const settled = await confirmPush.execute(
			promising({
				training: [TRAINING],
				trainingGoal: ['goal-1'],
				calibrationRound: ['round-1'],
				attempt: ['attempt-1'],
			}),
			answer(assigned(), [
				{ entity: 'calibrationRound', clientRef: 'round-1', reason: 'sync/refused' },
			]),
		);

		expect(settled).toEqual({ confirmed: 3, rejected: 1 });
	});
});

describe('ConfirmPushUseCase on a row that changed while its push travelled', () => {
	let repository: LocalDataRepository;
	let confirmPush: ConfirmPushUseCase;
	let build: BuildTrainingPushUseCase;

	beforeEach(async () => {
		useFakeIndexedDb();
		repository = TestBed.inject(LocalDataRepository);
		confirmPush = TestBed.inject(ConfirmPushUseCase);
		build = TestBed.inject(BuildTrainingPushUseCase);

		await repository.upsert('training', born(training(TRAINING)));
	});

	it('does not refuse a row that changed while its own refusal travelled', async () => {
		const push = await inFlight(build);

		await finishMeanwhile(repository);
		await confirmPush.execute(
			push,
			answer(assigned(), [{ entity: 'training', clientRef: TRAINING, reason: 'sync/refused' }]),
		);

		const row = await repository.find('training', TRAINING);

		expect(row?.rejectedAt).toBeUndefined();
		expect(row?.pendingSince).toEqual(UPDATED);
	});

	it('keeps waiting a row that changed while its push travelled', async () => {
		const push = await inFlight(build);

		await finishMeanwhile(repository);
		await confirmPush.execute(push, answer());

		const row = await repository.find('training', TRAINING);

		expect(row?.syncedAt).toEqual(new Date(RECEIVED_AT));
		expect(row?.pendingSince).toEqual(UPDATED);
	});

	it('sends again in the next push what changed in flight', async () => {
		const push = await inFlight(build);

		await finishMeanwhile(repository);
		await confirmPush.execute(push, answer());

		await expect(build.execute(TRAINING)).resolves.toMatchObject({
			request: { training: { status: 'finished' } },
		});
	});

	it('seals whole a row that did not change', async () => {
		const push = await inFlight(build);

		await confirmPush.execute(push, answer());

		const row = await repository.find('training', TRAINING);

		expect(row?.syncedAt).toEqual(new Date(RECEIVED_AT));
		expect(row?.pendingSince).toBeUndefined();
	});
});
