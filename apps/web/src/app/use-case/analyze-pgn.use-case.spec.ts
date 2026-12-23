import { TestBed } from '@angular/core/testing';
import { MAX_IMPORTED_GAMES } from '@chesspecker/api-definitions';
import { ChessPgn } from '@chesspecker/chess';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GameRepository } from '@app/repository/game.repository';
import { configureGameDatabase, gameRow, seedGames } from '@app/testing/game.harness';
import { AnalyzePgnUseCase } from '@app/use-case/analyze-pgn.use-case';
import { Pacer } from '@app/util/pacer';

const ONE = '[Event "One"]\n1. e4 *\n';

const TWO = '[Event "Two"]\n1. d4 *\n';

function keyOf(pgn: string): string {
	return [...ChessPgn.scan(pgn)][0]?.key ?? '';
}

async function analyze(pgn: string, controller = new AbortController()) {
	const report = vi.fn();
	const analysis = await TestBed.inject(AnalyzePgnUseCase).execute(pgn, report, controller.signal);

	return { analysis, report };
}

describe('AnalyzePgnUseCase', () => {
	let repository: GameRepository;

	beforeEach(() => {
		repository = configureGameDatabase();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('gives up as soon as it is cancelled', async () => {
		const controller = new AbortController();

		vi.spyOn(Pacer.prototype, 'breathe').mockResolvedValue(true);
		controller.abort();

		const { analysis, report } = await analyze(ONE + TWO, controller);

		expect(analysis).toBeUndefined();
		expect(report).not.toHaveBeenCalled();
	});

	it('finds nothing in a text that is no PGN', async () => {
		const { analysis } = await analyze('   ');

		expect(analysis).toEqual({ fresh: [], skipped: 0, room: MAX_IMPORTED_GAMES });
	});

	it('leaves out the games already imported and the ones repeated in the file', async () => {
		await seedGames(repository, [gameRow({ kind: 'imported', importKey: keyOf(ONE) })]);

		const { analysis } = await analyze(ONE + TWO + TWO);

		expect(analysis?.fresh.map(({ headers }) => headers['Event'])).toEqual(['Two']);
		expect(analysis?.skipped).toBe(2);
	});

	it('takes only the imported games out of the room there is', async () => {
		await seedGames(repository, [
			gameRow(),
			gameRow({ uuid: 'game-2', clientRef: 'game-2', kind: 'imported', importKey: 'other' }),
		]);

		const { analysis } = await analyze(ONE);

		expect(analysis?.room).toBe(MAX_IMPORTED_GAMES - 1);
	});

	it('says how far it has read', async () => {
		vi.spyOn(Pacer.prototype, 'breathe').mockResolvedValue(true);

		const { report } = await analyze(ONE + TWO);

		expect(report).toHaveBeenCalledTimes(2);
		expect(report.mock.lastCall?.[0]).toMatchObject({ found: 2 });
	});
});
