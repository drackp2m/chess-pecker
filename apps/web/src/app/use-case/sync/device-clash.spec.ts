import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { SYNC_CLASH_REASON } from '@chesspecker/api-definitions';
import type {
	ApiPuzzle,
	SyncClashResponse,
	SyncTrainingTree,
	SyncTreeRow,
} from '@chesspecker/api-definitions';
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

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CycleItemRow,
	TrainingCycleRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { CachePuzzlesUseCase } from '@app/use-case/cache-puzzles.use-case';
import { PullTrainingTreeUseCase } from '@app/use-case/sync/pull-training-tree.use-case';
import { PushTrainingsUseCase } from '@app/use-case/sync/push-trainings.use-case';
import { RekeyUseCase } from '@app/use-case/sync/rekey.use-case';
import { born } from '@app/util/sync/local-record';

const TRAINING = 'server-training';

const EXERCISE = 'server-set';

const LOCAL_CYCLE = 'local-cycle';

const LOCAL_ITEM = 'local-item';

const LOCAL_ATTEMPT = 'local-attempt';

const OTHER_CYCLE = 'other-cycle';

const LICHESS_ID = 'AAA11';

const CREATED = new Date('2026-11-20T09:00:00.000Z');

const UPDATED = new Date('2026-11-20T09:30:00.000Z');

const SYNCED = new Date('2026-11-20T09:05:00.000Z');

const RECEIVED = '2026-11-20T10:00:00.000Z';

function node(uuid: string, clientRef?: string): SyncTreeRow {
	return {
		uuid,
		...(undefined === clientRef ? {} : { clientRef }),
		createdAt: RECEIVED,
		updatedAt: RECEIVED,
		receivedAt: RECEIVED,
	};
}

function apiPuzzle(): ApiPuzzle {
	return {
		uuid: `puzzle-${LICHESS_ID}`,
		lichessId: LICHESS_ID,
		fen: '6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1',
		moves: ['g8h8', 'a1a8'],
		rating: 1500,
		themes: ['backRankMate'],
	};
}

function otherDeviceTree(): SyncTrainingTree {
	return {
		training: { ...node(TRAINING), status: 'running' },
		goals: [],
		rounds: [],
		set: [{ ...node(EXERCISE), lichessId: LICHESS_ID }],
		cycles: [
			{
				...node(OTHER_CYCLE, 'other-device-cycle'),
				index: 1,
				status: 'running',
				itemCount: 1,
				items: [
					{
						...node('other-item', 'other-device-item'),
						trainingPuzzleUuid: EXERCISE,
						lichessId: LICHESS_ID,
						position: 0,
					},
				],
			},
		],
		puzzles: [apiPuzzle()],
	};
}

function clashAnswer(): HttpErrorResponse {
	const body: SyncClashResponse = {
		message: SYNC_CLASH_REASON,
		statusCode: 409,
		clash: { entity: 'cycle', clientRef: LOCAL_CYCLE },
	};

	return new HttpErrorResponse({ status: 409, statusText: 'Conflict', error: body });
}

async function seedLocalCycle(repository: LocalDataRepository): Promise<void> {
	await repository.upsert('training', {
		uuid: TRAINING,
		status: 'running',
		createdAt: CREATED,
		updatedAt: CREATED,
		syncedAt: SYNCED,
	});
	await repository.upsert('trainingPuzzle', {
		uuid: EXERCISE,
		trainingUuid: TRAINING,
		lichessId: LICHESS_ID,
		rating: 1500,
		createdAt: CREATED,
		updatedAt: CREATED,
		syncedAt: SYNCED,
	});
	await repository.upsert(
		'cycle',
		born<TrainingCycleRow>({
			uuid: LOCAL_CYCLE,
			trainingUuid: TRAINING,
			index: 1,
			status: 'running',
			expectedItems: 1,
			createdAt: UPDATED,
			updatedAt: UPDATED,
		}),
	);
	await repository.upsert(
		'cycleItem',
		born<CycleItemRow>({
			uuid: LOCAL_ITEM,
			cycleUuid: LOCAL_CYCLE,
			trainingPuzzleUuid: EXERCISE,
			lichessId: LICHESS_ID,
			position: 0,
			createdAt: UPDATED,
			updatedAt: UPDATED,
		}),
	);
	await repository.upsert(
		'attempt',
		born<AttemptRow>({
			uuid: LOCAL_ATTEMPT,
			trainingUuid: TRAINING,
			kind: 'cycle',
			cycleItemUuid: LOCAL_ITEM,
			position: 0,
			puzzleUuid: `puzzle-${LICHESS_ID}`,
			lichessId: LICHESS_ID,
			durationMs: 4000,
			record: [],
			freePlayRuns: [],
			solved: true,
			closure: 'found',
			hintUsed: false,
			mistakeCount: 0,
			createdAt: UPDATED,
			updatedAt: UPDATED,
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

	const remote = {
		push: vi.fn((_route: string, _request: unknown) => Promise.reject(clashAnswer())),
		pull: vi.fn((_route: string, _request: unknown) => Promise.resolve(otherDeviceTree())),
	};

	TestBed.configureTestingModule({
		providers: [
			{
				provide: ApiSdkService,
				useValue: { POST: { sync: remote.push }, GET: { sync: remote.pull } },
			},
			{ provide: CachePuzzlesUseCase, useValue: { execute: vi.fn(() => Promise.resolve()) } },
			{ provide: RekeyUseCase, useValue: { execute: vi.fn(() => Promise.resolve()) } },
		],
	});

	return {
		remote,
		repository: TestBed.inject(LocalDataRepository),
		push: TestBed.inject(PushTrainingsUseCase),
		pull: TestBed.inject(PullTrainingTreeUseCase),
	};
}

describe('two devices that started the same cycle from the same uploaded point', () => {
	let context: ReturnType<typeof configure>;

	beforeEach(async () => {
		context = configure();

		await seedLocalCycle(context.repository);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
	});

	describe('when the push of the second one is refused for the clash', () => {
		it('drops the refused branch, so no later pass sends it again', async () => {
			await context.push.execute();
			await context.push.execute();

			expect(context.remote.push).toHaveBeenCalledTimes(1);
			await expect(context.repository.find('cycle', LOCAL_CYCLE)).resolves.toBeUndefined();
			await expect(
				context.repository.listBy('cycleItem', 'cycleUuid', LOCAL_CYCLE),
			).resolves.toEqual([]);
			await expect(context.repository.find('attempt', LOCAL_ATTEMPT)).resolves.toBeUndefined();
		});

		it('keeps what the server holds in its place', async () => {
			await context.push.execute();

			const cycles = await context.repository.listBy('cycle', 'trainingUuid', TRAINING);

			expect(cycles.map((cycle) => cycle.uuid)).toEqual([OTHER_CYCLE]);
			await expect(context.repository.find('cycleItem', 'other-item')).resolves.toBeDefined();
		});

		it('leaves nothing for the log-out warning to count', async () => {
			await context.push.execute();

			await expect(context.repository.countUnsavedSync()).resolves.toEqual({
				pending: 0,
				rejected: 0,
			});
		});
	});

	describe('when the tree of the first one comes down', () => {
		it('keeps one cycle per index, the one the server holds', async () => {
			await context.pull.execute(TRAINING);

			const cycles = await context.repository.listBy('cycle', 'trainingUuid', TRAINING);
			const sameIndex = cycles.filter((cycle) => 1 === cycle.index);

			expect(sameIndex.map((cycle) => cycle.uuid)).toEqual([OTHER_CYCLE]);
		});
	});
});
