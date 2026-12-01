import { Test, TestingModule } from '@nestjs/testing';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { Puzzle } from '../../puzzle/puzzle.entity';
import { PuzzleAttemptClosure } from '../../training/definition/puzzle-attempt-closure.enum';
import { PuzzleAttemptKind } from '../../training/definition/puzzle-attempt-kind.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import {
	RECEIVED,
	kept,
	persisted,
	pushContext,
	rejected,
	thrownClash,
} from '../test/push-context.fixture';
import {
	BORN,
	CLOSED,
	SET_PUZZLE,
	UNKNOWN_PUZZLE,
	attemptNode,
} from '../test/training-tree.fixture';
import { SyncRowIndex } from '../util/sync-row-index';
import { SyncSlot, SyncSlotIndex } from '../util/sync-slot-index';

import { PushSyncAttemptUseCase } from './push-sync-attempt.use-case';

const REF = 'attempt-ref';

describe('PushSyncAttemptUseCase', () => {
	let useCase: PushSyncAttemptUseCase;

	const training = new Training({ uuid: 'training-uuid' });
	const round = new TrainingCalibrationRound({
		uuid: 'round-uuid',
		training,
		dealt: [SET_PUZZLE],
	});
	const cycle = new TrainingCycle({ uuid: 'cycle-uuid', training, order: [SET_PUZZLE] });
	const dealtSlot = { round, position: 0 };
	const slot = { cycle, position: 0 };
	const puzzle = new Puzzle({ uuid: 'puzzle-uuid', lichessId: SET_PUZZLE });

	const stored = (over: Partial<PuzzleAttempt>): PuzzleAttempt =>
		Object.assign(new PuzzleAttempt({ uuid: 'stored-uuid', clientRef: REF, training }), over);

	const withStored = (attempt: PuzzleAttempt): ReturnType<typeof pushContext> =>
		pushContext({ rows: { attempt: new SyncRowIndex([attempt]) }, puzzles: [puzzle] });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [PushSyncAttemptUseCase, ApplySyncTimestampsUseCase],
		}).compile();

		useCase = module.get(PushSyncAttemptUseCase);
	});

	it('refuses a whole push whose calibration attempt is not the exercise in its position', () => {
		const harness = pushContext({ puzzles: [puzzle] });
		const beyond = { round, position: 1 };

		expect(() => {
			useCase.execute(harness.context, training, dealtSlot, attemptNode(REF, UNKNOWN_PUZZLE));
		}).toThrow(BadRequestException);
		expect(() => {
			useCase.execute(harness.context, training, beyond, attemptNode(REF, SET_PUZZLE, 1));
		}).toThrow(BadRequestException);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses an attempt already stored on another round', () => {
		const other = new TrainingCalibrationRound({ uuid: 'other-round' });
		const harness = withStored(stored({ calibrationRound: other, position: 0 }));

		useCase.execute(harness.context, training, dealtSlot, attemptNode(REF, SET_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: 'belongs to another slot' },
		]);
		expect(kept(harness, 'attempt')).toStrictEqual({});
	});

	it('refuses an attempt already stored on another position of the same round', () => {
		const harness = withStored(stored({ calibrationRound: round, position: 1 }));

		useCase.execute(harness.context, training, dealtSlot, attemptNode(REF, SET_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: 'belongs to another slot' },
		]);
	});

	it('refuses a whole push whose cycle attempt is not the exercise in its position', () => {
		const harness = pushContext({ puzzles: [puzzle] });

		expect(() => {
			useCase.execute(harness.context, training, slot, attemptNode(REF, UNKNOWN_PUZZLE));
		}).toThrow(BadRequestException);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses an attempt already stored on another cycle', () => {
		const other = new TrainingCycle({ uuid: 'other-cycle' });
		const harness = withStored(stored({ cycle: other, position: 0 }));

		useCase.execute(harness.context, training, slot, attemptNode(REF, SET_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: 'belongs to another slot' },
		]);
	});

	it('refuses an attempt already stored on another position of the same cycle', () => {
		const harness = withStored(stored({ cycle, position: 1 }));

		useCase.execute(harness.context, training, slot, attemptNode(REF, SET_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: 'belongs to another slot' },
		]);
	});

	it('refuses an attempt on an exercise outside the catalogue, and writes nothing', () => {
		const harness = pushContext({ puzzles: [puzzle] });
		const gone = new TrainingCycle({ uuid: 'gone-cycle', training, order: [UNKNOWN_PUZZLE] });

		useCase.execute(
			harness.context,
			training,
			{ cycle: gone, position: 0 },
			attemptNode(REF, UNKNOWN_PUZZLE),
		);

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: `unknown puzzle \`${UNKNOWN_PUZZLE}\`` },
		]);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a second attempt on a position of the round another device played first', () => {
		const harness = pushContext({
			puzzles: [puzzle],
			slots: new SyncSlotIndex([SyncSlot.roundAttempt(round.uuid, 0)]),
		});

		const clash = thrownClash(() => {
			useCase.execute(harness.context, training, dealtSlot, attemptNode(REF, SET_PUZZLE));
		});

		expect(clash).toStrictEqual({ entity: 'attempt', clientRef: REF });
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a second attempt on a position of the cycle another device played first', () => {
		const harness = pushContext({
			puzzles: [puzzle],
			slots: new SyncSlotIndex([SyncSlot.cycleAttempt(cycle.uuid, 0)]),
		});

		const clash = thrownClash(() => {
			useCase.execute(harness.context, training, slot, attemptNode(REF, SET_PUZZLE));
		});

		expect(clash).toStrictEqual({ entity: 'attempt', clientRef: REF });
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a whole push whose attempt is dated in the future', () => {
		const harness = pushContext({ puzzles: [puzzle] });
		const future = { ...attemptNode(REF, SET_PUZZLE), createdAt: new Date('2099-01-01') };

		expect(() => {
			useCase.execute(harness.context, training, slot, future);
		}).toThrow(BadRequestException);
	});

	it('keeps an attempt already stored in its place of the round, writing nothing', () => {
		const harness = withStored(stored({ calibrationRound: round, position: 0 }));

		useCase.execute(harness.context, training, dealtSlot, attemptNode(REF, SET_PUZZLE));

		expect(kept(harness, 'attempt')).toStrictEqual({ [REF]: 'stored-uuid' });
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('keeps an attempt already stored in this position without writing it again', () => {
		const harness = withStored(stored({ cycle, position: 0 }));

		useCase.execute(harness.context, training, slot, attemptNode(REF, SET_PUZZLE));

		expect(kept(harness, 'attempt')).toStrictEqual({ [REF]: 'stored-uuid' });
		expect(rejected(harness)).toStrictEqual([]);
	});

	it('writes a calibration attempt on its round, in its position, as the device played it', () => {
		const harness = pushContext({ puzzles: [puzzle] });

		useCase.execute(harness.context, training, dealtSlot, attemptNode(REF, SET_PUZZLE));

		const [attempt] = persisted(harness.entityManager, PuzzleAttempt);

		expect(attempt).toMatchObject({
			training,
			kind: PuzzleAttemptKind.Calibration,
			calibrationRound: round,
			position: 0,
			puzzle,
			durationMs: 12_000,
			solved: true,
			closure: PuzzleAttemptClosure.Found,
			hintUsed: false,
			mistakeCount: 0,
			record: [],
			freePlayRuns: [],
			clientRef: REF,
			receivedAt: RECEIVED,
			createdAt: BORN,
			updatedAt: CLOSED,
		});
		expect(attempt?.cycle).toBeUndefined();
		expect(kept(harness, 'attempt')).toStrictEqual({ [REF]: attempt?.uuid });
	});

	it('writes a cycle attempt on its cycle, in its position', () => {
		const harness = pushContext({ puzzles: [puzzle] });

		useCase.execute(harness.context, training, slot, attemptNode(REF, SET_PUZZLE));

		const [attempt] = persisted(harness.entityManager, PuzzleAttempt);

		expect(attempt).toMatchObject({
			training,
			kind: PuzzleAttemptKind.Cycle,
			cycle,
			position: 0,
		});
		expect(attempt?.calibrationRound).toBeUndefined();
	});
});
