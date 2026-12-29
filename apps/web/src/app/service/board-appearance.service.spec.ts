import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_BOARD_COLOR } from '@app/definition/board-color.constant';
import {
	DEFAULT_MISTAKE_HIGHLIGHT,
	DEFAULT_MOVE_HIGHLIGHT,
} from '@app/definition/board-highlight.constant';
import {
	DEFAULT_BOARD_MATERIAL,
	DEFAULT_PATTERN_WHOLE,
} from '@app/definition/board-material.constant';
import { DEFAULT_BOARD_SEED, DEFAULT_BOARD_SEED_MODE } from '@app/definition/board-seed.constant';
import { SettingTypeKey } from '@app/definition/model/setting/setting-type.enum';
import { DEFAULT_PIECE_MATERIAL } from '@app/definition/piece-material.constant';
import { DEFAULT_PIECE_SET } from '@app/definition/piece-set.constant';
import { Setting } from '@app/model/setting.model';
import { BoardAppearanceService } from '@app/service/board-appearance.service';
import { PieceShapeService } from '@app/service/piece-shape.service';
import { SettingStore } from '@app/store/setting.store';

function stored(type: SettingTypeKey, payload: unknown): Setting {
	return new Setting({ type, payload: payload as never });
}

function configure(entities: Setting[] = []) {
	const store = {
		arrived: signal<readonly Setting[] | null>(null),
		settingEntities: signal(entities),
		save: vi.fn<(item: Setting) => void>(),
	};

	TestBed.configureTestingModule({
		providers: [{ provide: SettingStore, useValue: store }],
	});

	const service = TestBed.inject(BoardAppearanceService);

	TestBed.tick();

	return { service, store };
}

function rootAttribute(name: string): string | null {
	return document.documentElement.getAttribute(name);
}

describe('BoardAppearanceService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		document.documentElement.removeAttribute('data-board-material');
		document.documentElement.removeAttribute('data-board-color');
		document.documentElement.removeAttribute('data-piece-material');
		document.documentElement.removeAttribute('data-board-highlight');
	});

	it('stays on the defaults until the settings arrive', () => {
		const { service } = configure();

		expect(service.boardMaterial()).toBe(DEFAULT_BOARD_MATERIAL);
		expect(service.boardColor()).toBe(DEFAULT_BOARD_COLOR);
		expect(service.isPatternWhole()).toBe(DEFAULT_PATTERN_WHOLE);
		expect(service.boardSeedMode()).toBe(DEFAULT_BOARD_SEED_MODE);
		expect(service.boardSeed()).toBe(DEFAULT_BOARD_SEED);
		expect(service.pieceMaterial()).toBe(DEFAULT_PIECE_MATERIAL);
	});

	it('falls back to the defaults on a material it does not know', () => {
		const { service, store } = configure();

		store.arrived.set([stored('BOARD_MATERIAL', 'lava'), stored('PIECE_MATERIAL', 7)]);
		TestBed.tick();

		expect(service.boardMaterial()).toBe(DEFAULT_BOARD_MATERIAL);
		expect(service.pieceMaterial()).toBe(DEFAULT_PIECE_MATERIAL);
	});

	it('applies the stored materials and names them on the root element', () => {
		const { service, store } = configure();

		store.arrived.set([stored('BOARD_MATERIAL', 'wood'), stored('PIECE_MATERIAL', 'satin')]);
		TestBed.tick();

		expect(service.boardMaterial()).toBe('wood');
		expect(service.pieceMaterial()).toBe('satin');
		expect(rootAttribute('data-board-material')).toBe('wood');
		expect(rootAttribute('data-piece-material')).toBe('satin');
	});

	it('falls back to the default on a piece set it does not know', () => {
		const { service, store } = configure();

		store.arrived.set([stored('PIECE_SET', 'glass')]);
		TestBed.tick();

		expect(service.pieceSet()).toBe(DEFAULT_PIECE_SET);
	});

	it('applies the stored piece set and asks for its shapes', () => {
		const { service, store } = configure();
		const use = vi.spyOn(TestBed.inject(PieceShapeService), 'use').mockResolvedValue();

		store.arrived.set([stored('PIECE_SET', 'turned')]);
		TestBed.tick();

		expect(service.pieceSet()).toBe('turned');
		expect(use).toHaveBeenCalledExactlyOnceWith('turned');
	});

	it('falls back to the defaults on a colour or a pattern it does not know', () => {
		const { service, store } = configure();

		store.arrived.set([stored('BOARD_COLOR', 'lava'), stored('BOARD_PATTERN_WHOLE', 'yes')]);
		TestBed.tick();

		expect(service.boardColor()).toBe(DEFAULT_BOARD_COLOR);
		expect(service.isPatternWhole()).toBe(DEFAULT_PATTERN_WHOLE);
	});

	it('applies the stored colour and pattern and names the colour on the root element', () => {
		const { service, store } = configure();

		store.arrived.set([stored('BOARD_COLOR', 'green'), stored('BOARD_PATTERN_WHOLE', true)]);
		TestBed.tick();

		expect(service.boardColor()).toBe('green');
		expect(service.isPatternWhole()).toBe(true);
		expect(rootAttribute('data-board-color')).toBe('green');
	});

	it.each([-1, 1.5, 0x8000_0000, '7', null])('falls back to the default on the seed %s', (seed) => {
		const { service, store } = configure();

		store.arrived.set([stored('BOARD_SEED_MODE', 'dice'), stored('BOARD_SEED', seed)]);
		TestBed.tick();

		expect(service.boardSeedMode()).toBe(DEFAULT_BOARD_SEED_MODE);
		expect(service.boardSeed()).toBe(DEFAULT_BOARD_SEED);
	});

	it('applies the stored seed and the way it is chosen', () => {
		const { service, store } = configure();

		store.arrived.set([stored('BOARD_SEED_MODE', 'game'), stored('BOARD_SEED', 0)]);
		TestBed.tick();

		expect(service.boardSeedMode()).toBe('game');
		expect(service.boardSeed()).toBe(0);
	});

	it('falls back to the defaults on a highlight it does not know', () => {
		const { service, store } = configure();

		store.arrived.set([stored('MOVE_HIGHLIGHT', 'red'), stored('MISTAKE_HIGHLIGHT', 'yellow')]);
		TestBed.tick();

		expect(service.moveHighlight()).toBe(DEFAULT_MOVE_HIGHLIGHT);
		expect(service.mistakeHighlight()).toBe(DEFAULT_MISTAKE_HIGHLIGHT);
	});

	it('shows the highlights unless they are turned off, and says so on the root element', () => {
		const { service, store } = configure();

		store.arrived.set([stored('BOARD_HIGHLIGHT', 'no')]);
		TestBed.tick();

		expect(service.isHighlightShown()).toBe(true);
		expect(rootAttribute('data-board-highlight')).toBe('on');

		service.updateHighlightShown(false);
		TestBed.tick();

		expect(service.isHighlightShown()).toBe(false);
		expect(rootAttribute('data-board-highlight')).toBe('off');
		expect(store.save).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ type: 'BOARD_HIGHLIGHT', payload: false }),
		);
	});

	it('applies the stored highlights', () => {
		const { service, store } = configure();

		store.arrived.set([stored('MOVE_HIGHLIGHT', 'blue'), stored('MISTAKE_HIGHLIGHT', 'fuchsia')]);
		TestBed.tick();

		expect(service.moveHighlight()).toBe('blue');
		expect(service.mistakeHighlight()).toBe('fuchsia');
	});

	it('goes back to the defaults when the settings arrive empty', () => {
		const { service, store } = configure();

		store.arrived.set([stored('BOARD_MATERIAL', 'wood')]);
		TestBed.tick();
		store.arrived.set([]);
		TestBed.tick();

		expect(service.boardMaterial()).toBe(DEFAULT_BOARD_MATERIAL);
		expect(rootAttribute('data-board-material')).toBe(DEFAULT_BOARD_MATERIAL);
	});

	it('shuffles the board into a seed it saves', () => {
		const { service, store } = configure();

		service.shuffleBoard();

		expect(store.save).toHaveBeenCalledTimes(1);
		expect(store.save.mock.calls[0]?.[0]).toMatchObject({
			type: 'BOARD_SEED',
			payload: service.boardSeed(),
		});
	});

	it('saves a choice over the row already stored instead of adding another', () => {
		const material = stored('BOARD_MATERIAL', 'wood');
		const { service, store } = configure([material]);

		service.updateBoardMaterial('marble');

		expect(store.save).toHaveBeenCalledTimes(1);
		expect(store.save.mock.calls[0]?.[0]).toMatchObject({
			uuid: material.uuid,
			type: 'BOARD_MATERIAL',
			payload: 'marble',
		});
	});
});
