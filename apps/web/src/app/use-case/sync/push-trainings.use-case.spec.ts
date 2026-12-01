import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { PushTrainingResult, SyncClash, SyncEntity } from '@chesspecker/api-definitions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { TrainingRepository } from '@app/repository/training.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import {
	AdoptOutcome,
	AdoptServerTreeUseCase,
} from '@app/use-case/sync/adopt-server-tree.use-case';
import {
	BuildTrainingPushUseCase,
	TrainingTreePush,
} from '@app/use-case/sync/build-training-push.use-case';
import { ConfirmPushUseCase } from '@app/use-case/sync/confirm-push.use-case';
import { OrphanRepairUseCase } from '@app/use-case/sync/orphan-repair.use-case';
import { PushTrainingsUseCase } from '@app/use-case/sync/push-trainings.use-case';
import { RejectPushUseCase } from '@app/use-case/sync/reject-push.use-case';
import { RekeyUseCase } from '@app/use-case/sync/rekey.use-case';
import { SyncConfirmCount } from '@app/util/sync/push-settlement';
import { SyncManifest } from '@app/util/sync/sync-manifest';

const TRAINING = 'local-training';

const OTHER_TRAINING = 'local-training-2';

const SERVER_TRAINING = 'server-training';

const RECEIVED_AT = '2026-08-18T10:00:00.000Z';

const [FIRST_BACKOFF, SECOND_BACKOFF] = SyncPolicy.retryBackoffMs;

interface Options {
	readonly pending?: readonly string[];
	readonly pendingAfter?: readonly string[];
	readonly build?: (uuid: string) => TrainingTreePush | undefined;
	readonly send?: () => Promise<PushTrainingResult>;
	readonly settled?: SyncConfirmCount;
	readonly refused?: SyncConfirmCount;
	readonly adopted?: AdoptOutcome;
}

function emptyManifest(): SyncManifest {
	return {
		training: new Map(),
		trainingGoal: new Map(),
		calibrationRound: new Map(),
		calibrationPuzzle: new Map(),
		trainingPuzzle: new Map(),
		cycle: new Map(),
		cycleItem: new Map(),
		attempt: new Map(),
	};
}

function emptyUuids(): Record<SyncEntity, Record<string, string>> {
	return {
		training: {},
		trainingGoal: {},
		calibrationRound: {},
		calibrationPuzzle: {},
		trainingPuzzle: {},
		cycle: {},
		cycleItem: {},
		attempt: {},
	};
}

function treePush(trainingUuid: string): TrainingTreePush {
	return {
		trainingUuid,
		request: {
			training: {
				clientRef: trainingUuid,
				status: 'planning',
				goals: [],
				rounds: [],
				puzzles: [],
				cycles: [],
			},
		},
		manifest: { ...emptyManifest(), training: new Map([[trainingUuid, 0]]) },
	};
}

function answer(over: Partial<PushTrainingResult> = {}): PushTrainingResult {
	return { receivedAt: RECEIVED_AT, uuids: emptyUuids(), rejected: [], ...over };
}

function answeredWith(status: number, error: unknown = null): HttpErrorResponse {
	return new HttpErrorResponse({ status, error });
}

function configure(options: Options = {}) {
	const calls: string[] = [];
	let built = 0;

	const buildOnce = (uuid: string): TrainingTreePush | undefined => {
		built += 1;

		return 1 === built ? treePush(uuid) : undefined;
	};

	const repository = {
		listPendingUuids: vi
			.fn()
			.mockResolvedValueOnce(options.pending ?? [TRAINING])
			.mockResolvedValue(options.pendingAfter ?? []),
	};
	const buildPush = {
		execute: vi.fn((uuid: string) => Promise.resolve((options.build ?? buildOnce)(uuid))),
	};
	const remote = {
		pushTraining: vi.fn(() => {
			calls.push('send');

			return (options.send ?? (() => Promise.resolve(answer())))();
		}),
	};
	const rekey = {
		execute: vi.fn(() => {
			calls.push('rekey');

			return Promise.resolve();
		}),
	};
	const confirmPush = {
		execute: vi.fn(() => {
			calls.push('confirm');

			return Promise.resolve(options.settled ?? { confirmed: 1, rejected: 0 });
		}),
	};
	const rejectPush = {
		execute: vi.fn(() => {
			calls.push('reject');

			return Promise.resolve(options.refused ?? { confirmed: 0, rejected: 1 });
		}),
	};
	const adopt = {
		execute: vi.fn((_trainingUuid: string, _clash?: SyncClash) => {
			calls.push('adopt');

			return Promise.resolve(options.adopted ?? 'adopted');
		}),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: TrainingRepository, useValue: repository },
			{ provide: BuildTrainingPushUseCase, useValue: buildPush },
			{ provide: ApiSdkService, useValue: { POST: { sync: remote.pushTraining } } },
			{ provide: RekeyUseCase, useValue: rekey },
			{ provide: ConfirmPushUseCase, useValue: confirmPush },
			{ provide: RejectPushUseCase, useValue: rejectPush },
			{ provide: OrphanRepairUseCase, useValue: { execute: vi.fn(() => Promise.resolve(0)) } },
			{ provide: AdoptServerTreeUseCase, useValue: adopt },
		],
	});

	return {
		calls,
		repository,
		buildPush,
		remote,
		rekey,
		confirmPush,
		rejectPush,
		adopt,
		push: TestBed.inject(PushTrainingsUseCase),
	};
}

describe('PushTrainingsUseCase', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	describe('when the server answers with its own error', () => {
		it('leaves the rows pending instead of marking them refused', async () => {
			const { push, rekey, confirmPush, rejectPush } = configure({
				send: () => Promise.reject(answeredWith(500)),
			});
			const report = push.execute();

			await vi.runAllTimersAsync();

			await expect(report).resolves.toMatchObject({
				confirmed: 0,
				rejected: 0,
				interrupted: true,
			});
			expect(rejectPush.execute).not.toHaveBeenCalled();
			expect(confirmPush.execute).not.toHaveBeenCalled();
			expect(rekey.execute).not.toHaveBeenCalled();
		});

		it('waits the backoff table out before giving the request up', async () => {
			const { push, remote } = configure({ send: () => Promise.reject(answeredWith(0)) });
			const report = push.execute();

			await vi.advanceTimersByTimeAsync(FIRST_BACKOFF - 1);
			expect(remote.pushTraining).toHaveBeenCalledTimes(1);

			await vi.advanceTimersByTimeAsync(1);
			expect(remote.pushTraining).toHaveBeenCalledTimes(2);

			await vi.advanceTimersByTimeAsync(SECOND_BACKOFF);
			expect(remote.pushTraining).toHaveBeenCalledTimes(SyncPolicy.retryBackoffMs.length + 1);

			await vi.advanceTimersByTimeAsync(SECOND_BACKOFF);
			expect(remote.pushTraining).toHaveBeenCalledTimes(SyncPolicy.retryBackoffMs.length + 1);

			await expect(report).resolves.toMatchObject({ interrupted: true });
		});

		it('leaves the trees behind it for the pass that comes', async () => {
			const { push, buildPush } = configure({
				pending: [TRAINING, OTHER_TRAINING],
				send: () => Promise.reject(answeredWith(503)),
			});
			const report = push.execute();

			await vi.runAllTimersAsync();

			await expect(report).resolves.toMatchObject({ interrupted: true });
			expect(buildPush.execute).toHaveBeenCalledTimes(1);
			expect(buildPush.execute).toHaveBeenCalledWith(TRAINING);
		});
	});

	describe('when the server asks for a newer model', () => {
		it('sends the tree once and marks nothing', async () => {
			const { push, remote, rekey, confirmPush, rejectPush } = configure({
				send: () => Promise.reject(answeredWith(426)),
			});

			await expect(push.execute()).resolves.toMatchObject({
				confirmed: 0,
				rejected: 0,
				interrupted: false,
			});
			expect(remote.pushTraining).toHaveBeenCalledTimes(1);
			expect(rejectPush.execute).not.toHaveBeenCalled();
			expect(confirmPush.execute).not.toHaveBeenCalled();
			expect(rekey.execute).not.toHaveBeenCalled();
		});

		it('leaves the trees behind it for when this web is updated', async () => {
			const { push, buildPush } = configure({
				pending: [TRAINING, OTHER_TRAINING],
				pendingAfter: [TRAINING, OTHER_TRAINING],
				send: () => Promise.reject(answeredWith(426)),
			});

			await expect(push.execute()).resolves.toMatchObject({ pendingTrainings: 2 });
			expect(buildPush.execute).toHaveBeenCalledTimes(1);
			expect(buildPush.execute).toHaveBeenCalledWith(TRAINING);
		});
	});

	describe('when another device uploaded first', () => {
		const clash: SyncClash = { entity: 'cycle', clientRef: 'local-cycle' };

		it('adopts what the server holds, naming the row that clashed', async () => {
			const { push, adopt, rejectPush, confirmPush, rekey } = configure({
				send: () => Promise.reject(answeredWith(409, { clash })),
			});

			await expect(push.execute()).resolves.toMatchObject({
				confirmed: 0,
				rejected: 0,
				interrupted: false,
			});
			expect(adopt.execute).toHaveBeenCalledWith(TRAINING, clash);
			expect(rejectPush.execute).not.toHaveBeenCalled();
			expect(confirmPush.execute).not.toHaveBeenCalled();
			expect(rekey.execute).not.toHaveBeenCalled();
		});

		it('adopts it too when the safety net answers without naming the row', async () => {
			const { push, adopt } = configure({ send: () => Promise.reject(answeredWith(409)) });

			await push.execute();

			expect(adopt.execute).toHaveBeenCalledWith(TRAINING, undefined);
		});

		it('does not try the same request again', async () => {
			const { push, remote } = configure({
				send: () => Promise.reject(answeredWith(409, { clash })),
			});

			await push.execute();

			expect(remote.pushTraining).toHaveBeenCalledTimes(1);
		});

		it('leaves the pass cut when the tree up there could not come down', async () => {
			const { push } = configure({
				send: () => Promise.reject(answeredWith(409, { clash })),
				adopted: 'unreachable',
			});

			await expect(push.execute()).resolves.toMatchObject({ interrupted: true });
		});

		it('goes on when only part of the history came down, which the pull finishes', async () => {
			const { push } = configure({
				send: () => Promise.reject(answeredWith(409, { clash })),
				adopted: 'partial',
			});

			await expect(push.execute()).resolves.toMatchObject({ interrupted: false });
		});
	});

	describe('when the server refuses the tree', () => {
		it('marks everything that travelled with the reason it came back with', async () => {
			const { push, rejectPush, rekey } = configure({
				send: () => Promise.reject(answeredWith(422, { message: { training: 'unknown goal' } })),
			});

			await expect(push.execute()).resolves.toMatchObject({
				rejected: 1,
				interrupted: false,
			});
			expect(rejectPush.execute).toHaveBeenCalledWith(
				expect.objectContaining({ trainingUuid: TRAINING }),
				'training/unknown goal',
			);
			expect(rekey.execute).not.toHaveBeenCalled();
		});

		it('falls back to the status when the answer carries no reason', async () => {
			const { push, rejectPush } = configure({ send: () => Promise.reject(answeredWith(413)) });

			await push.execute();

			expect(rejectPush.execute).toHaveBeenCalledWith(expect.anything(), 'HTTP 413');
		});

		it('does not try the same request again', async () => {
			const { push, remote } = configure({ send: () => Promise.reject(answeredWith(400)) });

			await push.execute();

			expect(remote.pushTraining).toHaveBeenCalledTimes(1);
		});
	});

	it('keys the tree before it seals it', async () => {
		const { push, calls, rekey } = configure();

		await push.execute();

		expect(calls).toEqual(['send', 'rekey', 'confirm']);
		expect(rekey.execute).toHaveBeenCalledWith(TRAINING, emptyUuids());
	});

	it('counts what the answer settled', async () => {
		const { push } = configure({ settled: { confirmed: 4, rejected: 2 } });

		await expect(push.execute()).resolves.toEqual({
			confirmed: 4,
			rejected: 2,
			pendingTrainings: 0,
			interrupted: false,
		});
	});

	it('says how many trees still have something to give when the pass ends', async () => {
		const { push } = configure({ pendingAfter: [OTHER_TRAINING] });

		await expect(push.execute()).resolves.toMatchObject({ pendingTrainings: 1 });
	});

	it('asks for what is left under the uuid the server just handed out', async () => {
		const { push, buildPush } = configure({
			send: () =>
				Promise.resolve(
					answer({ uuids: { ...emptyUuids(), training: { [TRAINING]: SERVER_TRAINING } } }),
				),
		});

		await push.execute();

		expect(buildPush.execute).toHaveBeenNthCalledWith(1, TRAINING);
		expect(buildPush.execute).toHaveBeenNthCalledWith(2, SERVER_TRAINING);
	});

	it('sends nothing when the tree has nothing left to send', async () => {
		const { push, remote } = configure({ build: () => undefined });

		await expect(push.execute()).resolves.toMatchObject({ interrupted: false });
		expect(remote.pushTraining).not.toHaveBeenCalled();
	});

	describe('a tree that does not fit in one request', () => {
		it('stops asking when a request settles nothing', async () => {
			const { push, remote } = configure({
				build: (uuid) => treePush(uuid),
				settled: { confirmed: 0, rejected: 0 },
			});

			await expect(push.execute()).resolves.toMatchObject({ interrupted: false });
			expect(remote.pushTraining).toHaveBeenCalledTimes(1);
		});

		it('sends no more requests than the pass allows', async () => {
			const { push, remote } = configure({ build: (uuid) => treePush(uuid) });

			await push.execute();

			expect(remote.pushTraining).toHaveBeenCalledTimes(SyncPolicy.maxRequestsPerRun);
		});
	});
});
