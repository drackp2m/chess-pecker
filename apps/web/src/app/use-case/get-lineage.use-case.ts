import { HttpStatusCode } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Lineage } from '@chesspecker/api-definitions';

import { LineagePath, LineageRef, LineageStep } from '@app/definition/lineage.type';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { findGameByRef } from '@app/repository/game.repository';
import { RepositoryTransaction } from '@app/repository/generic.repository';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { findPositionByRef } from '@app/repository/position.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { FriendGameMapper } from '@app/util/friend-game-mapper';
import { HttpError } from '@app/util/http-error';
import { LineageMapper } from '@app/util/lineage-mapper';

const MAX_LOCAL_STEPS = 100;

interface LocalStep {
	readonly step: LineageStep;
	readonly parent: LineageRef | undefined;
}

interface LocalStretch {
	readonly steps: readonly LineageStep[];
	readonly missing?: LineageRef;
	readonly hasMore: boolean;
}

type LineageTransaction = RepositoryTransaction<AppSchema, 'readonly'>;

@Injectable({
	providedIn: 'root',
})
export class GetLineageUseCase {
	private readonly repository = inject(LocalDataRepository);
	private readonly apiSdk = inject(ApiSdkService);

	async execute(start: LineageRef): Promise<LineagePath> {
		const { steps, missing, hasMore } = await this.repository.transaction(
			['friendGame', 'game', 'position'],
			'readonly',
			(transaction) => walkLocal(transaction, start),
		);

		if (undefined === missing) {
			return { steps, isCut: false, hasMore };
		}

		try {
			const rest = await this.fetch(missing);
			const via = missing.via ?? missing.uuid;

			return {
				steps: [...steps, ...rest.links.map((link) => LineageMapper.ofLink(link, via))],
				isCut: false,
				hasMore: rest.hasMore,
			};
		} catch (error) {
			const isGone = HttpError.hasStatus(error, HttpStatusCode.NotFound);

			return { steps, isCut: !isGone, hasMore: false };
		}
	}

	private fetch({ entity, uuid, via }: LineageRef): Promise<Lineage> {
		const options = { path: { uuid }, query: undefined === via ? {} : { via } };

		return 'game' === entity
			? this.apiSdk.GET.game('/:uuid/lineage', options)
			: this.apiSdk.GET.position('/:uuid/lineage', options);
	}
}

async function walkLocal(
	transaction: LineageTransaction,
	start: LineageRef,
): Promise<LocalStretch> {
	const steps: LineageStep[] = [];
	let next: LineageRef | undefined = start;

	while (undefined !== next && steps.length < MAX_LOCAL_STEPS) {
		const found: LocalStep | undefined = await findStep(transaction, next);

		if (undefined === found) {
			return { steps, missing: next, hasMore: false };
		}

		steps.push(found.step);
		next = found.parent;
	}

	return { steps, hasMore: undefined !== next };
}

async function findStep(
	transaction: LineageTransaction,
	{ entity, uuid }: LineageRef,
): Promise<LocalStep | undefined> {
	if ('game' === entity) {
		const game = await findGameByRef(transaction.table('game'), uuid);

		return undefined === game
			? findFriendStep(transaction, uuid)
			: { step: LineageMapper.ofGameRow(game), parent: startOf(game) };
	}

	const position = await findPositionByRef(transaction.table('position'), uuid);

	return undefined === position
		? undefined
		: { step: LineageMapper.ofPositionRow(position), parent: sourceOf(position) };
}

async function findFriendStep(
	transaction: LineageTransaction,
	uuid: string,
): Promise<LocalStep | undefined> {
	const game = await transaction.table('friendGame').find(uuid);

	if (undefined === game) {
		return undefined;
	}

	const { startPositionUuid } = game;

	return {
		step: LineageMapper.ofGameDetail(FriendGameMapper.toDetail(game)),
		parent:
			undefined === startPositionUuid ? undefined : refTo('position', startPositionUuid, uuid),
	};
}

function startOf(game: GameRow): LineageRef | undefined {
	if (undefined === game.startPositionUuid) {
		return undefined;
	}

	const via = undefined === game.syncedAt ? undefined : game.uuid;

	return refTo('position', game.startPositionUuid, via);
}

function sourceOf(position: PositionRow): LineageRef | undefined {
	if (undefined === position.sourceGameUuid) {
		return undefined;
	}

	const via = undefined === position.syncedAt ? position.sourceVia : position.uuid;

	return refTo('game', position.sourceGameUuid, via);
}

function refTo(entity: LineageRef['entity'], uuid: string, via: string | undefined): LineageRef {
	return { entity, uuid, ...(undefined === via ? {} : { via }) };
}
