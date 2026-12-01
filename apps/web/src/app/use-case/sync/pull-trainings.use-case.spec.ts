import { TestBed } from '@angular/core/testing';
import { SYNC_SCHEMA_VERSION } from '@chesspecker/api-definitions';
import type {
	SyncClash,
	SyncEntity,
	SyncPartialCycle,
	SyncSummary,
} from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncDiscard } from '@app/definition/sync-discard.type';
import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncClashStore } from '@app/store/sync-clash.store';
import {
	AdoptOutcome,
	AdoptServerTreeUseCase,
} from '@app/use-case/sync/adopt-server-tree.use-case';
import { DeclarePartialCyclesUseCase } from '@app/use-case/sync/declare-partial-cycles.use-case';
import { SyncStatus } from '@app/use-case/sync/get-sync-summary.use-case';
import { PullTrainingTreeUseCase, TreePull } from '@app/use-case/sync/pull-training-tree.use-case';
import { PullTrainingsUseCase } from '@app/use-case/sync/pull-trainings.use-case';
import { TrainingRestore, TrainingRestoreUseCase } from '@app/use-case/training-restore.use-case';

const NOTHING = { cursor: null, count: 0 };

const PULLED: TreePull = { rows: 7, discarded: [] };

const DISCARD: SyncDiscard = {
	trainingUuid: 'training-1',
	startedAt: new Date('2026-08-20T09:00:00.000Z'),
};

const CLASH: SyncClash = { entity: 'attempt', clientRef: 'local-attempt' };

const PARTIAL: SyncPartialCycle = {
	uuid: 'cycle-2',
	trainingUuid: 'training-1',
	index: 2,
	itemCount: 1000,
	storedItems: 399,
};

function summary(partialCycles: readonly SyncPartialCycle[]): SyncSummary {
	return {
		serverTime: '2026-08-25T09:00:00.000Z',
		schemaVersion: SYNC_SCHEMA_VERSION,
		entities: Object.fromEntries(
			SYNC_ENTITIES.map((entity) => [entity, NOTHING]),
		) as SyncSummary['entities'],
		catalog: { version: '2026-08-01T09:00:00.000Z', total: 10 },
		shares: NOTHING,
		partialCycles,
	};
}

function status(
	behind: readonly SyncEntity[],
	partialCycles: readonly SyncPartialCycle[],
): SyncStatus {
	return { summary: summary(partialCycles), canPush: true, behind, treeCursor: undefined };
}

function configure(options: { readonly declareFails?: boolean } = {}) {
	const declare = {
		execute: vi.fn(() =>
			true === options.declareFails
				? Promise.reject(new Error('database closed'))
				: Promise.resolve(1),
		),
	};
	const trainings = {
		list: vi.fn((_route: string, _options: unknown) => Promise.resolve([{ uuid: 'training-1' }])),
	};
	const trees = { execute: vi.fn(() => Promise.resolve(PULLED)) };
	const restore = {
		execute: vi.fn((): Promise<TrainingRestore> => Promise.resolve({ state: 'whole' })),
	};
	const adopt = {
		execute: vi.fn((_uuid: string, _clash?: SyncClash): Promise<AdoptOutcome> =>
			Promise.resolve('adopted'),
		),
	};
	const cursors = { upsertCursor: vi.fn(() => Promise.resolve()) };
	const clashes = { report: vi.fn((_discard: SyncDiscard) => undefined) };

	TestBed.configureTestingModule({
		providers: [
			{ provide: DeclarePartialCyclesUseCase, useValue: declare },
			{ provide: ApiSdkService, useValue: { GET: { training: trainings.list } } },
			{ provide: PullTrainingTreeUseCase, useValue: trees },
			{ provide: TrainingRestoreUseCase, useValue: restore },
			{ provide: AdoptServerTreeUseCase, useValue: adopt },
			{ provide: SyncCursorRepository, useValue: cursors },
			{ provide: SyncClashStore, useValue: clashes },
		],
	});

	return {
		declare,
		trainings,
		trees,
		restore,
		adopt,
		cursors,
		clashes,
		pull: TestBed.inject(PullTrainingsUseCase),
	};
}

describe('PullTrainingsUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('goes on with the download when the marking could not be written', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { pull, trees } = configure({ declareFails: true });

		await expect(pull.execute(status(['cycle'], [PARTIAL]))).resolves.toMatchObject({ rows: 7 });
		expect(trees.execute).toHaveBeenCalledTimes(1);
		expect(logged).toHaveBeenCalled();

		logged.mockRestore();
	});

	it('marks the cycles the server reported as partial, even with nothing to download', async () => {
		const { pull, declare, trainings } = configure();

		await expect(pull.execute(status([], [PARTIAL]))).resolves.toMatchObject({ rows: 0 });
		expect(declare.execute).toHaveBeenCalledWith([PARTIAL]);
		expect(trainings.list).not.toHaveBeenCalled();
	});

	it('marks them before pulling anything, so a cut download still leaves the warning', async () => {
		const order: string[] = [];
		const { pull, declare, trees } = configure();

		declare.execute.mockImplementationOnce(() => {
			order.push('declare');

			return Promise.resolve(1);
		});
		trees.execute.mockImplementationOnce(() => {
			order.push('tree');

			return Promise.resolve(PULLED);
		});

		await pull.execute(status(['cycle'], [PARTIAL]));

		expect(order).toEqual(['declare', 'tree']);
	});

	it('lists the trainings without letting a navigation cut the list off', async () => {
		const { pull, trainings } = configure();

		await pull.execute(status(['cycle'], []));

		expect(trainings.list).toHaveBeenCalledWith('', { cancellable: false });
	});

	describe('when a tree coming down took a slot this device still had pending', () => {
		it('tells what it discarded', async () => {
			const { pull, trees, clashes } = configure();

			trees.execute.mockResolvedValueOnce({ rows: 7, discarded: [DISCARD] });

			await pull.execute(status(['cycle'], []));

			expect(clashes.report).toHaveBeenCalledWith(DISCARD);
		});

		it('brings the history of that training down again, though no attempt was behind', async () => {
			const { pull, trees, restore } = configure();

			trees.execute.mockResolvedValueOnce({ rows: 7, discarded: [DISCARD] });

			await pull.execute(status(['cycle'], []));

			expect(restore.execute).toHaveBeenCalledWith('training-1');
		});

		it('leaves the history alone when what it discarded was another training', async () => {
			const { pull, trees, restore, clashes } = configure();
			const rival: SyncDiscard = { ...DISCARD, trainingUuid: 'local-training' };

			trees.execute.mockResolvedValueOnce({ rows: 7, discarded: [rival] });

			await pull.execute(status(['cycle'], []));

			expect(clashes.report).toHaveBeenCalledWith(rival);
			expect(restore.execute).not.toHaveBeenCalled();
		});
	});

	it('leaves the pass cut when the history did not come down whole', async () => {
		const { pull, restore, adopt } = configure();

		restore.execute.mockResolvedValueOnce({ state: 'partial' });

		await expect(pull.execute(status(['attempt'], []))).resolves.toMatchObject({
			interrupted: true,
		});
		expect(adopt.execute).not.toHaveBeenCalled();
	});

	describe('when the history coming down took a slot this device still had pending', () => {
		it('stops the pass when the tree of the server could not come down', async () => {
			const { pull, restore, adopt } = configure();

			restore.execute.mockResolvedValueOnce({ state: 'clash', clash: CLASH });
			adopt.execute.mockResolvedValueOnce('unreachable');

			await expect(pull.execute(status(['attempt'], []))).resolves.toMatchObject({
				trainings: 0,
				interrupted: true,
			});
		});

		it('leaves the pass cut when the history did not come down whole after adopting', async () => {
			const { pull, restore, adopt } = configure();

			restore.execute.mockResolvedValueOnce({ state: 'clash', clash: CLASH });
			adopt.execute.mockResolvedValueOnce('partial');

			await expect(pull.execute(status(['attempt'], []))).resolves.toMatchObject({
				trainings: 1,
				interrupted: true,
			});
		});

		it('adopts what the server holds, naming the attempt that clashed', async () => {
			const { pull, restore, adopt } = configure();

			restore.execute.mockResolvedValueOnce({ state: 'clash', clash: CLASH });

			await pull.execute(status(['attempt'], []));

			expect(adopt.execute).toHaveBeenCalledWith('training-1', CLASH);
		});

		it('finishes the pass once it has adopted it', async () => {
			const { pull, restore } = configure();

			restore.execute.mockResolvedValueOnce({ state: 'clash', clash: CLASH });

			await expect(pull.execute(status(['attempt'], []))).resolves.toMatchObject({
				trainings: 1,
				interrupted: false,
			});
		});
	});
});
