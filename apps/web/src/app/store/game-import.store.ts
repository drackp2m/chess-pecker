import { Injectable, computed, inject } from '@angular/core';
import { patchState, signalStore, withState } from '@ngrx/signals';

import { MAX_PGN_BYTES, MAX_PGN_MEGABYTES } from '@app/definition/game-import.constant';
import {
	GameImportProgress,
	HeaderFallbacks,
	ImportScope,
	KeyHeader,
	PgnAnalysis,
	PgnAnalysisProgress,
} from '@app/definition/game-import.type';
import type { TranslationRef } from '@app/definition/i18n.type';
import { Resettable } from '@app/definition/resettable.interface';
import { I18n, i18nRef } from '@app/i18n';
import { SyncStore } from '@app/store/sync.store';
import { AnalyzePgnUseCase } from '@app/use-case/analyze-pgn.use-case';
import { ImportGamesUseCase } from '@app/use-case/import-games.use-case';
import { PgnHeader } from '@app/util/pgn-header';
import { PgnSelection } from '@app/util/pgn-selection';
import { TextFile } from '@app/util/text-file';

export type GameImportPhase = 'idle' | 'analyzing' | 'choosing' | 'importing' | 'finished';

interface GameImportStoreProps extends PgnAnalysisProgress, GameImportProgress {
	phase: GameImportPhase;
	error: TranslationRef | null;
	analysis: PgnAnalysis | null;
	fallbacks: HeaderFallbacks;
	scope: ImportScope;
	count: number;
	total: number;
	isCancelled: boolean;
}

const DEFAULT_COUNT = 100;

const initialState: GameImportStoreProps = {
	phase: 'idle',
	error: null,
	found: 0,
	ratio: 0,
	analysis: null,
	fallbacks: {},
	scope: 'all',
	count: 0,
	total: 0,
	read: 0,
	imported: 0,
	failures: [],
	isCancelled: false,
};

@Injectable({
	providedIn: 'root',
})
export class GameImportStore
	extends signalStore({ protectedState: false }, withState(initialState))
	implements Resettable
{
	private readonly analyzePgnUseCase = inject(AnalyzePgnUseCase);
	private readonly importGamesUseCase = inject(ImportGamesUseCase);
	private readonly syncStore = inject(SyncStore);

	private pgn = '';
	private running = new AbortController();

	readonly gaps = computed(() => PgnHeader.gapsOf(this.analysis()?.fresh ?? []));

	readonly available = computed(() => this.sizeFor('all'));

	readonly selected = computed(() => this.sizeFor(this.scope()));

	async openFile(file: File): Promise<void> {
		if (MAX_PGN_BYTES < file.size) {
			const megabytes = MAX_PGN_MEGABYTES.toString();

			this.fail(i18nRef(I18n.match.IMPORT_FILE_TOO_BIG, { megabytes }));

			return;
		}

		await this.open(
			async () => TextFile.decode(await file.arrayBuffer()),
			i18nRef(I18n.match.IMPORT_FILE_UNREADABLE),
		);
	}

	async openText(pgn: string): Promise<void> {
		await this.open(() => Promise.resolve(pgn), i18nRef(I18n.match.IMPORT_UNREADABLE));
	}

	chooseFallback(header: KeyHeader, name: string): void {
		const { [header]: _previous, ...others } = this.fallbacks();

		patchState(this, { fallbacks: '' === name ? others : { ...others, [header]: name } });
	}

	chooseScope(scope: ImportScope): void {
		patchState(this, { scope });
	}

	setCount(count: number): void {
		patchState(this, { count: Number.isFinite(count) ? count : 0 });
	}

	async start(): Promise<void> {
		const analysis = this.analysis();

		if ('choosing' !== this.phase() || null === analysis || 0 === this.selected()) {
			return;
		}

		const { signal } = this.running;
		const fallbacks = this.fallbacks();
		const games = PgnSelection.pick(analysis.fresh, fallbacks, {
			scope: this.scope(),
			count: this.count(),
			room: analysis.room,
		});

		patchState(this, { phase: 'importing', total: games.length });

		try {
			await this.importGamesUseCase.execute(
				{ pgn: this.pgn, games, fallbacks },
				(progress) => {
					this.follow(progress, signal);
				},
				signal,
			);
			this.finish(signal, null);
		} catch {
			this.finish(signal, i18nRef(I18n.match.IMPORT_SAVE_ERROR));
		}
	}

	stop(): void {
		if ('analyzing' === this.phase()) {
			this.reset();
		}

		if ('importing' === this.phase()) {
			this.running.abort();
			this.release();
			patchState(this, { phase: 'finished', isCancelled: true });
		}
	}

	reset(): void {
		this.running.abort();
		this.running = new AbortController();
		this.release();
		patchState(this, initialState);
	}

	private async open(read: () => Promise<string>, error: TranslationRef): Promise<void> {
		this.reset();
		patchState(this, { phase: 'analyzing' });

		const { signal } = this.running;

		try {
			await this.analyze(await read(), signal);
		} catch {
			if (!signal.aborted) {
				this.fail(error);
			}
		}
	}

	private async analyze(pgn: string, signal: AbortSignal): Promise<void> {
		await this.syncStore.whenReady();

		const analysis = await this.analyzePgnUseCase.execute(
			pgn,
			(progress) => {
				patchState(this, progress);
			},
			signal,
		);

		if (undefined === analysis || signal.aborted) {
			return;
		}

		const found = analysis.fresh.length + analysis.skipped;

		if (0 === found) {
			this.fail(i18nRef(I18n.match.IMPORT_UNREADABLE));

			return;
		}

		this.pgn = pgn;
		patchState(this, { phase: 'choosing', analysis, found });
		patchState(this, { count: Math.min(this.available(), DEFAULT_COUNT) });
	}

	private follow(progress: Partial<GameImportProgress>, signal: AbortSignal): void {
		if (undefined !== progress.imported) {
			void this.syncStore.push();
		}

		if (signal === this.running.signal) {
			patchState(this, progress);
		}
	}

	private finish(signal: AbortSignal, error: TranslationRef | null): void {
		if (signal.aborted) {
			return;
		}

		this.release();
		patchState(this, { phase: 'finished', error });
	}

	private fail(error: TranslationRef): void {
		this.reset();
		patchState(this, { error });
	}

	private release(): void {
		this.pgn = '';
		patchState(this, { analysis: null });
	}

	private sizeFor(scope: ImportScope): number {
		const analysis = this.analysis();

		return null === analysis
			? 0
			: PgnSelection.sizeOf(analysis.fresh.length, {
					scope,
					count: this.count(),
					room: analysis.room,
				});
	}
}
