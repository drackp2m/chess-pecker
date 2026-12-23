import { TestBed } from '@angular/core/testing';
import { ChessPgn } from '@chesspecker/chess';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MAX_PGN_BYTES } from '@app/definition/game-import.constant';
import { GameImport, GameImportProgress, PgnAnalysis } from '@app/definition/game-import.type';
import { I18n } from '@app/i18n';
import { GameImportStore } from '@app/store/game-import.store';
import { SyncStore } from '@app/store/sync.store';
import { AnalyzePgnUseCase } from '@app/use-case/analyze-pgn.use-case';
import { ImportGamesUseCase } from '@app/use-case/import-games.use-case';

type Report = (progress: Partial<GameImportProgress>) => void;

const PGN = ['2024.01.03', '2024.01.02', '2024.01.01']
	.map((date) => `[UTCDate "${date}"]\n[White "Ana"]\n[Black "Bea"]\n1. e4 *`)
	.join('\n\n');

const ANALYSIS: PgnAnalysis = { fresh: [...ChessPgn.scan(PGN)], skipped: 1, room: 100 };

const SAVED: GameImportProgress = { read: 3, imported: 3, failures: [] };

function createStore(analysis: PgnAnalysis | undefined = ANALYSIS) {
	const analyze = vi.fn(() => Promise.resolve(analysis));
	const importGames = vi.fn((_request: GameImport, report: Report, _signal: AbortSignal) => {
		report(SAVED);

		return Promise.resolve();
	});
	const push = vi.fn(() => Promise.resolve());

	TestBed.configureTestingModule({
		providers: [
			{ provide: AnalyzePgnUseCase, useValue: { execute: analyze } },
			{ provide: ImportGamesUseCase, useValue: { execute: importGames } },
			{ provide: SyncStore, useValue: { push, whenReady: () => Promise.resolve() } },
		],
	});

	return { store: TestBed.inject(GameImportStore), analyze, importGames, push };
}

function holdImport(importGames: ReturnType<typeof createStore>['importGames']) {
	const held: { report: Report; signal?: AbortSignal; end: () => void } = {
		report: () => undefined,
		end: () => undefined,
	};

	importGames.mockImplementation((_request, report, signal) => {
		held.report = report;
		held.signal = signal;

		return new Promise<void>((resolve) => {
			held.end = resolve;
		});
	});

	return held;
}

describe('GameImportStore, opening a file', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('refuses a file over the limit without reading it', async () => {
		const { store, analyze } = createStore();
		const arrayBuffer = vi.fn();

		await store.openFile({ size: MAX_PGN_BYTES + 1, arrayBuffer } as unknown as File);

		expect(arrayBuffer).not.toHaveBeenCalled();
		expect(analyze).not.toHaveBeenCalled();
		expect(store.error()?.key).toBe(I18n.match.IMPORT_FILE_TOO_BIG);
		expect(store.phase()).toBe('idle');
	});

	it('says so when the file cannot be read', async () => {
		const { store } = createStore();
		const arrayBuffer = () => Promise.reject(new Error('gone'));

		await store.openFile({ size: 10, arrayBuffer } as unknown as File);

		expect(store.error()?.key).toBe(I18n.match.IMPORT_FILE_UNREADABLE);
	});

	it('says so when there are no games in it', async () => {
		const { store } = createStore({ fresh: [], skipped: 0, room: 100 });

		await store.openText('nothing');

		expect(store.error()?.key).toBe(I18n.match.IMPORT_UNREADABLE);
		expect(store.phase()).toBe('idle');
	});

	it('forgets an analysis that ends after it was cancelled', async () => {
		const { store } = createStore();
		const opening = store.openText(PGN);

		store.stop();
		await opening;

		expect(store.phase()).toBe('idle');
		expect(store.analysis()).toBeNull();
	});

	it('offers what is left to import and the headers that are missing', async () => {
		const { store } = createStore();

		await store.openText(PGN);

		expect(store.phase()).toBe('choosing');
		expect(store.found()).toBe(4);
		expect(store.available()).toBe(3);
		expect(store.gaps().map(({ header }) => header)).toEqual(['Date']);
	});
});

describe('GameImportStore, importing', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('imports nothing when nothing is selected', async () => {
		const { store, importGames } = createStore();

		await store.openText(PGN);
		store.chooseScope('first');
		store.setCount(Number.NaN);
		await store.start();

		expect(importGames).not.toHaveBeenCalled();
		expect(store.phase()).toBe('choosing');
	});

	it('says so when the games cannot be saved, and keeps count of the ones that were', async () => {
		const { store, importGames } = createStore();

		importGames.mockImplementation((_request, report) => {
			report({ ...SAVED, imported: 2 });

			return Promise.reject(new Error('quota exceeded'));
		});

		await store.openText(PGN);
		await store.start();

		expect(store.phase()).toBe('finished');
		expect(store.imported()).toBe(2);
		expect(store.error()?.key).toBe(I18n.match.IMPORT_SAVE_ERROR);
	});

	it('counts the batch that was being written when it was cancelled', async () => {
		const { store, importGames } = createStore();
		const held = holdImport(importGames);

		await store.openText(PGN);

		const importing = store.start();

		store.stop();
		held.report(SAVED);
		held.end();
		await importing;

		expect(held.signal?.aborted).toBe(true);
		expect(store.phase()).toBe('finished');
		expect(store.isCancelled()).toBe(true);
		expect(store.imported()).toBe(3);
	});

	it('hears nothing more of an import once it is reset', async () => {
		const { store, importGames } = createStore();
		const held = holdImport(importGames);

		await store.openText(PGN);

		const importing = store.start();

		store.reset();
		held.report(SAVED);
		held.end();
		await importing;

		expect(store.phase()).toBe('idle');
		expect(store.imported()).toBe(0);
	});

	it('imports the chosen games by the chosen header, and sends them up', async () => {
		const { store, importGames, push } = createStore();

		await store.openText(PGN);
		store.chooseFallback('Date', 'UTCDate');
		store.chooseScope('last');
		store.setCount(1);
		await store.start();

		const [request] = importGames.mock.calls[0] ?? [];

		expect(request?.fallbacks).toEqual({ Date: 'UTCDate' });
		expect(request?.games.map(({ headers }) => headers['UTCDate'])).toEqual(['2024.01.03']);
		expect(push).toHaveBeenCalledTimes(1);
		expect(store.phase()).toBe('finished');
		expect(store.imported()).toBe(3);
	});

	it('lets go of a header that was chosen', async () => {
		const { store } = createStore();

		await store.openText(PGN);
		store.chooseFallback('Date', 'UTCDate');
		store.chooseFallback('Date', '');

		expect(store.fallbacks()).toEqual({});
	});
});
