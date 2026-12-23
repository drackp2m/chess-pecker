import { liveGameRequestSchema, playLiveMoveRequestSchema } from '@chesspecker/api-definitions';
import type { LiveGameReply } from '@chesspecker/api-definitions';
import { Inject, Logger } from '@nestjs/common';
import { OnGatewayConnection, WebSocketGateway } from '@nestjs/websockets';
import type { ZodType } from 'zod';

import { AppSocket } from '../socket/definition/socket-server.type';

import { OpenLiveGameUseCase } from './use-case/open-live-game.use-case';
import { PlayLiveMoveUseCase } from './use-case/play-live-move.use-case';
import { ResignLiveGameUseCase } from './use-case/resign-live-game.use-case';

type Reply = (reply: LiveGameReply) => void;

@WebSocketGateway()
export class LiveGameGateway implements OnGatewayConnection<AppSocket> {
	constructor(
		@Inject(OpenLiveGameUseCase)
		private readonly openLiveGameUseCase: OpenLiveGameUseCase,
		@Inject(PlayLiveMoveUseCase)
		private readonly playLiveMoveUseCase: PlayLiveMoveUseCase,
		@Inject(ResignLiveGameUseCase)
		private readonly resignLiveGameUseCase: ResignLiveGameUseCase,
	) {}

	handleConnection(socket: AppSocket): void {
		const { userUuid } = socket.data;

		socket.on('live-game:open', (payload: unknown, reply: unknown) => {
			void answer(liveGameRequestSchema, payload, reply, ({ uuid }) =>
				this.openLiveGameUseCase.execute(userUuid, uuid),
			);
		});
		socket.on('live-game:move', (payload: unknown, reply: unknown) => {
			void answer(playLiveMoveRequestSchema, payload, reply, (request) =>
				this.playLiveMoveUseCase.execute(userUuid, request),
			);
		});
		socket.on('live-game:resign', (payload: unknown, reply: unknown) => {
			void answer(liveGameRequestSchema, payload, reply, ({ uuid }) =>
				this.resignLiveGameUseCase.execute(userUuid, uuid),
			);
		});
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
