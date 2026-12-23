import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';
import type { MockInstance } from 'vitest';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { Friendship } from '../../friendship/friendship.entity';
import { Game } from '../../game/game.entity';
import { UserNotification } from '../../notification/user-notification.entity';
import { SocketGateway } from '../../socket/socket.gateway';
import { START_FEN } from '../../sync/test/game.fixture';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { SeededInvitation, findInvitation, seedInvitation } from '../test/game-invitation.fixture';

import { ConfirmGameInvitationUseCase } from './confirm-game-invitation.use-case';

describe('ConfirmGameInvitationUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ConfirmGameInvitationUseCase;
	let seeded: SeededInvitation;
	let isOnline: MockInstance<SocketGateway['isOnline']>;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ConfirmGameInvitationUseCase, { strict: false });
		isOnline = vi.spyOn(module.get(SocketGateway, { strict: false }), 'isOnline');
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		isOnline.mockReturnValue(true);
		seeded = await seedInvitation(entityManager, { readyAt: new Date() });
	});

	it('answers not found to whoever received it', async () => {
		await expect(useCase.execute(seeded.invitee, seeded.uuid)).rejects.toThrow(NotFoundException);
	});

	it('refuses to start a game with somebody who is no longer a friend', async () => {
		await entityManager.fork().nativeDelete(Friendship, {});

		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toThrow(ForbiddenException);
	});

	it('refuses when nobody is waiting for the answer', async () => {
		seeded = await seedInvitation(entityManager);

		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toMatchObject({
			response: { invitation: 'not ready' },
		});
	});

	it('refuses when the answer comes too late', async () => {
		seeded = await seedInvitation(entityManager, { readyAt: new Date(Date.now() - 31_000) });

		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toMatchObject({
			response: { invitation: 'not ready' },
		});
	});

	it('refuses when the friend who was waiting has left', async () => {
		isOnline.mockReturnValue(false);

		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toMatchObject({
			response: { invitee: 'not online' },
		});
		expect(isOnline).toHaveBeenCalledWith(seeded.invitee.uuid);
		expect(await entityManager.fork().count(Game)).toBe(0);
	});

	it('refuses while whoever invited plays another clock game', async () => {
		await entityManager
			.fork()
			.persist(
				new Game({
					kind: 'friend',
					owner: seeded.inviter,
					white: seeded.inviter,
					startFen: START_FEN,
					timeControl: '600',
					record: [],
					elapsedMs: [],
					status: 'playing',
				}),
			)
			.flush();

		await expect(useCase.execute(seeded.inviter, seeded.uuid)).rejects.toMatchObject({
			response: { inviter: 'already playing' },
		});
		expect(await entityManager.fork().count(Game)).toBe(1);
	});

	it('starts a single game when it is confirmed twice at once', async () => {
		const answers = await Promise.allSettled([
			useCase.execute(seeded.inviter, seeded.uuid),
			useCase.execute(seeded.inviter, seeded.uuid),
		]);

		expect(answers.filter(({ status }) => 'fulfilled' === status)).toHaveLength(1);
		expect(await entityManager.fork().count(Game)).toBe(1);
	});

	it('starts the game with the terms of the invitation', async () => {
		const { inviter, invitee, uuid } = seeded;
		const { gameUuid, confirmWithinMs } = await useCase.execute(inviter, uuid);
		const game = await entityManager.fork().findOneOrFail(Game, { uuid: gameUuid ?? '' });
		const invitation = await findInvitation(entityManager, uuid);

		expect(confirmWithinMs).toBeNull();
		expect(invitation).toMatchObject({ status: GameInvitationStatus.Accepted, readyAt: null });
		expect(game).toMatchObject({
			kind: 'friend',
			timeControl: '600+2',
			startFen: START_FEN,
			record: [],
			status: 'playing',
		});
		expect([game.white?.uuid, game.black?.uuid]).toEqual([invitee.uuid, inviter.uuid]);
		expect(await entityManager.fork().count(UserNotification)).toBe(0);
	});
});
