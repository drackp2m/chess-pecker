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

import { AskVariantUseCase } from './ask-variant.use-case';

describe('AskVariantUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: AskVariantUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(AskVariantUseCase, { strict: false });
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

	function variant(over: { known?: number; back?: number } = {}) {
		return { uuid: seeded.uuid, known: 2, back: 2, move: 'd2d4', ...over };
	}

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute('stranger', variant())).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('refuses what the rules do not allow, and leaves the game as it was', async () => {
		await expect(useCase.execute(seeded.white.uuid, variant({ back: 1 }))).resolves.toMatchObject({
			kind: 'refused',
			reason: 'variant-too-far',
		});
		expect((await findLiveGame(entityManager, seeded.uuid)).record).toEqual(['e2e4', 'e7e5']);
	});

	it('keeps the variant and shows it only to whoever asked', async () => {
		const seen = new Map<string, unknown>();

		vi.spyOn(module.get(SocketGateway, { strict: false }), 'toUser').mockImplementation((uuid) => {
			const broadcast = mock<AppBroadcast>();

			broadcast.emit.mockImplementation((_event, ...[game]) => {
				seen.set(uuid, game);

				return true;
			});

			return broadcast;
		});

		await expect(useCase.execute(seeded.white.uuid, variant())).resolves.toMatchObject({
			kind: 'done',
			game: { record: ['e2e4', 'e7e5', -2], pendingVariant: 'd2d4' },
		});
		expect(seen.get(seeded.white.uuid)).toMatchObject({ pendingVariant: 'd2d4' });
		expect(seen.get(seeded.black.uuid)).toMatchObject({
			record: ['e2e4', 'e7e5', -2],
			pendingVariant: null,
		});
		expect(await findLiveGame(entityManager, seeded.uuid)).toMatchObject({
			record: ['e2e4', 'e7e5', -2],
			pendingVariant: 'd2d4',
		});
	});
});
