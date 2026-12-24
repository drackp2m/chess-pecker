import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { UserNotification } from '../../notification/user-notification.entity';
import { User } from '../../user/user.entity';
import { LiveGamePresenceService } from '../live-game-presence.service';
import {
	SeededLiveGame,
	disconnectEverybody,
	findLiveGame,
	seedLiveGame,
} from '../test/live-game.fixture';

import { ResignLiveGameUseCase } from './resign-live-game.use-case';

describe('ResignLiveGameUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ResignLiveGameUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ResignLiveGameUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		disconnectEverybody(module);
		seeded = await seedLiveGame(entityManager);
	});

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute('stranger', seeded.uuid)).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('refuses once the game is over', async () => {
		await useCase.execute(seeded.black.uuid, seeded.uuid);

		await expect(useCase.execute(seeded.white.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'refused',
			reason: 'over',
		});
		expect((await findLiveGame(entityManager, seeded.uuid)).result).toBe('1-0');
	});

	it('gives the game to the other one, even out of turn', async () => {
		await expect(useCase.execute(seeded.black.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'done',
			game: { status: 'over', result: '1-0', termination: 'resignation' },
		});
	});

	it('leaves a notice for each player, already read for who resigned', async () => {
		await useCase.execute(seeded.black.uuid, seeded.uuid);

		await expect(noticeOf(seeded.white)).resolves.toMatchObject({
			type: 'game-over',
			actor: { uuid: seeded.black.uuid },
			game: { uuid: seeded.uuid },
			readAt: null,
		});
		await expect(noticeOf(seeded.black)).resolves.toMatchObject({
			type: 'game-over',
			actor: { uuid: seeded.white.uuid },
			readAt: expect.any(Date) as unknown,
		});
	});

	it('leaves the notice already read for whoever saw it end', async () => {
		module
			.get(LiveGamePresenceService, { strict: false })
			.enter(seeded.uuid, 'socket-of-white', seeded.white.uuid);

		await useCase.execute(seeded.black.uuid, seeded.uuid);

		await expect(noticeOf(seeded.white)).resolves.toMatchObject({
			readAt: expect.any(Date) as unknown,
		});
	});

	async function noticeOf({ uuid }: User): Promise<UserNotification> {
		return entityManager.fork().findOneOrFail(UserNotification, { user: uuid });
	}
});
