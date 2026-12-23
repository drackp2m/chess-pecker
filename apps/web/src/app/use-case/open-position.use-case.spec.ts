import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncStore } from '@app/store/sync.store';
import { configureGameDatabase, positionRow, seedPositions } from '@app/testing/game.harness';
import { OpenPositionUseCase } from '@app/use-case/open-position.use-case';

const FRIEND_POSITION = { uuid: 'friend-position' };

function configure(options: { isReady?: boolean; get?: () => Promise<unknown> } = {}) {
	const get = vi.fn(options.get ?? (() => Promise.resolve(FRIEND_POSITION)));
	const whenReady = vi.fn(() => Promise.resolve());
	configureGameDatabase([
		{ provide: ApiSdkService, useValue: { GET: { position: get } } },
		{
			provide: SyncStore,
			useValue: { isReady: () => options.isReady ?? true, whenReady },
		},
	]);

	return { get, whenReady, open: TestBed.inject(OpenPositionUseCase) };
}

describe('OpenPositionUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('opens nothing when the position is neither here nor within reach', async () => {
		const { open } = configure({ get: () => Promise.reject(new Error('not exists')) });

		await expect(open.execute('missing')).resolves.toBeUndefined();
	});

	it('opens a position of the device without asking the server', async () => {
		const { open, get } = configure();

		await seedPositions([positionRow()]);

		await expect(open.execute('position-1', 'game-1')).resolves.toMatchObject({
			kind: 'own',
			position: { uuid: 'position-1' },
		});
		expect(get).not.toHaveBeenCalled();
	});

	it('waits for the first pass before taking a position for somebody else’s', async () => {
		const { open, get, whenReady } = configure({ isReady: false });

		whenReady.mockImplementation(() => seedPositions([positionRow()]));

		await expect(open.execute('position-1')).resolves.toMatchObject({ kind: 'own' });
		expect(get).not.toHaveBeenCalled();
	});

	it('asks for a position of somebody else through the link it was reached by', async () => {
		const { open, get } = configure();

		await expect(open.execute('friend-position', 'game-1')).resolves.toEqual({
			kind: 'seen',
			position: FRIEND_POSITION,
			via: 'game-1',
		});
		expect(get).toHaveBeenCalledWith('/:uuid', {
			path: { uuid: 'friend-position' },
			query: { via: 'game-1' },
		});
	});
});
