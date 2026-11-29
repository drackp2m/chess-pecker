import { TestBed } from '@angular/core/testing';
import type { SyncEntity, SyncPartialCycle, SyncSummary } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { SYNC_SCHEMA_VERSION } from '@app/definition/sync-schema.constant';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { DeclarePartialCyclesUseCase } from '@app/use-case/sync/declare-partial-cycles.use-case';
import { SyncStatus } from '@app/use-case/sync/get-sync-summary.use-case';
import { PullTrainingTreeUseCase } from '@app/use-case/sync/pull-training-tree.use-case';
import { PullTrainingsUseCase } from '@app/use-case/sync/pull-trainings.use-case';
import { TrainingRestoreUseCase } from '@app/use-case/training-restore.use-case';

const NOTHING = { cursor: null, count: 0 };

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
	const trees = { execute: vi.fn(() => Promise.resolve(7)) };
	const restore = { execute: vi.fn(() => Promise.resolve(true)) };
	const cursors = { upsertCursor: vi.fn(() => Promise.resolve()) };

	TestBed.configureTestingModule({
		providers: [
			{ provide: DeclarePartialCyclesUseCase, useValue: declare },
			{ provide: ApiSdkService, useValue: { GET: { training: trainings.list } } },
			{ provide: PullTrainingTreeUseCase, useValue: trees },
			{ provide: TrainingRestoreUseCase, useValue: restore },
			{ provide: SyncCursorRepository, useValue: cursors },
		],
	});

	return {
		declare,
		trainings,
		trees,
		restore,
		cursors,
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

			return Promise.resolve(7);
		});

		await pull.execute(status(['cycle'], [PARTIAL]));

		expect(order).toEqual(['declare', 'tree']);
	});

	it('lists the trainings without letting a navigation cut the list off', async () => {
		const { pull, trainings } = configure();

		await pull.execute(status(['cycle'], []));

		expect(trainings.list).toHaveBeenCalledWith('', { cancellable: false });
	});
});
