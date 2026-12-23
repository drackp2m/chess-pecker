import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { PositionRepository } from '@app/repository/position.repository';
import { AFTER_E4_E5, configureGameDatabase } from '@app/testing/game.harness';
import { PositionDraft, SavePositionUseCase } from '@app/use-case/save-position.use-case';

const DRAFT: PositionDraft = { fen: AFTER_E4_E5, title: '', visibility: null };

async function saved(over: Partial<PositionDraft> = {}) {
	configureGameDatabase();

	const { uuid } = await TestBed.inject(SavePositionUseCase).execute({ ...DRAFT, ...over });

	return TestBed.inject(PositionRepository).find('position', uuid);
}

describe('SavePositionUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('leaves out a blank title and the link it was not given', async () => {
		const row = await saved({ title: '  ' });

		expect(row).not.toHaveProperty('title');
		expect(row).not.toHaveProperty('sourceGameUuid');
		expect(row).not.toHaveProperty('sourceAt');
	});

	it('leaves the position waiting to go up under the uuid it was born with', async () => {
		const row = await saved({ title: ' Final de torres ', visibility: 'nobody' });

		expect(row).toMatchObject({
			clientRef: row?.uuid,
			fen: AFTER_E4_E5,
			title: 'Final de torres',
			visibility: 'nobody',
			pendingSince: row?.updatedAt,
		});
	});

	it('leaves out the explored moves and the way in when there are none', async () => {
		const row = await saved({ source: { gameUuid: 'game-1', at: 2, moves: [] } });

		expect(row).toMatchObject({ sourceGameUuid: 'game-1', sourceAt: 2 });
		expect(row).not.toHaveProperty('sourceMoves');
		expect(row).not.toHaveProperty('sourceVia');
	});

	it('keeps the explored moves and the link the game was reached through', async () => {
		const source = { gameUuid: 'game-1', at: 1, moves: ['c7c5'], via: 'position-9' };

		await expect(saved({ source })).resolves.toMatchObject({
			sourceGameUuid: 'game-1',
			sourceAt: 1,
			sourceMoves: ['c7c5'],
			sourceVia: 'position-9',
		});
	});
});
