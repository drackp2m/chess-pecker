import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppComponent } from '@app/app.component';
import { ModalOutletComponent } from '@app/component/modal-outlet/modal-outlet.component';
import { SplashScreenComponent } from '@app/component/splash-screen/splash-screen.component';
import type { DatabaseUpgrade } from '@app/definition/database-upgrade.type';
import { IndexedDbConnection } from '@app/repository/indexed-db.connection';
import { PageLoadStore } from '@app/store/page-load.store';
import { SyncStore } from '@app/store/sync.store';

@Component({ selector: 'app-splash-screen', template: '' })
class SplashScreenStubComponent {}

@Component({ selector: 'app-modal-outlet', template: '' })
class ModalOutletStubComponent {}

function configure(isSynced: boolean, upgrade: DatabaseUpgrade = { status: 'idle' }) {
	const database = { upgrade: signal<DatabaseUpgrade>(upgrade) };
	const pageLoad = { isOpen: signal(false), isReady: signal(false), open: vi.fn() };

	TestBed.configureTestingModule({
		imports: [AppComponent],
		providers: [
			// The boot gate and nothing else: the real store drags the whole cycle behind it,
			// and the component only reads whether the gate is open.
			{ provide: SyncStore, useValue: { isReady: signal(isSynced) } },
			{ provide: IndexedDbConnection, useValue: database },
			{ provide: PageLoadStore, useValue: pageLoad },
		],
	});

	TestBed.overrideComponent(AppComponent, {
		remove: { imports: [SplashScreenComponent, ModalOutletComponent] },
		add: { imports: [SplashScreenStubComponent, ModalOutletStubComponent] },
	});

	return { database, pageLoad, fixture: TestBed.createComponent(AppComponent) };
}

describe('AppComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('should create the app', () => {
		const { fixture } = configure(true);

		expect(fixture.componentInstance).toBeTruthy();
	});

	it(`should have the 'chesspecker' title`, () => {
		const { fixture } = configure(true);

		expect(fixture.componentInstance.title).toBe('chesspecker');
	});
});

describe('AppComponent boot gate', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('keeps the pages closed while the sync is not ready', () => {
		const { pageLoad, fixture } = configure(false);

		fixture.detectChanges();

		expect(pageLoad.open).not.toHaveBeenCalled();
	});

	it('keeps the pages closed while the data migrates, even with the sync ready', () => {
		const { pageLoad, fixture } = configure(true, { status: 'running', kind: 'data' });

		fixture.detectChanges();

		expect(pageLoad.open).not.toHaveBeenCalled();
	});

	it('keeps the pages closed when the upgrade failed', () => {
		const { pageLoad, fixture } = configure(true, { status: 'failed', kind: 'schema' });

		fixture.detectChanges();

		expect(pageLoad.open).not.toHaveBeenCalled();
	});

	it('opens the pages once the sync is ready and nothing migrates', () => {
		const { pageLoad, fixture } = configure(true);

		fixture.detectChanges();

		expect(pageLoad.open).toHaveBeenCalledTimes(1);
	});

	it('opens the pages as soon as the migration ends', () => {
		const { database, pageLoad, fixture } = configure(true, { status: 'running', kind: 'data' });

		fixture.detectChanges();
		database.upgrade.set({ status: 'done', kind: 'data', droppedFreePlayRuns: 0 });
		fixture.detectChanges();

		expect(pageLoad.open).toHaveBeenCalledTimes(1);
	});
});
