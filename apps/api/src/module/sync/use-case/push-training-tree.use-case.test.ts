import type {
	PushTrainingNodeParsed,
	PushTrainingRequestParsed,
	PushTrainingResult,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { CalibrationRoundKind } from '../../training/definition/calibration-round-kind.enum';
import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { PuzzleAttemptKind } from '../../training/definition/puzzle-attempt-kind.enum';
import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { TrainingFinishedReason } from '../../training/definition/training-finished-reason.enum';
import { TrainingStatus } from '../../training/definition/training-status.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCalibrationPuzzle } from '../../training/training-calibration-puzzle.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { TrainingGoal } from '../../training/training-goal.entity';
import { Training } from '../../training/training.entity';
import { User } from '../../user/user.entity';
import { SyncModule } from '../sync.module';
import {
	BORN,
	CALIBRATION_PUZZLE,
	CLOSED,
	EXTRA_PUZZLE,
	LATER,
	PlainNode,
	SET_PUZZLE,
	SPARE_PUZZLE,
	TreeRefs,
	UNKNOWN_PUZZLE,
	attemptNode,
	buildRefs,
	buildTree,
	cycleAttemptNode,
	cycleNode,
	resetTrainingFixtures,
	trainingNode,
	uuid,
} from '../test/training-tree.fixture';

import { PushTrainingTreeUseCase } from './push-training-tree.use-case';

interface TreeCounts {
	training: number;
	goal: number;
	round: number;
	dealt: number;
	cycle: number;
	attempt: number;
}

function tree(
	refs: TreeRefs,
	node: Partial<PlainNode<PushTrainingNodeParsed>>,
): PushTrainingRequestParsed {
	return { training: { ...trainingNode(refs), ...node } };
}

describe('PushTrainingTreeUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: PushTrainingTreeUseCase;
	let user: User;

	const push = async (refs: TreeRefs): Promise<PushTrainingResult> =>
		useCase.execute(user, buildTree(refs));

	const countTree = async (): Promise<TreeCounts> => {
		const em = entityManager.fork();

		return {
			training: await em.count(Training, {}),
			goal: await em.count(TrainingGoal, {}),
			round: await em.count(TrainingCalibrationRound, {}),
			dealt: await em.count(TrainingCalibrationPuzzle, {}),
			cycle: await em.count(TrainingCycle, {}),
			attempt: await em.count(PuzzleAttempt, {}),
		};
	};

	const storedTraining = async (refs: TreeRefs): Promise<Training> =>
		entityManager.fork().findOneOrFail(Training, { clientRef: refs.training });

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

	describe('when the same tree goes up twice', () => {
		it('gives back the uuids of the rows already there, without a second copy', async () => {
			const refs = buildRefs();

			const first = await push(refs);
			const second = await push(refs);
			const training = await storedTraining(refs);

			expect(second.uuids).toStrictEqual(first.uuids);
			expect(second.rejected).toStrictEqual([]);
			expect(second.uuids.training[refs.training]).toStrictEqual(training.uuid);
			await expect(countTree()).resolves.toStrictEqual({
				training: 1,
				goal: 1,
				round: 1,
				dealt: 1,
				cycle: 1,
				attempt: 2,
			});
		});
	});

	describe('the dates the device sent', () => {
		it('are stored as they came, and only `receivedAt` is the clock of the server', async () => {
			const refs = buildRefs();

			const result = await push(refs);
			const training = await storedTraining(refs);
			const closed = await entityManager
				.fork()
				.findOneOrFail(PuzzleAttempt, { clientRef: refs.cycleAttempt });

			expect(training.createdAt).toStrictEqual(BORN);
			expect(training.updatedAt).toStrictEqual(CLOSED);
			expect(closed.createdAt).toStrictEqual(BORN);
			expect(closed.updatedAt).toStrictEqual(CLOSED);
			expect(training.receivedAt.toISOString()).toStrictEqual(result.receivedAt);
			expect(closed.receivedAt.toISOString()).toStrictEqual(result.receivedAt);
		});
	});

	describe('a training still calibrating', () => {
		it('goes up on a scan round, with what it dealt and what was played', async () => {
			const refs = buildRefs();

			const result = await useCase.execute(
				user,
				tree(refs, {
					status: TrainingStatus.Calibrating,
					rounds: [
						{
							clientRef: refs.round,
							createdAt: BORN,
							updatedAt: BORN,
							index: 1,
							kind: CalibrationRoundKind.Exploration,
							rating: 1200,
							outcome: CalibrationRoundOutcome.Raise,
							puzzles: [
								{
									clientRef: refs.dealt,
									createdAt: BORN,
									updatedAt: BORN,
									lichessId: CALIBRATION_PUZZLE,
									position: 0,
								},
							],
							attempts: [attemptNode(refs.calibrationAttempt, CALIBRATION_PUZZLE)],
						},
					],
					set: undefined,
					cycles: [],
				}),
			);
			const em = entityManager.fork();
			const training = await em.findOneOrFail(Training, { clientRef: refs.training });
			const round = await em.findOneOrFail(TrainingCalibrationRound, { clientRef: refs.round });
			const played = await em.findOneOrFail(PuzzleAttempt, {
				clientRef: refs.calibrationAttempt,
			});

			expect(result.rejected).toStrictEqual([]);
			expect(training.status).toStrictEqual(TrainingStatus.Calibrating);
			expect(round.kind).toStrictEqual(CalibrationRoundKind.Exploration);
			expect(round.outcome).toStrictEqual(CalibrationRoundOutcome.Raise);
			expect(round.rating).toStrictEqual(1200);
			expect(played.kind).toStrictEqual(PuzzleAttemptKind.Calibration);
			expect(played.calibrationRound?.uuid).toStrictEqual(round.uuid);
			expect(training.set ?? undefined).toBeUndefined();
			await expect(countTree()).resolves.toMatchObject({
				round: 1,
				dealt: 1,
				cycle: 0,
				attempt: 1,
			});
		});

		it('goes up in the middle of a refine round, with the scan rounds behind it', async () => {
			const refs = buildRefs();
			const refine = uuid();
			const dealtRefs = [uuid(), uuid(), uuid()];
			const playedRefs = [uuid(), uuid()];
			const lichessIds = [CALIBRATION_PUZZLE, SET_PUZZLE, SPARE_PUZZLE];

			const result = await useCase.execute(
				user,
				tree(refs, {
					status: TrainingStatus.Calibrating,
					rounds: [
						{
							clientRef: refs.round,
							createdAt: BORN,
							updatedAt: BORN,
							index: 1,
							kind: CalibrationRoundKind.Exploration,
							rating: 1200,
							outcome: CalibrationRoundOutcome.Accept,
							puzzles: [
								{
									clientRef: refs.dealt,
									createdAt: BORN,
									updatedAt: BORN,
									lichessId: EXTRA_PUZZLE,
									position: 0,
								},
							],
							attempts: [attemptNode(refs.calibrationAttempt, EXTRA_PUZZLE)],
						},
						{
							clientRef: refine,
							createdAt: BORN,
							updatedAt: BORN,
							index: 2,
							kind: CalibrationRoundKind.Refine,
							rating: 1200,
							outcome: CalibrationRoundOutcome.Pending,
							puzzles: dealtRefs.map((clientRef, position) => ({
								clientRef,
								createdAt: BORN,
								updatedAt: BORN,
								lichessId: lichessIds[position] ?? CALIBRATION_PUZZLE,
								position,
							})),
							attempts: playedRefs.map((clientRef, index) =>
								attemptNode(clientRef, lichessIds[index] ?? CALIBRATION_PUZZLE),
							),
						},
					],
					set: undefined,
					cycles: [],
				}),
			);
			const em = entityManager.fork();
			const round = await em.findOneOrFail(TrainingCalibrationRound, { clientRef: refine });

			expect(result.rejected).toStrictEqual([]);
			expect(round.kind).toStrictEqual(CalibrationRoundKind.Refine);
			expect(round.outcome).toStrictEqual(CalibrationRoundOutcome.Pending);
			await expect(
				em.count(TrainingCalibrationPuzzle, { calibrationRound: round }),
			).resolves.toStrictEqual(3);
			await expect(em.count(PuzzleAttempt, { calibrationRound: round })).resolves.toStrictEqual(2);
			await expect(countTree()).resolves.toMatchObject({ round: 2, dealt: 4, attempt: 3 });
		});
	});

	describe('the set', () => {
		it('refuses a set that lists an exercise twice, and keeps nothing', async () => {
			const refs = buildRefs();
			const pushed = useCase.execute(
				user,
				tree(refs, { set: [SET_PUZZLE, SET_PUZZLE], cycles: [] }),
			);

			await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
			await expect(pushed).rejects.toMatchObject({ response: { set: 'lists an exercise twice' } });
			await expect(countTree()).resolves.toMatchObject({ training: 0 });
		});

		it('refuses a set with an exercise outside the catalogue, and keeps nothing', async () => {
			const refs = buildRefs();
			const pushed = useCase.execute(
				user,
				tree(refs, { set: [SET_PUZZLE, UNKNOWN_PUZZLE], cycles: [] }),
			);

			await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
			await expect(pushed).rejects.toMatchObject({
				response: { set: `unknown puzzle \`${UNKNOWN_PUZZLE}\`` },
			});
			await expect(countTree()).resolves.toMatchObject({ training: 0 });
		});

		it('goes up with the training, as the list it is', async () => {
			const refs = buildRefs();

			await useCase.execute(user, tree(refs, { set: [SET_PUZZLE, SPARE_PUZZLE], cycles: [] }));

			expect((await storedTraining(refs)).set).toStrictEqual([SET_PUZZLE, SPARE_PUZZLE]);
		});

		it('lands on a training that went up without one', async () => {
			const refs = buildRefs();

			await useCase.execute(
				user,
				tree(refs, { status: TrainingStatus.Calibrating, set: undefined, cycles: [] }),
			);
			await useCase.execute(
				user,
				tree(refs, { status: TrainingStatus.Planning, set: [SET_PUZZLE], cycles: [] }),
			);

			expect((await storedTraining(refs)).set).toStrictEqual([SET_PUZZLE]);
		});

		it('stays as it was when a later push leaves it out', async () => {
			const refs = buildRefs();

			await push(refs);
			await useCase.execute(user, tree(refs, { set: undefined, cycles: [] }));

			expect((await storedTraining(refs)).set).toStrictEqual([SET_PUZZLE]);
		});

		it('stays as it was when the same exercises come back in another order', async () => {
			const refs = buildRefs();
			const set = [SET_PUZZLE, SPARE_PUZZLE];

			await useCase.execute(user, tree(refs, { set, cycles: [] }));

			const again = await useCase.execute(
				user,
				tree(refs, { set: [...set].reverse(), cycles: [] }),
			);

			expect(again.rejected).toStrictEqual([]);
			expect((await storedTraining(refs)).set).toStrictEqual(set);
		});
	});

	describe('a training in the middle of a cycle', () => {
		it('goes up with the exercises still to play, and the cycle stays open', async () => {
			const refs = buildRefs();

			const result = await useCase.execute(
				user,
				tree(refs, {
					set: [SET_PUZZLE, SPARE_PUZZLE],
					cycles: [
						{
							...cycleNode(refs),
							order: [SPARE_PUZZLE, SET_PUZZLE],
							attempts: [cycleAttemptNode(refs.cycleAttempt, SPARE_PUZZLE, 0)],
						},
					],
				}),
			);
			const em = entityManager.fork();
			const cycle = await em.findOneOrFail(TrainingCycle, { clientRef: refs.cycle });
			const played = await em.findOneOrFail(PuzzleAttempt, { clientRef: refs.cycleAttempt });

			expect(result.rejected).toStrictEqual([]);
			expect(cycle.status).toStrictEqual(TrainingCycleStatus.Running);
			expect(cycle.order).toStrictEqual([SPARE_PUZZLE, SET_PUZZLE]);
			expect(played.position).toStrictEqual(0);
			await expect(em.count(PuzzleAttempt, { cycle })).resolves.toStrictEqual(1);
		});
	});

	describe('a training that is over', () => {
		it('keeps how it finished, and a cycle with every exercise played stays closed', async () => {
			const refs = buildRefs();

			const result = await useCase.execute(
				user,
				tree(refs, {
					status: TrainingStatus.Finished,
					finishedReason: TrainingFinishedReason.Completed,
					finishedAt: CLOSED,
					cycles: [{ ...cycleNode(refs), status: TrainingCycleStatus.Finished, updatedAt: CLOSED }],
				}),
			);
			const training = await storedTraining(refs);
			const cycle = await entityManager
				.fork()
				.findOneOrFail(TrainingCycle, { clientRef: refs.cycle });

			expect(result.rejected).toStrictEqual([]);
			expect(training.status).toStrictEqual(TrainingStatus.Finished);
			expect(training.finishedReason).toStrictEqual(TrainingFinishedReason.Completed);
			expect(training.finishedAt).toStrictEqual(CLOSED);
			expect(cycle.status).toStrictEqual(TrainingCycleStatus.Finished);
		});

		it('is refused whole when a cycle closes with an exercise never played', async () => {
			const refs = buildRefs();

			const pushed = useCase.execute(
				user,
				tree(refs, {
					status: TrainingStatus.Finished,
					finishedReason: TrainingFinishedReason.Completed,
					finishedAt: CLOSED,
					set: [SET_PUZZLE, SPARE_PUZZLE],
					cycles: [
						{
							...cycleNode(refs),
							status: TrainingCycleStatus.Finished,
							updatedAt: CLOSED,
							order: [SET_PUZZLE, SPARE_PUZZLE],
						},
					],
				}),
			);

			await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
			await expect(countTree()).resolves.toMatchObject({ training: 0, cycle: 0, attempt: 0 });
		});
	});

	describe('a training the user cancelled', () => {
		it('goes up cancelled, with the reason and the moment it stopped', async () => {
			const refs = buildRefs();

			const result = await useCase.execute(
				user,
				tree(refs, {
					status: TrainingStatus.Cancelled,
					finishedReason: TrainingFinishedReason.Cancelled,
					finishedAt: CLOSED,
					cycles: [
						{ ...cycleNode(refs), status: TrainingCycleStatus.Cancelled, updatedAt: CLOSED },
					],
				}),
			);
			const training = await storedTraining(refs);
			const cycle = await entityManager
				.fork()
				.findOneOrFail(TrainingCycle, { clientRef: refs.cycle });

			expect(result.rejected).toStrictEqual([]);
			expect(training.status).toStrictEqual(TrainingStatus.Cancelled);
			expect(training.finishedReason).toStrictEqual(TrainingFinishedReason.Cancelled);
			expect(training.finishedAt).toStrictEqual(CLOSED);
			expect(cycle.status).toStrictEqual(TrainingCycleStatus.Cancelled);
		});
	});

	describe('a training that moves on after it went up', () => {
		it('moves forward whatever the dates on the node', async () => {
			const refs = buildRefs();

			await useCase.execute(user, tree(refs, { status: TrainingStatus.Planning, cycles: [] }));
			await useCase.execute(
				user,
				tree(refs, { status: TrainingStatus.Running, cycles: [], updatedAt: BORN }),
			);

			expect((await storedTraining(refs)).status).toStrictEqual(TrainingStatus.Running);
		});

		it('does not move back, however late the node', async () => {
			const refs = buildRefs();

			await useCase.execute(
				user,
				tree(refs, {
					status: TrainingStatus.Finished,
					finishedReason: TrainingFinishedReason.Completed,
					finishedAt: CLOSED,
					cycles: [],
				}),
			);

			const result = await useCase.execute(
				user,
				tree(refs, { status: TrainingStatus.Running, cycles: [], updatedAt: LATER }),
			);
			const training = await storedTraining(refs);

			expect(result.rejected).toStrictEqual([]);
			expect(result.uuids.training[refs.training]).toStrictEqual(training.uuid);
			expect(training.status).toStrictEqual(TrainingStatus.Finished);
			expect(training.finishedReason).toStrictEqual(TrainingFinishedReason.Completed);
		});
	});

	describe('when a `lichessId` is not in the catalog', () => {
		it('rejects what the round dealt and what was played on it, but not the round', async () => {
			const refs = buildRefs();
			const stray = uuid();
			const strayAttempt = uuid();

			const result = await useCase.execute(
				user,
				tree(refs, {
					rounds: [
						{
							clientRef: refs.round,
							createdAt: BORN,
							updatedAt: CLOSED,
							index: 1,
							kind: CalibrationRoundKind.Refine,
							rating: 1500,
							outcome: CalibrationRoundOutcome.Accept,
							puzzles: [
								{
									clientRef: refs.dealt,
									createdAt: BORN,
									updatedAt: BORN,
									lichessId: CALIBRATION_PUZZLE,
									position: 0,
								},
								{
									clientRef: stray,
									createdAt: BORN,
									updatedAt: BORN,
									lichessId: UNKNOWN_PUZZLE,
									position: 1,
								},
							],
							attempts: [
								attemptNode(refs.calibrationAttempt, CALIBRATION_PUZZLE),
								attemptNode(strayAttempt, UNKNOWN_PUZZLE),
							],
						},
					],
				}),
			);
			const em = entityManager.fork();
			const round = await em.findOneOrFail(TrainingCalibrationRound, { clientRef: refs.round });

			expect(result.rejected).toStrictEqual([
				{
					clientRef: stray,
					entity: 'calibrationPuzzle',
					reason: `unknown puzzle \`${UNKNOWN_PUZZLE}\``,
				},
				{
					clientRef: strayAttempt,
					entity: 'attempt',
					reason: `unknown puzzle \`${UNKNOWN_PUZZLE}\``,
				},
			]);
			expect(result.uuids.calibrationRound[refs.round]).toStrictEqual(round.uuid);
			await expect(countTree()).resolves.toStrictEqual({
				training: 1,
				goal: 1,
				round: 1,
				dealt: 1,
				cycle: 1,
				attempt: 2,
			});
		});
	});
});
