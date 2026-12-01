import { TestBed } from '@angular/core/testing';
import type {
	PushTrainingRequest,
	PushTrainingResult,
	SyncNode,
} from '@chesspecker/api-definitions';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LocalDataRepository } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import {
	CYCLE,
	ROUND,
	TRAINING,
	UPDATED,
	attempt,
	dealt,
	draft,
	goal,
	inCycle,
	installIndexedDb,
	round,
	seedCycle,
	seedRound,
	server,
	slotOf,
	training,
	upstream,
} from '@app/testing/orphan-repair.harness';
import { PushTrainingsUseCase } from '@app/use-case/sync/push-trainings.use-case';
import { born } from '@app/util/sync/local-record';

const RECEIVED_AT = '2026-08-18T10:00:00.000Z';

function answer(): PushTrainingResult {
	return {
		receivedAt: RECEIVED_AT,
		uuids: {
			training: {},
			trainingGoal: {},
			calibrationRound: {},
			calibrationPuzzle: {},
			cycle: {},
			attempt: {},
		},
		rejected: [],
	};
}

function refOf(node: SyncNode): string {
	return node.clientRef ?? node.uuid ?? '';
}

function sentAttempts(sent: readonly PushTrainingRequest[]): string[] {
	return sent
		.flatMap(({ training: tree }) => [
			...tree.rounds.flatMap((node) => node.attempts),
			...tree.cycles.flatMap((node) => node.attempts),
		])
		.map((node) => refOf(node));
}

function sentGoals(sent: readonly PushTrainingRequest[]): string[] {
	return sent.flatMap(({ training: tree }) => tree.goals.map((node) => refOf(node)));
}

function sentRounds(sent: readonly PushTrainingRequest[]): string[] {
	return sent.flatMap(({ training: tree }) => tree.rounds.map((node) => refOf(node)));
}

function configure() {
	installIndexedDb();

	const sent: PushTrainingRequest[] = [];
	const remote = {
		pushTraining: vi.fn((_route: string, { params: request }: { params: PushTrainingRequest }) => {
			sent.push(request);

			return Promise.resolve(answer());
		}),
	};

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({
		providers: [{ provide: ApiSdkService, useValue: { POST: { sync: remote.pushTraining } } }],
	});

	return {
		sent,
		repository: TestBed.inject(LocalDataRepository),
		push: TestBed.inject(PushTrainingsUseCase),
	};
}

describe('PushTrainingsUseCase, on rows that still name a parent by its old uuid', () => {
	let sent: PushTrainingRequest[];
	let repository: LocalDataRepository;
	let push: PushTrainingsUseCase;

	beforeEach(() => {
		({ sent, repository, push } = configure());
	});

	it('reattaches an attempt whose round is now known by its clientRef', async () => {
		await seedRound(repository);
		await repository.upsert(
			'attempt',
			born(attempt('attempt-2', { kind: 'calibration', roundUuid: ROUND })),
		);

		await push.execute();

		expect(sentAttempts(sent)).toEqual(['attempt-2']);
		await expect(repository.find('attempt', 'attempt-2')).resolves.toMatchObject({
			roundUuid: server(ROUND),
		});
	});

	it('reattaches an attempt whose cycle is now known by its clientRef', async () => {
		await seedCycle(repository);
		await repository.upsert('attempt', born(attempt('attempt-2', inCycle(CYCLE))));

		await push.execute();

		expect(sentAttempts(sent)).toEqual(['attempt-2']);
		await expect(repository.find('attempt', 'attempt-2')).resolves.toMatchObject({
			cycleUuid: server(CYCLE),
		});
	});

	it('reattaches the goal and the round that still name the training by its old uuid', async () => {
		await repository.upsert('training', training());
		await repository.upsert('trainingGoal', born(goal('goal-9', TRAINING)));
		await repository.upsert('calibrationRound', born(round('round-9', TRAINING)));
		await repository.upsert('calibrationPuzzle', born(dealt('dealt-9', 'round-9')));

		await push.execute();

		expect(sentGoals(sent)).toEqual(['goal-9']);
		expect(sentRounds(sent)).toEqual(['round-9']);
	});

	it('refuses with its reason an orphan whose position was played again', async () => {
		await seedCycle(repository);
		await repository.upsert('attempt', upstream(attempt('attempt-3', inCycle(server(CYCLE)))));
		await repository.upsert('attempt', born(attempt('attempt-2', inCycle(CYCLE))));

		await push.execute();

		const orphan = await repository.find('attempt', 'attempt-2');

		expect(sentAttempts(sent)).toEqual([]);
		expect(orphan?.rejectedAt).toBeInstanceOf(Date);
		expect(orphan?.rejectedReason).toEqual(expect.any(String));
		expect(orphan?.pendingSince).toBeUndefined();
	});

	it('moves an orphan draft to the position it belongs to', async () => {
		await seedCycle(repository);
		await repository.upsert('attemptDraft', draft(slotOf(CYCLE), inCycle(CYCLE)));

		await push.execute();

		await expect(repository.list('attemptDraft')).resolves.toMatchObject([
			{ slotId: slotOf(server(CYCLE)), cycleUuid: server(CYCLE) },
		]);
	});

	it('drops an orphan draft whose position is already closed', async () => {
		await seedCycle(repository);
		await repository.upsert('attempt', upstream(attempt('attempt-3', inCycle(server(CYCLE)))));
		await repository.upsert('attemptDraft', draft(slotOf(CYCLE), inCycle(CYCLE)));

		await push.execute();

		await expect(repository.list('attemptDraft')).resolves.toEqual([]);
	});

	it('leaves alone a row whose parent nobody holds', async () => {
		await seedRound(repository);
		await repository.upsert(
			'attempt',
			born(attempt('attempt-2', { kind: 'calibration', roundUuid: 'nobody' })),
		);

		await push.execute();

		const orphan = await repository.find('attempt', 'attempt-2');

		expect(orphan).toMatchObject({ roundUuid: 'nobody', pendingSince: UPDATED });
		expect(orphan?.rejectedAt).toBeUndefined();
	});
});
