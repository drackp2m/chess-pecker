import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository } from '@app/repository/position.repository';
import { SyncStore } from '@app/store/sync.store';
import {
	GAME_UPDATED,
	configureGameDatabase,
	positionRow,
	seedPositions,
} from '@app/testing/game.harness';
import { UpdatePositionVisibilityUseCase } from '@app/use-case/update-position-visibility.use-case';

const { pendingSince: _pendingSince, ...SEALED } = positionRow({ syncedAt: GAME_UPDATED });

async function configure(row: PositionRow = SEALED, isSyncing = false) {
	const push = vi.fn(() => Promise.resolve());
	const sync = vi.fn(() => Promise.resolve());

	configureGameDatabase([
		{ provide: SyncStore, useValue: { push, sync, isSyncing: () => isSyncing } },
	]);
	await seedPositions([row]);

	const repository = TestBed.inject(PositionRepository);

	return { push, sync, repository, useCase: TestBed.inject(UpdatePositionVisibilityUseCase) };
}

describe('UpdatePositionVisibilityUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('refuses a position that is not on the device', async () => {
		const { useCase, push } = await configure();

		await expect(useCase.execute('missing', 'nobody')).rejects.toThrow('missing');
		expect(push).not.toHaveBeenCalled();
	});

	it('leaves the row as it was when nothing changes', async () => {
		const { useCase, repository } = await configure();

		await useCase.execute('position-1', null);

		await expect(repository.find('position', 'position-1')).resolves.toEqual(SEALED);
	});

	it('uploads once more what was left waiting behind a pass already running', async () => {
		const { useCase, push, sync } = await configure(SEALED, true);

		await useCase.execute('position-1', 'nobody');
		await vi.waitFor(() => {
			expect(push).toHaveBeenCalledTimes(2);
		});

		expect(sync).toHaveBeenCalledTimes(1);
	});

	it('moves past the last change even when the clock of the device is behind', async () => {
		const ahead = new Date(Date.now() + 60_000);
		const { useCase } = await configure({ ...SEALED, updatedAt: ahead });
		const { updatedAt } = await useCase.execute('position-1', 'nobody');

		expect(updatedAt.getTime()).toBe(ahead.getTime() + 1);
	});

	it('does not send again a position the server refused', async () => {
		const { useCase } = await configure({ ...SEALED, rejectedAt: GAME_UPDATED });
		const row = await useCase.execute('position-1', 'nobody');

		expect(row.visibility).toBe('nobody');
		expect(row).not.toHaveProperty('pendingSince');
	});

	it('leaves the change waiting to go up, also found by the uuid it was born with', async () => {
		const { useCase, repository } = await configure({ ...SEALED, uuid: 'server-uuid' });

		await useCase.execute('position-1', 'everyone');

		const row = await repository.find('position', 'server-uuid');

		expect(row).toMatchObject({ visibility: 'everyone', syncedAt: GAME_UPDATED });
		expect(row?.pendingSince).toEqual(row?.updatedAt);
	});
});
