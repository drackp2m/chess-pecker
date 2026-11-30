import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ModalStore } from '@app/store/modal.store';
import { SessionStore } from '@app/store/session.store';
import { SyncStore } from '@app/store/sync.store';
import { DiscardLocalDataUseCase } from '@app/use-case/discard-local-data.use-case';
import { HasUnsavedWorkUseCase } from '@app/use-case/has-unsaved-work.use-case';
import { LogoutUseCase } from '@app/use-case/logout.use-case';

interface Options {
	readonly hasUnsaved?: boolean;
	readonly answer?: boolean;
	readonly loggedOut?: boolean;
	readonly flushHangs?: boolean;
}

const NEVER_ANSWERS_MS = 10 * 60 * 1000;

function configure(options: Options = {}) {
	const order: string[] = [];
	const hasUnsavedWork = {
		execute: vi.fn(() => Promise.resolve(options.hasUnsaved ?? false)),
	};
	const modalStore = {
		open: vi.fn(() => Promise.resolve({ instance: { onClose$: of(options.answer ?? false) } })),
	};
	const sessionStore = {
		logout: vi.fn(() => {
			order.push('logout');

			return Promise.resolve(options.loggedOut ?? true);
		}),
	};
	const syncStore = {
		flush: vi.fn(() => {
			order.push('flush');

			return true === options.flushHangs ? new Promise<void>(() => undefined) : Promise.resolve();
		}),
	};
	const discard = {
		execute: vi.fn(() => {
			order.push('discard');

			return Promise.resolve();
		}),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: HasUnsavedWorkUseCase, useValue: hasUnsavedWork },
			{ provide: ModalStore, useValue: modalStore },
			{ provide: SessionStore, useValue: sessionStore },
			{ provide: SyncStore, useValue: syncStore },
			{ provide: DiscardLocalDataUseCase, useValue: discard },
		],
	});

	return {
		hasUnsavedWork,
		modalStore,
		sessionStore,
		syncStore,
		discard,
		order,
		logout: TestBed.inject(LogoutUseCase),
	};
}

describe('LogoutUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('pushes what is waiting before asking anything', async () => {
		const { logout, order } = configure();

		expect(await logout.execute()).toBe(true);
		expect(order).toEqual(['flush', 'logout', 'discard']);
	});

	it('closes without a word when the push emptied the device', async () => {
		const { logout, modalStore } = configure();

		expect(await logout.execute()).toBe(true);
		expect(modalStore.open).not.toHaveBeenCalled();
	});

	it('warns about what the push could not take up', async () => {
		const { logout, modalStore } = configure({ hasUnsaved: true, answer: true });

		expect(await logout.execute()).toBe(true);
		expect(modalStore.open).toHaveBeenCalledTimes(1);
	});

	it('keeps the session and the data when the warning is turned down', async () => {
		const { logout, sessionStore, discard } = configure({ hasUnsaved: true, answer: false });

		expect(await logout.execute()).toBe(false);
		expect(sessionStore.logout).not.toHaveBeenCalled();
		expect(discard.execute).not.toHaveBeenCalled();
	});

	it('leaves the device as it was when the API could not close the session', async () => {
		const { logout, discard } = configure({ loggedOut: false });

		expect(await logout.execute()).toBe(false);
		expect(discard.execute).not.toHaveBeenCalled();
	});

	it('still closes when the wipe fails, because the session is already gone', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { logout, discard } = configure();

		discard.execute.mockRejectedValueOnce(new Error('database closed'));

		expect(await logout.execute()).toBe(true);
		expect(logged).toHaveBeenCalled();

		logged.mockRestore();
	});
});

describe('LogoutUseCase, when the last push never comes back', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('does not hang when the last push never comes back', async () => {
		const { logout, sessionStore } = configure({ flushHangs: true });
		const closing = logout.execute();

		await vi.advanceTimersByTimeAsync(NEVER_ANSWERS_MS);

		await vi.waitFor(() => {
			expect(sessionStore.logout).toHaveBeenCalledTimes(1);
		});
		await expect(closing).resolves.toBe(true);
	});

	it('still warns about what was left behind after giving up on the push', async () => {
		const { logout, hasUnsavedWork, modalStore } = configure({
			flushHangs: true,
			hasUnsaved: true,
			answer: true,
		});

		void logout.execute();
		await vi.advanceTimersByTimeAsync(NEVER_ANSWERS_MS);

		await vi.waitFor(() => {
			expect(modalStore.open).toHaveBeenCalledTimes(1);
		});
		expect(hasUnsavedWork.execute).toHaveBeenCalledTimes(1);
	});
});
