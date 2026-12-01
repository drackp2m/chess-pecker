import type {
	SyncTreeCycleNode,
	SyncTreeDealtNode,
	SyncTreeGoalNode,
	SyncTreeRoundNode,
	SyncTreeRow,
	SyncTreeTrainingNode,
} from '@chesspecker/api-definitions';

import { LocalRecord } from '@app/repository/definition/local-record.interface';
import {
	CalibrationPuzzleRow,
	CalibrationRoundRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';

export abstract class TrainingTreeMapper {
	static toTrainingRow(node: SyncTreeTrainingNode, kept?: readonly string[]): TrainingRow {
		const finishedReason = node.finishedReason ?? undefined;
		const finishedAt = node.finishedAt ?? undefined;
		const set = node.set ?? kept;

		return {
			...marks(node),
			uuid: node.uuid,
			status: node.status,
			...(undefined === finishedReason ? {} : { finishedReason }),
			...(undefined === finishedAt ? {} : { finishedAt: new Date(finishedAt) }),
			...(undefined === set ? {} : { set: [...set] }),
		};
	}

	static toGoalRow(trainingUuid: string, node: SyncTreeGoalNode): TrainingGoalRow {
		const puzzlesPerDay = node.puzzlesPerDay ?? undefined;
		const endDate = node.endDate ?? undefined;

		return {
			...marks(node),
			uuid: node.uuid,
			trainingUuid,
			...(undefined === puzzlesPerDay ? {} : { puzzlesPerDay }),
			...(undefined === endDate ? {} : { endDate }),
		};
	}

	static toRoundRow(trainingUuid: string, node: SyncTreeRoundNode): CalibrationRoundRow {
		return {
			...marks(node),
			uuid: node.uuid,
			trainingUuid,
			index: node.index,
			kind: node.kind,
			rating: node.rating,
			outcome: node.outcome,
		};
	}

	static toDealtRow(roundUuid: string, node: SyncTreeDealtNode): CalibrationPuzzleRow {
		return {
			...marks(node),
			uuid: node.uuid,
			roundUuid,
			lichessId: node.lichessId,
			position: node.position,
		};
	}

	static toCycleRow(
		trainingUuid: string,
		node: SyncTreeCycleNode,
		kept: readonly string[] = [],
	): TrainingCycleRow {
		return {
			...marks(node),
			uuid: node.uuid,
			trainingUuid,
			index: node.index,
			status: node.status,
			order: [...(node.order ?? kept)],
		};
	}
}

function marks(node: SyncTreeRow): LocalRecord {
	const clientRef = node.clientRef ?? undefined;

	return {
		createdAt: new Date(node.createdAt),
		updatedAt: new Date(node.updatedAt),
		syncedAt: new Date(node.receivedAt),
		...(undefined === clientRef ? {} : { clientRef }),
	};
}
