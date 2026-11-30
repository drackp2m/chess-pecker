import { TestBed } from '@angular/core/testing';
import type { PushTrainingRequest, PushTrainingResult } from '@chesspecker/api-definitions';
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

import {
	CalibrationRoundRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PushTrainingsUseCase } from '@app/use-case/sync/push-trainings.use-case';
import { RekeyUseCase } from '@app/use-case/sync/rekey.use-case';
import { born, confirmed, touch } from '@app/util/sync/local-record';

const FINISHED_TRAINING = 'training-b';

const NEW_TRAINING = 'training-a';

const STARTED = new Date('2026-11-01T09:00:00.000Z');

const SYNCED = new Date('2026-11-10T09:00:00.000Z');

const FINISHED = new Date('2026-11-20T09:00:00.000Z');

const CREATED = new Date('2026-11-20T09:30:00.000Z');

const RECEIVED = '2026-11-20T10:00:00.000Z';

function emptyAnswer(): PushTrainingResult {
	return {
		receivedAt: RECEIVED,
		uuids: {
			training: {},
			trainingGoal: {},
			calibrationRound: {},
			calibrationPuzzle: {},
			trainingPuzzle: {},
			cycle: {},
			cycleItem: {},
			attempt: {},
		},
		rejected: [],
	};
}

function finishedOffline(): TrainingRow {
	const uploaded = confirmed(
		born<TrainingRow>({
			uuid: FINISHED_TRAINING,
			status: 'running',
			createdAt: STARTED,
			updatedAt: STARTED,
		}),
		SYNCED,
	);

	return {
		...touch(uploaded, FINISHED),
		status: 'finished',
		finishedReason: 'completed',
		finishedAt: FINISHED,
	};
}

async function seed(repository: LocalDataRepository): Promise<void> {
	await repository.upsert('training', finishedOffline());
	await repository.upsert(
		'training',
		born<TrainingRow>({
			uuid: NEW_TRAINING,
			status: 'calibrating',
			createdAt: CREATED,
			updatedAt: CREATED,
		}),
	);
	await repository.upsert(
		'calibrationRound',
		born<CalibrationRoundRow>({
			uuid: 'round-a',
			trainingUuid: NEW_TRAINING,
			index: 1,
			kind: 'exploration',
			rating: 1500,
			outcome: 'pending',
			createdAt: CREATED,
			updatedAt: CREATED,
		}),
	);
}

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

	const push = vi.fn((_route: string, _request: { params: PushTrainingRequest }) =>
		Promise.resolve(emptyAnswer()),
	);

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { POST: { sync: push } } },
			{ provide: RekeyUseCase, useValue: { execute: vi.fn(() => Promise.resolve()) } },
		],
	});

	return {
		push,
		repository: TestBed.inject(LocalDataRepository),
		useCase: TestBed.inject(PushTrainingsUseCase),
	};
}

describe('a training finished offline and the one started after it', () => {
	let context: ReturnType<typeof configure>;

	beforeEach(async () => {
		context = configure();

		await seed(context.repository);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('uploads the finished one first, so the server never holds two active at once', async () => {
		await context.useCase.execute();

		const sent = context.push.mock.calls.map(([, request]) => request.params.training.clientRef);

		expect(sent).toEqual([FINISHED_TRAINING, NEW_TRAINING]);
	});
});
