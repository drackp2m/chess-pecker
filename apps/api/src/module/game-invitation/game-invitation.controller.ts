import { createGameInvitationRequestSchema } from '@chesspecker/api-definitions';
import type {
	CreateGameInvitationRequest,
	GameInvitation,
	GameInvitations,
} from '@chesspecker/api-definitions';
import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	HttpStatus,
	Inject,
	Param,
	Patch,
	Post,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { User } from '../user/user.entity';

import { AcceptGameInvitationUseCase } from './use-case/accept-game-invitation.use-case';
import { CancelGameInvitationUseCase } from './use-case/cancel-game-invitation.use-case';
import { CreateGameInvitationUseCase } from './use-case/create-game-invitation.use-case';
import { DeclineGameInvitationUseCase } from './use-case/decline-game-invitation.use-case';
import { ListGameInvitationsUseCase } from './use-case/list-game-invitations.use-case';

@Controller('game-invitation')
export class GameInvitationController {
	constructor(
		@Inject(ListGameInvitationsUseCase)
		private readonly listGameInvitationsUseCase: ListGameInvitationsUseCase,
		@Inject(CreateGameInvitationUseCase)
		private readonly createGameInvitationUseCase: CreateGameInvitationUseCase,
		@Inject(AcceptGameInvitationUseCase)
		private readonly acceptGameInvitationUseCase: AcceptGameInvitationUseCase,
		@Inject(DeclineGameInvitationUseCase)
		private readonly declineGameInvitationUseCase: DeclineGameInvitationUseCase,
		@Inject(CancelGameInvitationUseCase)
		private readonly cancelGameInvitationUseCase: CancelGameInvitationUseCase,
	) {}

	@Get()
	async list(@CurrentUser() user: User): Promise<GameInvitations> {
		return this.listGameInvitationsUseCase.execute(user);
	}

	@Post()
	async create(
		@CurrentUser() user: User,
		@Body({ schema: createGameInvitationRequestSchema }) request: CreateGameInvitationRequest,
	): Promise<GameInvitation> {
		return this.createGameInvitationUseCase.execute(user, request);
	}

	@Patch(':uuid/accept')
	async accept(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<GameInvitation> {
		return this.acceptGameInvitationUseCase.execute(user, uuid);
	}

	@Patch(':uuid/decline')
	@HttpCode(HttpStatus.NO_CONTENT)
	async decline(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<void> {
		return this.declineGameInvitationUseCase.execute(user, uuid);
	}

	@Delete(':uuid')
	@HttpCode(HttpStatus.NO_CONTENT)
	async cancel(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<void> {
		return this.cancelGameInvitationUseCase.execute(user, uuid);
	}
}
