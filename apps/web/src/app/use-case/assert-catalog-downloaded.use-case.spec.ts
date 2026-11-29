import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import {
	CatalogCursorRepository,
	CatalogCursorState,
} from '@app/repository/catalog-cursor.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { AssertCatalogDownloadedUseCase } from '@app/use-case/assert-catalog-downloaded.use-case';
import { LocalFailureError } from '@app/util/local-failure-error';

const TOTAL = 22_000;

function swept(over: Partial<CatalogCursorState> = {}): CatalogCursorState {
	return {
		cursor: null,
		total: TOTAL,
		version: 'v1',
		completedAt: new Date('2026-08-18T09:00:00.000Z'),
		...over,
	};
}

function configure(state: CatalogCursorState | undefined, localCount = 0) {
	const cursors = { findState: vi.fn(() => Promise.resolve(state)) };
	const puzzles = { countCatalog: vi.fn(() => Promise.resolve(localCount)) };

	TestBed.configureTestingModule({
		providers: [
			{ provide: CatalogCursorRepository, useValue: cursors },
			{ provide: PuzzleRepository, useValue: puzzles },
		],
	});

	return TestBed.inject(AssertCatalogDownloadedUseCase);
}

describe('AssertCatalogDownloadedUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('refuses while nothing has ever been swept', async () => {
		await expect(configure(undefined).execute()).rejects.toMatchObject({
			ref: { key: I18n.common.CATALOG_NOT_READY },
		});
	});

	it('refuses while the first sweep is still halfway', async () => {
		const readiness = configure(swept({ cursor: 'page-3', completedAt: null }), 1500);

		await expect(readiness.execute()).rejects.toBeInstanceOf(LocalFailureError);
	});

	it('refuses a sweep that found an empty catalogue, finished or not', async () => {
		await expect(configure(swept({ total: 0 })).execute()).rejects.toMatchObject({
			ref: { key: I18n.common.CATALOG_NOT_READY },
		});
	});

	it('lets a training start once a sweep has finished', async () => {
		await expect(configure(swept()).execute()).resolves.toBeUndefined();
	});

	it('does not block a new sweep over a catalogue that is already all here', async () => {
		const readiness = configure(swept({ cursor: 'page-3', completedAt: null }), TOTAL);

		await expect(readiness.execute()).resolves.toBeUndefined();
	});
});
