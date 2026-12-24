import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';
import { mock } from 'vitest-mock-extended';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { AppBroadcast } from '../../socket/definition/socket-server.type';
import { SocketGateway } from '../../socket/socket.gateway';
import {
	SeededLiveGame,
	disconnectEverybody,
	findLiveGame,
	secondsAgo,
	seedLiveGame,
} from '../test/live-game.fixture';

import { AskUndoUseCase } from './ask-undo.use-case';

describe('AskUndoUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: AskUndoUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(AskUndoUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		disconnectEverybody(module);
		seeded = await seedLiveGame(entityManager, {
			record: ['e2e4', 'e7e5'],
			elapsedMs: [1_000, 2_000],
			createdAt: secondsAgo(5),
		});
	});

	function undo(over: { known?: number; back?: number } = {}) {
		return { uuid: seeded.uuid, known: 2, back: 2, move: 'd2d4', ...over };
	}

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute('stranger', undo())).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('refuses what the rules do not allow, and leaves the game as it was', async () => {
		await expect(useCase.execute(seeded.white.uuid, undo({ back: 1 }))).resolves.toMatchObject({
			kind: 'refused',
			reason: 'undo-too-far',
		});
		expect((await findLiveGame(entityManager, seeded.uuid)).record).toEqual(['e2e4', 'e7e5']);
	});

	it('keeps the new move and shows it only to whoever asked', async () => {
		const seen = new Map<string, unknown>();

		vi.spyOn(module.get(SocketGateway, { strict: false }), 'toUser').mockImplementation((uuid) => {
			const broadcast = mock<AppBroadcast>();

			broadcast.emit.mockImplementation((_event, ...[game]) => {
				seen.set(uuid, game);

				return true;
			});

			return broadcast;
		});

		await expect(useCase.execute(seeded.white.uuid, undo())).resolves.toMatchObject({
			kind: 'done',
			game: { record: ['e2e4', 'e7e5', -2], pendingUndo: 'd2d4' },
		});
		expect(seen.get(seeded.white.uuid)).toMatchObject({ pendingUndo: 'd2d4' });
		expect(seen.get(seeded.black.uuid)).toMatchObject({
			record: ['e2e4', 'e7e5', -2],
			pendingUndo: null,
		});
		expect(await findLiveGame(entityManager, seeded.uuid)).toMatchObject({
			record: ['e2e4', 'e7e5', -2],
			pendingUndo: 'd2d4',
		});
	});
});
