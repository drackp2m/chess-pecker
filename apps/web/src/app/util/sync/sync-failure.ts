import { HttpErrorResponse } from '@angular/common/http';

import type { TranslationRef } from '@app/definition/i18n.type';
import { SyncPhase } from '@app/definition/sync-phase.type';
import { I18n, i18nRef } from '@app/i18n';
import { ApiCancelledError } from '@app/util/api-cancelled-error';
import { HttpError } from '@app/util/http-error';

/**
 * The codes where nothing ever ran: no network, a timeout, a gateway with nobody to ask. A
 * 500 is deliberately not here — the server did run, and will answer the same until fixed.
 */
const UNREACHABLE_STATUS = new Set([0, 408, 502, 503, 504]);

/**
 * A cut is not a refusal: whatever never answered is retried next pass, and until then the
 * app runs on what it has locally, which is the whole point.
 */
export function toFailurePhase(error: unknown): SyncPhase {
	if (ApiCancelledError.is(error)) {
		return 'offline';
	}

	return error instanceof HttpErrorResponse && UNREACHABLE_STATUS.has(error.status)
		? 'offline'
		: 'failed';
}

export function toSyncErrorRef(error: unknown): TranslationRef {
	return HttpError.toRef(error, i18nRef(I18n.common.SYNC_FAILED));
}
