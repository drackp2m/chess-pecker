import { Injectable, inject } from '@angular/core';
import { ChessPgn, PgnFailure, PgnOutline } from '@chesspecker/chess';

import { IMPORT_BATCH_SIZE } from '@app/definition/game-import.constant';
import {
	GameImport,
	GameImportProgress,
	HeaderFallbacks,
	ImportFailure,
} from '@app/definition/game-import.type';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';
import { importedGameRow } from '@app/util/imported-game';
import { Pacer } from '@app/util/pacer';
import { PgnHeader } from '@app/util/pgn-header';

interface ImportRun {
	readonly request: GameImport;
	readonly at: Date;
	readonly pacer: Pacer;
	readonly signal: AbortSignal;
	readonly report: (progress: Partial<GameImportProgress>) => void;
}

interface ReadBatch {
	readonly rows: GameRow[];
	readonly failures: ImportFailure[];
}

@Injectable({
	providedIn: 'root',
})
export class ImportGamesUseCase {
	private readonly repository = inject(GameRepository);

	async execute(
		request: GameImport,
		report: (progress: Partial<GameImportProgress>) => void,
		signal: AbortSignal,
	): Promise<void> {
		const run: ImportRun = { request, at: new Date(), pacer: new Pacer(), signal, report };
		const failures: ImportFailure[] = [];
		let imported = 0;

		for (let start = 0; start < request.games.length; start += IMPORT_BATCH_SIZE) {
			const batch = await this.readBatch(run, start);

			if (undefined === batch) {
				return;
			}

			await this.repository.upsertMany('game', batch.rows);

			imported += batch.rows.length;
			failures.push(...batch.failures);
			report({ read: imported + failures.length, imported, failures: [...failures] });
		}
	}

	private async readBatch(run: ImportRun, start: number): Promise<ReadBatch | undefined> {
		const { request, signal } = run;
		const batch: ReadBatch = { rows: [], failures: [] };
		const games = request.games.slice(start, start + IMPORT_BATCH_SIZE);

		for (const [index, outline] of games.entries()) {
			this.readGame(run, outline, batch);

			if (await run.pacer.breathe()) {
				run.report({ read: start + index + 1 });
			}

			if (signal.aborted) {
				return undefined;
			}
		}

		return batch;
	}

	private readGame({ request, at }: ImportRun, outline: PgnOutline, batch: ReadBatch): void {
		const [entry] = ChessPgn.read(request.pgn.slice(outline.start, outline.end));

		if (undefined === entry) {
			return;
		}

		if ('failure' === entry.kind) {
			batch.failures.push(describeFailure(entry, request.fallbacks));

			return;
		}

		batch.rows.push(
			importedGameRow(entry, request.fallbacks, {
				uuid: crypto.randomUUID(),
				at,
				importKey: outline.key,
			}),
		);
	}
}

function describeFailure(failure: PgnFailure, fallbacks: HeaderFallbacks): ImportFailure {
	return {
		white: PgnHeader.read(failure.headers, 'White', fallbacks) ?? '?',
		black: PgnHeader.read(failure.headers, 'Black', fallbacks) ?? '?',
		reason: failure.reason,
		token: failure.token,
	};
}
