import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';

import { readSyncClash } from '@app/util/sync/sync-clash';

const CLIENT_REF = 'local-cycle';

function conflict(body: unknown): HttpErrorResponse {
	return new HttpErrorResponse({ status: 409, statusText: 'Conflict', error: body });
}

describe('readSyncClash', () => {
	it('reads nothing out of an error that is not an HTTP answer', () => {
		expect(readSyncClash(new Error('offline'))).toBeUndefined();
	});

	it('reads nothing out of a conflict that names no row, as the safety net answers', () => {
		expect(readSyncClash(conflict({ message: 'Conflict', statusCode: 409 }))).toBeUndefined();
	});

	it('reads nothing out of a conflict that names a table sync does not know', () => {
		expect(
			readSyncClash(conflict({ clash: { entity: 'match', clientRef: CLIENT_REF } })),
		).toBeUndefined();
	});

	it('reads the table alone when the row that clashed had no retry key', () => {
		expect(readSyncClash(conflict({ clash: { entity: 'training' } }))).toStrictEqual({
			entity: 'training',
		});
	});

	it('reads the table and the retry key of the row that clashed', () => {
		expect(readSyncClash(conflict({ clash: { entity: 'cycle', clientRef: CLIENT_REF } }))).toEqual({
			entity: 'cycle',
			clientRef: CLIENT_REF,
		});
	});
});
