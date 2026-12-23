import type { Visibility } from '@chesspecker/api-definitions';
import { DBSchema } from 'idb';

import { LocalRecord } from '@app/repository/definition/local-record.interface';

export interface PositionRow extends LocalRecord {
	readonly uuid: string;
	readonly fen: string;
	readonly title?: string;
	readonly sourceGameUuid?: string;
	readonly sourceVia?: string;
	readonly sourceAt?: number;
	readonly sourceMoves?: readonly string[];
	readonly visibility: Visibility | null;
}

export interface PositionSchema extends DBSchema {
	position: {
		key: string;
		value: PositionRow;
		indexes: { clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
}
