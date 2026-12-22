import type { SyncPosition } from '@chesspecker/api-definitions';

import { optionalField } from '../../../shared/util/optional-field';
import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Position } from '../position.entity';

export function toSyncPosition(position: Position): SyncPosition {
	const sourceGame = position.sourceGame ?? undefined;

	return {
		uuid: position.uuid,
		...optionalField('clientRef', position.clientRef),
		createdAt: toIsoDate(position.createdAt),
		updatedAt: toIsoDate(position.updatedAt),
		receivedAt: toIsoDate(position.receivedAt),
		fen: position.fen,
		...optionalField('title', position.title),
		...optionalField('sourceGameUuid', sourceGame?.uuid),
		...optionalField('sourceAt', undefined === sourceGame ? undefined : position.sourceAt),
		...optionalField('sourceMoves', undefined === sourceGame ? undefined : position.sourceMoves),
		visibility: position.visibility ?? null,
	};
}
