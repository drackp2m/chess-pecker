import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SessionStatus } from '@app/definition/session-status.type';
import { SyncPhase } from '@app/definition/sync-phase.type';
import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { SyncReport } from '@app/definition/sync-progress.type';
import { I18n } from '@app/i18n';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';
import { SyncStore } from '@app/store/sync.store';
import { PushAllUseCase } from '@app/use-case/sync/push-all.use-case';
import { RunSyncUseCase } from '@app/use-case/sync/run-sync.use-case';

type CycleRun = (report: SyncReport) => Promise<SyncPhase>;

function never<T>(): Promise<T> {
	return new Promise<T>(() => undefined);
}

function configure(
	execute: CycleRun,
	isOutdated: WritableSignal<boolean> = signal(false),
	status: WritableSignal<SessionStatus> = signal('anonymous'),
): SyncStore {
	TestBed.configureTestingModule({
		providers: [
			SyncStore,
			{ provide: ApiSdkService, useValue: { isOutdated } },
			{ provide: RunSyncUseCase, useValue: { execute: vi.fn(execute) } },
			{ provide: PushAllUseCase, useValue: { execute: vi.fn() } },
			{
				provide: SessionStore,
				useValue: { isAuthenticated: () => false, status },
			},
		],
	});

	return TestBed.inject(SyncStore);
}

describe('SyncStore', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('opens the gate when the pass ends with the server refusing', async () => {
		const store = configure(() => Promise.resolve('failed'));

		await store.start();

		expect(store.isReady()).toBe(true);
		expect(store.phase()).toBe('failed');
	});

	it('opens the gate when the pass ends without network', async () => {
		const store = configure(() => Promise.resolve('offline'));

		await store.start();

		expect(store.isReady()).toBe(true);
		expect(store.phase()).toBe('offline');
	});

	it('opens the gate on its own when the pass never comes back', async () => {
		const store = configure(() => never<SyncPhase>());

		const ready = store.start();

		await vi.advanceTimersByTimeAsync(SyncPolicy.startupTimeoutMs);
		await ready;

		expect(store.isReady()).toBe(true);
		expect(store.phase()).toBe('idle');
	});

	it('opens the gate as soon as nothing is left to download', async () => {
		const store = configure(async (report) => {
			await Promise.resolve();
			report({ phase: 'pulling', isReplicaComplete: true });

			return never<SyncPhase>();
		});

		await store.start();

		expect(store.isReady()).toBe(true);
		expect(store.isSyncing()).toBe(true);
	});

	it('says it is downloading exercises only while the catalogue comes down', async () => {
		let finish: ((phase: SyncPhase) => void) | undefined;
		let progress: SyncReport | undefined;

		const store = configure((report) => {
			progress = report;
			report({ phase: 'checking' });

			return new Promise<SyncPhase>((resolve) => {
				finish = resolve;
			});
		});

		const pass = store.sync();

		expect(store.phaseLabel()).toBe(I18n.common.SYNC_CHECKING);

		progress?.({ catalogDone: 500, catalogTotal: 20000 });

		expect(store.isDownloadingCatalog()).toBe(true);
		expect(store.phaseLabel()).toBe(I18n.common.SYNC_CATALOG_PULLING);

		finish?.('ready');
		await pass;

		expect(store.isDownloadingCatalog()).toBe(false);
		expect(store.phaseLabel()).toBe(I18n.common.LOADING);
	});

	it('opens the gate when the pass breaks instead of ending in a phase', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const store = configure(() => Promise.reject(new Error('the local database is closed')));

		await store.start();

		expect(store.isReady()).toBe(true);
		expect(store.phase()).toBe('failed');
		expect(store.error()).toEqual({ key: I18n.common.SYNC_FAILED });
		expect(logged).toHaveBeenCalled();
	});

	it('lets everything that was waiting through with a single opening', async () => {
		const store = configure(() => Promise.resolve('ready'));
		const first = store.whenReady();
		const second = store.whenReady();

		void store.sync();

		await Promise.all([first, second]);

		expect(store.isReady()).toBe(true);
	});

	it('leaves the first pass to the boot when there is no session', () => {
		const store = configure(() => Promise.resolve('ready'));
		const run = vi.spyOn(TestBed.inject(RunSyncUseCase), 'execute');

		store.watch();
		TestBed.tick();

		expect(run).not.toHaveBeenCalled();
	});

	it('runs a pass when a server that did not answer comes back without a session', async () => {
		const status = signal<SessionStatus>('unreachable');
		const store = configure(() => Promise.resolve('ready'), signal(false), status);
		const run = vi.spyOn(TestBed.inject(RunSyncUseCase), 'execute');

		store.watch();
		TestBed.tick();
		status.set('unknown');
		TestBed.tick();

		expect(run).not.toHaveBeenCalled();

		status.set('anonymous');
		TestBed.tick();
		await store.whenReady();

		expect(run).toHaveBeenCalledTimes(1);
	});

	it('takes the counts of whoever leaves, but not the open gate', async () => {
		const store = configure((report) => {
			report({ pending: 3, uploaded: 2 });

			return Promise.resolve('ready');
		});

		await store.start();

		expect(store.pending()).toBe(3);
		expect(store.lastSyncedAt()).not.toBeNull();

		store.reset();

		expect(store.isReady()).toBe(true);
		expect(store.pending()).toBe(0);
		expect(store.uploaded()).toBe(0);
		expect(store.lastSyncedAt()).toBeNull();
		await expect(store.whenReady()).resolves.toBeUndefined();
	});

	it('is outdated when the summary finds the server on a newer model', async () => {
		const store = configure((report) => {
			report({ canPush: false });

			return Promise.resolve('ready');
		});

		expect(store.isOutdated()).toBe(false);

		await store.start();

		expect(store.isOutdated()).toBe(true);
	});

	it('is outdated once any write meets a server on a newer model', () => {
		const isOutdated = signal(false);
		const store = configure(() => Promise.resolve('ready'), isOutdated);

		isOutdated.set(true);

		expect(store.isOutdated()).toBe(true);
	});

	it('uploads nothing before a wipe once it is outdated', async () => {
		const store = configure(() => Promise.resolve('ready'), signal(true));
		const push = vi.spyOn(TestBed.inject(PushAllUseCase), 'execute');

		await store.flush();

		expect(push).not.toHaveBeenCalled();
	});
});
