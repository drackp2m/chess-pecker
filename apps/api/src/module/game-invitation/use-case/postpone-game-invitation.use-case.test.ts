import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { SeededInvitation, findInvitation, seedInvitation } from '../test/game-invitation.fixture';

import { PostponeGameInvitationUseCase } from './postpone-game-invitation.use-case';

describe('PostponeGameInvitationUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: PostponeGameInvitationUseCase;
	let seeded: SeededInvitation;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(PostponeGameInvitationUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		seeded = await seedInvitation(entityManager, { readyAt: new Date() });
	});

	it('answers not found to anybody else', async () => {
		const stranger = new User({ uuid: 'stranger', username: 'stranger' });

		await expect(useCase.execute(stranger, seeded.uuid)).rejects.toThrow(NotFoundException);
	});

	it('refuses one that already has an answer', async () => {
		seeded = await seedInvitation(entityManager, { status: GameInvitationStatus.Declined });

		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toThrow(
			PreconditionFailedException,
		);
	});

	it.each(['inviter', 'invitee'] as const)('lets the %s leave it pending', async (role) => {
		await useCase.execute(seeded[role], seeded.uuid);

		expect(await findInvitation(entityManager, seeded.uuid)).toMatchObject({
			status: GameInvitationStatus.Pending,
			readyAt: null,
		});
	});
});
