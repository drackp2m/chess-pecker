import { TestBed } from '@angular/core/testing';
import type { SyncEntity } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { Setting } from '@app/model/setting.model';
import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { GameRepository } from '@app/repository/game.repository';
import {
	LocalDataRepository,
	NO_UNSAVED,
	UnsavedByEntity,
	UnsavedCount,
} from '@app/repository/local-data.repository';
import { PositionRepository } from '@app/repository/position.repository';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { SettingRepository } from '@app/repository/setting.repository';
import { CountUnsavedWorkUseCase } from '@app/use-case/count-unsaved-work.use-case';

const EARLIER = new Date('2026-11-01T10:00:00.000Z');
const LATER = new Date('2026-11-02T10:00:00.000Z');

const NOTHING_UNSAVED: UnsavedByEntity = Object.fromEntries(
	SYNC_ENTITIES.map((entity): readonly [SyncEntity, UnsavedCount] => [entity, NO_UNSAVED]),
) as UnsavedByEntity;

interface Options {
	readonly training?: UnsavedByEntity;
	readonly bookmarks?: readonly BookmarkRow[];
	readonly settings?: readonly Setting[];
	readonly games?: UnsavedCount;
	readonly positions?: UnsavedCount;
	readonly puzzleSets?: number;
	readonly countFails?: boolean;
}

function bookmark(syncedAt?: Date): BookmarkRow {
	return {
		lichessId: 'AbCd1',
		type: 'favorite',
		createdAt: EARLIER,
		updatedAt: LATER,
		...(undefined === syncedAt ? {} : { syncedAt }),
	};
}

function setting(type: 'THEME' | 'OWNER', syncedAt?: Date): Setting {
	const payload = 'THEME' === type ? 'dark' : { uuid: 'uuid-ada', username: 'ada' };
	const stored = new Setting({ type, payload, ...(undefined === syncedAt ? {} : { syncedAt }) });

	return Object.assign(stored, { updatedAt: LATER });
}

function configure(options: Options = {}) {
	const training = vi.fn(() =>
		true === options.countFails
			? Promise.reject(new Error('database closed'))
			: Promise.resolve(options.training ?? NOTHING_UNSAVED),
	);

	TestBed.configureTestingModule({
		providers: [
			{
				provide: LocalDataRepository,
				useValue: {
					countUnsavedByEntity: training,
					count: () => Promise.resolve(options.puzzleSets ?? 0),
				},
			},
			{
				provide: PuzzleBookmarkRepository,
				useValue: { list: () => Promise.resolve(options.bookmarks ?? []) },
			},
			{
				provide: SettingRepository,
				useValue: { list: () => Promise.resolve(options.settings ?? []) },
			},
			{
				provide: GameRepository,
				useValue: {
					countBy: (_store: string, index: 'pendingSince' | 'rejectedAt') =>
						Promise.resolve(
							'pendingSince' === index
								? (options.games?.pending ?? 0)
								: (options.games?.rejected ?? 0),
						),
				},
			},
			{
				provide: PositionRepository,
				useValue: {
					countBy: (_store: string, index: 'pendingSince' | 'rejectedAt') =>
						Promise.resolve(
							'pendingSince' === index
								? (options.positions?.pending ?? 0)
								: (options.positions?.rejected ?? 0),
						),
				},
			},
		],
	});

	return TestBed.inject(CountUnsavedWorkUseCase);
}

describe('CountUnsavedWorkUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('fails when a table cannot be counted', async () => {
		await expect(configure({ countFails: true }).execute()).rejects.toThrow('database closed');
	});

	it('finds nothing to lose on an empty device', async () => {
		expect(await configure().execute()).toEqual({
			training: 0,
			bookmark: 0,
			accountSetting: 0,
			game: 0,
			position: 0,
			library: 0,
		});
	});

	it('counts every training table, pending or refused', async () => {
		const countUnsavedWork = configure({
			training: {
				...NOTHING_UNSAVED,
				training: { pending: 1, rejected: 0 },
				attempt: { pending: 2, rejected: 3 },
			},
		});

		expect((await countUnsavedWork.execute()).training).toBe(6);
	});

	it('counts only the bookmarks the server has not acknowledged', async () => {
		const countUnsavedWork = configure({
			bookmarks: [bookmark(), bookmark(LATER), bookmark(EARLIER)],
		});

		expect((await countUnsavedWork.execute()).bookmark).toBe(2);
	});

	it('counts the account settings left to push, and not the device ones', async () => {
		const countUnsavedWork = configure({
			settings: [setting('THEME'), setting('OWNER')],
		});

		expect((await countUnsavedWork.execute()).accountSetting).toBe(1);
	});

	it('leaves out an account setting the server already holds', async () => {
		const countUnsavedWork = configure({ settings: [setting('THEME', LATER)] });

		expect((await countUnsavedWork.execute()).accountSetting).toBe(0);
	});

	it('counts the games left to push and those the server refused', async () => {
		expect((await configure({ games: { pending: 2, rejected: 1 } }).execute()).game).toBe(3);
	});

	it('counts the positions left to push and those the server refused', async () => {
		const countUnsavedWork = configure({ positions: { pending: 1, rejected: 2 } });

		expect((await countUnsavedWork.execute()).position).toBe(3);
	});

	it('counts an imported library, which never leaves the device', async () => {
		expect((await configure({ puzzleSets: 2 }).execute()).library).toBe(2);
	});
});
