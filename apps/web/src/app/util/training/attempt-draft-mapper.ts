import {
	AttemptDraft,
	AttemptIdentity,
	AttemptOutcome,
	AttemptProgress,
} from '@app/definition/attempt-draft.type';
import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { born } from '@app/util/sync/local-record';

export abstract class AttemptDraftMapper {
	static toSlotId(identity: AttemptIdentity): string {
		if (undefined !== identity.cycleItemUuid) {
			return identity.cycleItemUuid;
		}

		return `${identity.trainingUuid}/${identity.roundUuid ?? ''}/${identity.puzzleUuid}`;
	}

	static toDraftRow(draft: AttemptDraft, progress: AttemptProgress): AttemptDraftRow {
		const { identity } = draft;

		return {
			slotId: AttemptDraftMapper.toSlotId(identity),
			uuid: draft.uuid,
			trainingUuid: identity.trainingUuid,
			kind: identity.kind,
			puzzleUuid: identity.puzzleUuid,
			lichessId: identity.lichessId,
			durationMs: progress.durationMs,
			record: progress.record,
			freePlayRuns: progress.freePlayRuns,
			hintUsed: progress.hintUsed,
			mistakeCount: progress.mistakeCount,
			createdAt: draft.createdAt,
			updatedAt: progress.updatedAt,
			...AttemptDraftMapper.toPlacement(draft),
			...(undefined === progress.solved ? {} : { solved: progress.solved }),
		};
	}

	static toAttemptRow(draft: AttemptDraft, outcome: AttemptOutcome): AttemptRow {
		const { identity } = draft;

		return born<AttemptRow>({
			uuid: draft.uuid,
			trainingUuid: identity.trainingUuid,
			kind: identity.kind,
			puzzleUuid: identity.puzzleUuid,
			lichessId: identity.lichessId,
			durationMs: outcome.durationMs,
			record: outcome.record,
			freePlayRuns: outcome.freePlayRuns,
			solved: outcome.solved,
			closure: outcome.closure,
			hintUsed: outcome.hintUsed,
			mistakeCount: outcome.mistakeCount,
			createdAt: draft.createdAt,
			updatedAt: outcome.updatedAt,
			...AttemptDraftMapper.toPlacement(draft),
		});
	}

	private static toPlacement(
		draft: AttemptDraft,
	): Pick<AttemptRow, 'position' | 'roundUuid' | 'cycleItemUuid'> {
		const { identity } = draft;

		return {
			...(undefined === draft.position ? {} : { position: draft.position }),
			...(undefined === identity.roundUuid ? {} : { roundUuid: identity.roundUuid }),
			...(undefined === identity.cycleItemUuid ? {} : { cycleItemUuid: identity.cycleItemUuid }),
		};
	}
}
