import { TestBed } from '@angular/core/testing';
import { ChessPgn } from '@chesspecker/chess';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { IMPORT_BATCH_SIZE } from '@app/definition/game-import.constant';
import { GameImport, GameImportProgress } from '@app/definition/game-import.type';
import { GameRepository } from '@app/repository/game.repository';
import { configureGameDatabase } from '@app/testing/game.harness';
import { ImportGamesUseCase } from '@app/use-case/import-games.use-case';

function requestOf(pgn: string): GameImport {
	return { pgn, games: [...ChessPgn.scan(pgn)], fallbacks: {} };
}

function fileOf(games: number): string {
	return Array.from({ length: games }, (_, index) => `[Round "${index.toString()}"]\n1. e4 *`).join(
		'\n\n',
	);
}

async function importAll(
	pgn: string,
	report: (progress: Partial<GameImportProgress>) => void = () => undefined,
	controller = new AbortController(),
): Promise<void> {
	await TestBed.inject(ImportGamesUseCase).execute(requestOf(pgn), report, controller.signal);
}

describe('ImportGamesUseCase', () => {
	let repository: GameRepository;

	beforeEach(() => {
		repository = configureGameDatabase();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('writes nothing once it is cancelled', async () => {
		const controller = new AbortController();

		controller.abort();
		await importAll(fileOf(3), undefined, controller);

		await expect(repository.count('game')).resolves.toBe(0);
	});

	it('keeps the batches already written when it is cancelled halfway', async () => {
		const controller = new AbortController();

		await importAll(
			fileOf(IMPORT_BATCH_SIZE + 5),
			({ imported }) => {
				if (undefined !== imported) {
					controller.abort();
				}
			},
			controller,
		);

		await expect(repository.count('game')).resolves.toBe(IMPORT_BATCH_SIZE);
	});

	it('fails when the games cannot be written', async () => {
		vi.spyOn(repository, 'upsertMany').mockRejectedValue(new Error('quota exceeded'));

		await expect(importAll(fileOf(1))).rejects.toThrow('quota exceeded');
	});

	it('says which games could not be read, and why, without losing the rest', async () => {
		const report = vi.fn();

		await importAll('[White "Ana"]\n1. e5 *\n\n[White "Eva"]\n1. e4 *', report);

		expect(report).toHaveBeenLastCalledWith({
			read: 2,
			imported: 1,
			failures: [{ white: 'Ana', black: '?', reason: 'illegal-move', token: 'e5' }],
		});
		await expect(repository.list('game')).resolves.toMatchObject([{ whiteLabel: 'Eva' }]);
	});

	it('writes in batches, each in a single write, with the key of every game', async () => {
		const upsertMany = vi.spyOn(repository, 'upsertMany');
		const pgn = fileOf(IMPORT_BATCH_SIZE + 5);

		await importAll(pgn);

		const games = await repository.list('game');

		expect(upsertMany.mock.calls.map(([, rows]) => rows.length)).toEqual([IMPORT_BATCH_SIZE, 5]);
		expect(new Set(games.map(({ importKey }) => importKey))).toEqual(
			new Set(requestOf(pgn).games.map(({ key }) => key)),
		);
	});
});
