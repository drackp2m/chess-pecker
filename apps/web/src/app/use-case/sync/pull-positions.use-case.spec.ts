import { TestBed } from '@angular/core/testing';
import type { SyncEntitySummary, SyncPosition } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository } from '@app/repository/position.repository';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import {
	GAME_RECEIVED,
	GAME_UPDATED,
	SERVER_POSITION,
	configureGameDatabase,
	positionRow,
	seedPositions,
	syncPosition,
} from '@app/testing/game.harness';
import { PullPositionsUseCase } from '@app/use-case/sync/pull-positions.use-case';

const SUMMARY: SyncEntitySummary = { cursor: GAME_RECEIVED, count: 1 };

const EARLIER = new Date('2026-12-02T17:00:00.000Z');

const LATER = new Date('2026-12-02T20:00:00.000Z');

interface Options {
	readonly positions?: readonly PositionRow[];
	readonly page?: readonly SyncPosition[];
}

async function configure(options: Options = {}) {
	const feed = vi.fn((_route: string, _request: unknown) =>
		Promise.resolve(options.page ?? [syncPosition()]),
	);
	const cursors = {
		find: vi.fn((_store: string, _key: string) => Promise.resolve(undefined)),
		upsertCursor: vi.fn((_key: string, _state: unknown) => Promise.resolve()),
	};

	configureGameDatabase([
		{ provide: ApiSdkService, useValue: { GET: { sync: feed } } },
		{ provide: SyncCursorRepository, useValue: cursors },
	]);
	await seedPositions(options.positions ?? []);

	return {
		feed,
		cursors,
		repository: TestBed.inject(PositionRepository),
		pull: TestBed.inject(PullPositionsUseCase),
	};
}

describe('PullPositionsUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('asks for nothing when the account has no positions', async () => {
		const { pull, feed } = await configure();

		await pull.execute({ cursor: null, count: 0 });

		expect(feed).not.toHaveBeenCalled();
	});

	it('walks the positions under their own cursor', async () => {
		const { pull, feed, cursors } = await configure();

		await pull.execute(SUMMARY);

		expect(feed).toHaveBeenCalledWith('/position', { query: { limit: 200 }, cancellable: false });
		expect(cursors.find).toHaveBeenCalledWith('syncCursor', 'position');
		expect(cursors.upsertCursor).toHaveBeenLastCalledWith('position', SUMMARY);
	});

	it('keeps a position waiting here that changed after the one above', async () => {
		const ahead = positionRow({ visibility: 'everyone', updatedAt: LATER });
		const { pull, repository } = await configure({ positions: [ahead] });

		await pull.execute(SUMMARY);

		await expect(repository.find('position', 'position-1')).resolves.toEqual(ahead);
		await expect(repository.find('position', SERVER_POSITION)).resolves.toBeUndefined();
	});

	it('takes the one above, under its uuid, over an older one waiting here', async () => {
		const { pull, repository } = await configure({
			positions: [positionRow({ visibility: 'everyone', updatedAt: EARLIER })],
			page: [syncPosition({ visibility: 'friends' })],
		});

		await pull.execute(SUMMARY);

		await expect(repository.find('position', 'position-1')).resolves.toBeUndefined();

		const taken = await repository.find('position', SERVER_POSITION);

		expect(taken).toMatchObject({ visibility: 'friends', updatedAt: GAME_UPDATED });
		expect(taken).not.toHaveProperty('pendingSince');
	});

	it('overwrites a position not waiting to go up', async () => {
		const { pendingSince: _pending, ...synced } = positionRow({
			uuid: SERVER_POSITION,
			syncedAt: EARLIER,
		});
		const { pull, repository } = await configure({
			positions: [synced],
			page: [syncPosition({ visibility: 'everyone', updatedAt: LATER.toISOString() })],
		});

		await pull.execute(SUMMARY);

		await expect(repository.find('position', SERVER_POSITION)).resolves.toMatchObject({
			visibility: 'everyone',
			updatedAt: LATER,
			syncedAt: new Date(GAME_RECEIVED),
		});
	});

	it('writes a position it did not have, sealed, with its link', async () => {
		const { pull, repository } = await configure({
			page: [syncPosition({ sourceGameUuid: 'game-1', sourceAt: 4 })],
		});

		await pull.execute(SUMMARY);

		await expect(repository.find('position', SERVER_POSITION)).resolves.toMatchObject({
			clientRef: 'position-1',
			sourceGameUuid: 'game-1',
			sourceAt: 4,
			syncedAt: new Date(GAME_RECEIVED),
		});
		expect(await repository.find('position', SERVER_POSITION)).not.toHaveProperty('sourceMoves');
	});

	it('writes the line explored from where it was saved', async () => {
		const { pull, repository } = await configure({
			page: [syncPosition({ sourceGameUuid: 'game-1', sourceAt: 1, sourceMoves: ['c7c5'] })],
		});

		await pull.execute(SUMMARY);

		await expect(repository.find('position', SERVER_POSITION)).resolves.toMatchObject({
			sourceAt: 1,
			sourceMoves: ['c7c5'],
		});
	});
});
