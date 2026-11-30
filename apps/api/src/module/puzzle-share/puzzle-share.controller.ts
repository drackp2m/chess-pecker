import {
	createPuzzleShareRequestSchema,
	getSentPuzzleSharesRequestSchema,
	puzzleShareResultRequestSchema,
} from '@chesspecker/api-definitions';
import type {
	CreatePuzzleShareRequest,
	GetSentPuzzleSharesRequest,
	PuzzleShare as PuzzleShareResponse,
	PuzzleShareResultRequest,
} from '@chesspecker/api-definitions';
import { Body, Controller, Get, Inject, Param, Post, Query } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { User } from '../user/user.entity';

import { CreatePuzzleShareUseCase } from './use-case/create-puzzle-share.use-case';
import { GetPuzzleShareUseCase } from './use-case/get-puzzle-share.use-case';
import { ListReceivedPuzzleSharesUseCase } from './use-case/list-received-puzzle-shares.use-case';
import { ListSentPuzzleSharesUseCase } from './use-case/list-sent-puzzle-shares.use-case';
import { PresentPuzzleShareUseCase } from './use-case/present-puzzle-share.use-case';
import { SubmitPuzzleShareAttemptUseCase } from './use-case/submit-puzzle-share-attempt.use-case';

@Controller('puzzle-share')
export class PuzzleShareController {
	constructor(
		@Inject(CreatePuzzleShareUseCase)
		private readonly createPuzzleShareUseCase: CreatePuzzleShareUseCase,
		@Inject(ListReceivedPuzzleSharesUseCase)
		private readonly listReceivedPuzzleSharesUseCase: ListReceivedPuzzleSharesUseCase,
		@Inject(ListSentPuzzleSharesUseCase)
		private readonly listSentPuzzleSharesUseCase: ListSentPuzzleSharesUseCase,
		@Inject(GetPuzzleShareUseCase)
		private readonly getPuzzleShareUseCase: GetPuzzleShareUseCase,
		@Inject(SubmitPuzzleShareAttemptUseCase)
		private readonly submitPuzzleShareAttemptUseCase: SubmitPuzzleShareAttemptUseCase,
		@Inject(PresentPuzzleShareUseCase)
		private readonly presentPuzzleShareUseCase: PresentPuzzleShareUseCase,
	) {}

	/** Both lists are fixed words, so they come before the uuid route that would eat them. */
	@Get('received')
	async listReceived(@CurrentUser() user: User): Promise<PuzzleShareResponse[]> {
		return this.listReceivedPuzzleSharesUseCase.execute(user);
	}

	/** The mirror's feed: what the caller sent, oldest first, from the stamp it stopped at. */
	@Get('sent')
	async listSent(
		@CurrentUser() user: User,
		@Query({ schema: getSentPuzzleSharesRequestSchema }) query: GetSentPuzzleSharesRequest<Date>,
	): Promise<PuzzleShareResponse[]> {
		return this.listSentPuzzleSharesUseCase.execute(user, query.since, query.limit);
	}

	@Get(':uuid')
	async getOne(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
	): Promise<PuzzleShareResponse> {
		const share = await this.getPuzzleShareUseCase.execute(user, uuid);

		return this.presentPuzzleShareUseCase.execute(share);
	}

	/**
	 * One call, however many friends it names: the front sends one at a time for now, and
	 * nothing here has to change when it stops doing that.
	 */
	@Post()
	async create(
		@CurrentUser() user: User,
		@Body({ schema: createPuzzleShareRequestSchema }) request: CreatePuzzleShareRequest,
	): Promise<PuzzleShareResponse> {
		return this.createPuzzleShareUseCase.execute(user, request);
	}

	@Post(':uuid/attempt')
	async submitAttempt(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
		@Body({ schema: puzzleShareResultRequestSchema }) request: PuzzleShareResultRequest,
	): Promise<PuzzleShareResponse> {
		return this.submitPuzzleShareAttemptUseCase.execute(user, uuid, request);
	}
}
