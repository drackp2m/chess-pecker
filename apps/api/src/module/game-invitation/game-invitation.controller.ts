import {
	createGameInvitationRequestSchema,
	rematchRequestSchema,
} from '@chesspecker/api-definitions';
import type {
	CreateGameInvitationRequest,
	GameInvitation,
	GameInvitations,
	RematchRequest,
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
import { AskRematchUseCase } from './use-case/ask-rematch.use-case';
import { CancelGameInvitationUseCase } from './use-case/cancel-game-invitation.use-case';
import { ConfirmGameInvitationUseCase } from './use-case/confirm-game-invitation.use-case';
import { CreateGameInvitationUseCase } from './use-case/create-game-invitation.use-case';
import { DeclineGameInvitationUseCase } from './use-case/decline-game-invitation.use-case';
import { GetGameInvitationUseCase } from './use-case/get-game-invitation.use-case';
import { ListGameInvitationsUseCase } from './use-case/list-game-invitations.use-case';
import { PostponeGameInvitationUseCase } from './use-case/postpone-game-invitation.use-case';

@Controller('game-invitation')
export class GameInvitationController {
	constructor(
		@Inject(ListGameInvitationsUseCase)
		private readonly listGameInvitationsUseCase: ListGameInvitationsUseCase,
		@Inject(GetGameInvitationUseCase)
		private readonly getGameInvitationUseCase: GetGameInvitationUseCase,
		@Inject(CreateGameInvitationUseCase)
		private readonly createGameInvitationUseCase: CreateGameInvitationUseCase,
		@Inject(AskRematchUseCase)
		private readonly askRematchUseCase: AskRematchUseCase,
		@Inject(AcceptGameInvitationUseCase)
		private readonly acceptGameInvitationUseCase: AcceptGameInvitationUseCase,
		@Inject(ConfirmGameInvitationUseCase)
		private readonly confirmGameInvitationUseCase: ConfirmGameInvitationUseCase,
		@Inject(PostponeGameInvitationUseCase)
		private readonly postponeGameInvitationUseCase: PostponeGameInvitationUseCase,
		@Inject(DeclineGameInvitationUseCase)
		private readonly declineGameInvitationUseCase: DeclineGameInvitationUseCase,
		@Inject(CancelGameInvitationUseCase)
		private readonly cancelGameInvitationUseCase: CancelGameInvitationUseCase,
	) {}

	@Get()
	async list(@CurrentUser() user: User): Promise<GameInvitations> {
		return this.listGameInvitationsUseCase.execute(user);
	}

	@Get(':uuid')
	async get(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<GameInvitation> {
		return this.getGameInvitationUseCase.execute(user, uuid);
	}

	@Post()
	async create(
		@CurrentUser() user: User,
		@Body({ schema: createGameInvitationRequestSchema }) request: CreateGameInvitationRequest,
	): Promise<GameInvitation> {
		return this.createGameInvitationUseCase.execute(user, request);
	}

	@Post('rematch')
	async askRematch(
		@CurrentUser() user: User,
		@Body({ schema: rematchRequestSchema }) { gameUuid }: RematchRequest,
	): Promise<GameInvitation> {
		return this.askRematchUseCase.execute(user, gameUuid);
	}

	@Patch(':uuid/accept')
	async accept(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<GameInvitation> {
		return this.acceptGameInvitationUseCase.execute(user, uuid);
	}

	@Patch(':uuid/confirm')
	async confirm(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<GameInvitation> {
		return this.confirmGameInvitationUseCase.execute(user, uuid);
	}

	@Patch(':uuid/postpone')
	@HttpCode(HttpStatus.NO_CONTENT)
	async postpone(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<void> {
		return this.postponeGameInvitationUseCase.execute(user, uuid);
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
