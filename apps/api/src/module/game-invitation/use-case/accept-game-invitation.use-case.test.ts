import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';
import type { MockInstance } from 'vitest';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { Friendship } from '../../friendship/friendship.entity';
import { Game } from '../../game/game.entity';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { UserNotification } from '../../notification/user-notification.entity';
import { SocketGateway } from '../../socket/socket.gateway';
import { START_FEN } from '../../sync/test/game.fixture';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import {
	EXPIRED_AT,
	SeededInvitation,
	findInvitation,
	seedInvitation,
} from '../test/game-invitation.fixture';

import { AcceptGameInvitationUseCase } from './accept-game-invitation.use-case';

const BY_MOVE = { timeControl: '1/172800' };

describe('AcceptGameInvitationUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: AcceptGameInvitationUseCase;
	let seeded: SeededInvitation;
	let isOnline: MockInstance<SocketGateway['isOnline']>;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(AcceptGameInvitationUseCase, { strict: false });
		isOnline = vi.spyOn(module.get(SocketGateway, { strict: false }), 'isOnline');
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		isOnline.mockReturnValue(true);
		seeded = await seedInvitation(entityManager, BY_MOVE);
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

	it('answers not found once it has expired', async () => {
		seeded = await seedInvitation(entityManager, { ...BY_MOVE, createdAt: EXPIRED_AT });

		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toThrow(NotFoundException);
		expect(await entityManager.fork().count(Game)).toBe(0);
	});

	it('refuses to start a game with somebody who is no longer a friend', async () => {
		await entityManager.fork().nativeDelete(Friendship, {});

		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toThrow(ForbiddenException);
		expect(await entityManager.fork().count(Game)).toBe(0);
	});

	it('refuses a clock game while the inviter is away', async () => {
		seeded = await seedInvitation(entityManager);
		isOnline.mockReturnValue(false);

		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toMatchObject({
			response: { inviter: 'not online' },
		});
		expect(isOnline).toHaveBeenCalledWith(seeded.inviter.uuid);
		expect((await findInvitation(entityManager, seeded.uuid))?.readyAt).toBeNull();
	});

	it('refuses a clock game while whoever accepts plays another', async () => {
		seeded = await seedInvitation(entityManager);
		await entityManager
			.fork()
			.persist(
				new Game({
					kind: 'friend',
					owner: seeded.invitee,
					white: seeded.invitee,
					startFen: START_FEN,
					timeControl: '600',
					record: [],
					elapsedMs: [],
					status: 'playing',
				}),
			)
			.flush();

		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toMatchObject({
			response: { invitee: 'already playing' },
		});
		expect((await findInvitation(entityManager, seeded.uuid))?.readyAt).toBeNull();
	});

	it('waits for the inviter to confirm a clock game', async () => {
		seeded = await seedInvitation(entityManager);

		const { gameUuid, confirmWithinMs } = await useCase.execute(seeded.invitee, seeded.uuid);
		const invitation = await findInvitation(entityManager, seeded.uuid);

		expect(gameUuid).toBeNull();
		expect(confirmWithinMs).toBeGreaterThan(0);
		expect(invitation?.status).toBe(GameInvitationStatus.Pending);
		expect(invitation?.readyAt).toBeInstanceOf(Date);
		expect(await entityManager.fork().count(Game)).toBe(0);
		expect(await entityManager.fork().count(UserNotification)).toBe(0);
	});

	it('starts a single game when it is accepted twice at once', async () => {
		const answers = await Promise.allSettled([
			useCase.execute(seeded.invitee, seeded.uuid),
			useCase.execute(seeded.invitee, seeded.uuid),
		]);

		expect(answers.filter(({ status }) => 'fulfilled' === status)).toHaveLength(1);
		expect(await entityManager.fork().count(Game)).toBe(1);
	});

	it('starts a game by days without the inviter, and tells them', async () => {
		isOnline.mockReturnValue(false);

		const { inviter, invitee, uuid } = seeded;
		const { gameUuid } = await useCase.execute(invitee, uuid);
		const game = await entityManager.fork().findOneOrFail(Game, { uuid: gameUuid ?? '' });
		const notice = await entityManager.fork().findOneOrFail(UserNotification, { user: inviter });
		const invitation = await findInvitation(entityManager, uuid);

		expect(invitation?.status).toBe(GameInvitationStatus.Accepted);
		expect(game).toMatchObject({
			kind: 'friend',
			timeControl: '1/172800',
			startFen: START_FEN,
			record: [],
			elapsedMs: [],
			status: 'playing',
		});
		expect([game.white?.uuid, game.black?.uuid]).toEqual([invitee.uuid, inviter.uuid]);
		expect(notice.type).toBe(UserNotificationType.GameInvitationAccepted);
		expect([notice.actor?.uuid, notice.invitation?.uuid]).toEqual([invitee.uuid, uuid]);
	});
});
