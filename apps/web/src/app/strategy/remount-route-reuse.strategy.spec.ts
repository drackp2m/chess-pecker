import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouteReuseStrategy, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { RemountRouteReuseStrategy } from '@app/strategy/remount-route-reuse.strategy';

@Component({ template: '' })
class BlankPage {}

const ROUTES: Routes = [
	{ path: 'game/:uuid', data: { remountOnUuid: true }, component: BlankPage },
	{ path: 'solve/:uuid', component: BlankPage },
];

async function isKept(from: string, to: string): Promise<boolean> {
	TestBed.configureTestingModule({
		providers: [
			provideRouter(ROUTES),
			{ provide: RouteReuseStrategy, useClass: RemountRouteReuseStrategy },
		],
	});

	const harness = await RouterTestingHarness.create();
	const before = await harness.navigateByUrl(from, BlankPage);

	return before === (await harness.navigateByUrl(to, BlankPage));
}

describe('RemountRouteReuseStrategy', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('builds the page again for another uuid', async () => {
		await expect(isKept('/game/1', '/game/2')).resolves.toBe(false);
	});

	it('keeps the page while the uuid is the same', async () => {
		await expect(isKept('/game/1', '/game/1?via=3')).resolves.toBe(true);
	});

	it('keeps the page of a route that does not ask for it', async () => {
		await expect(isKept('/solve/1', '/solve/2')).resolves.toBe(true);
	});
});
