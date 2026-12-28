import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { BoardTextureComponent } from '@app/component/board-texture/board-texture.component';
import { BoardSeedMode } from '@app/definition/board-seed.constant';
import { BoardAppearanceService } from '@app/service/board-appearance.service';

const SETTING_SEED = 5;

const GAME_SEED = 9;

function mount(mode: BoardSeedMode, gameSeed?: number): ComponentFixture<BoardTextureComponent> {
	TestBed.configureTestingModule({
		providers: [
			{
				provide: BoardAppearanceService,
				useValue: {
					boardMaterial: signal('wood'),
					isPatternWhole: signal(false),
					boardSeedMode: signal(mode),
					boardSeed: signal(SETTING_SEED),
				},
			},
		],
	});

	const fixture = TestBed.createComponent(BoardTextureComponent);

	fixture.componentRef.setInput('gameSeed', gameSeed);
	fixture.detectChanges();

	return fixture;
}

describe('BoardTextureComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lays out every board alike when the seed is the one of the setting', () => {
		expect(mount('fixed', GAME_SEED).componentInstance.seed()).toBe(SETTING_SEED);
	});

	it('lays out each game its own way when it brings a seed', () => {
		expect(mount('game', GAME_SEED).componentInstance.seed()).toBe(GAME_SEED);
	});

	it('falls back to the seed of the setting for a board with no game', () => {
		expect(mount('game').componentInstance.seed()).toBe(SETTING_SEED);
	});

	it('draws a seed again when another game or exercise is opened on the same board', () => {
		const fixture = mount('load', GAME_SEED);
		const drawn = fixture.componentInstance.seed();

		fixture.detectChanges();

		expect(fixture.componentInstance.seed()).toBe(drawn);

		fixture.componentRef.setInput('gameSeed', GAME_SEED + 1);
		fixture.detectChanges();

		expect(fixture.componentInstance.seed()).not.toBe(drawn);
	});
});
