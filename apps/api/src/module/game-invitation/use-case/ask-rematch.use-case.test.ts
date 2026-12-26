import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { Friendship } from '../../friendship/friendship.entity';
import { Game } from '../../game/game.entity';
import { SeededLiveGame, seedLiveGame } from '../../live-game/test/live-game.fixture';
import { Position } from '../../position/position.entity';
import { relate } from '../../privacy/test/relation.fixture';
import { AFTER_E4_E5 } from '../../sync/test/game.fixture';
import { seedUser } from '../../sync/test/training-tree.fixture';
import { findInvitation } from '../test/game-invitation.fixture';

import { AskRematchUseCase } from './ask-rematch.use-case';

const OVER = { status: 'over', result: '1-0', termination: 'resignation' } as const;

describe('AskRematchUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: AskRematchUseCase;
	let seeded: SeededLiveGame;

	async function seedFinished(): Promise<void> {
		seeded = await seedLiveGame(entityManager, OVER);
		await relate(entityManager, seeded.white, seeded.black);
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(AskRematchUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		await seedFinished();
	});

	it('answers not found to whoever did not play it', async () => {
		const carol = await seedUser(entityManager, 'carol');

		await expect(useCase.execute(carol, seeded.uuid)).rejects.toThrow(NotFoundException);
	});

	it('refuses while the game is being played', async () => {
		seeded = await seedLiveGame(entityManager);

		await expect(useCase.execute(seeded.white, seeded.uuid)).rejects.toMatchObject({
			response: { game: 'not over' },
		});
	});

	it('refuses when the rival has already asked for it', async () => {
		await useCase.execute(seeded.black, seeded.uuid);

		await expect(useCase.execute(seeded.white, seeded.uuid)).rejects.toMatchObject({
			response: { rematch: 'already asked' },
		});
	});

	it('refuses with somebody who is no longer a friend', async () => {
		await entityManager.fork().nativeDelete(Friendship, {});

		await expect(useCase.execute(seeded.white, seeded.uuid)).rejects.toThrow(ForbiddenException);
	});

	it('invites the rival to the same game with the colours changed', async () => {
		const invitation = await useCase.execute(seeded.white, seeded.uuid);

		expect(invitation).toMatchObject({
			inviter: { uuid: seeded.white.uuid },
			invitee: { uuid: seeded.black.uuid },
			inviterColor: 'black',
			timeControl: '600',
			rematchOfUuid: seeded.uuid,
			gameUuid: null,
		});
	});

	it('starts from the same saved position', async () => {
		seeded = await seedLiveGame(entityManager);

		const { white, black } = seeded;
		const position = new Position({ owner: white, fen: AFTER_E4_E5 });

		await relate(entityManager, white, black);
		await entityManager.fork().persist(position).flush();
		await entityManager
			.fork()
			.nativeUpdate(
				Game,
				{ uuid: seeded.uuid },
				{ ...OVER, startFen: AFTER_E4_E5, startPosition: position.uuid },
			);

		const { uuid, startFen } = await useCase.execute(black, seeded.uuid);

		expect(startFen).toBe(AFTER_E4_E5);
		expect((await findInvitation(entityManager, uuid))?.startPosition?.uuid).toBe(position.uuid);
	});
});
