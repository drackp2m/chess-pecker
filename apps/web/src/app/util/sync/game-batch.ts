import type { PushGamesRequest } from '@chesspecker/api-definitions';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameMapper } from '@app/util/game-mapper';

export interface GameBatch {
	readonly rows: readonly GameRow[];
	readonly request: PushGamesRequest;
}

export function nextGameBatch(pending: readonly GameRow[]): GameBatch {
	const rows: GameRow[] = [];
	const games: PushGamesRequest['games'] = [];
	let bytes = 0;

	for (const row of [...pending].sort(byWaiting)) {
		const node = GameMapper.toNode(row);
		const weight = JSON.stringify(node).length;

		if (SyncPolicy.pushBatchSize <= rows.length) {
			break;
		}

		if (0 < rows.length && SyncPolicy.pushBatchBytes < bytes + weight) {
			break;
		}

		rows.push(row);
		games.push(node);
		bytes += weight;
	}

	return { rows, request: { games } };
}

function byWaiting(left: GameRow, right: GameRow): number {
	return waitingSince(left) - waitingSince(right);
}

function waitingSince(row: GameRow): number {
	return (row.pendingSince ?? row.updatedAt).getTime();
}
