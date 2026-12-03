import { gameSyncTransition } from '@chesspecker/api-definitions';
import type {
	PushGameNodeParsed,
	PushGamesRequestParsed,
	PushGamesResult,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import type { EntityData } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { GenerateNowDateUseCase } from '../../../shared/use-case/generate-now-date.use-case';
import { Game } from '../../game/game.entity';
import { checkGame } from '../../game/util/game-check.util';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { User } from '../../user/user.entity';
import { GamePushOutcome } from '../definition/game-push-outcome';
import { GameSyncClashException } from '../definition/game-sync-clash.exception';
import { GameIndex, loadGameIndex } from '../util/game-index.util';
import { lockUserPushes } from '../util/sync-push-lock.util';

interface GamePushContext {
	readonly entityManager: EntityManager;
	readonly user: User;
	readonly receivedAt: Date;
	readonly stored: GameIndex;
	readonly outcome: GamePushOutcome;
}

@Injectable()
export class PushGamesUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(ApplySyncTimestampsUseCase)
		private readonly applySyncTimestampsUseCase: ApplySyncTimestampsUseCase,
	) {}

	async execute(user: User, request: PushGamesRequestParsed): Promise<PushGamesResult> {
		assertDistinct(request.games);

		const outcome = await this.entityManager.transactional(async (entityManager) => {
			await lockUserPushes(entityManager, user);

			const receivedAt = new GenerateNowDateUseCase().execute();
			const context: GamePushContext = {
				entityManager,
				user,
				receivedAt,
				stored: await loadGameIndex(entityManager, user, request.games),
				outcome: new GamePushOutcome(receivedAt),
			};

			for (const node of request.games) {
				await this.pushGame(context, node);
			}

			return context.outcome;
		});

		return outcome.toResult();
	}

	private async pushGame(context: GamePushContext, node: PushGameNodeParsed): Promise<void> {
		const reason = checkGame(node);

		if (undefined !== reason) {
			context.outcome.reject(node.clientRef, reason);

			return;
		}

		const existing = context.stored.find(node);

		if (undefined !== existing) {
			await this.refreshGame(context, existing, node);

			return;
		}

		const twin = context.stored.findImport(node.importKey);

		if (undefined !== twin) {
			throw new GameSyncClashException(node.clientRef, twin.uuid);
		}

		this.insertGame(context, node);
	}

	private async refreshGame(
		context: GamePushContext,
		game: Game,
		node: PushGameNodeParsed,
	): Promise<void> {
		if (game.owner.uuid !== context.user.uuid) {
			throw new ForbiddenException('not allowed', 'game');
		}

		const transition = gameSyncTransition(
			{
				record: game.record ?? undefined,
				moves: game.moves,
				result: game.result ?? null,
				termination: game.termination ?? null,
			},
			node,
		);

		if ('clash' === transition) {
			throw new GameSyncClashException(node.clientRef, game.uuid);
		}

		if ('forward' === transition && !(await this.moveGame(context, game, node))) {
			return;
		}

		context.outcome.keep(node.clientRef, game.uuid);
	}

	private async moveGame(
		context: GamePushContext,
		game: Game,
		node: PushGameNodeParsed,
	): Promise<boolean> {
		const stamped = new Game({ createdAt: game.createdAt, updatedAt: game.updatedAt });

		if (!this.stamp(context, stamped, { updatedAt: node.updatedAt }, node.clientRef)) {
			return false;
		}

		await context.entityManager.nativeUpdate(
			Game,
			{ uuid: game.uuid },
			{
				record: node.record ?? null,
				moves: node.moves,
				clocks: node.clocks ?? null,
				status: node.status,
				result: node.result,
				termination: node.termination,
				updatedAt: stamped.updatedAt,
				receivedAt: context.receivedAt,
			},
		);

		return true;
	}

	private insertGame(context: GamePushContext, node: PushGameNodeParsed): void {
		const game = new Game(buildGame(context.user, node));

		if (!this.stamp(context, game, node, node.clientRef)) {
			return;
		}

		game.clientRef = node.clientRef;
		game.receivedAt = context.receivedAt;

		context.entityManager.persist(game);
		context.stored.add(game);
		context.outcome.keep(node.clientRef, game.uuid);
	}

	private stamp(
		context: GamePushContext,
		game: Game,
		timestamps: Pick<PushGameNodeParsed, 'createdAt' | 'updatedAt'>,
		clientRef: string,
	): boolean {
		try {
			this.applySyncTimestampsUseCase.execute(game, timestamps);

			return true;
		} catch (error) {
			if (!(error instanceof BadRequestException)) {
				throw error;
			}

			context.outcome.reject(clientRef, describeRefusal(error));

			return false;
		}
	}
}

function buildGame(user: User, node: PushGameNodeParsed): EntityData<Game> {
	return {
		owner: user,
		kind: node.kind,
		white: 'white' === node.playerColor ? user : null,
		black: 'black' === node.playerColor ? user : null,
		whiteLabel: node.whiteLabel ?? null,
		blackLabel: node.blackLabel ?? null,
		startFen: node.startFen,
		record: node.record ?? null,
		moves: node.moves,
		clocks: node.clocks ?? null,
		status: node.status,
		result: node.result,
		termination: node.termination,
		timeControlInitialMs: node.timeControl?.initialMs ?? null,
		timeControlIncrementMs: node.timeControl?.incrementMs ?? null,
		boardSeed: node.boardSeed ?? null,
		headers: node.headers ?? null,
		importKey: node.importKey ?? null,
		opponentModel: node.opponentModel ?? null,
		stockfishElo: node.stockfishElo ?? null,
	};
}

function describeRefusal(error: BadRequestException): string {
	const response = error.getResponse();

	if ('string' === typeof response) {
		return response;
	}

	return Object.entries(response)
		.map(([field, detail]) => `${field} ${String(detail)}`)
		.join(', ');
}

function assertDistinct(nodes: readonly PushGameNodeParsed[]): void {
	const clientRefs = new Set(nodes.map((node) => node.clientRef));

	if (clientRefs.size !== nodes.length) {
		throw new BadRequestException('lists a game twice', 'games');
	}
}
