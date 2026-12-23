import type {
	CreateGameInvitationRequest,
	GameInvitation as GameInvitationResponse,
} from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { ListFriendsUseCase } from '../../friendship/use-case/list-friends.use-case';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { GameInvitation } from '../game-invitation.entity';
import { GameInvitationRepository } from '../game-invitation.repository';
import { presentInvitation } from '../util/game-invitation.util';
import { resolveStartFen } from '../util/start-fen.util';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';

@Injectable()
export class CreateGameInvitationUseCase {
	constructor(
		@Inject(GameInvitationRepository)
		private readonly gameInvitationRepository: GameInvitationRepository,
		@Inject(ListFriendsUseCase)
		private readonly listFriendsUseCase: ListFriendsUseCase,
		@Inject(CreateNotificationsUseCase)
		private readonly createNotificationsUseCase: CreateNotificationsUseCase,
		@Inject(AnnounceGameInvitationUseCase)
		private readonly announceGameInvitationUseCase: AnnounceGameInvitationUseCase,
	) {}

	async execute(
		inviter: User,
		request: CreateGameInvitationRequest,
	): Promise<GameInvitationResponse> {
		const invitee = await this.resolveInvitee(inviter, request.inviteeUuid);
		const startFen = resolveStartFen(request.startFen);

		if (await this.gameInvitationRepository.existsPending(inviter.uuid, invitee.uuid)) {
			throw new PreconditionFailedException('already exists', 'invitation');
		}

		await this.gameInvitationRepository.deleteExpired(inviter.uuid, invitee.uuid);

		const invitation = await this.gameInvitationRepository.insert(
			new GameInvitation({
				inviter,
				invitee,
				inviterColor: request.inviterColor,
				timeControl: request.timeControl,
				startFen,
				status: GameInvitationStatus.Pending,
			}),
		);

		await this.notifyInvitee(invitation);
		this.announceGameInvitationUseCase.execute(invitation);

		return presentInvitation(invitation);
	}

	private async resolveInvitee(inviter: User, uuid: string): Promise<User> {
		const friends = await this.listFriendsUseCase.execute(inviter);
		const invitee = friends.find((friend) => friend.uuid === uuid);

		if (undefined === invitee) {
			throw new ForbiddenException('not a friend', 'inviteeUuid');
		}

		return invitee;
	}

	private async notifyInvitee(invitation: GameInvitation): Promise<void> {
		await this.createNotificationsUseCase.execute([
			{
				user: invitation.invitee,
				type: UserNotificationType.GameInvitation,
				actor: invitation.inviter,
				invitation,
			},
		]);
	}
}
