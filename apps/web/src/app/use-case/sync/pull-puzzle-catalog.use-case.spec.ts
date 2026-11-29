import { TestBed } from '@angular/core/testing';
import type { PuzzleCatalogPage, SyncCatalogSummary } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	CatalogCursorRepository,
	CatalogCursorState,
} from '@app/repository/catalog-cursor.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { CachePuzzlesUseCase } from '@app/use-case/cache-puzzles.use-case';
import { PullPuzzleCatalogUseCase } from '@app/use-case/sync/pull-puzzle-catalog.use-case';
import { withExclusiveLock } from '@app/util/exclusive-lock';

const CATALOG_LOCK_NAME = 'chesspecker-catalog';

const SWEPT = new Date('2026-08-18T09:00:00.000Z');

const CURRENT: SyncCatalogSummary = { version: 'v1', total: 2 };

interface Options {
	readonly state?: CatalogCursorState;
	readonly localCount?: number;
}

function swept(over: Partial<CatalogCursorState> = {}): CatalogCursorState {
	return {
		cursor: null,
		total: CURRENT.total,
		version: CURRENT.version,
		completedAt: SWEPT,
		...over,
	};
}

function lastPage(): PuzzleCatalogPage {
	return { items: [], nextCursor: null, total: CURRENT.total };
}

function holdLock(name: string): () => void {
	let release: () => void = () => undefined;
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});

	void withExclusiveLock(name, () => held);

	return () => {
		release();
	};
}

function nextTask(): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(() => {
			resolve();
		}, 0);
	});
}

function configure(options: Options = {}) {
	const catalog = {
		getPage: vi.fn((_route: string, _request: unknown) => Promise.resolve(lastPage())),
	};
	const cursors = {
		find: vi.fn(() => Promise.resolve(options.state)),
		upsert: vi.fn((_state: CatalogCursorState) => Promise.resolve()),
	};
	const puzzles = { countCatalog: vi.fn(() => Promise.resolve(options.localCount ?? 0)) };
	const cache = { execute: vi.fn(() => Promise.resolve()) };

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { puzzle: catalog.getPage } } },
			{ provide: CatalogCursorRepository, useValue: cursors },
			{ provide: PuzzleRepository, useValue: puzzles },
			{ provide: CachePuzzlesUseCase, useValue: cache },
		],
	});

	return { catalog, cursors, useCase: TestBed.inject(PullPuzzleCatalogUseCase) };
}

describe('PullPuzzleCatalogUseCase', () => {
	let releaseLock: () => void = () => undefined;

	afterEach(() => {
		releaseLock();
		TestBed.resetTestingModule();
	});

	it('swallows a page that fails, leaving the cursor where it was', async () => {
		const { catalog, cursors, useCase } = configure({ state: swept({ version: 'v0' }) });

		catalog.getPage.mockRejectedValueOnce(new Error('offline'));

		await expect(useCase.execute(CURRENT)).resolves.toBeUndefined();
		expect(cursors.upsert).not.toHaveBeenCalled();
	});

	it('does nothing when version and total match', async () => {
		const { catalog, useCase } = configure({ state: swept() });

		await useCase.execute(CURRENT);

		expect(catalog.getPage).not.toHaveBeenCalled();
	});

	it('sweeps again when the version moved though the total did not', async () => {
		const { catalog, useCase } = configure({ state: swept() });

		await useCase.execute({ ...CURRENT, version: 'v2' });

		expect(catalog.getPage).toHaveBeenCalledTimes(1);
	});

	it('resumes from the last page it served', async () => {
		const { catalog, useCase } = configure({
			state: swept({ cursor: 'page-3', completedAt: null }),
		});

		await useCase.execute(CURRENT);

		expect(catalog.getPage).toHaveBeenCalledWith(
			'/catalog',
			expect.objectContaining({ query: expect.objectContaining({ after: 'page-3' }) }),
		);
	});

	it('decides by the local count without a session', async () => {
		const { catalog, useCase } = configure({ state: swept(), localCount: CURRENT.total });

		await useCase.execute();

		expect(catalog.getPage).not.toHaveBeenCalled();
	});

	it('sweeps under its own lock', async () => {
		const { catalog, useCase } = configure({ state: swept({ version: 'v0' }) });

		releaseLock = holdLock(CATALOG_LOCK_NAME);

		const sweeping = useCase.execute(CURRENT);

		await nextTask();

		expect(catalog.getPage).not.toHaveBeenCalled();

		releaseLock();
		await sweeping;

		expect(catalog.getPage).toHaveBeenCalledTimes(1);
	});
});
