import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { GAME_UPDATED, positionDetail, positionRow } from '@app/testing/game.harness';
import { GetStartPositionUseCase } from '@app/use-case/get-start-position.use-case';
import { OpenPositionUseCase, OpenedPosition } from '@app/use-case/open-position.use-case';

function configure(opened: OpenedPosition | undefined): GetStartPositionUseCase {
	TestBed.configureTestingModule({
		providers: [
			{ provide: OpenPositionUseCase, useValue: { execute: () => Promise.resolve(opened) } },
		],
	});

	return TestBed.inject(GetStartPositionUseCase);
}

describe('GetStartPositionUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('finds nothing when the position cannot be opened', async () => {
		await expect(configure(undefined).execute('missing')).resolves.toBeUndefined();
	});

	it('knows whether a position of the device has gone up', async () => {
		const waiting = configure({ kind: 'own', position: positionRow() });

		await expect(waiting.execute('position-1')).resolves.toMatchObject({ isOnServer: false });

		TestBed.resetTestingModule();

		const synced = configure({ kind: 'own', position: positionRow({ syncedAt: GAME_UPDATED }) });

		await expect(synced.execute('position-1')).resolves.toMatchObject({ isOnServer: true });
	});

	it('gives the position of somebody else as it is on the server', async () => {
		const position = positionDetail({ title: 'Italiana' });
		const seen = configure({ kind: 'seen', position });

		await expect(seen.execute(position.uuid)).resolves.toEqual({
			uuid: position.uuid,
			fen: position.fen,
			title: 'Italiana',
			isOnServer: true,
		});
	});
});
