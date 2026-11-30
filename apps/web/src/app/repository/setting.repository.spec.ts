import { TestBed } from '@angular/core/testing';
import type { AuthUser } from '@chesspecker/api-definitions';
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
import { beforeEach, describe, expect, it } from 'vitest';

import { Setting } from '@app/model/setting.model';
import { SettingRepository } from '@app/repository/setting.repository';

const OLD = new Date('2026-08-01T10:00:00.000Z');
const NEW = new Date('2026-08-03T10:00:00.000Z');

const ada: AuthUser = { uuid: 'uuid-ada', username: 'ada', role: 'registered' };

const bob: AuthUser = { uuid: 'uuid-bob', username: 'bob', role: 'registered' };

function configure(): SettingRepository {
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

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({ providers: [SettingRepository] });

	return TestBed.inject(SettingRepository);
}

function lift(isEnabled: boolean, updatedAt: Date, syncedAt?: Date): Setting {
	const setting = new Setting({
		type: 'MOVE_LIFT',
		payload: isEnabled,
		...(undefined === syncedAt ? {} : { syncedAt }),
	});

	return Object.assign(setting, { updatedAt });
}

describe('SettingRepository', () => {
	let repository: SettingRepository;

	beforeEach(() => {
		repository = configure();
	});

	it('reads back the date the account acknowledged a row at', async () => {
		await repository.upsert('setting', lift(false, NEW, NEW));

		const found = await repository.find('setting', 'MOVE_LIFT');

		expect(found).toBeInstanceOf(Setting);
		expect(found?.syncedAt).toStrictEqual(NEW);
	});

	describe('the device owner', () => {
		it('reads nothing on a device nobody has claimed', async () => {
			expect(await repository.findOwner()).toBeUndefined();
		});

		it('remembers the account this device belongs to, and nothing else of it', async () => {
			await repository.upsertOwner(ada);

			expect(await repository.findOwner()).toStrictEqual({ uuid: 'uuid-ada', username: 'ada' });
		});

		it('rewrites the stamp in place when another account takes the device over', async () => {
			await repository.upsertOwner(ada);

			const first = await repository.find('setting', 'OWNER');

			await repository.upsertOwner(bob);

			const second = await repository.find('setting', 'OWNER');

			expect(second?.uuid).toBe(first?.uuid);
			expect(await repository.findOwner()).toStrictEqual({ uuid: 'uuid-bob', username: 'bob' });
		});
	});

	describe('inside a transaction', () => {
		it('writes nothing when the work fails halfway', async () => {
			const work = repository.transaction(['setting'], 'readwrite', async (transaction) => {
				await transaction.table('setting').upsert(lift(false, NEW));

				throw new Error('halfway');
			});

			await expect(work).rejects.toThrow('halfway');
			expect(await repository.find('setting', 'MOVE_LIFT')).toBeUndefined();
		});

		it('hands the rows back as settings too', async () => {
			await repository.upsert('setting', lift(true, OLD));

			const found = await repository.transaction(['setting'], 'readonly', (transaction) =>
				transaction.table('setting').find('MOVE_LIFT'),
			);

			expect(found).toBeInstanceOf(Setting);
			expect(found?.payload).toBe(true);
		});
	});
});
