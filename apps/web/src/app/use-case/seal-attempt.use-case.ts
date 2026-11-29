import { Injectable, inject } from '@angular/core';

import { AttemptDraft, AttemptOutcome } from '@app/definition/attempt-draft.type';
import {
	ATTEMPT_IDENTITY_STORES,
	PuzzleAttemptRepository,
	currentDraft,
} from '@app/repository/puzzle-attempt.repository';
import { AttemptDraftMapper } from '@app/util/training/attempt-draft-mapper';

/**
 * Closing an exercise is one transaction — the attempt in, the draft out — so there is no
 * instant where the same slot is in both places or in neither.
 */
@Injectable({
	providedIn: 'root',
})
export class SealAttemptUseCase {
	private readonly repository = inject(PuzzleAttemptRepository);

	async execute(draft: AttemptDraft, outcome: AttemptOutcome): Promise<void> {
		await this.repository.transaction(
			[...ATTEMPT_IDENTITY_STORES, 'attempt', 'attemptDraft'],
			'readwrite',
			async (transaction) => {
				const current = await currentDraft(transaction, draft);
				const attempt = AttemptDraftMapper.toAttemptRow(current, outcome);
				const slotId = AttemptDraftMapper.toSlotId(current.identity);

				await transaction.table('attempt').upsert(attempt);
				await transaction.table('attemptDraft').delete(slotId);
			},
		);
	}
}
