import { describe, expect, it } from 'vitest';

import {
	AFTER_E4_E5,
	GAME_RECEIVED,
	GAME_UPDATED,
	SERVER_GAME,
	SERVER_POSITION,
	positionRow,
	syncPosition,
} from '@app/testing/game.harness';
import { PositionMapper } from '@app/util/position-mapper';

describe('PositionMapper.toNode', () => {
	it('sends a position the server does not have yet by its retry key alone', () => {
		const node = PositionMapper.toNode(positionRow());

		expect(node).toEqual({
			clientRef: 'position-1',
			createdAt: GAME_UPDATED.toISOString(),
			updatedAt: GAME_UPDATED.toISOString(),
			fen: AFTER_E4_E5,
			visibility: null,
		});
		expect(node).not.toHaveProperty('uuid');
		expect(node).not.toHaveProperty('title');
	});

	it('sends the uuid of a position the server already has', () => {
		const row = positionRow({ uuid: SERVER_POSITION, syncedAt: GAME_UPDATED });

		expect(PositionMapper.toNode(row)).toMatchObject({
			uuid: SERVER_POSITION,
			clientRef: 'position-1',
		});
	});

	it('sends nothing of the link without the uuid the server knows the game by', () => {
		const row = positionRow({
			sourceGameUuid: 'game-1',
			sourceAt: 1,
			sourceMoves: ['c7c5'],
			sourceVia: 'position-9',
		});
		const node = PositionMapper.toNode(row);

		expect(node).not.toHaveProperty('sourceGameUuid');
		expect(node).not.toHaveProperty('sourceAt');
		expect(node).not.toHaveProperty('sourceMoves');
		expect(node).not.toHaveProperty('sourceVia');
	});

	it('leaves out the explored moves and the way in when there are none', () => {
		const row = positionRow({ sourceGameUuid: 'game-1', sourceAt: 0, sourceMoves: [] });
		const node = PositionMapper.toNode(row, SERVER_GAME);

		expect(node).toMatchObject({ sourceGameUuid: SERVER_GAME, sourceAt: 0 });
		expect(node).not.toHaveProperty('sourceMoves');
		expect(node).not.toHaveProperty('sourceVia');
	});

	it('sends the whole link, with the game named as the server does', () => {
		const row = positionRow({
			title: 'Siciliana',
			visibility: 'everyone',
			sourceGameUuid: 'game-1',
			sourceAt: 1,
			sourceMoves: ['c7c5'],
			sourceVia: 'position-9',
		});

		expect(PositionMapper.toNode(row, SERVER_GAME)).toMatchObject({
			title: 'Siciliana',
			visibility: 'everyone',
			sourceGameUuid: SERVER_GAME,
			sourceAt: 1,
			sourceMoves: ['c7c5'],
			sourceVia: 'position-9',
		});
	});
});

describe('PositionMapper.toRow', () => {
	it('writes a position with no game sealed, with nothing left to go up', () => {
		const row = PositionMapper.toRow(syncPosition());

		expect(row).toEqual({
			uuid: SERVER_POSITION,
			clientRef: 'position-1',
			fen: AFTER_E4_E5,
			visibility: null,
			createdAt: GAME_UPDATED,
			updatedAt: GAME_UPDATED,
			syncedAt: new Date(GAME_RECEIVED),
		});
		expect(row).not.toHaveProperty('sourceAt');
		expect(row).not.toHaveProperty('title');
	});

	it('remembers that a position was linked when its game is gone', () => {
		const row = PositionMapper.toRow(syncPosition({ sourceAt: 2 }));

		expect(row.sourceAt).toBe(2);
		expect(row).not.toHaveProperty('sourceGameUuid');
	});

	it('keeps the title, the visibility and the whole link', () => {
		const position = syncPosition({
			title: 'Siciliana',
			visibility: 'nobody',
			sourceGameUuid: SERVER_GAME,
			sourceAt: 1,
			sourceMoves: ['c7c5'],
		});

		expect(PositionMapper.toRow(position)).toMatchObject({
			title: 'Siciliana',
			visibility: 'nobody',
			sourceGameUuid: SERVER_GAME,
			sourceAt: 1,
			sourceMoves: ['c7c5'],
		});
	});
});
