import { HttpErrorResponse } from '@angular/common/http';
import type { SyncClash, SyncEntity } from '@chesspecker/api-definitions';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';

export function readSyncClash(error: unknown): SyncClash | undefined {
	if (!(error instanceof HttpErrorResponse)) {
		return undefined;
	}

	const clash = readField(error.error, 'clash');
	const entity = readField(clash, 'entity');
	const clientRef = readField(clash, 'clientRef');

	if (!isSyncEntity(entity)) {
		return undefined;
	}

	return 'string' === typeof clientRef ? { entity, clientRef } : { entity };
}

function readField(source: unknown, field: string): unknown {
	if (null === source || 'object' !== typeof source) {
		return undefined;
	}

	return (source as Record<string, unknown>)[field];
}

function isSyncEntity(value: unknown): value is SyncEntity {
	return SYNC_ENTITIES.some((entity) => entity === value);
}
