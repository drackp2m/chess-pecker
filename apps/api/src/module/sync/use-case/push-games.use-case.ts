import { gameSyncTransition, pushGameNodeSchema } from '@chesspecker/api-definitions';
import type {
	PushBatchResult,
	PushGameNodeParsed,
	PushGamesRequestParsed,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import type { EntityData } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { GenerateNowDateUseCase } from '../../../shared/use-case/generate-now-date.use-case';
import { Game } from '../../game/game.entity';
import { checkGame } from '../../game/util/game-check.util';
import { Position } from '../../position/position.entity';
import { canSeePosition, positionOwner } from '../../position/util/position-detail.util';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { User } from '../../user/user.entity';
import { BatchPushOutcome, assertDistinct } from '../definition/batch-push-outcome';
import { GameSyncClashException } from '../definition/game-sync-clash.exception';
import { GameIndex, loadGameIndex } from '../util/game-index.util';
import { ImportRoom, loadImportRoom } from '../util/import-room.util';
import { lockUserPushes } from '../util/sync-push-lock.util';

interface GamePushContext {
	readonly entityManager: EntityManager;
	readonly user: User;
	readonly stored: GameIndex;
	readonly room: ImportRoom;
	readonly starts: ReadonlyMap<string, Position>;
	readonly outcome: BatchPushOutcome;
}

@Injectable()
export class PushGamesUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(ApplySyncTimestampsUseCase)
		private readonly applySyncTimestampsUseCase: ApplySyncTimestampsUseCase,
	) {}

	async execute(user: User, request: PushGamesRequestParsed): Promise<PushBatchResult> {
		assertDistinct(request.games, 'game');

		const outcome = await this.entityManager.transactional(async (entityManager) => {
			await lockUserPushes(entityManager, user);

			const batch = new BatchPushOutcome(
				new GenerateNowDateUseCase().execute(),
				this.applySyncTimestampsUseCase,
			);
			const games = batch.parse(request.games, pushGameNodeSchema);
			const context: GamePushContext = {
				entityManager,
				user,
				stored: await loadGameIndex(entityManager, user, games),
				room: await loadImportRoom(entityManager, user, games),
				starts: await loadStarts(entityManager, user, games),
				outcome: batch,
			};

			for (const node of games) {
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

		const refusal = context.room.refusalOf(node) ?? checkStart(context, node);

		if (undefined !== refusal) {
			context.outcome.reject(node.clientRef, refusal);

			return;
		}

		this.insertGame(context, node, startOf(context, node));
	}

	private async refreshGame(
		context: GamePushContext,
		game: Game,
		node: PushGameNodeParsed,
	): Promise<void> {
		if (game.owner.uuid !== context.user.uuid) {
			context.outcome.reject(node.clientRef, 'not a game of yours');

			return;
		}

		const transition = gameSyncTransition(
			{
				record: game.record,
				explorations: game.explorations ?? undefined,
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

		if (!context.outcome.stamp(stamped, { updatedAt: node.updatedAt }, node.clientRef)) {
			return false;
		}

		await context.entityManager.nativeUpdate(
			Game,
			{ uuid: game.uuid },
			{
				record: node.record,
				explorations: node.explorations ?? null,
				status: node.status,
				result: node.result,
				termination: node.termination,
				updatedAt: stamped.updatedAt,
				receivedAt: context.outcome.receivedAt,
			},
		);

		return true;
	}

	private insertGame(
		context: GamePushContext,
		node: PushGameNodeParsed,
		start: Position | undefined,
	): void {
		const game = new Game(buildGame(context.user, node, start));

		if (!context.outcome.stamp(game, node, node.clientRef)) {
			return;
		}

		game.clientRef = node.clientRef;
		game.receivedAt = context.outcome.receivedAt;

		context.entityManager.persist(game);
		context.stored.add(game);
		context.room.add(game);
		context.outcome.keep(node.clientRef, game.uuid);
	}
}

function checkStart(context: GamePushContext, node: PushGameNodeParsed): string | undefined {
	if (undefined === node.startPositionUuid) {
		return undefined;
	}

	const start = context.starts.get(node.startPositionUuid);

	if (undefined === start) {
		return 'startPositionUuid is not a position you can use';
	}

	return start.fen === node.startFen ? undefined : 'startFen is not the fen of startPositionUuid';
}

function startOf(context: GamePushContext, node: PushGameNodeParsed): Position | undefined {
	return undefined === node.startPositionUuid
		? undefined
		: context.starts.get(node.startPositionUuid);
}

async function loadStarts(
	entityManager: EntityManager,
	user: User,
	nodes: readonly PushGameNodeParsed[],
): Promise<ReadonlyMap<string, Position>> {
	const uuids = nodes.flatMap((node) =>
		undefined === node.startPositionUuid ? [] : [node.startPositionUuid],
	);

	if (0 === uuids.length) {
		return new Map();
	}

	const positions = await entityManager.find(
		Position,
		{ uuid: { $in: uuids } },
		{ populate: ['owner'] },
	);
	const viewer = await loadViewer(entityManager, user, positions.map(positionOwner));

	return new Map(
		positions
			.filter((position) => canSeePosition(viewer, position))
			.map((position) => [position.uuid, position]),
	);
}

function buildGame(
	user: User,
	node: PushGameNodeParsed,
	start: Position | undefined,
): EntityData<Game> {
	return {
		owner: user,
		kind: node.kind,
		white: 'white' === node.playerColor ? user : null,
		black: 'black' === node.playerColor ? user : null,
		whiteLabel: node.whiteLabel ?? null,
		blackLabel: node.blackLabel ?? null,
		startFen: node.startFen,
		startPosition: start ?? null,
		record: node.record,
		explorations: node.explorations ?? null,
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
