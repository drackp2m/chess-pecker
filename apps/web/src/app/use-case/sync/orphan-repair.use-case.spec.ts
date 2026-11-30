import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { LocalDataRepository } from '@app/repository/local-data.repository';
import {
	CREATED,
	ROUND,
	TRAINING,
	UPDATED,
	attempt,
	dealt,
	draft,
	goal,
	installIndexedDb,
	round,
	seedCycle,
	seedRound,
	server,
	training,
	upstream,
} from '@app/testing/orphan-repair.harness';
import { OrphanRepairUseCase } from '@app/use-case/sync/orphan-repair.use-case';
import { born } from '@app/util/sync/local-record';

const LATER = new Date('2026-08-19T09:00:00.000Z');

function configure() {
	installIndexedDb();

	TestBed.resetTestingModule();

	return {
		repository: TestBed.inject(LocalDataRepository),
		orphanRepair: TestBed.inject(OrphanRepairUseCase),
	};
}

describe('OrphanRepairUseCase', () => {
	let repository: LocalDataRepository;
	let orphanRepair: OrphanRepairUseCase;

	beforeEach(() => {
		({ repository, orphanRepair } = configure());
	});

	it('repairs nothing on a device without trainings', async () => {
		expect(await orphanRepair.execute()).toBe(0);
	});

	describe('on the training tree', () => {
		it('leaves alone a pending row whose parent nobody holds', async () => {
			await repository.upsert('training', training());
			await repository.upsert('trainingGoal', born(goal('goal-9', 'nobody')));

			expect(await orphanRepair.execute()).toBe(0);
			await expect(repository.find('trainingGoal', 'goal-9')).resolves.toMatchObject({
				trainingUuid: 'nobody',
			});
		});

		it('leaves alone a row with nothing left to push', async () => {
			await repository.upsert('training', training());
			await repository.upsert('trainingGoal', goal('goal-9', TRAINING));

			expect(await orphanRepair.execute()).toBe(0);
			await expect(repository.find('trainingGoal', 'goal-9')).resolves.toMatchObject({
				trainingUuid: TRAINING,
			});
		});

		it('reattaches the rows that still name the training by its old uuid', async () => {
			await repository.upsert('training', training());
			await repository.upsert('trainingGoal', born(goal('goal-9', TRAINING)));
			await repository.upsert('calibrationRound', born(round('round-9', TRAINING)));
			await repository.upsert('calibrationPuzzle', born(dealt('dealt-9', 'round-9')));

			expect(await orphanRepair.execute()).toBe(2);
			await expect(repository.find('trainingGoal', 'goal-9')).resolves.toMatchObject({
				trainingUuid: server(TRAINING),
			});
			await expect(repository.find('calibrationRound', 'round-9')).resolves.toMatchObject({
				trainingUuid: server(TRAINING),
			});
			await expect(repository.find('calibrationPuzzle', 'dealt-9')).resolves.toMatchObject({
				roundUuid: 'round-9',
			});
		});
	});

	describe('on the attempts', () => {
		it('leaves alone a pending attempt whose parent nobody holds', async () => {
			await seedRound(repository);
			await repository.upsert(
				'attempt',
				born(attempt('attempt-2', { kind: 'calibration', roundUuid: 'nobody' })),
			);

			expect(await orphanRepair.execute()).toBe(0);

			const orphan = await repository.find('attempt', 'attempt-2');

			expect(orphan).toMatchObject({ roundUuid: 'nobody', pendingSince: UPDATED });
			expect(orphan?.rejectedAt).toBeUndefined();
		});

		it('refuses an orphan whose slot was played again, naming who played it', async () => {
			await seedCycle(repository);
			await repository.upsert(
				'attempt',
				upstream(attempt('attempt-3', { cycleItemUuid: server('item-1') })),
			);
			await repository.upsert('attempt', born(attempt('attempt-2', { cycleItemUuid: 'item-1' })));

			expect(await orphanRepair.execute()).toBe(1);

			const orphan = await repository.find('attempt', 'attempt-2');

			expect(orphan).toMatchObject({
				cycleItemUuid: server('item-1'),
				rejectedReason: `slot already played by \`${server('attempt-3')}\``,
			});
			expect(orphan?.rejectedAt).toBeInstanceOf(Date);
			expect(orphan?.pendingSince).toBeUndefined();
		});

		it('refuses an orphan whose exercise was played again in the same round', async () => {
			await seedRound(repository);
			await repository.upsert(
				'attempt',
				upstream(attempt('attempt-3', { kind: 'calibration', roundUuid: server(ROUND) })),
			);
			await repository.upsert(
				'attempt',
				born(attempt('attempt-2', { kind: 'calibration', roundUuid: ROUND })),
			);

			expect(await orphanRepair.execute()).toBe(1);
			await expect(repository.find('attempt', 'attempt-2')).resolves.toMatchObject({
				roundUuid: server(ROUND),
				rejectedReason: `slot already played by \`${server('attempt-3')}\``,
			});
		});

		it('does not refuse an attempt for the slot it holds itself when only its training moved', async () => {
			await seedCycle(repository);
			await repository.upsert(
				'attempt',
				born(attempt('attempt-2', { trainingUuid: TRAINING, cycleItemUuid: server('item-1') })),
			);

			expect(await orphanRepair.execute()).toBe(1);

			const moved = await repository.find('attempt', 'attempt-2');

			expect(moved).toMatchObject({ trainingUuid: server(TRAINING), pendingSince: UPDATED });
			expect(moved?.rejectedAt).toBeUndefined();
		});

		it('reattaches an attempt whose round is now known by its clientRef', async () => {
			await seedRound(repository);
			await repository.upsert(
				'attempt',
				born(attempt('attempt-2', { kind: 'calibration', roundUuid: ROUND })),
			);

			expect(await orphanRepair.execute()).toBe(1);
			await expect(repository.find('attempt', 'attempt-2')).resolves.toMatchObject({
				roundUuid: server(ROUND),
				pendingSince: UPDATED,
			});
		});

		it('reattaches an attempt whose slot is now known by its clientRef', async () => {
			await seedCycle(repository);
			await repository.upsert('attempt', born(attempt('attempt-2', { cycleItemUuid: 'item-1' })));

			expect(await orphanRepair.execute()).toBe(1);
			await expect(repository.find('attempt', 'attempt-2')).resolves.toMatchObject({
				cycleItemUuid: server('item-1'),
				pendingSince: UPDATED,
			});
		});
	});

	describe('on the drafts', () => {
		it('leaves alone a draft whose parent nobody holds', async () => {
			await seedCycle(repository);
			await repository.upsert('attemptDraft', draft('nobody', { cycleItemUuid: 'nobody' }));

			expect(await orphanRepair.execute()).toBe(0);
			await expect(repository.list('attemptDraft')).resolves.toMatchObject([
				{ slotId: 'nobody', cycleItemUuid: 'nobody' },
			]);
		});

		it('drops an orphan draft whose slot is already closed', async () => {
			await seedCycle(repository);
			await repository.upsert(
				'attempt',
				upstream(attempt('attempt-3', { cycleItemUuid: server('item-1') })),
			);
			await repository.upsert('attemptDraft', draft('item-1', { cycleItemUuid: 'item-1' }));

			expect(await orphanRepair.execute()).toBe(1);
			await expect(repository.list('attemptDraft')).resolves.toEqual([]);
		});

		it('keeps the draft already in the slot when it is newer than the orphan', async () => {
			await seedCycle(repository);
			await repository.upsert(
				'attemptDraft',
				draft(server('item-1'), {
					uuid: 'newer-draft',
					cycleItemUuid: server('item-1'),
					updatedAt: LATER,
				}),
			);
			await repository.upsert('attemptDraft', draft('item-1', { cycleItemUuid: 'item-1' }));

			expect(await orphanRepair.execute()).toBe(1);
			await expect(repository.list('attemptDraft')).resolves.toMatchObject([
				{ slotId: server('item-1'), uuid: 'newer-draft' },
			]);
		});

		it('replaces the draft already in the slot when the orphan is newer', async () => {
			await seedCycle(repository);
			await repository.upsert(
				'attemptDraft',
				draft(server('item-1'), {
					uuid: 'older-draft',
					cycleItemUuid: server('item-1'),
					updatedAt: CREATED,
				}),
			);
			await repository.upsert('attemptDraft', draft('item-1', { cycleItemUuid: 'item-1' }));

			expect(await orphanRepair.execute()).toBe(1);
			await expect(repository.list('attemptDraft')).resolves.toMatchObject([
				{ slotId: server('item-1'), uuid: 'draft-attempt' },
			]);
		});

		it('moves an orphan draft to the slot it belongs to', async () => {
			await seedCycle(repository);
			await repository.upsert('attemptDraft', draft('item-1', { cycleItemUuid: 'item-1' }));

			expect(await orphanRepair.execute()).toBe(1);
			await expect(repository.list('attemptDraft')).resolves.toMatchObject([
				{ slotId: server('item-1'), cycleItemUuid: server('item-1') },
			]);
		});
	});
});
