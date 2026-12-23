import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { Game } from '../../game/game.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { SeededInvitation, findInvitation, seedInvitation } from '../test/game-invitation.fixture';

import { DeclineGameInvitationUseCase } from './decline-game-invitation.use-case';

describe('DeclineGameInvitationUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: DeclineGameInvitationUseCase;
	let seeded: SeededInvitation;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(DeclineGameInvitationUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		seeded = await seedInvitation(entityManager);
	});

	it('answers not found to whoever sent it', async () => {
		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toThrow(NotFoundException);
	});

	it('refuses one that already has an answer', async () => {
		await useCase.execute(seeded.invitee, seeded.uuid);

		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toThrow(
			PreconditionFailedException,
		);
	});

	it('keeps it as declined, with no game', async () => {
		await useCase.execute(seeded.invitee, seeded.uuid);

		const invitation = await findInvitation(entityManager, seeded.uuid);

		expect(invitation?.status).toBe(GameInvitationStatus.Declined);
		expect(await entityManager.fork().count(Game)).toBe(0);
	});
});
