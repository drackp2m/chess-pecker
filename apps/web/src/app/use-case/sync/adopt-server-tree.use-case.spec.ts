import { TestBed } from '@angular/core/testing';
import type { SyncClash } from '@chesspecker/api-definitions';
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
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncDiscard, TrainingDiscard } from '@app/definition/sync-discard.type';
import {
	TrainingCycleRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { AdoptServerTreeUseCase } from '@app/use-case/sync/adopt-server-tree.use-case';
import {
	PullTrainingTreeUseCase,
	TreeDiscard,
	TreePull,
} from '@app/use-case/sync/pull-training-tree.use-case';
import { TrainingRestore, TrainingRestoreUseCase } from '@app/use-case/training-restore.use-case';
import { born } from '@app/util/sync/local-record';

const TRAINING = 'server-training';

const CREATED = new Date('2026-11-20T09:00:00.000Z');

const SYNCED = new Date('2026-11-20T09:05:00.000Z');

const CLASH: SyncClash = { entity: 'attempt', clientRef: 'local-attempt' };

const DISCARD: TrainingDiscard = { trainingUuid: TRAINING, startedAt: CREATED };

const RIVAL: TrainingDiscard = { trainingUuid: 'local-training', startedAt: CREATED };

function uploaded(): TrainingRow {
	return {
		uuid: TRAINING,
		status: 'running',
		createdAt: CREATED,
		updatedAt: CREATED,
		syncedAt: SYNCED,
	};
}

function configure(pulled: TreePull = { rows: 3, discarded: [DISCARD] }) {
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

	const trees = {
		execute: vi.fn((_uuid: string, _since?: string, _discard?: TreeDiscard) =>
			Promise.resolve(pulled),
		),
	};
	const restore = {
		execute: vi.fn((_uuid: string): Promise<TrainingRestore> =>
			Promise.resolve({ state: 'whole' }),
		),
	};
	const clashes = { report: vi.fn((_discard: SyncDiscard) => undefined) };

	TestBed.configureTestingModule({
		providers: [
			{ provide: PullTrainingTreeUseCase, useValue: trees },
			{ provide: TrainingRestoreUseCase, useValue: restore },
			{ provide: SyncClashStore, useValue: clashes },
		],
	});

	return {
		trees,
		restore,
		clashes,
		repository: TestBed.inject(LocalDataRepository),
		adopt: TestBed.inject(AdoptServerTreeUseCase),
	};
}

describe('AdoptServerTreeUseCase', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('has nothing to adopt for a training this device no longer holds', async () => {
		const { adopt, trees, clashes } = configure();

		await expect(adopt.execute(TRAINING, CLASH)).resolves.toBe('adopted');
		expect(trees.execute).not.toHaveBeenCalled();
		expect(clashes.report).not.toHaveBeenCalled();
	});

	describe('when the training never made it up', () => {
		const seed = async (repository: LocalDataRepository): Promise<void> => {
			await repository.upsert(
				'training',
				born<TrainingRow>({
					uuid: TRAINING,
					status: 'calibrating',
					createdAt: CREATED,
					updatedAt: CREATED,
				}),
			);
			await repository.upsert(
				'cycle',
				born<TrainingCycleRow>({
					uuid: 'local-cycle',
					trainingUuid: TRAINING,
					index: 1,
					status: 'running',
					order: ['AAA11'],
					createdAt: CREATED,
					updatedAt: CREATED,
				}),
			);
		};

		it('drops its whole tree without asking the server for it', async () => {
			const { adopt, repository, trees } = configure();

			await seed(repository);

			await expect(adopt.execute(TRAINING, CLASH)).resolves.toBe('adopted');
			expect(trees.execute).not.toHaveBeenCalled();
			await expect(repository.find('training', TRAINING)).resolves.toBeUndefined();
			await expect(repository.find('cycle', 'local-cycle')).resolves.toBeUndefined();
		});

		it('tells it was discarded, and why', async () => {
			const { adopt, repository, clashes } = configure();

			await seed(repository);
			await adopt.execute(TRAINING, CLASH);

			expect(clashes.report).toHaveBeenCalledWith({ ...DISCARD, clash: CLASH });
		});
	});

	describe('when the training is up there', () => {
		it('leaves everything as it was when its tree could not come down', async () => {
			const { adopt, repository, trees, restore, clashes } = configure();
			const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

			await repository.upsert('training', uploaded());
			trees.execute.mockRejectedValueOnce(new Error('offline'));

			await expect(adopt.execute(TRAINING, CLASH)).resolves.toBe('unreachable');
			expect(restore.execute).not.toHaveBeenCalled();
			expect(clashes.report).not.toHaveBeenCalled();
			expect(logged).toHaveBeenCalled();
		});

		it('brings its whole tree down, discarding whatever was pending here', async () => {
			const { adopt, repository, trees } = configure();

			await repository.upsert('training', uploaded());
			await adopt.execute(TRAINING, CLASH);

			expect(trees.execute).toHaveBeenCalledWith(TRAINING, undefined, 'always');
		});

		it('brings its history down again', async () => {
			const { adopt, repository, restore } = configure();

			await repository.upsert('training', uploaded());
			await adopt.execute(TRAINING, CLASH);

			expect(restore.execute).toHaveBeenCalledWith(TRAINING);
		});

		it('says so when its history did not come down whole', async () => {
			const { adopt, repository, restore } = configure();

			await repository.upsert('training', uploaded());
			restore.execute.mockResolvedValueOnce({ state: 'partial' });

			await expect(adopt.execute(TRAINING, CLASH)).resolves.toBe('partial');
		});

		it('leaves for the next pass a history that ran into another clash', async () => {
			const { adopt, repository, restore } = configure();

			await repository.upsert('training', uploaded());
			restore.execute.mockResolvedValueOnce({ state: 'clash', clash: CLASH });

			await expect(adopt.execute(TRAINING, CLASH)).resolves.toBe('partial');
			expect(restore.execute).toHaveBeenCalledTimes(1);
		});

		it('tells what it discarded, naming the clash only on the training that had it', async () => {
			const { adopt, repository, clashes } = configure({ rows: 3, discarded: [RIVAL, DISCARD] });

			await repository.upsert('training', uploaded());

			await expect(adopt.execute(TRAINING, CLASH)).resolves.toBe('adopted');
			expect(clashes.report.mock.calls).toEqual([[RIVAL], [{ ...DISCARD, clash: CLASH }]]);
		});

		it('tells it without a clash when the server did not name one', async () => {
			const { adopt, repository, clashes } = configure();

			await repository.upsert('training', uploaded());
			await adopt.execute(TRAINING);

			expect(clashes.report).toHaveBeenCalledWith(DISCARD);
		});
	});
});
