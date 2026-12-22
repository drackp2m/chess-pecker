import { pushPositionNodeSchema } from '@chesspecker/api-definitions';
import type {
	PushBatchResult,
	PushPositionNodeParsed,
	PushPositionsRequestParsed,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { GenerateNowDateUseCase } from '../../../shared/use-case/generate-now-date.use-case';
import { Game } from '../../game/game.entity';
import { canSeeGame, gamePeople } from '../../game/util/game-people.util';
import { isReachedThrough } from '../../lineage/util/lineage-access.util';
import { Position } from '../../position/position.entity';
import { checkPosition, checkSource } from '../../position/util/position-check.util';
import { loadViewer } from '../../privacy/util/load-viewer.util';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { User } from '../../user/user.entity';
import { BatchPushOutcome, assertDistinct } from '../definition/batch-push-outcome';
import { lockUserPushes } from '../util/sync-push-lock.util';

interface PositionPushContext {
	readonly entityManager: EntityManager;
	readonly user: User;
	readonly stored: PositionIndex;
	readonly sources: ReadonlyMap<string, Game>;
	readonly outcome: BatchPushOutcome;
}

interface PositionIndex {
	readonly byUuid: ReadonlyMap<string, Position>;
	readonly byClientRef: ReadonlyMap<string, Position>;
}

@Injectable()
export class PushPositionsUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(ApplySyncTimestampsUseCase)
		private readonly applySyncTimestampsUseCase: ApplySyncTimestampsUseCase,
	) {}

	async execute(user: User, request: PushPositionsRequestParsed): Promise<PushBatchResult> {
		assertDistinct(request.positions, 'position');

		const outcome = await this.entityManager.transactional(async (entityManager) => {
			await lockUserPushes(entityManager, user);

			const batch = new BatchPushOutcome(
				new GenerateNowDateUseCase().execute(),
				this.applySyncTimestampsUseCase,
			);
			const positions = batch.parse(request.positions, pushPositionNodeSchema);
			const context: PositionPushContext = {
				entityManager,
				user,
				stored: await loadPositions(entityManager, positions),
				sources: await loadSources(entityManager, user, positions),
				outcome: batch,
			};

			for (const node of positions) {
				await this.pushPosition(context, node);
			}

			return context.outcome;
		});

		return outcome.toResult();
	}

	private async pushPosition(
		context: PositionPushContext,
		node: PushPositionNodeParsed,
	): Promise<void> {
		const existing = findStored(context.stored, node);

		if (undefined !== existing) {
			await this.refreshPosition(context, existing, node);

			return;
		}

		const reason = checkPosition(node) ?? sourceReason(context, node);

		if (undefined !== reason) {
			context.outcome.reject(node.clientRef, reason);

			return;
		}

		this.insertPosition(context, node);
	}

	private async refreshPosition(
		context: PositionPushContext,
		position: Position,
		node: PushPositionNodeParsed,
	): Promise<void> {
		if (position.owner.uuid !== context.user.uuid) {
			context.outcome.reject(node.clientRef, 'not a position of yours');

			return;
		}

		if (
			isNewerVisibility(position, node) &&
			!(await this.moveVisibility(context, position, node))
		) {
			return;
		}

		context.outcome.keep(node.clientRef, position.uuid);
	}

	private async moveVisibility(
		context: PositionPushContext,
		position: Position,
		node: PushPositionNodeParsed,
	): Promise<boolean> {
		const stamped = new Position({ createdAt: position.createdAt, updatedAt: position.updatedAt });

		if (!context.outcome.stamp(stamped, { updatedAt: node.updatedAt }, node.clientRef)) {
			return false;
		}

		await context.entityManager.nativeUpdate(
			Position,
			{ uuid: position.uuid },
			{
				visibility: node.visibility,
				updatedAt: stamped.updatedAt,
				receivedAt: context.outcome.receivedAt,
			},
		);

		return true;
	}

	private insertPosition(context: PositionPushContext, node: PushPositionNodeParsed): void {
		const position = new Position({
			owner: context.user,
			fen: node.fen,
			title: node.title ?? null,
			sourceGame: sourceOf(context, node) ?? null,
			sourceAt: node.sourceAt ?? null,
			sourceMoves: node.sourceMoves ?? null,
			visibility: node.visibility,
		});

		if (!context.outcome.stamp(position, node, node.clientRef)) {
			return;
		}

		position.clientRef = node.clientRef;
		position.receivedAt = context.outcome.receivedAt;

		context.entityManager.persist(position);
		context.outcome.keep(node.clientRef, position.uuid);
	}
}

function isNewerVisibility(position: Position, node: PushPositionNodeParsed): boolean {
	return (
		(position.visibility ?? null) !== node.visibility &&
		undefined !== node.updatedAt &&
		position.updatedAt.getTime() < node.updatedAt.getTime()
	);
}

function sourceOf(context: PositionPushContext, node: PushPositionNodeParsed): Game | undefined {
	return undefined === node.sourceGameUuid ? undefined : context.sources.get(node.sourceGameUuid);
}

function sourceReason(
	context: PositionPushContext,
	node: PushPositionNodeParsed,
): string | undefined {
	if (undefined === node.sourceGameUuid) {
		return undefined;
	}

	const game = sourceOf(context, node);

	return undefined === game ? 'sourceGameUuid is not a game you can see' : checkSource(node, game);
}

function findStored(stored: PositionIndex, node: PushPositionNodeParsed): Position | undefined {
	const byUuid = undefined === node.uuid ? undefined : stored.byUuid.get(node.uuid);

	return byUuid ?? stored.byClientRef.get(node.clientRef);
}

async function loadPositions(
	entityManager: EntityManager,
	nodes: readonly PushPositionNodeParsed[],
): Promise<PositionIndex> {
	const uuids = nodes.flatMap((node) => (undefined === node.uuid ? [] : [node.uuid]));
	const clientRefs = nodes.map((node) => node.clientRef);
	const positions = await entityManager.find(Position, {
		$or: [{ uuid: { $in: uuids } }, { clientRef: { $in: clientRefs } }],
	});

	return {
		byUuid: new Map(positions.map((position) => [position.uuid, position])),
		byClientRef: new Map(
			positions.flatMap((position) =>
				undefined === position.clientRef ? [] : [[position.clientRef, position] as const],
			),
		),
	};
}

async function loadSources(
	entityManager: EntityManager,
	user: User,
	nodes: readonly PushPositionNodeParsed[],
): Promise<ReadonlyMap<string, Game>> {
	const uuids = nodes.flatMap((node) =>
		undefined === node.sourceGameUuid ? [] : [node.sourceGameUuid],
	);

	if (0 === uuids.length) {
		return new Map();
	}

	const games = await entityManager.find(
		Game,
		{ uuid: { $in: uuids } },
		{ populate: ['owner', 'white', 'black'] },
	);
	const viewer = await loadViewer(entityManager, user, games.flatMap(gamePeople));

	const sources = new Map<string, Game>();

	for (const game of games) {
		if (canSeeGame(viewer, game) || (await isReachedByAny(entityManager, user, nodes, game))) {
			sources.set(game.uuid, game);
		}
	}

	return sources;
}

async function isReachedByAny(
	entityManager: EntityManager,
	user: User,
	nodes: readonly PushPositionNodeParsed[],
	{ uuid }: Game,
): Promise<boolean> {
	const vias = new Set(
		nodes.filter((node) => uuid === node.sourceGameUuid).map((node) => node.sourceVia),
	);

	for (const via of vias) {
		if (await isReachedThrough(entityManager, user, via, { entity: 'game', uuid })) {
			return true;
		}
	}

	return false;
}
