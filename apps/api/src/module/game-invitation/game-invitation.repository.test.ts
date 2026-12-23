import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../shared/test/create-integration-testing-module';
import { AppModule } from '../app/app.module';

import { GameInvitationRepository } from './game-invitation.repository';
import { EXPIRED_AT, findInvitation, seedInvitation } from './test/game-invitation.fixture';

describe('GameInvitationRepository', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let repository: GameInvitationRepository;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		repository = module.get(GameInvitationRepository, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	it('leaves the expired ones out', async () => {
		const { inviter, invitee } = await seedInvitation(entityManager, { createdAt: EXPIRED_AT });

		await expect(repository.getManyPendingOf(invitee.uuid)).resolves.toEqual([]);
		await expect(repository.existsPending(inviter.uuid, invitee.uuid)).resolves.toBe(false);
	});

	it('finds the ones without an answer', async () => {
		const { uuid, inviter, invitee } = await seedInvitation(entityManager);

		await expect(repository.getManyPendingOf(invitee.uuid)).resolves.toMatchObject([{ uuid }]);
		await expect(repository.existsPending(inviter.uuid, invitee.uuid)).resolves.toBe(true);
	});

	it('gives one only to its two people', async () => {
		const { uuid, inviter, invitee } = await seedInvitation(entityManager);

		await expect(repository.getOneOf('stranger', uuid)).rejects.toThrow(NotFoundException);
		await expect(repository.getOneOf(inviter.uuid, uuid)).resolves.toMatchObject({ uuid });
		await expect(repository.getOneOf(invitee.uuid, uuid)).resolves.toMatchObject({ uuid });
	});

	it('deletes the expired one of a pair and keeps a live one', async () => {
		const expired = await seedInvitation(entityManager, { createdAt: EXPIRED_AT });

		await repository.deleteExpired(expired.inviter.uuid, expired.invitee.uuid);

		expect(await findInvitation(entityManager, expired.uuid)).toBeNull();

		const live = await seedInvitation(entityManager);

		await repository.deleteExpired(live.inviter.uuid, live.invitee.uuid);

		expect(await findInvitation(entityManager, live.uuid)).not.toBeNull();
	});
});
