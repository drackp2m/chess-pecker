import { oppositeColor } from '@chesspecker/api-definitions';
import type { GameInvitation as GameInvitationResponse } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { GameRepository } from '../../game/game.repository';
import { User } from '../../user/user.entity';
import { GameInvitationRepository } from '../game-invitation.repository';

import { SendGameInvitationUseCase } from './send-game-invitation.use-case';

@Injectable()
export class AskRematchUseCase {
	constructor(
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
		@Inject(GameInvitationRepository)
		private readonly gameInvitationRepository: GameInvitationRepository,
		@Inject(SendGameInvitationUseCase)
		private readonly sendGameInvitationUseCase: SendGameInvitationUseCase,
	) {}

	async execute(user: User, gameUuid: string): Promise<GameInvitationResponse> {
		const game = await this.gameRepository.getOne({
			uuid: gameUuid,
			kind: 'friend',
			$or: [{ white: user.uuid }, { black: user.uuid }],
		});
		const color = user.uuid === game.white?.uuid ? 'white' : 'black';
		const rivalUuid = game[oppositeColor(color)]?.uuid;

		if (undefined === rivalUuid) {
			throw new NotFoundException('not exists', 'rival');
		}

		if ('over' !== game.status) {
			throw new PreconditionFailedException('not over', 'game');
		}

		if (await this.gameInvitationRepository.hasAskedRematch(rivalUuid, gameUuid)) {
			throw new PreconditionFailedException('already asked', 'rematch');
		}

		return this.sendGameInvitationUseCase.execute(user, {
			inviteeUuid: rivalUuid,
			inviterColor: oppositeColor(color),
			timeControl: game.timeControl ?? '',
			startFen: game.startFen,
			startPosition: game.startPosition ?? null,
			rematchOf: game,
		});
	}
}
