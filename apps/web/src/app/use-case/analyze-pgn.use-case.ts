import { Injectable, inject } from '@angular/core';
import { MAX_IMPORTED_GAMES } from '@chesspecker/api-definitions';
import { ChessPgn, PgnOutline } from '@chesspecker/chess';

import { PgnAnalysis, PgnAnalysisProgress } from '@app/definition/game-import.type';
import { GameRepository } from '@app/repository/game.repository';
import { Pacer } from '@app/util/pacer';

@Injectable({
	providedIn: 'root',
})
export class AnalyzePgnUseCase {
	private readonly repository = inject(GameRepository);

	async execute(
		pgn: string,
		report: (progress: PgnAnalysisProgress) => void,
		signal: AbortSignal,
	): Promise<PgnAnalysis | undefined> {
		const pacer = new Pacer();
		const outlines: PgnOutline[] = [];

		for (const outline of ChessPgn.scan(pgn)) {
			outlines.push(outline);

			if (await pacer.breathe()) {
				if (signal.aborted) {
					return undefined;
				}

				report({ found: outlines.length, ratio: outline.end / pgn.length });
			}
		}

		return this.compare(outlines);
	}

	private async compare(outlines: readonly PgnOutline[]): Promise<PgnAnalysis> {
		const games = await this.repository.list('game');
		const imported = games.filter((game) => 'imported' === game.kind);
		const known = new Set(imported.map((game) => game.importKey));
		const fresh = outlines.filter(({ key }) => {
			const isNew = !known.has(key);

			known.add(key);

			return isNew;
		});

		return {
			fresh,
			skipped: outlines.length - fresh.length,
			room: Math.max(0, MAX_IMPORTED_GAMES - imported.length),
		};
	}
}
