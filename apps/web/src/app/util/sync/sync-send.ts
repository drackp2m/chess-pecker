import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { HttpError } from '@app/util/http-error';

export type SyncPushAnswer<R, C> =
	| { readonly kind: 'answered'; readonly result: R }
	| { readonly kind: 'refused'; readonly reason: string }
	| { readonly kind: 'clash'; readonly clash: C | undefined }
	| { readonly kind: 'outdated' }
	| { readonly kind: 'unreachable' };

/**
 * A 4xx over the whole tree is not a data clash but a request the server will never accept,
 * and retrying it would spin in place forever. A 413 is one of them: with the byte budget the
 * tree already fits, so being over the ceiling means one row is too big on its own.
 */
const REFUSING_STATUS = new Set([400, 403, 413, 422]);

export async function sendSyncPush<R, C>(
	send: () => Promise<R>,
	readClash: (error: unknown) => C | undefined,
): Promise<SyncPushAnswer<R, C>> {
	for (let attempt = 0; attempt <= SyncPolicy.retryBackoffMs.length; attempt += 1) {
		try {
			return { kind: 'answered', result: await send() };
		} catch (error) {
			const answer = toFinalAnswer<R, C>(error, readClash);

			if (undefined !== answer) {
				return answer;
			}

			const backoff = SyncPolicy.retryBackoffMs[attempt];

			if (undefined !== backoff) {
				await wait(backoff);
			}
		}
	}

	return { kind: 'unreachable' };
}

function toFinalAnswer<R, C>(
	error: unknown,
	readClash: (error: unknown) => C | undefined,
): SyncPushAnswer<R, C> | undefined {
	if (HttpError.hasStatus(error, HttpStatusCode.UpgradeRequired)) {
		return { kind: 'outdated' };
	}

	if (HttpError.hasStatus(error, HttpStatusCode.Conflict)) {
		return { kind: 'clash', clash: readClash(error) };
	}

	if (!(error instanceof HttpErrorResponse) || !REFUSING_STATUS.has(error.status)) {
		return undefined;
	}

	const reason = HttpError.toFailure(error) ?? `HTTP ${error.status.toString()}`;

	return { kind: 'refused', reason };
}

function wait(delay: number): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(() => {
			resolve();
		}, delay);
	});
}
