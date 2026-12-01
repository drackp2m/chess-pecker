import type { PushTrainingResult, SyncEntity, SyncRejection } from '@chesspecker/api-definitions';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CalibrationRoundRow,
	TrainingGoalRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import {
	BuildTrainingPushUseCase,
	TrainingTreePush,
} from '@app/use-case/sync/build-training-push.use-case';
import { touch } from '@app/util/sync/local-record';
import { SENT_OPEN, SyncManifest } from '@app/util/sync/sync-manifest';

export const TRAINING = 'training-1';

export const SERVER_TRAINING = 'server-training';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

export const UPDATED = new Date('2026-08-18T09:00:00.000Z');

export const RECEIVED_AT = '2026-08-18T10:00:00.000Z';

export const REFUSED_EARLIER = new Date('2026-08-17T10:00:00.000Z');

const FINISHED = new Date('2026-08-18T09:30:00.000Z');

export function training(uuid: string, over: Partial<TrainingRow> = {}): TrainingRow {
	return { uuid, status: 'running', createdAt: CREATED, updatedAt: UPDATED, ...over };
}

export function goal(uuid: string): TrainingGoalRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		puzzlesPerDay: 10,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

export function round(uuid: string): CalibrationRoundRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		index: 1,
		kind: 'exploration',
		rating: 1500,
		outcome: 'raise',
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

export function attempt(uuid: string): AttemptRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		kind: 'cycle',
		puzzleUuid: 'puzzle-1',
		lichessId: 'L-1',
		durationMs: 4000,
		record: ['e2e4'],
		freePlayRuns: [],
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

function emptyManifest(): SyncManifest {
	return {
		training: new Map(),
		trainingGoal: new Map(),
		calibrationRound: new Map(),
		calibrationPuzzle: new Map(),
		cycle: new Map(),
		attempt: new Map(),
	};
}

function sentAsStored(over: Partial<Record<SyncEntity, readonly string[]>>): Partial<SyncManifest> {
	return Object.fromEntries(
		Object.entries(over).map(([entity, uuids]) => [
			entity,
			new Map(uuids.map((uuid) => [uuid, UPDATED.getTime()])),
		]),
	);
}

export function promising(
	over: Partial<Record<SyncEntity, readonly string[]>> = {},
): TrainingTreePush {
	return {
		trainingUuid: TRAINING,
		request: {
			training: {
				clientRef: TRAINING,
				status: 'running',
				goals: [],
				rounds: [],
				cycles: [],
			},
		},
		manifest: { ...emptyManifest(), ...sentAsStored(over) },
	};
}

export function sentOpen(
	push: TrainingTreePush,
	entity: SyncEntity,
	uuid: string,
): TrainingTreePush {
	const sent = new Map(push.manifest[entity]);

	sent.set(uuid, SENT_OPEN);

	return { ...push, manifest: { ...push.manifest, [entity]: sent } };
}

export function assigned(
	over: Partial<Record<SyncEntity, Record<string, string>>> = {},
): PushTrainingResult['uuids'] {
	return {
		training: {},
		trainingGoal: {},
		calibrationRound: {},
		calibrationPuzzle: {},
		cycle: {},
		attempt: {},
		...over,
	};
}

export function answer(
	uuids: PushTrainingResult['uuids'] = assigned(),
	refusals: readonly SyncRejection[] = [],
): PushTrainingResult {
	return { receivedAt: RECEIVED_AT, uuids, rejected: refusals };
}

export async function inFlight(build: BuildTrainingPushUseCase): Promise<TrainingTreePush> {
	const push = await build.execute(TRAINING);

	if (undefined === push) {
		throw new Error('The tree had nothing to push');
	}

	return push;
}

export async function finishMeanwhile(repository: LocalDataRepository): Promise<void> {
	const stored = await repository.find('training', TRAINING);

	if (undefined === stored) {
		throw new Error('The training is not on this device');
	}

	await repository.upsert(
		'training',
		touch<TrainingRow>(
			{ ...stored, status: 'finished', finishedReason: 'completed', finishedAt: FINISHED },
			FINISHED,
		),
	);
}
