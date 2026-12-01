import { TestBed } from '@angular/core/testing';
import type {
	ApiPuzzle,
	SyncTrainingTree,
	SyncTreeRoundNode,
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

import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import {
	CalibrationRoundRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { CachePuzzlesUseCase } from '@app/use-case/cache-puzzles.use-case';
import { PullTrainingTreeUseCase } from '@app/use-case/sync/pull-training-tree.use-case';
import { RekeyUseCase } from '@app/use-case/sync/rekey.use-case';
import { born, confirmed } from '@app/util/sync/local-record';

const RECEIVED = '2026-11-20T10:00:00.000Z';

const LOCAL = new Date('2026-11-19T10:00:00.000Z');

const SYNCED = new Date('2026-11-19T11:00:00.000Z');

const NO_REMAP = {
	training: {},
	trainingGoal: {},
	calibrationRound: {},
	cycle: {},
	attempt: {},
};

function node(uuid: string, clientRef?: string): SyncTreeRow {
	return {
		uuid,
		...(undefined === clientRef ? {} : { clientRef }),
		createdAt: RECEIVED,
		updatedAt: RECEIVED,
		receivedAt: RECEIVED,
	};
}

function apiPuzzle(lichessId: string): ApiPuzzle {
	return {
		uuid: `puzzle-${lichessId}`,
		lichessId,
		fen: '6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1',
		moves: ['g8h8', 'a1a8'],
		rating: 1500,
		themes: ['backRankMate'],
	};
}

function roundNode(over: Partial<SyncTreeRoundNode> = {}): SyncTreeRoundNode {
	return {
		...node('round-1'),
		index: 1,
		kind: 'refine',
		rating: 1500,
		outcome: 'accept',
		dealt: ['AAA11'],
		...over,
	};
}

function tree(over: Partial<SyncTrainingTree> = {}): SyncTrainingTree {
	return {
		training: { ...node('server-training'), status: 'running', set: ['AAA11', 'BBB22'] },
		goals: [{ ...node('goal-1'), puzzlesPerDay: 10 }],
		rounds: [roundNode()],
		cycles: [{ ...node('cycle-1'), index: 1, status: 'running', order: ['BBB22', 'AAA11'] }],
		puzzles: [apiPuzzle('AAA11')],
		...over,
	};
}

function uploadedTraining(over: Partial<TrainingRow> = {}): TrainingRow {
	return {
		uuid: 'server-training',
		status: 'running',
		createdAt: LOCAL,
		updatedAt: LOCAL,
		syncedAt: SYNCED,
		...over,
	};
}

function localRound(over: Partial<CalibrationRoundRow> = {}): CalibrationRoundRow {
	return born<CalibrationRoundRow>({
		uuid: 'round-1',
		trainingUuid: 'server-training',
		index: 1,
		kind: 'refine',
		rating: 1500,
		outcome: 'pending',
		dealt: ['AAA11'],
		createdAt: LOCAL,
		updatedAt: LOCAL,
		...over,
	});
}

function localCycle(over: Partial<TrainingCycleRow> = {}): TrainingCycleRow {
	return born<TrainingCycleRow>({
		uuid: 'local-cycle',
		trainingUuid: 'server-training',
		index: 1,
		status: 'running',
		order: ['AAA11', 'BBB22'],
		createdAt: LOCAL,
		updatedAt: LOCAL,
		...over,
	});
}

function draftOn(cycleUuid: string): AttemptDraftRow {
	return {
		slotId: `${cycleUuid}/0`,
		uuid: `draft-${cycleUuid}`,
		trainingUuid: 'server-training',
		kind: 'cycle',
		cycleUuid,
		position: 0,
		puzzleUuid: 'puzzle-AAA11',
		lichessId: 'AAA11',
		durationMs: 3000,
		record: [],
		freePlayRuns: [],
		hintUsed: false,
		mistakeCount: 0,
		createdAt: LOCAL,
		updatedAt: LOCAL,
	};
}

function configure(remoteTree: SyncTrainingTree) {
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
		getTrainingTree: vi.fn((_route: string, _request: unknown): Promise<SyncTrainingTree> =>
			Promise.resolve(remoteTree),
		),
	};
	const cache = { execute: vi.fn((): Promise<void> => Promise.resolve()) };
	const rekey = { execute: vi.fn((): Promise<void> => Promise.resolve()) };

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { sync: remote.getTrainingTree } } },
			{ provide: CachePuzzlesUseCase, useValue: cache },
			{ provide: RekeyUseCase, useValue: rekey },
		],
	});

	return {
		remote,
		cache,
		rekey,
		repository: TestBed.inject(LocalDataRepository),
		useCase: TestBed.inject(PullTrainingTreeUseCase),
	};
}

describe('PullTrainingTreeUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	describe('when something fails', () => {
		it('fails with the error of a tree the server could not give, and writes nothing', async () => {
			const { remote, cache, rekey, repository, useCase } = configure(tree());
			const failure = new Error('offline');

			remote.getTrainingTree.mockRejectedValue(failure);

			await expect(useCase.execute('server-training')).rejects.toBe(failure);
			expect(cache.execute).not.toHaveBeenCalled();
			expect(rekey.execute).not.toHaveBeenCalled();
			await expect(repository.find('training', 'server-training')).resolves.toBeUndefined();
		});

		it('fails with the error of a rekey that could not finish, and absorbs nothing', async () => {
			const { rekey, repository, useCase } = configure(tree());
			const failure = new Error('aborted');

			rekey.execute.mockRejectedValue(failure);

			await expect(useCase.execute('server-training')).rejects.toBe(failure);
			await expect(repository.find('training', 'server-training')).resolves.toBeUndefined();
		});
	});

	describe('when the tree comes down', () => {
		let context: ReturnType<typeof configure>;

		beforeEach(() => {
			context = configure(
				tree({
					training: { ...node('server-training', 'local-training'), status: 'running' },
					goals: [{ ...node('goal-1', 'local-goal'), puzzlesPerDay: 10 }],
				}),
			);
		});

		it('asks the server for the tree from the given cursor', async () => {
			await context.useCase.execute('server-training', RECEIVED);

			expect(context.remote.getTrainingTree).toHaveBeenCalledWith('/training/:uuid', {
				path: { uuid: 'server-training' },
				query: { since: RECEIVED },
				cancellable: false,
			});
		});

		it('caches the puzzles the tree came with', async () => {
			await context.useCase.execute('server-training');

			expect(context.cache.execute).toHaveBeenCalledWith([apiPuzzle('AAA11')]);
		});

		it('rekeys a training born here from its client reference to the server uuids', async () => {
			await context.repository.upsert('training', {
				uuid: 'local-training',
				status: 'running',
				createdAt: LOCAL,
				updatedAt: LOCAL,
			});

			await context.useCase.execute('server-training');

			expect(context.rekey.execute).toHaveBeenCalledWith('local-training', {
				...NO_REMAP,
				training: { 'local-training': 'server-training' },
				trainingGoal: { 'local-goal': 'goal-1' },
			});
		});

		it('rekeys under the server uuid when the client reference names nothing here', async () => {
			await context.useCase.execute('server-training');

			expect(context.rekey.execute).toHaveBeenCalledWith('server-training', expect.anything());
		});
	});

	describe('when the rows are absorbed', () => {
		it('writes every node of the tree and answers how many rows it wrote', async () => {
			const { repository, useCase } = configure(tree());

			await expect(useCase.execute('server-training')).resolves.toStrictEqual({
				rows: 4,
				discarded: [],
			});
			await expect(repository.find('trainingGoal', 'goal-1')).resolves.toMatchObject({
				trainingUuid: 'server-training',
				puzzlesPerDay: 10,
				syncedAt: new Date(RECEIVED),
			});
		});

		it('writes the set, what each round dealt and the order of each cycle', async () => {
			const { repository, useCase } = configure(tree());

			await useCase.execute('server-training');

			await expect(repository.find('training', 'server-training')).resolves.toMatchObject({
				set: ['AAA11', 'BBB22'],
			});
			await expect(repository.find('calibrationRound', 'round-1')).resolves.toMatchObject({
				trainingUuid: 'server-training',
				dealt: ['AAA11'],
			});
			await expect(repository.find('cycle', 'cycle-1')).resolves.toMatchObject({
				trainingUuid: 'server-training',
				order: ['BBB22', 'AAA11'],
			});
		});

		it('keeps the lists this device has when a partial tree leaves them out', async () => {
			const partial = tree();
			const { dealt: _dealt, ...undealt } = roundNode();
			const { repository, useCase } = configure({
				...partial,
				training: { ...node('server-training'), status: 'finished' },
				rounds: [undealt],
				cycles: [{ ...node('cycle-1'), index: 1, status: 'finished' }],
			});

			await repository.upsert('training', uploadedTraining({ set: ['AAA11', 'BBB22'] }));
			await repository.upsert('calibrationRound', confirmed(localRound(), SYNCED));
			await repository.upsert(
				'cycle',
				confirmed(localCycle({ uuid: 'cycle-1', order: ['BBB22', 'AAA11'] }), SYNCED),
			);

			await useCase.execute('server-training', RECEIVED);

			await expect(repository.find('training', 'server-training')).resolves.toMatchObject({
				status: 'finished',
				set: ['AAA11', 'BBB22'],
			});
			await expect(repository.find('calibrationRound', 'round-1')).resolves.toMatchObject({
				outcome: 'accept',
				dealt: ['AAA11'],
			});
			await expect(repository.find('cycle', 'cycle-1')).resolves.toMatchObject({
				status: 'finished',
				order: ['BBB22', 'AAA11'],
			});
		});

		it('drops the set this device has when the whole tree comes down without one', async () => {
			const { repository, useCase } = configure(
				tree({ training: { ...node('server-training'), status: 'planning' }, cycles: [] }),
			);

			await repository.upsert('training', uploadedTraining({ set: ['AAA11'] }));

			await useCase.execute('server-training');

			const training = await repository.find('training', 'server-training');

			expect(training?.status).toBe('planning');
			expect(training).not.toHaveProperty('set');
		});

		it('does not overwrite a row that is still waiting to go up from here', async () => {
			const { repository, useCase } = configure(tree());
			const pending: TrainingGoalRow = {
				uuid: 'goal-1',
				trainingUuid: 'server-training',
				puzzlesPerDay: 3,
				createdAt: LOCAL,
				updatedAt: LOCAL,
				pendingSince: LOCAL,
			};

			await repository.upsert('trainingGoal', pending);

			await expect(useCase.execute('server-training')).resolves.toStrictEqual({
				rows: 3,
				discarded: [],
			});
			await expect(repository.find('trainingGoal', 'goal-1')).resolves.toEqual(pending);
		});
	});

	describe('when a partial tree leaves out a list this device does not have', () => {
		it('asks again for the whole tree for what a round it never saw dealt out', async () => {
			const { dealt: _dealt, ...undealt } = roundNode();
			const { remote, repository, useCase } = configure(tree({ rounds: [undealt] }));

			await repository.upsert('training', uploadedTraining({ set: ['AAA11', 'BBB22'] }));
			await repository.upsert('cycle', confirmed(localCycle({ uuid: 'cycle-1' }), SYNCED));

			await useCase.execute('server-training', RECEIVED);

			expect(remote.getTrainingTree).toHaveBeenCalledTimes(2);
		});

		it('asks again for the whole tree for the order of a cycle it never saw', async () => {
			const { remote, repository, useCase } = configure(
				tree({ cycles: [{ ...node('cycle-1'), index: 1, status: 'running' }] }),
			);

			await repository.upsert('training', uploadedTraining({ set: ['AAA11', 'BBB22'] }));

			await useCase.execute('server-training', RECEIVED);

			expect(remote.getTrainingTree).toHaveBeenCalledTimes(2);
			expect(remote.getTrainingTree).toHaveBeenLastCalledWith('/training/:uuid', {
				path: { uuid: 'server-training' },
				query: {},
				cancellable: false,
			});
		});

		it('asks again for the whole tree for a set it never saw under a cycle', async () => {
			const { remote, repository, useCase } = configure(
				tree({ training: { ...node('server-training'), status: 'running' } }),
			);

			await repository.upsert('training', uploadedTraining());

			await useCase.execute('server-training', RECEIVED);

			expect(remote.getTrainingTree).toHaveBeenCalledTimes(2);
		});

		it('takes the partial tree when every list it leaves out is here', async () => {
			const { remote, repository, useCase } = configure(
				tree({
					training: { ...node('server-training'), status: 'running' },
					cycles: [{ ...node('cycle-1'), index: 1, status: 'running' }],
				}),
			);

			await repository.upsert('training', uploadedTraining({ set: ['AAA11', 'BBB22'] }));
			await repository.upsert('cycle', confirmed(localCycle({ uuid: 'cycle-1' }), SYNCED));

			await useCase.execute('server-training', RECEIVED);

			expect(remote.getTrainingTree).toHaveBeenCalledTimes(1);
		});
	});

	describe('when a partial tree takes a slot this device still has pending', () => {
		it('asks again for the whole tree before writing anything', async () => {
			const { remote, repository, useCase } = configure(tree());

			await repository.upsert('training', uploadedTraining());
			await repository.upsert('cycle', localCycle());

			await useCase.execute('server-training', RECEIVED);

			expect(remote.getTrainingTree).toHaveBeenCalledTimes(2);
			expect(remote.getTrainingTree).toHaveBeenLastCalledWith('/training/:uuid', {
				path: { uuid: 'server-training' },
				query: {},
				cancellable: false,
			});
		});
	});

	describe('when the tree takes a slot this device still has pending', () => {
		let context: ReturnType<typeof configure>;

		beforeEach(async () => {
			context = configure(tree());

			await context.repository.upsert('training', uploadedTraining());
			await context.repository.upsert('cycle', localCycle());
		});

		it('keeps one row per slot, the one the server holds', async () => {
			await context.useCase.execute('server-training');

			const cycles = await context.repository.listBy('cycle', 'trainingUuid', 'server-training');

			expect(cycles.map((cycle) => cycle.uuid)).toEqual(['cycle-1']);
		});

		it('says which training lost what it had pending', async () => {
			await expect(context.useCase.execute('server-training')).resolves.toMatchObject({
				discarded: [{ trainingUuid: 'server-training', startedAt: new Date(RECEIVED) }],
			});
		});

		it('lets the copy up there win over a row this device had uploaded and changed', async () => {
			await context.repository.upsert(
				'training',
				uploadedTraining({ status: 'finished', pendingSince: LOCAL }),
			);

			await context.useCase.execute('server-training');

			const training = await context.repository.find('training', 'server-training');

			expect(training?.status).toBe('running');
			expect(training?.pendingSince).toBeUndefined();
		});

		it('drops the draft of a slot that went away and keeps the rest', async () => {
			await context.repository.upsert('attemptDraft', draftOn('local-cycle'));
			await context.repository.upsert('attemptDraft', draftOn('cycle-1'));

			await context.useCase.execute('server-training');

			await expect(
				context.repository.find('attemptDraft', 'local-cycle/0'),
			).resolves.toBeUndefined();
			await expect(context.repository.find('attemptDraft', 'cycle-1/0')).resolves.toBeDefined();
		});
	});

	describe('when the tree brings another set than the one this device has pending', () => {
		it('discards what is pending and takes the set the server holds', async () => {
			const { repository, useCase } = configure(tree({ cycles: [] }));

			await repository.upsert(
				'training',
				uploadedTraining({ status: 'planning', set: ['CCC33'], pendingSince: LOCAL }),
			);

			await expect(useCase.execute('server-training')).resolves.toMatchObject({
				discarded: [{ trainingUuid: 'server-training' }],
			});
			await expect(repository.find('training', 'server-training')).resolves.toMatchObject({
				set: ['AAA11', 'BBB22'],
			});
		});

		it('discards nothing when the pending set holds the same exercises', async () => {
			const { repository, useCase } = configure(tree({ cycles: [] }));

			await repository.upsert(
				'training',
				uploadedTraining({ set: ['BBB22', 'AAA11'], pendingSince: LOCAL }),
			);

			await expect(useCase.execute('server-training')).resolves.toMatchObject({ discarded: [] });
		});
	});

	describe('when the tree brings another dealt for a round this device has pending', () => {
		it('discards what is pending', async () => {
			const { repository, useCase } = configure(tree());

			await repository.upsert('training', uploadedTraining());
			await repository.upsert('calibrationRound', {
				...localRound({ dealt: ['BBB22'] }),
				syncedAt: SYNCED,
			});

			await expect(useCase.execute('server-training')).resolves.toMatchObject({
				discarded: [{ trainingUuid: 'server-training' }],
			});
			await expect(repository.find('calibrationRound', 'round-1')).resolves.toMatchObject({
				dealt: ['AAA11'],
			});
		});

		it('discards nothing when the pending round dealt the same exercises', async () => {
			const { repository, useCase } = configure(tree({ cycles: [] }));

			await repository.upsert('training', uploadedTraining({ set: ['AAA11', 'BBB22'] }));
			await repository.upsert('calibrationRound', { ...localRound(), syncedAt: SYNCED });

			await expect(useCase.execute('server-training')).resolves.toMatchObject({ discarded: [] });
		});
	});

	describe('when the tree brings another order for a cycle this device has pending', () => {
		it('discards what is pending', async () => {
			const { repository, useCase } = configure(tree());

			await repository.upsert('training', uploadedTraining());
			await repository.upsert('cycle', {
				...localCycle({ uuid: 'cycle-1', status: 'finished' }),
				syncedAt: SYNCED,
			});

			await expect(useCase.execute('server-training')).resolves.toMatchObject({
				discarded: [{ trainingUuid: 'server-training' }],
			});
		});
	});

	describe('when it is told to discard whatever is pending', () => {
		it('discards it though no slot was taken', async () => {
			const { repository, useCase } = configure(tree({ cycles: [] }));

			await repository.upsert('training', uploadedTraining());
			await repository.upsert('cycle', localCycle());

			await expect(useCase.execute('server-training', undefined, 'always')).resolves.toMatchObject({
				discarded: [{ trainingUuid: 'server-training' }],
			});
			await expect(repository.find('cycle', 'local-cycle')).resolves.toBeUndefined();
		});
	});

	describe('when an active training comes down', () => {
		it('drops another active one never uploaded from here, and says so', async () => {
			const { repository, useCase } = configure(tree());
			const rival = born<TrainingRow>({
				uuid: 'local-training',
				status: 'calibrating',
				createdAt: LOCAL,
				updatedAt: LOCAL,
			});

			await repository.upsert('training', rival);

			await expect(useCase.execute('server-training')).resolves.toMatchObject({
				discarded: [{ trainingUuid: 'local-training', startedAt: LOCAL }],
			});
			await expect(repository.find('training', 'local-training')).resolves.toBeUndefined();
		});

		it('leaves it alone while the end of the one coming down is still to go up', async () => {
			const { repository, useCase } = configure(tree());

			await repository.upsert(
				'training',
				uploadedTraining({ status: 'cancelled', pendingSince: LOCAL }),
			);
			await repository.upsert(
				'training',
				born<TrainingRow>({
					uuid: 'local-training',
					status: 'calibrating',
					createdAt: LOCAL,
					updatedAt: LOCAL,
				}),
			);

			await expect(useCase.execute('server-training')).resolves.toMatchObject({ discarded: [] });
			await expect(repository.find('training', 'local-training')).resolves.toBeDefined();
		});

		it('leaves alone one that is already finished', async () => {
			const { repository, useCase } = configure(tree());

			await repository.upsert(
				'training',
				born<TrainingRow>({
					uuid: 'local-training',
					status: 'finished',
					createdAt: LOCAL,
					updatedAt: LOCAL,
				}),
			);

			await expect(useCase.execute('server-training')).resolves.toMatchObject({ discarded: [] });
			await expect(repository.find('training', 'local-training')).resolves.toBeDefined();
		});
	});
});
