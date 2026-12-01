import type {
	PushCalibrationRoundNodeParsed,
	PushCycleItemNodeParsed,
	PushCycleNodeParsed,
	PushGoalNodeParsed,
	PushTrainingNodeParsed,
	PushTrainingPuzzleNodeParsed,
	PushTrainingResult,
	SyncClash,
	SyncEntity,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { CalibrationRoundKind } from '../../training/definition/calibration-round-kind.enum';
import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { TrainingFinishedReason } from '../../training/definition/training-finished-reason.enum';
import { TrainingStatus } from '../../training/definition/training-status.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCycleItem } from '../../training/training-cycle-item.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { TrainingGoal } from '../../training/training-goal.entity';
import { TrainingPuzzle } from '../../training/training-puzzle.entity';
import { Training } from '../../training/training.entity';
import { User } from '../../user/user.entity';
import { SyncClashException } from '../definition/sync-clash.exception';
import { SyncModule } from '../sync.module';
import {
	BORN,
	CALIBRATION_PUZZLE,
	CLOSED,
	PlainNode,
	SET_PUZZLE,
	SPARE_PUZZLE,
	attemptNode,
	resetTrainingFixtures,
	uuid,
} from '../test/training-tree.fixture';

import { PushTrainingTreeUseCase } from './push-training-tree.use-case';

type TrainingNode = PlainNode<PushTrainingNodeParsed>;

type CycleNode = PlainNode<PushCycleNodeParsed>;

type ItemNode = PlainNode<PushCycleItemNodeParsed>;

type RoundNode = PlainNode<PushCalibrationRoundNodeParsed>;

interface NodeName {
	readonly uuid?: string | undefined;
	readonly clientRef: string;
	readonly createdAt: Date;
	readonly updatedAt: Date;
}

function born(clientRef: string, updatedAt: Date = BORN): NodeName {
	return { clientRef, createdAt: BORN, updatedAt };
}

function uploaded(
	base: PushTrainingResult,
	entity: SyncEntity,
	clientRef: string,
	updatedAt: Date = BORN,
): NodeName {
	return { uuid: base.uuids[entity][clientRef], clientRef, createdAt: BORN, updatedAt };
}

function newTraining(clientRef: string, over: Partial<TrainingNode> = {}): TrainingNode {
	return {
		...born(clientRef),
		status: TrainingStatus.Calibrating,
		goals: [],
		rounds: [],
		puzzles: [],
		cycles: [],
		...over,
	};
}

function onTraining(
	base: PushTrainingResult,
	clientRef: string,
	over: Partial<TrainingNode>,
): TrainingNode {
	return {
		...uploaded(base, 'training', clientRef),
		status: TrainingStatus.Running,
		goals: [],
		rounds: [],
		puzzles: [],
		cycles: [],
		...over,
	};
}

function setEntry(clientRef: string, lichessId: string): PlainNode<PushTrainingPuzzleNodeParsed> {
	return { ...born(clientRef), lichessId };
}

function round(name: NodeName, index: number, over: Partial<RoundNode> = {}): RoundNode {
	return {
		...name,
		index,
		kind: CalibrationRoundKind.Exploration,
		rating: 1500,
		outcome: CalibrationRoundOutcome.Pending,
		puzzles: [],
		attempts: [],
		...over,
	};
}

function cycle(name: NodeName, index: number, over: Partial<CycleNode> = {}): CycleNode {
	return {
		...name,
		index,
		status: TrainingCycleStatus.Running,
		itemCount: 1,
		items: [],
		...over,
	};
}

function slot(
	name: NodeName,
	trainingPuzzleRef: string,
	position: number,
	over: Partial<ItemNode> = {},
): ItemNode {
	return { ...name, trainingPuzzleRef, position, attempts: [], ...over };
}

function goal(clientRef: string): PlainNode<PushGoalNodeParsed> {
	return { ...born(clientRef), puzzlesPerDay: 20 };
}

function clash(entity: SyncEntity, clientRef: string): SyncClash {
	return { entity, clientRef };
}

async function expectClash(
	pushed: Promise<PushTrainingResult>,
	expected: SyncClash,
): Promise<void> {
	await expect(pushed).rejects.toBeInstanceOf(SyncClashException);
	await expect(pushed).rejects.toHaveProperty('clash', expected);
}

function refusedClashes(results: readonly PromiseSettledResult<PushTrainingResult>[]): SyncClash[] {
	return results.flatMap((result) =>
		'rejected' === result.status && result.reason instanceof SyncClashException
			? [result.reason.clash]
			: [],
	);
}

describe('two devices pushing from the same uploaded point', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: PushTrainingTreeUseCase;
	let user: User;

	const push = async (training: TrainingNode): Promise<PushTrainingResult> =>
		useCase.execute(user, { training });

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(PushTrainingTreeUseCase);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
	});

	describe('when both start a training', () => {
		it('refuses the second while the first is still active', async () => {
			const first = uuid();
			const second = uuid();

			await push(newTraining(first));

			await expectClash(push(newTraining(second)), clash('training', second));
			await expect(entityManager.fork().count(Training, {})).resolves.toBe(1);
		});

		it('lets only one in when both push at the same moment', async () => {
			const first = uuid();
			const second = uuid();

			const results = await Promise.allSettled([
				push(newTraining(first)),
				push(newTraining(second)),
			]);
			const refused = refusedClashes(results);

			expect(refused).toHaveLength(1);
			expect([clash('training', first), clash('training', second)]).toContainEqual(refused[0]);
			await expect(entityManager.fork().count(Training, {})).resolves.toBe(1);
		});
	});

	describe('when one finishes the training and the other cancels it', () => {
		it('refuses the second ending and keeps the first', async () => {
			const training = uuid();
			const base = await push(newTraining(training, { status: TrainingStatus.Running }));

			await push(
				onTraining(base, training, {
					status: TrainingStatus.Finished,
					finishedReason: TrainingFinishedReason.Completed,
					finishedAt: CLOSED,
				}),
			);

			const refused = push(
				onTraining(base, training, {
					status: TrainingStatus.Cancelled,
					finishedReason: TrainingFinishedReason.Cancelled,
					finishedAt: CLOSED,
				}),
			);

			await expectClash(refused, clash('training', training));

			const stored = await entityManager.fork().findOneOrFail(Training, { clientRef: training });

			expect(stored.status).toStrictEqual(TrainingStatus.Finished);
			expect(stored.finishedReason).toStrictEqual(TrainingFinishedReason.Completed);
		});
	});

	describe('when both close the calibration and build the set', () => {
		it('refuses the second entry for the same exercise', async () => {
			const training = uuid();
			const first = uuid();
			const second = uuid();
			const base = await push(newTraining(training));

			await push(onTraining(base, training, { puzzles: [setEntry(first, SET_PUZZLE)] }));

			const refused = push(onTraining(base, training, { puzzles: [setEntry(second, SET_PUZZLE)] }));

			await expectClash(refused, clash('trainingPuzzle', second));
			await expect(entityManager.fork().count(TrainingPuzzle, {})).resolves.toBe(1);
		});
	});

	describe('when both open the next calibration round', () => {
		it('refuses the second round with the same index', async () => {
			const training = uuid();
			const opening = uuid();
			const first = uuid();
			const second = uuid();
			const base = await push(
				newTraining(training, {
					rounds: [round(born(opening, CLOSED), 1, { outcome: CalibrationRoundOutcome.Raise })],
				}),
			);

			await push(
				onTraining(base, training, {
					status: TrainingStatus.Calibrating,
					rounds: [round(born(first), 2, { rating: 1600 })],
				}),
			);

			const refused = push(
				onTraining(base, training, {
					status: TrainingStatus.Calibrating,
					rounds: [round(born(second), 2, { rating: 1600 })],
				}),
			);

			await expectClash(refused, clash('calibrationRound', second));
			await expect(entityManager.fork().count(TrainingCalibrationRound, {})).resolves.toBe(2);
		});
	});

	describe('when both start the first cycle', () => {
		it('refuses the second cycle with the same index, and its slots with it', async () => {
			const training = uuid();
			const exercise = uuid();
			const first = uuid();
			const second = uuid();
			const base = await push(
				newTraining(training, {
					status: TrainingStatus.Running,
					puzzles: [setEntry(exercise, SET_PUZZLE)],
				}),
			);
			const exerciseUuid = base.uuids.trainingPuzzle[exercise] ?? exercise;

			await push(
				onTraining(base, training, {
					cycles: [cycle(born(first), 1, { items: [slot(born(uuid()), exerciseUuid, 0)] })],
				}),
			);

			const refused = push(
				onTraining(base, training, {
					cycles: [cycle(born(second), 1, { items: [slot(born(uuid()), exerciseUuid, 0)] })],
				}),
			);

			await expectClash(refused, clash('cycle', second));

			const em = entityManager.fork();

			await expect(em.count(TrainingCycle, {})).resolves.toBe(1);
			await expect(em.count(TrainingCycleItem, {})).resolves.toBe(1);
		});
	});

	describe('when one starts a cycle and the other a later one', () => {
		it('refuses a new cycle while the server holds another one running', async () => {
			const training = uuid();
			const exercise = uuid();
			const closed = uuid();
			const first = uuid();
			const second = uuid();
			const base = await push(
				newTraining(training, {
					status: TrainingStatus.Running,
					puzzles: [setEntry(exercise, SET_PUZZLE)],
					cycles: [
						cycle(born(closed, CLOSED), 1, {
							status: TrainingCycleStatus.Finished,
							items: [
								slot(born(uuid()), exercise, 0, {
									attempts: [attemptNode(uuid(), SET_PUZZLE)],
								}),
							],
						}),
					],
				}),
			);
			const exerciseUuid = base.uuids.trainingPuzzle[exercise] ?? exercise;

			await push(
				onTraining(base, training, {
					cycles: [cycle(born(first), 2, { items: [slot(born(uuid()), exerciseUuid, 0)] })],
				}),
			);

			const refused = push(
				onTraining(base, training, {
					cycles: [cycle(born(second), 3, { items: [slot(born(uuid()), exerciseUuid, 0)] })],
				}),
			);

			await expectClash(refused, clash('cycle', second));
			await expect(entityManager.fork().count(TrainingCycle, {})).resolves.toBe(2);
		});
	});

	describe('when both fill the slots of a cycle that went up cut', () => {
		it('refuses the second slot in the same position', async () => {
			const training = uuid();
			const exercise = uuid();
			const spare = uuid();
			const pass = uuid();
			const first = uuid();
			const second = uuid();
			const base = await push(
				newTraining(training, {
					status: TrainingStatus.Running,
					puzzles: [setEntry(exercise, SET_PUZZLE), setEntry(spare, SPARE_PUZZLE)],
					cycles: [
						cycle(born(pass), 1, { itemCount: 2, items: [slot(born(uuid()), exercise, 0)] }),
					],
				}),
			);
			const spareUuid = base.uuids.trainingPuzzle[spare] ?? spare;
			const resumed = (clientRef: string): TrainingNode =>
				onTraining(base, training, {
					cycles: [
						cycle(uploaded(base, 'cycle', pass), 1, {
							itemCount: 2,
							items: [slot(born(clientRef), spareUuid, 1)],
						}),
					],
				});

			await push(resumed(first));

			await expectClash(push(resumed(second)), clash('cycleItem', second));
			await expect(entityManager.fork().count(TrainingCycleItem, {})).resolves.toBe(2);
		});
	});

	describe('when both solve the same slot', () => {
		const solvingCycleSlot = async (): Promise<(clientRef: string) => TrainingNode> => {
			const training = uuid();
			const exercise = uuid();
			const pass = uuid();
			const item = uuid();
			const base = await push(
				newTraining(training, {
					status: TrainingStatus.Running,
					puzzles: [setEntry(exercise, SET_PUZZLE)],
					cycles: [cycle(born(pass), 1, { items: [slot(born(item), exercise, 0)] })],
				}),
			);
			const exerciseUuid = base.uuids.trainingPuzzle[exercise] ?? exercise;

			return (clientRef: string): TrainingNode =>
				onTraining(base, training, {
					cycles: [
						cycle(uploaded(base, 'cycle', pass), 1, {
							items: [
								slot(uploaded(base, 'cycleItem', item), exerciseUuid, 0, {
									attempts: [attemptNode(clientRef, SET_PUZZLE)],
								}),
							],
						}),
					],
				});
		};

		it('refuses the second attempt on a cycle slot', async () => {
			const first = uuid();
			const second = uuid();
			const solved = await solvingCycleSlot();

			await push(solved(first));

			await expectClash(push(solved(second)), clash('attempt', second));
			await expect(entityManager.fork().count(PuzzleAttempt, {})).resolves.toBe(1);
		});

		it('keeps only one attempt on a cycle slot when both push at the same moment', async () => {
			const first = uuid();
			const second = uuid();
			const solved = await solvingCycleSlot();

			const results = await Promise.allSettled([push(solved(first)), push(solved(second))]);
			const refused = refusedClashes(results);

			expect(refused).toHaveLength(1);
			expect([clash('attempt', first), clash('attempt', second)]).toContainEqual(refused[0]);
			await expect(entityManager.fork().count(PuzzleAttempt, {})).resolves.toBe(1);
		});

		it('refuses the second attempt on the same exercise of a calibration round', async () => {
			const training = uuid();
			const refine = uuid();
			const first = uuid();
			const second = uuid();
			const base = await push(
				newTraining(training, {
					rounds: [
						round(born(refine), 1, {
							kind: CalibrationRoundKind.Refine,
							puzzles: [{ ...born(uuid()), lichessId: CALIBRATION_PUZZLE, position: 0 }],
						}),
					],
				}),
			);
			const solved = (clientRef: string): TrainingNode =>
				onTraining(base, training, {
					status: TrainingStatus.Calibrating,
					rounds: [
						round(uploaded(base, 'calibrationRound', refine), 1, {
							kind: CalibrationRoundKind.Refine,
							attempts: [attemptNode(clientRef, CALIBRATION_PUZZLE)],
						}),
					],
				});

			await push(solved(first));

			await expectClash(push(solved(second)), clash('attempt', second));
			await expect(entityManager.fork().count(PuzzleAttempt, {})).resolves.toBe(1);
		});
	});

	describe('when the refused request carried more than what clashed', () => {
		it('keeps nothing of it', async () => {
			const training = uuid();
			const exercise = uuid();
			const first = uuid();
			const second = uuid();
			const base = await push(
				newTraining(training, {
					status: TrainingStatus.Running,
					puzzles: [setEntry(exercise, SET_PUZZLE)],
				}),
			);
			const exerciseUuid = base.uuids.trainingPuzzle[exercise] ?? exercise;

			await push(
				onTraining(base, training, {
					cycles: [cycle(born(first), 1, { items: [slot(born(uuid()), exerciseUuid, 0)] })],
				}),
			);

			const refused = push(
				onTraining(base, training, {
					goals: [goal(uuid())],
					puzzles: [setEntry(uuid(), SPARE_PUZZLE)],
					cycles: [cycle(born(second), 1, { items: [slot(born(uuid()), exerciseUuid, 0)] })],
				}),
			);

			await expectClash(refused, clash('cycle', second));

			const em = entityManager.fork();

			await expect(em.count(TrainingGoal, {})).resolves.toBe(0);
			await expect(em.count(TrainingPuzzle, {})).resolves.toBe(1);
			await expect(em.count(TrainingCycle, {})).resolves.toBe(1);
		});
	});
});
