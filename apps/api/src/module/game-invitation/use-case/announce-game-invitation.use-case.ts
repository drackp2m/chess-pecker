import { Inject, Injectable, Logger } from '@nestjs/common';

import { SocketGateway } from '../../socket/socket.gateway';
import { GameInvitation } from '../game-invitation.entity';

@Injectable()
export class AnnounceGameInvitationUseCase {
	constructor(
		@Inject(SocketGateway)
		private readonly socketGateway: SocketGateway,
	) {}

	execute({ uuid, inviter, invitee }: GameInvitation): void {
		try {
			for (const person of [inviter, invitee]) {
				this.socketGateway.toUser(person.uuid).emit('game-invitation:changed');
			}
		} catch (error) {
			Logger.warn(
				`Could not announce invitation ${uuid}: ${String(error)}`,
				AnnounceGameInvitationUseCase.name,
			);
		}
	}
}
