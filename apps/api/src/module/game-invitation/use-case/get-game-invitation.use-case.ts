import type { GameInvitation as GameInvitationResponse } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../../user/user.entity';
import { GameInvitationRepository } from '../game-invitation.repository';
import { presentInvitation } from '../util/game-invitation.util';

@Injectable()
export class GetGameInvitationUseCase {
	constructor(
		@Inject(GameInvitationRepository)
		private readonly gameInvitationRepository: GameInvitationRepository,
	) {}

	async execute(user: User, uuid: string): Promise<GameInvitationResponse> {
		return presentInvitation(await this.gameInvitationRepository.getOneOf(user.uuid, uuid));
	}
}
