import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BoardTextureComponent } from '@app/component/board-texture/board-texture.component';
import { BoardColorId } from '@app/definition/board-color.constant';
import { BoardSeedMode } from '@app/definition/board-seed.constant';
import { Theme } from '@app/definition/service/theme.type';
import { BoardAppearanceService } from '@app/service/board-appearance.service';
import { BoardHighlightService } from '@app/service/board-highlight.service';
import { BoardPainterService } from '@app/service/board-painter.service';
import { ThemeService } from '@app/service/theme.service';

const SETTING_SEED = 5;

const GAME_SEED = 9;

const SIDE = 800;

const boardColor = signal<BoardColorId>('material');

const activeTheme = signal<Theme>('light');

const COLORS: readonly string[] = ['rgb(1 2 3)', 'rgb(4 5 6)'];

const highlightColors = signal(COLORS);

const isHighlightShown = signal(true);

const paint = vi.fn<BoardPainterService['paint']>();

class ResizeObserverStub {
	constructor(private readonly callback: ResizeObserverCallback) {}

	observe(): void {
		const entry = { contentRect: { width: SIDE, height: SIDE } } as ResizeObserverEntry;

		this.callback([entry], this as unknown as ResizeObserver);
	}

	disconnect(): void {
		return undefined;
	}
}

function mount(
	mode: BoardSeedMode,
	gameSeed?: number,
	isAvailable = true,
): ComponentFixture<BoardTextureComponent> {
	TestBed.configureTestingModule({
		providers: [
			{
				provide: BoardAppearanceService,
				useValue: {
					boardMaterial: signal('wood'),
					boardColor,
					isPatternWhole: signal(false),
					boardSeedMode: signal(mode),
					boardSeed: signal(SETTING_SEED),
					isHighlightShown,
				},
			},
			{
				provide: BoardPainterService,
				useValue: { isAvailable: signal(isAvailable), paint },
			},
			{
				provide: BoardHighlightService,
				useValue: { colors: highlightColors },
			},
			{
				provide: ThemeService,
				useValue: { activeTheme },
			},
		],
	});

	const fixture = TestBed.createComponent(BoardTextureComponent);

	fixture.componentRef.setInput('gameSeed', gameSeed);
	fixture.detectChanges();

	return fixture;
}

describe('BoardTextureComponent', () => {
	beforeEach(() => {
		paint.mockClear();
		boardColor.set('material');
		highlightColors.set(COLORS);
		isHighlightShown.set(true);
		activeTheme.set('light');
		vi.stubGlobal('ResizeObserver', ResizeObserverStub);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.unstubAllGlobals();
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

	it('falls back to the images when the browser cannot paint the texture', () => {
		const fixture = mount('fixed', undefined, false);
		const element = fixture.nativeElement as HTMLElement;

		expect(element.querySelector('canvas')).toBeNull();
		expect(element.querySelectorAll('image')).toHaveLength(64);
		expect(paint).not.toHaveBeenCalled();
	});

	it('paints the board once its size is known, and again with every new seed', () => {
		const fixture = mount('game', GAME_SEED);

		fixture.detectChanges();

		expect(paint).toHaveBeenLastCalledWith(
			(fixture.nativeElement as HTMLElement).querySelector('canvas'),
			expect.objectContaining({ seed: GAME_SEED, width: SIDE, height: SIDE }),
			undefined,
		);

		fixture.componentRef.setInput('gameSeed', GAME_SEED + 1);
		fixture.detectChanges();

		expect(paint).toHaveBeenLastCalledWith(
			expect.anything(),
			expect.objectContaining({ seed: GAME_SEED + 1 }),
			undefined,
		);
	});

	it('paints the board again when its colours or the theme change them', () => {
		let color = 'rgb(1, 1, 1)';

		vi.stubGlobal('getComputedStyle', () => ({ color }));

		const fixture = mount('fixed');

		fixture.detectChanges();
		paint.mockClear();

		color = 'rgb(2, 2, 2)';
		boardColor.set('green');
		fixture.detectChanges();

		expect(paint).toHaveBeenCalledOnce();

		color = 'rgb(3, 3, 3)';
		activeTheme.set('dark');
		fixture.detectChanges();

		expect(paint).toHaveBeenCalledTimes(2);
	});

	it('paints only the squares whose mark changes', () => {
		const fixture = mount('fixed');

		fixture.componentRef.setInput('marks', new Map([[3, 'move']]));
		fixture.detectChanges();
		paint.mockClear();

		fixture.componentRef.setInput('marks', new Map([[3, 'move']]));
		fixture.detectChanges();

		expect(paint).not.toHaveBeenCalled();

		fixture.componentRef.setInput(
			'marks',
			new Map([
				[3, 'mistake'],
				[4, 'move'],
			]),
		);
		fixture.detectChanges();

		expect(paint).toHaveBeenCalledOnce();
		expect(paint.mock.calls[0]?.[2]).toEqual([3, 4]);
	});

	it('drops the marks while the highlights are turned off', () => {
		const fixture = mount('fixed');

		fixture.componentRef.setInput('marks', new Map([[3, 'move']]));
		fixture.detectChanges();
		paint.mockClear();

		isHighlightShown.set(false);
		fixture.detectChanges();

		expect(paint).toHaveBeenCalledOnce();
		expect(paint.mock.calls[0]?.[2]).toEqual([3]);
	});

	it('paints the whole board again when the colours of the highlights change', () => {
		const fixture = mount('fixed');

		fixture.detectChanges();
		paint.mockClear();

		highlightColors.set(['rgb(9 9 9)', 'rgb(4 5 6)']);
		fixture.detectChanges();

		expect(paint).toHaveBeenCalledOnce();
		expect(paint.mock.calls[0]?.[2]).toBeUndefined();
	});
});
