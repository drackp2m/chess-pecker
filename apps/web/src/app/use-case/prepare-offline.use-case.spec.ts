import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { STOCKFISH_FILES } from '@app/definition/stockfish.constant';
import { PrepareOfflineUseCase } from '@app/use-case/prepare-offline.use-case';

interface Browser {
	readonly isInstalled?: boolean;
	readonly isPersisted?: boolean;
	readonly isControlled?: boolean;
	readonly cached?: readonly string[];
}

function configure(browser: Browser = {}) {
	const persist = vi.fn(() => Promise.resolve(true));
	const persisted = vi.fn(() => Promise.resolve(browser.isPersisted ?? false));
	const request = vi.fn((_file: string) => Promise.resolve(new Response()));
	const serviceWorker = Object.assign(new EventTarget(), {
		controller: false === browser.isControlled ? null : {},
	});
	const match = (file: string): Promise<Response | undefined> =>
		Promise.resolve(true === browser.cached?.includes(file) ? new Response() : undefined);

	vi.stubGlobal('matchMedia', () => ({ matches: browser.isInstalled ?? true }));
	vi.stubGlobal('navigator', {
		storage: { persist, persisted },
		serviceWorker,
	});
	vi.stubGlobal('caches', { match });
	vi.stubGlobal('fetch', request);

	return {
		persist,
		persisted,
		request,
		serviceWorker,
		useCase: TestBed.inject(PrepareOfflineUseCase),
	};
}

describe('PrepareOfflineUseCase', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('goes on when the browser refuses to say how it stores things', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { persisted, useCase } = configure();

		persisted.mockRejectedValueOnce(new Error('denied'));

		await expect(useCase.execute()).resolves.toBeUndefined();
		expect(logged).toHaveBeenCalled();
	});

	it.each([
		{ label: 'the app is not installed', browser: { isInstalled: false } },
		{ label: 'the storage is already kept', browser: { isPersisted: true } },
	])('does not ask to keep the storage when $label', async ({ browser }) => {
		const { persist, useCase } = configure(browser);

		await useCase.execute();

		expect(persist).not.toHaveBeenCalled();
	});

	it('asks to keep the storage of an installed app', async () => {
		const { persist, useCase } = configure();

		await useCase.execute();

		expect(persist).toHaveBeenCalledTimes(1);
	});

	it('waits on the first visit for the service worker that will store the engine', async () => {
		const { request, serviceWorker, useCase } = configure({ isControlled: false });
		const listen = vi.spyOn(serviceWorker, 'addEventListener');
		const execution = useCase.execute();

		await vi.waitFor(() => {
			expect(listen).toHaveBeenCalledTimes(1);
		});
		expect(request).not.toHaveBeenCalled();

		serviceWorker.dispatchEvent(new Event('controllerchange'));
		await execution;

		expect(request.mock.calls.map(([file]) => file)).toEqual(STOCKFISH_FILES);
	});

	it('downloads nothing that is already stored', async () => {
		const { request, useCase } = configure({ cached: STOCKFISH_FILES });

		await useCase.execute();

		expect(request).not.toHaveBeenCalled();
	});

	it('downloads the engine so the machine can play without network', async () => {
		const { request, useCase } = configure();

		await useCase.execute();

		expect(request.mock.calls.map(([file]) => file)).toEqual(STOCKFISH_FILES);
	});
});
