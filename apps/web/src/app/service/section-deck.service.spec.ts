import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SectionDeckService } from '@app/service/section-deck.service';

@Component({ template: '' })
class BlankPage {}

const ROUTES: Routes = [
	{ path: '', pathMatch: 'full', children: [] },
	{ path: 'login', component: BlankPage },
	{
		path: 'play',
		children: [
			{ path: 'new', component: BlankPage },
			{ path: '', children: [] },
		],
	},
	{ path: 'settings', children: [] },
];

async function setup(prefersReducedMotion = false) {
	vi.stubGlobal('matchMedia', () => ({ matches: prefersReducedMotion }));
	TestBed.configureTestingModule({ providers: [provideRouter(ROUTES)] });

	const deck = TestBed.inject(SectionDeckService);
	const harness = await RouterTestingHarness.create('/');

	return { deck, harness };
}

describe('SectionDeckService', () => {
	beforeEach(() => {
		TestBed.resetTestingModule();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('has no active section on an inner page, which stays in the column of its section', async () => {
		const { deck, harness } = await setup();

		await harness.navigateByUrl('/play/new');

		expect(deck.index()).toBe(1);
		expect(deck.active()).toBeUndefined();
	});

	it('stays in its column on a page outside the menu', async () => {
		const { deck, harness } = await setup();

		await harness.navigateByUrl('/settings');
		await harness.navigateByUrl('/login');

		expect(deck.index()).toBe(4);
		expect(deck.active()).toBeUndefined();
	});

	it('does not slide inside a section', async () => {
		const { deck, harness } = await setup();

		await harness.navigateByUrl('/play');
		deck.settle();
		await harness.navigateByUrl('/play/new');

		expect(deck.isSliding()).toBe(false);
	});

	it('does not slide with reduced motion', async () => {
		const { deck, harness } = await setup(true);

		await harness.navigateByUrl('/settings');

		expect(deck.active()).toBe('settings');
		expect(deck.isSliding()).toBe(false);
	});

	it('slides to another section until it settles', async () => {
		const { deck, harness } = await setup();

		await harness.navigateByUrl('/play');

		expect(deck.active()).toBe('play');
		expect(deck.isSliding()).toBe(true);

		deck.settle();

		expect(deck.isSliding()).toBe(false);
	});

	it('turns the page inside a section, forward and back', async () => {
		const { deck, harness } = await setup();

		await harness.navigateByUrl('/play');
		await harness.navigateByUrl('/play/new');

		expect(deck.turn()?.direction).toBe('forward');
		expect(deck.coveredColumns()).toEqual([]);

		deck.finishTurn();

		expect(deck.coveredColumns()).toEqual([1]);

		await harness.navigateByUrl('/play');

		expect(deck.turn()?.direction).toBe('back');
		expect(deck.coveredColumns()).toEqual([]);
	});

	it('does not turn the page with reduced motion', async () => {
		const { deck, harness } = await setup(true);

		await harness.navigateByUrl('/play');
		await harness.navigateByUrl('/play/new');

		expect(deck.turn()).toBeNull();
		expect(deck.coveredColumns()).toEqual([1]);
	});
});
