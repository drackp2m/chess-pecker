import { Component, OnDestroy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouteReuseStrategy, Router, Routes, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ReturningPage } from '@app/definition/returning-page.interface';
import { SectionOutletDirective } from '@app/directive/section-outlet.directive';
import { SectionDeckService } from '@app/service/section-deck.service';
import { RemountRouteReuseStrategy } from '@app/strategy/remount-route-reuse.strategy';

const log: string[] = [];

@Component({ selector: 'app-games', template: '' })
class GamesComponent implements OnDestroy, ReturningPage {
	constructor() {
		log.push('games built');
	}

	onReturn(): void {
		log.push('games returned');
	}

	ngOnDestroy(): void {
		log.push('games destroyed');
	}
}

@Component({ selector: 'app-game', template: '' })
class GameComponent implements OnDestroy {
	ngOnDestroy(): void {
		log.push('game destroyed');
	}
}

@Component({
	imports: [SectionOutletDirective],
	template: '<div><ng-container appSectionOutlet /></div>',
})
class HostComponent {}

const ROUTES: Routes = [
	{ path: '', pathMatch: 'full', children: [] },
	{
		path: 'play',
		children: [
			{ path: 'games', data: { back: '/play' }, component: GamesComponent },
			{ path: 'game/:uuid', data: { back: '/play/games' }, component: GameComponent },
			{ path: '', children: [] },
		],
	},
	{ path: 'settings', children: [] },
];

async function setup() {
	TestBed.configureTestingModule({
		providers: [
			provideRouter(ROUTES),
			{ provide: RouteReuseStrategy, useClass: RemountRouteReuseStrategy },
		],
	});

	const router = TestBed.inject(Router);
	const deck = TestBed.inject(SectionDeckService);
	const fixture = TestBed.createComponent(HostComponent);
	const host = fixture.nativeElement as HTMLElement;

	const render = async () => {
		fixture.detectChanges();
		await fixture.whenStable();
	};

	const go = async (url: string) => {
		await router.navigateByUrl(url);
		await render();
	};

	await render();
	await go('/play');
	deck.settle();
	await go('/play/games');
	deck.finishTurn();
	await render();

	return { deck, host, router, go, render };
}

describe('SectionOutletDirective', () => {
	beforeEach(() => {
		log.length = 0;
		vi.stubGlobal('matchMedia', () => ({ matches: false }));
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.unstubAllGlobals();
	});

	it('takes the page underneath out of the document once it is covered', async () => {
		const { deck, host, go, render } = await setup();

		await go('/play/game/1');

		expect(host.querySelector<HTMLElement>('app-games')?.inert).toBe(true);

		deck.finishTurn();
		await render();

		expect(host.querySelector('app-games')).toBeNull();
		expect(log).toEqual(['games built']);
	});

	it('brings the same page back and lets go of the one on top', async () => {
		const { deck, host, go, render } = await setup();

		await go('/play/game/1');
		deck.finishTurn();
		await render();
		await go('/play/games');

		expect(host.querySelector<HTMLElement>('app-games')?.inert).toBe(false);
		expect(host.querySelector('app-game')).not.toBeNull();
		expect(log).toEqual(['games built', 'games returned']);

		deck.finishTurn();
		await render();

		expect(host.querySelector('app-game')).toBeNull();
		expect(log).toEqual(['games built', 'games returned', 'game destroyed']);
	});

	it('keeps nothing at the start of the section', async () => {
		const { deck, go, render } = await setup();

		await go('/play/game/1');
		await go('/play');
		deck.finishTurn();
		await render();

		expect(log).toContain('games destroyed');
		expect(log).toContain('game destroyed');
	});

	it('links to the page left behind until the slide to another section is over', async () => {
		const { deck, router, go, render } = await setup();

		await go('/settings');

		expect(deck.links()[1]?.toString()).toBe('/play/games');

		await router.navigateByUrl(deck.links()[1] ?? '');
		await render();

		expect(deck.index()).toBe(1);
		expect(log).toEqual(['games built', 'games returned']);
	});

	it('lets go of the section left behind once the slide is over', async () => {
		const { deck, go, render } = await setup();

		await go('/settings');
		deck.settle();
		await render();

		expect(deck.links()[1]).toBe('/play');
		expect(log).toEqual(['games built', 'games destroyed']);
	});
});
