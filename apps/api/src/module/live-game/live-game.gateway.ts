import {
	answerDrawRequestSchema,
	answerUndoRequestSchema,
	askUndoRequestSchema,
	exploreLiveGameRequestSchema,
	liveGameRequestSchema,
	openLiveGameRequestSchema,
	playLiveMoveRequestSchema,
} from '@chesspecker/api-definitions';
import type { LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Logger } from '@nestjs/common';
import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway } from '@nestjs/websockets';
import type { ZodType } from 'zod';

import { AppSocket } from '../socket/definition/socket-server.type';

import { AnnounceConnectionUseCase } from './use-case/announce-connection.use-case';
import { AnnounceDisconnectionUseCase } from './use-case/announce-disconnection.use-case';
import { AnswerDrawUseCase } from './use-case/answer-draw.use-case';
import { AnswerUndoUseCase } from './use-case/answer-undo.use-case';
import { AskUndoUseCase } from './use-case/ask-undo.use-case';
import { ClaimLiveGameUseCase } from './use-case/claim-live-game.use-case';
import { ExploreLiveGameUseCase } from './use-case/explore-live-game.use-case';
import { LeaveLiveGameUseCase } from './use-case/leave-live-game.use-case';
import { OfferDrawUseCase } from './use-case/offer-draw.use-case';
import { OpenLiveGameUseCase } from './use-case/open-live-game.use-case';
import { PlayLiveMoveUseCase } from './use-case/play-live-move.use-case';
import { ResignLiveGameUseCase } from './use-case/resign-live-game.use-case';

type Reply = (reply: LiveGameReply) => void;

@WebSocketGateway()
export class LiveGameGateway
	implements OnGatewayConnection<AppSocket>, OnGatewayDisconnect<AppSocket>
{
	constructor(
		@Inject(OpenLiveGameUseCase)
		private readonly openLiveGameUseCase: OpenLiveGameUseCase,
		@Inject(PlayLiveMoveUseCase)
		private readonly playLiveMoveUseCase: PlayLiveMoveUseCase,
		@Inject(ExploreLiveGameUseCase)
		private readonly exploreLiveGameUseCase: ExploreLiveGameUseCase,
		@Inject(ResignLiveGameUseCase)
		private readonly resignLiveGameUseCase: ResignLiveGameUseCase,
		@Inject(ClaimLiveGameUseCase)
		private readonly claimLiveGameUseCase: ClaimLiveGameUseCase,
		@Inject(OfferDrawUseCase)
		private readonly offerDrawUseCase: OfferDrawUseCase,
		@Inject(AnswerDrawUseCase)
		private readonly answerDrawUseCase: AnswerDrawUseCase,
		@Inject(AskUndoUseCase)
		private readonly askUndoUseCase: AskUndoUseCase,
		@Inject(AnswerUndoUseCase)
		private readonly answerUndoUseCase: AnswerUndoUseCase,
		@Inject(LeaveLiveGameUseCase)
		private readonly leaveLiveGameUseCase: LeaveLiveGameUseCase,
		@Inject(AnnounceConnectionUseCase)
		private readonly announceConnectionUseCase: AnnounceConnectionUseCase,
		@Inject(AnnounceDisconnectionUseCase)
		private readonly announceDisconnectionUseCase: AnnounceDisconnectionUseCase,
	) {}

	handleConnection(socket: AppSocket): void {
		this.listenToPresence(socket);
		this.listenToPlay(socket);
		this.listenToUndos(socket);
		this.listenToEndings(socket);
		void settled(this.announceConnectionUseCase.execute(socket.data.userUuid));
	}

	handleDisconnect(socket: AppSocket): void {
		void settled(this.announceDisconnectionUseCase.execute(socket.data.userUuid, socket.id));
	}

	private listenToPresence(socket: AppSocket): void {
		const visitor = { userUuid: socket.data.userUuid, socketId: socket.id };

		socket.on('live-game:open', (payload: unknown, reply: unknown) => {
			void answer(openLiveGameRequestSchema, payload, reply, (request) =>
				this.openLiveGameUseCase.execute(visitor, request),
			);
		});
		socket.on('live-game:leave', (payload: unknown) => {
			const request = liveGameRequestSchema.safeParse(payload);

			if (request.success) {
				void settled(this.leaveLiveGameUseCase.execute(socket.id, request.data.uuid));
			}
		});
	}

	private listenToPlay(socket: AppSocket): void {
		const { userUuid } = socket.data;

		socket.on('live-game:move', (payload: unknown, reply: unknown) => {
			void answer(playLiveMoveRequestSchema, payload, reply, (request) =>
				this.playLiveMoveUseCase.execute(userUuid, request),
			);
		});
		socket.on('live-game:explore', (payload: unknown, reply: unknown) => {
			void answer(exploreLiveGameRequestSchema, payload, reply, (request) =>
				this.exploreLiveGameUseCase.execute(userUuid, request),
			);
		});
		socket.on('live-game:offer-draw', (payload: unknown, reply: unknown) => {
			void answer(liveGameRequestSchema, payload, reply, ({ uuid }) =>
				this.offerDrawUseCase.execute(userUuid, uuid),
			);
		});
		socket.on('live-game:answer-draw', (payload: unknown, reply: unknown) => {
			void answer(answerDrawRequestSchema, payload, reply, (request) =>
				this.answerDrawUseCase.execute(userUuid, request),
			);
		});
	}

	private listenToUndos(socket: AppSocket): void {
		const { userUuid } = socket.data;

		socket.on('live-game:ask-undo', (payload: unknown, reply: unknown) => {
			void answer(askUndoRequestSchema, payload, reply, (request) =>
				this.askUndoUseCase.execute(userUuid, request),
			);
		});
		socket.on('live-game:answer-undo', (payload: unknown, reply: unknown) => {
			void answer(answerUndoRequestSchema, payload, reply, (request) =>
				this.answerUndoUseCase.execute(userUuid, request),
			);
		});
	}

	private listenToEndings(socket: AppSocket): void {
		const { userUuid } = socket.data;

		socket.on('live-game:resign', (payload: unknown, reply: unknown) => {
			void answer(liveGameRequestSchema, payload, reply, ({ uuid }) =>
				this.resignLiveGameUseCase.execute(userUuid, uuid),
			);
		});
		socket.on('live-game:claim', (payload: unknown, reply: unknown) => {
			void answer(liveGameRequestSchema, payload, reply, ({ uuid }) =>
				this.claimLiveGameUseCase.execute(userUuid, uuid),
			);
		});
	}
}

async function settled(announcement: Promise<void>): Promise<void> {
	try {
		await announcement;
	} catch (error) {
		Logger.error(`Could not announce who is in a game: ${String(error)}`, LiveGameGateway.name);
	}
}

async function answer<T>(
	schema: ZodType<T>,
	payload: unknown,
	reply: unknown,
	handle: (request: T) => Promise<LiveGameReply>,
): Promise<void> {
	if (!isReply(reply)) {
		return;
	}

	const request = schema.safeParse(payload);

	if (!request.success) {
		reply({ kind: 'refused', reason: 'invalid' });

		return;
	}

	try {
		reply(await handle(request.data));
	} catch (error) {
		Logger.error(`Could not answer a live game message: ${String(error)}`, LiveGameGateway.name);
		reply({ kind: 'refused', reason: 'failed' });
	}
}

function isReply(reply: unknown): reply is Reply {
	return 'function' === typeof reply;
}
