import { TestBed } from '@angular/core/testing';
import type { GameDetail, Lineage, PositionDetail } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import {
	AFTER_E4_E5,
	GAME_RECEIVED,
	INITIAL_FEN,
	gameRow,
	positionRow,
} from '@app/testing/game.harness';
import { GetPositionSourceUseCase } from '@app/use-case/get-position-source.use-case';
import { OpenGameUseCase, OpenedGame } from '@app/use-case/open-game.use-case';

const POSITION: PositionDetail = {
	uuid: 'position-9',
	createdAt: GAME_RECEIVED,
	fen: AFTER_E4_E5,
	owner: { kind: 'anonymous' },
};

const GAME: GameDetail = {
	uuid: 'game-9',
	createdAt: GAME_RECEIVED,
	kind: 'engine',
	white: { kind: 'anonymous' },
	black: { kind: 'label', label: null },
	startFen: INITIAL_FEN,
	record: ['e2e4', 'e7e5'],
	status: 'playing',
	result: null,
	termination: null,
};

function configure(lineage: Lineage = { links: [], hasMore: false }) {
	const opened: OpenedGame = { kind: 'own', game: gameRow() };
	const open = vi.fn((_uuid: string, _via?: string) =>
		Promise.resolve<OpenedGame | undefined>(opened),
	);
	const position = vi.fn(() => Promise.resolve(lineage));

	TestBed.configureTestingModule({
		providers: [
			{ provide: OpenGameUseCase, useValue: { execute: open } },
			{ provide: ApiSdkService, useValue: { GET: { position } } },
		],
	});

	return { opened, open, position, source: TestBed.inject(GetPositionSourceUseCase) };
}

describe('GetPositionSourceUseCase, with a position of this device', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('has none for a position linked to no game', async () => {
		const { source, open } = configure();

		await expect(source.execute({ kind: 'own', position: positionRow() })).resolves.toBeUndefined();
		expect(open).not.toHaveBeenCalled();
	});

	it('has none when its game cannot be opened', async () => {
		const { source, open } = configure();
		const position = positionRow({ sourceGameUuid: 'game-1', sourceAt: 2 });

		open.mockResolvedValue(undefined);

		await expect(source.execute({ kind: 'own', position })).resolves.toBeUndefined();
	});

	it('reaches the game as the position was reached, until it has gone up', async () => {
		const { source, open } = configure();
		const position = positionRow({ sourceGameUuid: 'game-1', sourceVia: 'position-7' });

		await source.execute({ kind: 'own', position });
		await source.execute({
			kind: 'own',
			position: { ...position, syncedAt: new Date(GAME_RECEIVED) },
		});

		expect(open.mock.calls).toEqual([
			['game-1', 'position-7'],
			['game-1', 'position-1'],
		]);
	});

	it('gives the game, the point of it and the moves explored from there', async () => {
		const { source, opened } = configure();
		const position = positionRow({
			sourceGameUuid: 'game-1',
			sourceAt: 1,
			sourceMoves: ['c7c5'],
		});

		await expect(source.execute({ kind: 'own', position })).resolves.toEqual({
			game: opened,
			at: 1,
			moves: ['c7c5'],
		});
	});
});

describe('GetPositionSourceUseCase, with a position of somebody else', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('has none when no game comes behind it', async () => {
		const { source } = configure({
			links: [{ entity: 'position', position: POSITION }],
			hasMore: false,
		});

		await expect(source.execute({ kind: 'seen', position: POSITION })).resolves.toBeUndefined();
	});

	it('reads the game and its point from the path to the origin', async () => {
		const { source, position } = configure({
			links: [
				{ entity: 'position', position: POSITION, sourceAt: 2 },
				{ entity: 'game', game: GAME },
			],
			hasMore: false,
		});

		await expect(
			source.execute({ kind: 'seen', position: POSITION, via: 'position-7' }),
		).resolves.toEqual({
			game: { kind: 'seen', game: GAME, via: 'position-7' },
			at: 2,
			moves: [],
		});
		expect(position).toHaveBeenCalledWith('/:uuid/lineage', {
			path: { uuid: 'position-9' },
			query: { via: 'position-7' },
		});
	});
});
