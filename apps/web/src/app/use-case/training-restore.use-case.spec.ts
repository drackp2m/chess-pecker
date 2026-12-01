import { TestBed } from '@angular/core/testing';
import type {
	ApiPuzzle,
	TrainingAttempt,
	TrainingAttemptHistory,
} from '@chesspecker/api-definitions';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { TrainingRepository } from '@app/repository/training.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { CachePuzzlesUseCase } from '@app/use-case/cache-puzzles.use-case';
import { TrainingRestoreUseCase } from '@app/use-case/training-restore.use-case';

const TRAINING = 'training-1';

const PENDING = new Date('2026-08-11T10:01:00.000Z');

interface AttemptPageRequest {
	readonly path: { readonly uuid: string };
	readonly query: { readonly since?: string };
	readonly cancellable: boolean;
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

function attempt(
	over: Omit<Partial<TrainingAttempt>, 'cycleItemUuid'> & {
		cycleItemUuid?: string | undefined;
	} = {},
): TrainingAttempt {
	const cycleItemUuid = 'cycleItemUuid' in over ? over.cycleItemUuid : 'item-1';
	const { cycleItemUuid: _dropped, ...rest } = over;

	return {
		uuid: 'server-attempt-1',
		kind: 'cycle',
		puzzle: apiPuzzle('AAA11'),
		...(undefined === cycleItemUuid ? {} : { cycleItemUuid }),
		position: 6,
		durationMs: 4200,
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 1,
		record: ['g8h8', 'a1a8'],
		freePlayRuns: [],
		createdAt: '2026-08-11T10:00:00.000Z',
		updatedAt: '2026-08-11T10:00:30.000Z',
		...rest,
	};
}

function page(over: Partial<TrainingAttemptHistory> = {}): TrainingAttemptHistory {
	return { attempts: [attempt()], cursor: 'cursor-1', hasMore: false, ...over };
}

function pageAfter(since: string): [string, AttemptPageRequest] {
	return ['/:uuid/attempt', { path: { uuid: TRAINING }, query: { since }, cancellable: false }];
}

function configure(options: { stored?: AttemptRow; cursor?: string } = {}) {
	const inserted: { store: string; row: unknown }[] = [];
	const listAttempts = vi.fn<(route: string, request: AttemptPageRequest) => Promise<unknown>>();
	const save = vi.fn().mockResolvedValue(undefined);

	const repository = {
		find: vi
			.fn()
			.mockResolvedValue(
				undefined === options.cursor
					? undefined
					: { trainingUuid: TRAINING, cursor: options.cursor, updatedAt: new Date() },
			),
		findBy: vi.fn().mockResolvedValue(options.stored),
		delete: vi.fn().mockResolvedValue(undefined),
		upsert: vi.fn((store: string, row: unknown) => {
			inserted.push({ store, row });

			return Promise.resolve(row);
		}),
	};

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { training: listAttempts } } },
			{ provide: TrainingRepository, useValue: repository },
			{ provide: CachePuzzlesUseCase, useValue: { execute: save } },
		],
	});

	return {
		listAttempts,
		save,
		repository,
		rows: () => inserted.filter((entry) => 'attempt' === entry.store).map((entry) => entry.row),
		cursors: () => inserted.filter((entry) => 'attemptCursor' === entry.store).map((e) => e.row),
		useCase: TestBed.inject(TrainingRestoreUseCase),
	};
}

describe('TrainingRestoreUseCase', () => {
	beforeEach(() => {
		TestBed.resetTestingModule();
	});

	it('writes the missing attempt under the slot it belongs to', async () => {
		const { useCase, listAttempts, save, rows, repository } = configure();

		listAttempts.mockResolvedValue(page());

		await useCase.execute(TRAINING);

		expect(save).toHaveBeenCalledWith([apiPuzzle('AAA11')]);
		expect(rows()).toHaveLength(1);
		expect(repository.findBy).toHaveBeenCalledWith('attempt', 'cycleItemUuid', 'item-1');
		expect(rows()[0]).toMatchObject({
			uuid: 'server-attempt-1',
			trainingUuid: TRAINING,
			cycleItemUuid: 'item-1',
			puzzleUuid: 'puzzle-AAA11',
			lichessId: 'AAA11',
			position: 6,
			solved: true,
			closure: 'found',
			record: ['g8h8', 'a1a8'],
		});
		expect((rows()[0] as AttemptRow).syncedAt).toBeInstanceOf(Date);
	});

	it('looks a calibration attempt up by its round and its exercise', async () => {
		const { useCase, listAttempts, repository } = configure();

		listAttempts.mockResolvedValue(
			page({
				attempts: [
					attempt({ kind: 'calibration', roundUuid: 'round-1', cycleItemUuid: undefined }),
				],
			}),
		);

		await useCase.execute(TRAINING);

		expect(repository.findBy).toHaveBeenCalledWith('attempt', 'roundUuid-puzzleUuid', [
			'round-1',
			'puzzle-AAA11',
		]);
	});

	describe('when the slot is held by an attempt this device has not uploaded yet', () => {
		const pending = (uuid: string): AttemptRow =>
			({ uuid, cycleItemUuid: 'item-1', position: 6, pendingSince: PENDING }) as AttemptRow;

		it('stops at the attempt of another device, naming the one it clashed with', async () => {
			const { useCase, listAttempts } = configure({ stored: pending('local-attempt-1') });

			listAttempts.mockResolvedValue(page());

			await expect(useCase.execute(TRAINING)).resolves.toStrictEqual({
				state: 'clash',
				clash: { entity: 'attempt', clientRef: 'local-attempt-1' },
			});
		});

		it('writes nothing of that page, nor moves the cursor past it', async () => {
			const { useCase, listAttempts, rows, cursors, repository } = configure({
				stored: pending('local-attempt-1'),
			});

			listAttempts.mockResolvedValue(page({ hasMore: true }));

			await useCase.execute(TRAINING);

			expect(listAttempts).toHaveBeenCalledTimes(1);
			expect(rows()).toStrictEqual([]);
			expect(cursors()).toStrictEqual([]);
			expect(repository.delete).not.toHaveBeenCalled();
		});

		it('takes the copy of the server of its own attempt whose answer got lost', async () => {
			const { useCase, listAttempts, rows, repository } = configure({
				stored: pending('local-attempt-1'),
			});

			listAttempts.mockResolvedValue(
				page({ attempts: [attempt({ clientRef: 'local-attempt-1' })] }),
			);

			await expect(useCase.execute(TRAINING)).resolves.toStrictEqual({ state: 'whole' });
			expect(repository.delete).toHaveBeenCalledWith('attempt', 'local-attempt-1');
			expect(rows()).toStrictEqual([
				expect.objectContaining({ uuid: 'server-attempt-1', syncedAt: expect.any(Date) }),
			]);
			expect((rows()[0] as AttemptRow).pendingSince).toBeUndefined();
		});

		it('leaves alone the one that already carries the uuid of the server', async () => {
			const { useCase, listAttempts, rows, repository } = configure({
				stored: pending('server-attempt-1'),
			});

			listAttempts.mockResolvedValue(page());

			await expect(useCase.execute(TRAINING)).resolves.toStrictEqual({ state: 'whole' });
			expect(rows()).toStrictEqual([]);
			expect(repository.delete).not.toHaveBeenCalled();
		});
	});

	it('leaves alone the slot this device already has', async () => {
		const { useCase, listAttempts, rows } = configure({
			stored: { uuid: 'local-attempt-1', cycleItemUuid: 'item-1', position: 6 } as AttemptRow,
		});

		listAttempts.mockResolvedValue(page());

		await useCase.execute(TRAINING);

		expect(rows()).toStrictEqual([]);
	});

	it('fills in the place of a row that was written before it travelled', async () => {
		const { useCase, listAttempts, rows } = configure({
			stored: { uuid: 'local-attempt-1', cycleItemUuid: 'item-1', solved: false } as AttemptRow,
		});

		listAttempts.mockResolvedValue(page());

		await useCase.execute(TRAINING);

		expect(rows()).toStrictEqual([
			{ uuid: 'local-attempt-1', cycleItemUuid: 'item-1', solved: false, position: 6 },
		]);
	});

	it('starts from the cursor it kept, and keeps the one that comes back', async () => {
		const { useCase, listAttempts, cursors } = configure({ cursor: 'cursor-0' });

		listAttempts.mockResolvedValue(page());

		await useCase.execute(TRAINING);

		expect(listAttempts).toHaveBeenCalledWith(...pageAfter('cursor-0'));
		expect(cursors()).toStrictEqual([
			expect.objectContaining({ trainingUuid: TRAINING, cursor: 'cursor-1' }),
		]);
	});

	it('keeps asking while the server says there is more', async () => {
		const { useCase, listAttempts, rows } = configure();

		listAttempts
			.mockResolvedValueOnce(page({ cursor: 'cursor-1', hasMore: true }))
			.mockResolvedValueOnce(
				page({
					attempts: [attempt({ uuid: 'server-attempt-2', cycleItemUuid: 'item-2' })],
					cursor: 'cursor-2',
				}),
			);

		await useCase.execute(TRAINING);

		expect(listAttempts).toHaveBeenNthCalledWith(2, ...pageAfter('cursor-1'));
		expect(rows()).toHaveLength(2);
	});

	it('says it could not finish when the server cannot be reached', async () => {
		const { useCase, listAttempts, rows } = configure();

		listAttempts.mockRejectedValue(new Error('offline'));

		await expect(useCase.execute(TRAINING)).resolves.toStrictEqual({ state: 'partial' });
		expect(rows()).toStrictEqual([]);
	});

	it('says it finished when the server says there is no more', async () => {
		const { useCase, listAttempts } = configure();

		listAttempts.mockResolvedValue(page());

		await expect(useCase.execute(TRAINING)).resolves.toStrictEqual({ state: 'whole' });
	});
});
