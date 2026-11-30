import { SYNC_CLASH_REASON } from '@chesspecker/api-definitions';
import { Test, TestingModule } from '@nestjs/testing';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { Puzzle } from '../../puzzle/puzzle.entity';
import { PuzzleAttemptClosure } from '../../training/definition/puzzle-attempt-closure.enum';
import { PuzzleAttemptKind } from '../../training/definition/puzzle-attempt-kind.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { TrainingCycleItem } from '../../training/training-cycle-item.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { RECEIVED, kept, persisted, pushContext, rejected } from '../test/push-context.fixture';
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
	const round = new TrainingCalibrationRound({ uuid: 'round-uuid', training });
	const item = new TrainingCycleItem({ uuid: 'item-uuid' });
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

	it('refuses an attempt already stored on another round', () => {
		const other = new TrainingCalibrationRound({ uuid: 'other-round' });
		const harness = withStored(stored({ calibrationRound: other }));

		useCase.execute(harness.context, training, round, attemptNode(REF, SET_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: 'belongs to another slot' },
		]);
		expect(kept(harness, 'attempt')).toStrictEqual({});
	});

	it('refuses an attempt already stored on another slot', () => {
		const other = new TrainingCycleItem({ uuid: 'other-item' });
		const harness = withStored(stored({ cycleItem: other }));

		useCase.execute(harness.context, training, item, attemptNode(REF, SET_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: 'belongs to another slot' },
		]);
	});

	it('refuses an attempt on an exercise outside the catalogue, and writes nothing', () => {
		const harness = pushContext({ puzzles: [puzzle] });

		useCase.execute(harness.context, training, item, attemptNode(REF, UNKNOWN_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: `unknown puzzle \`${UNKNOWN_PUZZLE}\`` },
		]);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a second attempt on an exercise of the round another device played first', () => {
		const harness = pushContext({
			puzzles: [puzzle],
			slots: new SyncSlotIndex([SyncSlot.roundAttempt(round.uuid, puzzle.uuid)]),
		});

		useCase.execute(harness.context, training, round, attemptNode(REF, SET_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: SYNC_CLASH_REASON },
		]);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a second attempt on a slot another device played first', () => {
		const harness = pushContext({
			puzzles: [puzzle],
			slots: new SyncSlotIndex([SyncSlot.cycleAttempt(item.uuid)]),
		});

		useCase.execute(harness.context, training, item, attemptNode(REF, SET_PUZZLE));

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: REF, entity: 'attempt', reason: SYNC_CLASH_REASON },
		]);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a whole push whose attempt is dated in the future', () => {
		const harness = pushContext({ puzzles: [puzzle] });
		const future = { ...attemptNode(REF, SET_PUZZLE), createdAt: new Date('2099-01-01') };

		expect(() => {
			useCase.execute(harness.context, training, item, future);
		}).toThrow(BadRequestException);
	});

	it('keeps an attempt already stored on this round without writing it again', () => {
		const harness = withStored(stored({ calibrationRound: round }));

		useCase.execute(harness.context, training, round, attemptNode(REF, SET_PUZZLE));

		expect(kept(harness, 'attempt')).toStrictEqual({ [REF]: 'stored-uuid' });
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('keeps an attempt already stored on this slot without writing it again', () => {
		const harness = withStored(stored({ cycleItem: item }));

		useCase.execute(harness.context, training, item, attemptNode(REF, SET_PUZZLE));

		expect(kept(harness, 'attempt')).toStrictEqual({ [REF]: 'stored-uuid' });
		expect(rejected(harness)).toStrictEqual([]);
	});

	it('writes a calibration attempt on its round, as the device played it', () => {
		const harness = pushContext({ puzzles: [puzzle] });

		useCase.execute(harness.context, training, round, attemptNode(REF, SET_PUZZLE));

		const [attempt] = persisted(harness.entityManager, PuzzleAttempt);

		expect(attempt).toMatchObject({
			training,
			kind: PuzzleAttemptKind.Calibration,
			calibrationRound: round,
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
		expect(attempt?.cycleItem).toBeUndefined();
		expect(kept(harness, 'attempt')).toStrictEqual({ [REF]: attempt?.uuid });
	});

	it('writes a cycle attempt on its slot', () => {
		const harness = pushContext({ puzzles: [puzzle] });

		useCase.execute(harness.context, training, item, attemptNode(REF, SET_PUZZLE));

		const [attempt] = persisted(harness.entityManager, PuzzleAttempt);

		expect(attempt).toMatchObject({ training, kind: PuzzleAttemptKind.Cycle, cycleItem: item });
		expect(attempt?.calibrationRound).toBeUndefined();
	});
});
