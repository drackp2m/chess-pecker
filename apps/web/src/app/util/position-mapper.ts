import type { PushPositionNode, SyncPosition } from '@chesspecker/api-definitions';

import { PositionRow } from '@app/repository/definition/position-schema.interface';

export abstract class PositionMapper {
	static toNode(row: PositionRow, sourceGameUuid?: string): PushPositionNode {
		return {
			clientRef: row.clientRef ?? row.uuid,
			...(undefined === row.syncedAt ? {} : { uuid: row.uuid }),
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
			fen: row.fen,
			...(undefined === row.title ? {} : { title: row.title }),
			...(undefined === sourceGameUuid ? {} : { sourceGameUuid, sourcePly: row.sourcePly ?? 0 }),
			visibility: row.visibility,
		};
	}

	static toRow(position: SyncPosition): PositionRow {
		return {
			uuid: position.uuid,
			...(undefined === position.clientRef ? {} : { clientRef: position.clientRef }),
			fen: position.fen,
			...(undefined === position.title ? {} : { title: position.title }),
			...(undefined === position.sourceGameUuid
				? {}
				: { sourceGameUuid: position.sourceGameUuid, sourcePly: position.sourcePly ?? 0 }),
			visibility: position.visibility,
			createdAt: new Date(position.createdAt),
			updatedAt: new Date(position.updatedAt),
			syncedAt: new Date(position.receivedAt),
		};
	}
}
