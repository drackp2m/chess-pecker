import type {
	GameColor,
	GameInvitation as GameInvitationResponse,
} from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';
import { ListFriendsUseCase } from '../../friendship/use-case/list-friends.use-case';
import { Game } from '../../game/game.entity';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import { CreateNotificationsUseCase } from '../../notification/use-case/create-notifications.use-case';
import { Position } from '../../position/position.entity';
import { User } from '../../user/user.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
import { GameInvitation } from '../game-invitation.entity';
import { GameInvitationRepository } from '../game-invitation.repository';
import { presentInvitation } from '../util/game-invitation.util';

import { AnnounceGameInvitationUseCase } from './announce-game-invitation.use-case';

export interface InvitationTerms {
	readonly inviteeUuid: string;
	readonly inviterColor: GameColor | null;
	readonly timeControl: string;
	readonly startFen: string;
	readonly startPosition: Position | null;
	readonly rematchOf: Game | null;
}

@Injectable()
export class SendGameInvitationUseCase {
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

	async execute(inviter: User, terms: InvitationTerms): Promise<GameInvitationResponse> {
		const { inviteeUuid, ...content } = terms;
		const invitee = await this.resolveInvitee(inviter, inviteeUuid);

		if (await this.gameInvitationRepository.existsPending(inviter.uuid, invitee.uuid)) {
			throw new PreconditionFailedException('already exists', 'invitation');
		}

		await this.gameInvitationRepository.deleteExpired(inviter.uuid, invitee.uuid);

		const invitation = await this.gameInvitationRepository.insert(
			new GameInvitation({
				inviter,
				invitee,
				...content,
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
