import type { PushGameNodeParsed } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';

import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';

export class GameIndex {
	private readonly byUuid = new Map<string, Game>();
	private readonly byClientRef = new Map<string, Game>();
	private readonly byImportKey = new Map<string, Game>();

	constructor(games: readonly Game[]) {
		for (const game of games) {
			this.add(game);
		}
	}

	add(game: Game): void {
		this.byUuid.set(game.uuid, game);

		if (undefined !== game.clientRef) {
			this.byClientRef.set(game.clientRef, game);
		}

		if (null !== game.importKey && undefined !== game.importKey) {
			this.byImportKey.set(game.importKey, game);
		}
	}

	find(node: PushGameNodeParsed): Game | undefined {
		const byUuid = undefined === node.uuid ? undefined : this.byUuid.get(node.uuid);

		return byUuid ?? this.byClientRef.get(node.clientRef);
	}

	findImport(importKey: string | undefined): Game | undefined {
		return undefined === importKey ? undefined : this.byImportKey.get(importKey);
	}
}

export async function loadGameIndex(
	entityManager: EntityManager,
	user: User,
	nodes: readonly PushGameNodeParsed[],
): Promise<GameIndex> {
	const uuids = nodes.flatMap((node) => (undefined === node.uuid ? [] : [node.uuid]));
	const clientRefs = nodes.map((node) => node.clientRef);
	const importKeys = nodes.flatMap((node) =>
		undefined === node.importKey ? [] : [node.importKey],
	);
	const named = await entityManager.find(Game, {
		$or: [{ uuid: { $in: uuids } }, { clientRef: { $in: clientRefs } }],
	});
	const imported =
		0 === importKeys.length
			? []
			: await entityManager.find(Game, { owner: user, importKey: { $in: importKeys } });

	return new GameIndex([...imported, ...named]);
}
