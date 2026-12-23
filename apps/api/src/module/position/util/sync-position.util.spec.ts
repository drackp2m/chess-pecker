import type { EntityData } from '@mikro-orm/core';

import { Game } from '../../game/game.entity';
import { Position } from '../position.entity';

import { toSyncPosition } from './sync-position.util';

describe('toSyncPosition', () => {
	const date = new Date('2026-08-01T09:00:00.000Z');
	const sourceGame = new Game({ uuid: 'game' });

	function position(overrides: EntityData<Position> = {}): Position {
		const row = new Position({
			uuid: 'position',
			clientRef: 'device-ref',
			createdAt: date,
			updatedAt: date,
			fen: 'fen',
			...overrides,
		});

		row.receivedAt = date;

		return row;
	}

	it('leaves out what a position with no title and no game does not have', () => {
		expect(toSyncPosition(position())).toStrictEqual({
			uuid: 'position',
			clientRef: 'device-ref',
			createdAt: date.toISOString(),
			updatedAt: date.toISOString(),
			receivedAt: date.toISOString(),
			fen: 'fen',
			visibility: null,
		});
	});

	it('still says a position was linked when its game is gone', () => {
		const synced = toSyncPosition(position({ sourceGame: null, sourceAt: 2 }));

		expect(synced.sourceAt).toBe(2);
		expect(synced).not.toHaveProperty('sourceGameUuid');
	});

	it('answers the game with the point and the moves explored from it', () => {
		const linked = position({ sourceGame, sourceAt: 1, sourceMoves: ['c7c5'] });

		expect(toSyncPosition(linked)).toMatchObject({
			sourceGameUuid: 'game',
			sourceAt: 1,
			sourceMoves: ['c7c5'],
		});
	});
});
