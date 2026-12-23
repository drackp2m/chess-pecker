import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import {
	GAME_CREATED,
	GAME_UPDATED,
	configureGameDatabase,
	positionRow,
	seedPositions,
} from '@app/testing/game.harness';
import { ListPositionExceptionsUseCase } from '@app/use-case/list-position-exceptions.use-case';

function named(uuid: string, over: Partial<PositionRow> = {}): PositionRow {
	return positionRow({ uuid, clientRef: uuid, ...over });
}

describe('ListPositionExceptionsUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('leaves out what follows the profile and starts from the newest', async () => {
		configureGameDatabase();
		await seedPositions([
			named('old', { visibility: 'nobody', createdAt: GAME_CREATED }),
			named('inherits'),
			named('new', { visibility: 'friends', createdAt: GAME_UPDATED }),
		]);

		const exceptions = await TestBed.inject(ListPositionExceptionsUseCase).execute();

		expect(exceptions.map(({ uuid }) => uuid)).toEqual(['new', 'old']);
	});
});
