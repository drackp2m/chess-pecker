import type { LineageEntity, LineageLink } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';

import { optionalField } from '../../../shared/util/optional-field';
import { Game } from '../../game/game.entity';
import { presentGame } from '../../game/util/game-detail.util';
import { canSeeGame, gamePeople } from '../../game/util/game-people.util';
import { Position } from '../../position/position.entity';
import {
	canSeePosition,
	positionOwner,
	presentPosition,
} from '../../position/util/position-detail.util';
import type { Person } from '../../privacy/definition/person.interface';
import { Viewer } from '../../privacy/definition/viewer';
import type { LineageNode } from '../definition/lineage-node.type';
import type { LineageRef } from '../definition/lineage-ref.interface';

export async function loadLineageNodes(
	entityManager: EntityManager,
	refs: readonly LineageRef[],
): Promise<LineageNode[]> {
	const games = await entityManager.find(
		Game,
		{ uuid: { $in: uuidsOf(refs, 'game') } },
		{ populate: ['owner', 'white', 'black'] },
	);
	const positions = await entityManager.find(
		Position,
		{ uuid: { $in: uuidsOf(refs, 'position') } },
		{ populate: ['owner'] },
	);
	const nodes = new Map<string, LineageNode>([
		...games.map((row) => [row.uuid, { entity: 'game', row }] as const),
		...positions.map((row) => [row.uuid, { entity: 'position', row }] as const),
	]);

	return refs.map(({ uuid }) => nodes.get(uuid)).filter((node) => undefined !== node);
}

export function nodePeople(node: LineageNode): Person[] {
	return 'game' === node.entity ? gamePeople(node.row) : [positionOwner(node.row)];
}

export function canSeeNode(viewer: Viewer, node: LineageNode): boolean {
	return 'game' === node.entity ? canSeeGame(viewer, node.row) : canSeePosition(viewer, node.row);
}

export function presentLink(viewer: Viewer, node: LineageNode): LineageLink {
	if ('game' === node.entity) {
		return { entity: 'game', game: presentGame(viewer, node.row) };
	}

	return {
		entity: 'position',
		position: presentPosition(viewer, node.row),
		...optionalField('sourceAt', node.row.sourceAt),
		...optionalField('sourceMoves', node.row.sourceMoves),
	};
}

function uuidsOf(refs: readonly LineageRef[], entity: LineageEntity): string[] {
	return refs.filter((ref) => entity === ref.entity).map((ref) => ref.uuid);
}
