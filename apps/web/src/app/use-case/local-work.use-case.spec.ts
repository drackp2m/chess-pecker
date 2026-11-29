import { TestBed } from '@angular/core/testing';
import type { SyncEntity } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MatchPhase } from '@app/definition/match.type';
import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { Setting } from '@app/model/setting.model';
import { BookmarkLocalRepository } from '@app/repository/bookmark-local.repository';
import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import {
	LocalDataRepository,
	NO_UNSAVED,
	UnsavedByEntity,
	UnsavedCount,
} from '@app/repository/local-data.repository';
import { MatchRepository } from '@app/repository/match.repository';
import { SettingRepository } from '@app/repository/setting.repository';
import { LocalWorkUseCase } from '@app/use-case/local-work.use-case';

const EARLIER = new Date('2026-11-01T10:00:00.000Z');
const LATER = new Date('2026-11-02T10:00:00.000Z');

const NOTHING_UNSAVED: UnsavedByEntity = Object.fromEntries(
	SYNC_ENTITIES.map((entity): readonly [SyncEntity, UnsavedCount] => [entity, NO_UNSAVED]),
) as UnsavedByEntity;

interface Options {
	readonly training?: UnsavedByEntity;
	readonly bookmarks?: readonly BookmarkRow[];
	readonly settings?: readonly Setting[];
	readonly match?: MatchPhase;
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
					countPuzzleSets: () => Promise.resolve(options.puzzleSets ?? 0),
				},
			},
			{
				provide: BookmarkLocalRepository,
				useValue: { readAll: () => Promise.resolve(options.bookmarks ?? []) },
			},
			{
				provide: SettingRepository,
				useValue: { findAll: () => Promise.resolve(options.settings ?? []) },
			},
			{
				provide: MatchRepository,
				useValue: {
					read: () =>
						Promise.resolve(undefined === options.match ? undefined : { status: options.match }),
				},
			},
		],
	});

	return TestBed.inject(LocalWorkUseCase);
}

describe('LocalWorkUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('finds nothing to lose on an empty device', async () => {
		const localWork = configure();

		expect(await localWork.countUnsaved()).toEqual({
			training: 0,
			bookmark: 0,
			accountSetting: 0,
			match: 0,
			library: 0,
		});
		expect(await localWork.hasUnsaved()).toBe(false);
	});

	it('counts every training table, pending or refused', async () => {
		const localWork = configure({
			training: {
				...NOTHING_UNSAVED,
				training: { pending: 1, rejected: 0 },
				attempt: { pending: 2, rejected: 3 },
			},
		});

		expect((await localWork.countUnsaved()).training).toBe(6);
	});

	it('counts only the bookmarks the server has not acknowledged', async () => {
		const localWork = configure({ bookmarks: [bookmark(), bookmark(LATER), bookmark(EARLIER)] });

		expect((await localWork.countUnsaved()).bookmark).toBe(2);
	});

	it('counts the account settings left to push, and not the device ones', async () => {
		const localWork = configure({
			settings: [setting('THEME'), setting('OWNER')],
		});

		expect((await localWork.countUnsaved()).accountSetting).toBe(1);
	});

	it('leaves out an account setting the server already holds', async () => {
		const localWork = configure({ settings: [setting('THEME', LATER)] });

		expect(await localWork.hasUnsaved()).toBe(false);
	});

	it('counts a match still being played', async () => {
		expect((await configure({ match: 'playing' }).countUnsaved()).match).toBe(1);
	});

	it('leaves out a match that is over', async () => {
		expect((await configure({ match: 'checkmate' }).countUnsaved()).match).toBe(0);
	});

	it('counts an imported library, which never leaves the device', async () => {
		const localWork = configure({ puzzleSets: 2 });

		expect((await localWork.countUnsaved()).library).toBe(2);
		expect(await localWork.hasUnsaved()).toBe(true);
	});

	it('says there is something to lose when it cannot count', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const localWork = configure({ countFails: true });

		expect(await localWork.hasUnsaved()).toBe(true);
		expect(logged).toHaveBeenCalled();

		logged.mockRestore();
	});
});
