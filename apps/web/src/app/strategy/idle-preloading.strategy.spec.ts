import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IdlePreloadingStrategy } from '@app/strategy/idle-preloading.strategy';

describe('IdlePreloadingStrategy', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('leaves a route that could not be fetched for the next time', async () => {
		const strategy = TestBed.inject(IdlePreloadingStrategy);
		const load = () => throwError(() => new Error('offline'));

		await expect(firstValueFrom(strategy.preload({ path: 'play' }, load))).resolves.toBeNull();
	});

	it('does not fetch anything before the browser is idle', async () => {
		const strategy = TestBed.inject(IdlePreloadingStrategy);
		const load = vi.fn(() => of('play'));
		const preloaded = firstValueFrom(strategy.preload({ path: 'play' }, load));

		expect(load).not.toHaveBeenCalled();
		await expect(preloaded).resolves.toBe('play');
	});

	it('fetches the routes in the order they were asked for', async () => {
		const strategy = TestBed.inject(IdlePreloadingStrategy);
		const fetched: string[] = [];

		const load = (path: string) => () => {
			fetched.push(path);

			return of(path);
		};

		await Promise.all([
			firstValueFrom(strategy.preload({ path: 'play' }, load('play'))),
			firstValueFrom(strategy.preload({ path: 'training' }, load('training'))),
		]);

		expect(fetched).toEqual(['play', 'training']);
	});

	it('lets a route preload its own children while it is still being fetched', async () => {
		const strategy = TestBed.inject(IdlePreloadingStrategy);
		const child = () => strategy.preload({ path: 'new' }, () => of('new'));

		await expect(firstValueFrom(strategy.preload({ path: 'play' }, child))).resolves.toBe('new');
	});
});
