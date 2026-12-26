import type { CreateGameInvitationRequest } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { mock, mockReset } from 'vitest-mock-extended';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { Position } from '../../position/position.entity';
import { PositionRepository } from '../../position/position.repository';
import { AFTER_E4_E5, START_FEN } from '../../sync/test/game.fixture';
import { User } from '../../user/user.entity';

import { CreateGameInvitationUseCase } from './create-game-invitation.use-case';
import { SendGameInvitationUseCase } from './send-game-invitation.use-case';

const REQUEST: CreateGameInvitationRequest = {
	inviteeUuid: 'bob',
	inviterColor: 'black',
	timeControl: '600~3',
};

const MATED = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';

describe('CreateGameInvitationUseCase', () => {
	const entityManager = mock<EntityManager>();
	const positionRepository = mock<PositionRepository>();
	const send = mock<SendGameInvitationUseCase>();
	const useCase = new CreateGameInvitationUseCase(entityManager, positionRepository, send);
	const ada = new User({ uuid: 'ada', username: 'ada', positionVisibility: 'nobody' });
	const bob = new User({ uuid: 'bob', username: 'bob', positionVisibility: 'nobody' });
	const fromPosition = { ...REQUEST, startPositionUuid: 'position' };

	const position = (owner: User, fen = AFTER_E4_E5): Position =>
		new Position({ uuid: 'position', owner, fen });

	beforeEach(() => {
		mockReset(entityManager);
		mockReset(positionRepository);
		mockReset(send);
		entityManager.fork.mockReturnValue(entityManager);
		entityManager.find.mockResolvedValue([]);
	});

	it('refuses a position nobody can play from', async () => {
		await expect(useCase.execute(ada, { ...REQUEST, startFen: 'not a fen' })).rejects.toThrow(
			PreconditionFailedException,
		);
		expect(send.execute).not.toHaveBeenCalled();
	});

	it('answers not found for a position that whoever invites cannot see', async () => {
		positionRepository.getOne.mockResolvedValue(position(bob));

		await expect(useCase.execute(ada, fromPosition)).rejects.toThrow(NotFoundException);
		expect(send.execute).not.toHaveBeenCalled();
	});

	it('refuses a saved position where the game is over', async () => {
		positionRepository.getOne.mockResolvedValue(position(ada, MATED));

		await expect(useCase.execute(ada, fromPosition)).rejects.toThrow(PreconditionFailedException);
	});

	it('starts where every game does when nothing else is asked', async () => {
		await useCase.execute(ada, REQUEST);

		expect(send.execute).toHaveBeenCalledWith(ada, {
			...REQUEST,
			startFen: START_FEN,
			startPosition: null,
			rematchOf: null,
		});
	});

	it('starts from a saved position and keeps the link to it', async () => {
		const own = position(ada);

		positionRepository.getOne.mockResolvedValue(own);
		await useCase.execute(ada, fromPosition);

		expect(send.execute).toHaveBeenCalledWith(ada, {
			...REQUEST,
			startFen: AFTER_E4_E5,
			startPosition: own,
			rematchOf: null,
		});
	});
});
