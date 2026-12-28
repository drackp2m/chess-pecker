import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BoardColorId } from '@app/definition/board-color.constant';
import { Theme } from '@app/definition/service/theme.type';
import { BoardAppearanceService } from '@app/service/board-appearance.service';
import { BoardHighlightService } from '@app/service/board-highlight.service';
import { ThemeService } from '@app/service/theme.service';

const GRANITE = ['rgb(247, 245, 242)', 'rgb(138, 138, 144)'] as const;

const MARBLE = ['rgb(255, 249, 248)', 'rgb(242, 187, 192)'] as const;

let squares: readonly [string, string] = GRANITE;

const boardColor = signal<BoardColorId>('material');

function configure(): BoardHighlightService {
	TestBed.configureTestingModule({
		providers: [
			{
				provide: BoardAppearanceService,
				useValue: {
					boardMaterial: signal('granite'),
					boardColor,
					moveHighlight: signal('yellow'),
					mistakeHighlight: signal('red'),
				},
			},
			{ provide: ThemeService, useValue: { activeTheme: signal<Theme>('light') } },
		],
	});

	const service = TestBed.inject(BoardHighlightService);

	TestBed.tick();

	return service;
}

describe('BoardHighlightService', () => {
	beforeEach(() => {
		squares = GRANITE;
		boardColor.set('material');

		let reads = 0;

		vi.stubGlobal('getComputedStyle', () => ({ color: squares[reads++ % 2] }));
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.unstubAllGlobals();
		document.documentElement.removeAttribute('style');
	});

	it('keeps the chosen colours while the ones of the board cannot be read', () => {
		squares = ['', ''];

		expect(configure().shown()).toEqual({ move: 'yellow', mistake: 'red' });
		expect(document.documentElement.style.getPropertyValue('--board-move-light')).toBe('');
	});

	it('hands the colours over to the styles', () => {
		configure();

		const { style } = document.documentElement;

		expect(style.getPropertyValue('--board-move-light')).toContain('rgb');
	});

	it('chooses again when the colours of the board change', () => {
		const service = configure();

		expect(service.shown()).toEqual({ move: 'yellow', mistake: 'red' });

		squares = MARBLE;
		boardColor.set('brown');
		TestBed.tick();

		expect(service.shown()).toEqual({ move: 'yellow', mistake: 'violet' });
		expect(service.replacements()).toEqual({ red: 'violet', fuchsia: 'violet' });
	});
});
