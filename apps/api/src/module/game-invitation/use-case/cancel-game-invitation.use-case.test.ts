import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { SeededInvitation, findInvitation, seedInvitation } from '../test/game-invitation.fixture';

import { CancelGameInvitationUseCase } from './cancel-game-invitation.use-case';

describe('CancelGameInvitationUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: CancelGameInvitationUseCase;
	let seeded: SeededInvitation;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(CancelGameInvitationUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		seeded = await seedInvitation(entityManager);
	});

	it('answers not found to whoever received it', async () => {
		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toThrow(NotFoundException);
		expect(await findInvitation(entityManager, seeded.uuid)).not.toBeNull();
	});

	it('refuses one that already has an answer', async () => {
		seeded = await seedInvitation(entityManager, { status: GameInvitationStatus.Declined });

		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toThrow(
			PreconditionFailedException,
		);
	});

	it('forgets it', async () => {
		await useCase.execute(seeded.inviter, seeded.uuid);

		expect(await findInvitation(entityManager, seeded.uuid)).toBeNull();
	});
});
