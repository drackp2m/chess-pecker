import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DatabaseUpgrade } from '@app/definition/database-upgrade.type';
import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n } from '@app/i18n';
import { IndexedDbConnection } from '@app/repository/indexed-db.connection';
import { NotificationService } from '@app/service/notification.service';
import { NotifyDatabaseUpgradeUseCase } from '@app/use-case/notify-database-upgrade.use-case';

interface NotifyOptions {
	readonly timeout?: number | null;
}

function configure() {
	const upgrade = signal<DatabaseUpgrade>({ status: 'idle' });
	const notifications = {
		notify: vi.fn((_message: TranslationRef, _options?: NotifyOptions) => 'notice-uuid'),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: IndexedDbConnection, useValue: { upgrade } },
			{ provide: NotificationService, useValue: notifications },
		],
	});

	TestBed.inject(NotifyDatabaseUpgradeUseCase);
	TestBed.tick();

	return { upgrade, notifications };
}

describe('NotifyDatabaseUpgradeUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('says nothing while the database has not been upgraded', () => {
		const { notifications } = configure();

		expect(notifications.notify).not.toHaveBeenCalled();
	});

	it('says nothing while the upgrade is still running', () => {
		const { upgrade, notifications } = configure();

		upgrade.set({ status: 'running', kind: 'data' });
		TestBed.tick();

		expect(notifications.notify).not.toHaveBeenCalled();
	});

	it('leaves a failed upgrade to the splash screen, which stays up to say so', () => {
		const { upgrade, notifications } = configure();

		upgrade.set({ status: 'failed', kind: 'data' });
		TestBed.tick();

		expect(notifications.notify).not.toHaveBeenCalled();
	});

	it('says the database was updated when only its structure changed', () => {
		const { upgrade, notifications } = configure();

		upgrade.set({ status: 'done', kind: 'schema', droppedFreePlayRuns: 0 });
		TestBed.tick();

		expect(notifications.notify).toHaveBeenCalledExactlyOnceWith({
			key: I18n.common.DATABASE_UPDATED,
		});
	});

	it('says the data was migrated when a migration went through the rows', () => {
		const { upgrade, notifications } = configure();

		upgrade.set({ status: 'done', kind: 'data', droppedFreePlayRuns: 0 });
		TestBed.tick();

		expect(notifications.notify).toHaveBeenCalledExactlyOnceWith({
			key: I18n.common.DATA_MIGRATED,
		});
	});

	it('counts the corrupt free-play runs it dropped, and stays until it is closed', () => {
		const { upgrade, notifications } = configure();

		upgrade.set({ status: 'done', kind: 'data', droppedFreePlayRuns: 2 });
		TestBed.tick();

		expect(notifications.notify).toHaveBeenCalledExactlyOnceWith(
			{ key: I18n.common.DATA_MIGRATED_DROPPED_RUNS, params: { count: 2 } },
			{ timeout: null },
		);
	});
});
