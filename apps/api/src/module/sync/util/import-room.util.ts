import { MAX_IMPORTED_GAMES } from '@chesspecker/api-definitions';
import type { GameKind } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';

import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';

interface KindOfGame {
	readonly kind: GameKind;
}

export class ImportRoom {
	constructor(private left: number) {}

	add(game: KindOfGame): void {
		if ('imported' === game.kind) {
			this.left -= 1;
		}
	}

	refusalOf(game: KindOfGame): string | undefined {
		return 'imported' === game.kind && 0 >= this.left
			? 'the account is full of imported games'
			: undefined;
	}
}

export async function loadImportRoom(
	entityManager: EntityManager,
	user: User,
	nodes: readonly KindOfGame[],
): Promise<ImportRoom> {
	const isImporting = nodes.some((node) => 'imported' === node.kind);
	const stored = isImporting
		? await entityManager.count(Game, { owner: user, kind: 'imported' })
		: 0;

	return new ImportRoom(MAX_IMPORTED_GAMES - stored);
}
