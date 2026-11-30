import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SettingTypeKey } from '@app/definition/model/setting/setting-type.enum';
import { SyncPull, SyncPush } from '@app/definition/sync-transfer.type';
import { Setting } from '@app/model/setting.model';
import { SettingRepository } from '@app/repository/setting.repository';
import { NotificationService } from '@app/service/notification.service';
import { SessionStore } from '@app/store/session.store';
import { SettingStore } from '@app/store/setting.store';
import { PullSettingsUseCase } from '@app/use-case/sync/pull-settings.use-case';
import { PushSettingsUseCase } from '@app/use-case/sync/push-settings.use-case';

const OLD = new Date('2026-08-01T10:00:00.000Z');
const NEW = new Date('2026-08-02T10:00:00.000Z');

interface Options {
	readonly load?: () => Promise<Setting[]>;
	readonly pull?: () => Promise<SyncPull<Setting>>;
	readonly authenticated?: boolean;
}

function stored(type: SettingTypeKey, payload: unknown, updatedAt: Date): Setting {
	return Object.assign(new Setting({ type, payload: payload as never }), { updatedAt });
}

function deferred<T>() {
	let resolve: (value: T) => void = () => undefined;
	const promise = new Promise<T>((settle) => {
		resolve = settle;
	});

	return { promise, resolve };
}

async function flush(): Promise<void> {
	for (let index = 0; 20 > index; index++) {
		TestBed.tick();
		await Promise.resolve();
	}
}

function configure(options: Options = {}) {
	const repository = {
		isUpgradeBlocked: signal(false),
		list: vi.fn(() => options.load?.() ?? Promise.resolve([])),
		upsert: vi.fn((_store: string, item: Setting) => Promise.resolve(item)),
	};
	const pull = {
		execute: vi.fn(() => options.pull?.() ?? Promise.resolve({ rows: [], isChanged: false })),
	};
	const push = {
		execute: vi.fn((_settings: readonly Setting[]): Promise<SyncPush<Setting>> =>
			Promise.resolve({ settled: [], isChanged: false }),
		),
	};
	const notifications = { notify: vi.fn(() => 'notification'), dismiss: vi.fn() };
	const isAuthenticated = signal(options.authenticated ?? false);

	TestBed.configureTestingModule({
		providers: [
			{ provide: SettingRepository, useValue: repository },
			{ provide: PullSettingsUseCase, useValue: pull },
			{ provide: PushSettingsUseCase, useValue: push },
			{ provide: SessionStore, useValue: { isAuthenticated } },
			{ provide: NotificationService, useValue: notifications },
		],
	});

	return {
		repository,
		pull,
		push,
		notifications,
		session: isAuthenticated,
		store: TestBed.inject(SettingStore),
	};
}

function payloadOf(settings: readonly Setting[] | null, type: SettingTypeKey): unknown {
	return settings?.find((setting) => type === setting.type)?.payload;
}

describe('SettingStore', () => {
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	describe('loading from the device', () => {
		it('hands nothing to the readers until the device rows are read', () => {
			const { store } = configure({ load: () => deferred<Setting[]>().promise });

			expect(store.arrived()).toBeNull();
			expect(store.isLoading()).toBe(true);
		});

		it('hands the device rows to the readers once they are read', async () => {
			const rows = [stored('MOVE_ANIMATION', 'always', OLD), stored('MOVE_LIFT', false, OLD)];
			const { store } = configure({ load: () => Promise.resolve(rows) });

			await flush();

			expect(store.arrived()).toStrictEqual(rows);
			expect(store.settingEntities()).toStrictEqual(rows);
			expect(store.isLoading()).toBe(false);
		});

		it('hands the readers an empty list when the device rows cannot be read', async () => {
			const { store, notifications } = configure({
				load: () => Promise.reject(new Error('the database is closed')),
			});

			await flush();

			expect(store.arrived()).toStrictEqual([]);
			expect(store.isLoading()).toBe(false);
			expect(notifications.notify).toHaveBeenCalledTimes(1);
		});
	});

	describe('pulling the account', () => {
		it('hands the readers the account settings when a session opens', async () => {
			const pulled = [stored('MOVE_ANIMATION', 'always', NEW), stored('MOVE_LIFT', false, NEW)];
			const { store, pull, session } = configure({
				pull: () => Promise.resolve({ rows: pulled, isChanged: true }),
			});

			await flush();

			expect(store.arrived()).toStrictEqual([]);
			expect(pull.execute).not.toHaveBeenCalled();

			session.set(true);
			await flush();

			expect(pull.execute).toHaveBeenCalledTimes(1);
			expect(payloadOf(store.arrived(), 'MOVE_ANIMATION')).toBe('always');
			expect(payloadOf(store.arrived(), 'MOVE_LIFT')).toBe(false);
			expect(store.settingEntities()).toStrictEqual(pulled);
		});

		it('pulls again when the session comes back after it expired', async () => {
			const { pull, session } = configure({ authenticated: true });

			await flush();

			session.set(false);
			await flush();

			session.set(true);
			await flush();

			expect(pull.execute).toHaveBeenCalledTimes(2);
		});

		it('pulls only once for as long as the same session lasts', async () => {
			const { pull } = configure({ authenticated: true });

			await flush();
			await flush();

			expect(pull.execute).toHaveBeenCalledTimes(1);
		});

		it('waits for the device rows before pulling', async () => {
			const load = deferred<Setting[]>();
			const { pull } = configure({ load: () => load.promise, authenticated: true });

			await flush();

			expect(pull.execute).not.toHaveBeenCalled();

			load.resolve([]);
			await flush();

			expect(pull.execute).toHaveBeenCalledTimes(1);
		});

		it('leaves the readers alone when the account changed nothing here', async () => {
			const rows = [stored('MOVE_LIFT', false, OLD)];
			const { store } = configure({
				load: () => Promise.resolve(rows),
				pull: () => Promise.resolve({ rows: [stored('MOVE_LIFT', false, OLD)], isChanged: false }),
				authenticated: true,
			});

			await flush();

			expect(store.arrived()).toBe(rows);
		});

		it('keeps the device settings when the account cannot be read', async () => {
			const rows = [stored('MOVE_LIFT', false, OLD)];
			const { store, pull } = configure({
				load: () => Promise.resolve(rows),
				pull: () => Promise.reject(new Error('offline')),
				authenticated: true,
			});

			await flush();

			expect(pull.execute).toHaveBeenCalledTimes(1);
			expect(store.arrived()).toBe(rows);
			expect(store.settingEntities()).toStrictEqual(rows);
		});
	});

	describe('save', () => {
		it('stores the change on the device and uploads it', async () => {
			const { store, repository, push } = configure({ authenticated: true });
			const lift = stored('MOVE_LIFT', false, NEW);

			await flush();
			store.save(lift);
			await flush();

			expect(repository.upsert).toHaveBeenCalledWith('setting', lift);
			expect(push.execute).toHaveBeenCalledWith([lift]);
			expect(store.settingEntities()).toStrictEqual([lift]);
		});

		it('does not hand the readers their own change back', async () => {
			const { store, push } = configure();
			const lift = stored('MOVE_LIFT', false, NEW);

			await flush();

			const settled = Object.assign(stored('MOVE_LIFT', false, NEW), { syncedAt: NEW });
			const before = store.arrived();

			push.execute.mockResolvedValueOnce({ settled: [settled], isChanged: false });
			store.save(lift);
			await flush();

			expect(store.arrived()).toBe(before);
		});

		it('hands the readers the value the account kept when it was newer', async () => {
			const { store, push } = configure({ authenticated: true });
			const lift = stored('MOVE_LIFT', false, OLD);
			const kept = stored('MOVE_LIFT', true, NEW);

			push.execute.mockResolvedValueOnce({ settled: [kept], isChanged: true });

			await flush();
			store.save(lift);
			await flush();

			expect(payloadOf(store.arrived(), 'MOVE_LIFT')).toBe(true);
			expect(store.settingEntities()).toStrictEqual([kept]);
		});
	});

	describe('reset', () => {
		const DEVICE_ROWS = [
			stored('LAST_SEEN_VERSION', '1.0.0', OLD),
			stored('INTRO', { step: 3, isCompleted: true }, OLD),
		];
		const ACCOUNT_ROWS = [
			stored('THEME', 'dark', OLD),
			stored('LANGUAGE', 'en-GB', OLD),
			stored('OWNER', { uuid: 'uuid-ada', username: 'ada' }, OLD),
		];
		const loadAll = () => Promise.resolve([...ACCOUNT_ROWS, ...DEVICE_ROWS]);

		it('forgets what logging out wiped and keeps the settings of the device', async () => {
			const { store } = configure({ load: loadAll });

			await flush();
			store.reset();

			expect(store.settingEntities()).toStrictEqual(DEVICE_ROWS);
		});

		it('hands the readers what is left, so each one falls back on its default', async () => {
			const { store } = configure({ load: loadAll });

			await flush();
			store.reset();

			expect(store.arrived()).toStrictEqual(DEVICE_ROWS);
			expect(payloadOf(store.arrived(), 'THEME')).toBeUndefined();
			expect(payloadOf(store.arrived(), 'LANGUAGE')).toBeUndefined();
		});

		it('brings the settings of the next account once its session opens', async () => {
			const theirs = [stored('THEME', 'light', NEW)];
			const { store, pull, session } = configure({
				load: () => Promise.resolve(ACCOUNT_ROWS),
				authenticated: true,
			});

			await flush();
			session.set(false);
			await flush();
			store.reset();

			pull.execute.mockResolvedValueOnce({ rows: theirs, isChanged: true });
			session.set(true);
			await flush();

			expect(pull.execute).toHaveBeenCalledTimes(2);
			expect(store.arrived()).toStrictEqual(theirs);
		});
	});
});
