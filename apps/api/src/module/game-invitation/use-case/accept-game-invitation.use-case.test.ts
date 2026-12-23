import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { Friendship } from '../../friendship/friendship.entity';
import { Game } from '../../game/game.entity';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { UserNotification } from '../../notification/user-notification.entity';
import { START_FEN } from '../../sync/test/game.fixture';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { SeededInvitation, findInvitation, seedInvitation } from '../test/game-invitation.fixture';

import { AcceptGameInvitationUseCase } from './accept-game-invitation.use-case';

describe('AcceptGameInvitationUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: AcceptGameInvitationUseCase;
	let seeded: SeededInvitation;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(AcceptGameInvitationUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		seeded = await seedInvitation(entityManager);
	});

	it('answers not found to whoever sent it', async () => {
		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toThrow(NotFoundException);
		expect(await entityManager.fork().count(Game)).toBe(0);
	});

	it('refuses one that already has an answer', async () => {
		seeded = await seedInvitation(entityManager, { status: GameInvitationStatus.Declined });

		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toThrow(
			PreconditionFailedException,
		);
	});

	it('refuses to start a game with somebody who is no longer a friend', async () => {
		await entityManager.fork().nativeDelete(Friendship, {});

		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toThrow(ForbiddenException);
		expect(await entityManager.fork().count(Game)).toBe(0);
	});

	it('starts a single game when it is accepted twice at once', async () => {
		const answers = await Promise.allSettled([
			useCase.execute(seeded.invitee, seeded.uuid),
			useCase.execute(seeded.invitee, seeded.uuid),
		]);

		expect(answers.filter(({ status }) => 'fulfilled' === status)).toHaveLength(1);
		expect(await entityManager.fork().count(Game)).toBe(1);
	});

	it('starts the game with the terms of the invitation and tells the inviter', async () => {
		const { inviter, invitee, uuid } = seeded;
		const { gameUuid } = await useCase.execute(invitee, uuid);
		const game = await entityManager.fork().findOneOrFail(Game, { uuid: gameUuid ?? '' });
		const notice = await entityManager.fork().findOneOrFail(UserNotification, { user: inviter });
		const invitation = await findInvitation(entityManager, uuid);

		expect(invitation?.status).toBe(GameInvitationStatus.Accepted);
		expect(game).toMatchObject({
			kind: 'friend',
			timeControl: '600+2',
			startFen: START_FEN,
			record: [],
			status: 'playing',
		});
		expect([game.white?.uuid, game.black?.uuid]).toEqual([invitee.uuid, inviter.uuid]);
		expect(notice.type).toBe(UserNotificationType.GameInvitationAccepted);
		expect([notice.actor?.uuid, notice.invitation?.uuid]).toEqual([invitee.uuid, uuid]);
	});
});
