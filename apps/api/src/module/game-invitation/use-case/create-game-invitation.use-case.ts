import type {
	CreateGameInvitationRequest,
	GameInvitation as GameInvitationResponse,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PositionRepository } from '../../position/position.repository';
import { canSeePosition, positionOwner } from '../../position/util/position-detail.util';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { User } from '../../user/user.entity';
import { resolveStartFen } from '../util/start-fen.util';

import { InvitationTerms, SendGameInvitationUseCase } from './send-game-invitation.use-case';

type InvitationStart = Pick<InvitationTerms, 'startFen' | 'startPosition'>;

@Injectable()
export class CreateGameInvitationUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(PositionRepository)
		private readonly positionRepository: PositionRepository,
		@Inject(SendGameInvitationUseCase)
		private readonly sendGameInvitationUseCase: SendGameInvitationUseCase,
	) {}

	async execute(
		inviter: User,
		request: CreateGameInvitationRequest,
	): Promise<GameInvitationResponse> {
		const { inviteeUuid, inviterColor, timeControl, startFen, startPositionUuid } = request;
		const start =
			undefined === startPositionUuid
				? { startFen: resolveStartFen(startFen), startPosition: null }
				: await this.startAt(inviter, startPositionUuid);

		return this.sendGameInvitationUseCase.execute(inviter, {
			inviteeUuid,
			inviterColor,
			timeControl,
			...start,
			rematchOf: null,
		});
	}

	private async startAt(inviter: User, uuid: string): Promise<InvitationStart> {
		const position = await this.positionRepository.getOne({ uuid }, { populate: ['owner'] });
		const viewer = await loadViewer(this.entityManager.fork(), inviter, [positionOwner(position)]);

		if (!canSeePosition(viewer, position)) {
			throw new NotFoundException('not exists', 'position');
		}

		return { startFen: resolveStartFen(position.fen), startPosition: position };
	}
}
