import type { PositionFields, PushPositionNode, SyncPosition } from '@chesspecker/api-definitions';

import { PositionRow } from '@app/repository/definition/position-schema.interface';

type PositionLink = Pick<PositionRow, 'sourceGameUuid' | 'sourceAt' | 'sourceMoves'>;

export abstract class PositionMapper {
	static toNode(row: PositionRow, sourceGameUuid?: string): PushPositionNode {
		return {
			clientRef: row.clientRef ?? row.uuid,
			...(undefined === row.syncedAt ? {} : { uuid: row.uuid }),
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
			fen: row.fen,
			...(undefined === row.title ? {} : { title: row.title }),
			...(undefined === sourceGameUuid ? {} : linkOf(sourceGameUuid, row)),
			...(undefined === sourceGameUuid || undefined === row.sourceVia
				? {}
				: { sourceVia: row.sourceVia }),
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
				? lostLinkOf(position)
				: linkOf(position.sourceGameUuid, position)),
			visibility: position.visibility,
			createdAt: new Date(position.createdAt),
			updatedAt: new Date(position.updatedAt),
			syncedAt: new Date(position.receivedAt),
		};
	}
}

function lostLinkOf({ sourceAt }: SyncPosition): Pick<PositionRow, 'sourceAt'> {
	return undefined === sourceAt ? {} : { sourceAt };
}

function linkOf(
	sourceGameUuid: string,
	source: Pick<PositionFields, 'sourceAt' | 'sourceMoves'>,
): PositionLink {
	const moves = source.sourceMoves ?? [];

	return {
		sourceGameUuid,
		sourceAt: source.sourceAt ?? 0,
		...(0 === moves.length ? {} : { sourceMoves: moves }),
	};
}
