import { Inject, Injectable } from '@nestjs/common';

import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { IsPlayingClockGameUseCase } from '../../live-game/use-case/is-playing-clock-game.use-case';
import { SocketGateway } from '../../socket/socket.gateway';
import { GameInvitation } from '../game-invitation.entity';

const PLAYERS = ['inviter', 'invitee'] as const;

@Injectable()
export class CheckClockPlayersUseCase {
	constructor(
		@Inject(SocketGateway)
		private readonly socketGateway: SocketGateway,
		@Inject(IsPlayingClockGameUseCase)
		private readonly isPlayingClockGameUseCase: IsPlayingClockGameUseCase,
	) {}

	async execute(invitation: GameInvitation, awaited: (typeof PLAYERS)[number]): Promise<void> {
		if (!this.socketGateway.isOnline(invitation[awaited].uuid)) {
			throw new PreconditionFailedException('not online', awaited);
		}

		for (const player of PLAYERS) {
			if (await this.isPlayingClockGameUseCase.execute(invitation[player].uuid)) {
				throw new PreconditionFailedException('already playing', player);
			}
		}
	}
}
