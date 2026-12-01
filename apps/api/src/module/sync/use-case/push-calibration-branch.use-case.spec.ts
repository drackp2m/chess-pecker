import type { PushCalibrationRoundNodeParsed } from '@chesspecker/api-definitions';
import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { Puzzle } from '../../puzzle/puzzle.entity';
import { CalibrationRoundKind } from '../../training/definition/calibration-round-kind.enum';
import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import {
	RECEIVED,
	kept,
	persisted,
	pushContext,
	rejected,
	rejectedClash,
} from '../test/push-context.fixture';
import {
	BORN,
	CALIBRATION_PUZZLE,
	CLOSED,
	SET_PUZZLE,
	TreeRefs,
	UNKNOWN_PUZZLE,
	buildRefs,
	roundNode,
} from '../test/training-tree.fixture';
import { SyncRowIndex } from '../util/sync-row-index';
import { SyncSlot, SyncSlotIndex } from '../util/sync-slot-index';
import { SyncTreeRows } from '../util/sync-tree-rows.util';

import { PushCalibrationBranchUseCase } from './push-calibration-branch.use-case';
import { PushSyncAttemptUseCase } from './push-sync-attempt.use-case';

describe('PushCalibrationBranchUseCase', () => {
	let useCase: PushCalibrationBranchUseCase;
	let refs: TreeRefs;
	let node: PushCalibrationRoundNodeParsed;

	const pushSyncAttemptUseCase = mock<PushSyncAttemptUseCase>();
	const training = new Training({ uuid: 'training-uuid' });
	const puzzle = new Puzzle({ uuid: 'puzzle-uuid', lichessId: CALIBRATION_PUZZLE });

	const storedRound = (over: Partial<TrainingCalibrationRound> = {}): TrainingCalibrationRound =>
		Object.assign(
			new TrainingCalibrationRound({
				uuid: 'stored-round',
				clientRef: refs.round,
				training,
				outcome: CalibrationRoundOutcome.Pending,
				dealt: [CALIBRATION_PUZZLE],
				createdAt: BORN,
				updatedAt: BORN,
			}),
			over,
		);

	const harnessWith = (rows: Partial<SyncTreeRows> = {}): ReturnType<typeof pushContext> => {
		const harness = pushContext({ rows, puzzles: [puzzle] });

		harness.entityManager.count.mockResolvedValue(node.attempts.length);

		return harness;
	};

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				PushCalibrationBranchUseCase,
				ApplySyncTimestampsUseCase,
				{ provide: PushSyncAttemptUseCase, useValue: pushSyncAttemptUseCase },
			],
		}).compile();

		useCase = module.get(PushCalibrationBranchUseCase);
	});

	beforeEach(() => {
		mockReset(pushSyncAttemptUseCase);
		refs = buildRefs();
		node = roundNode(refs);
	});

	it('refuses a round stored under another training, and everything that hangs off it', async () => {
		const other = new Training({ uuid: 'other-training' });
		const harness = harnessWith({
			calibrationRound: new SyncRowIndex([storedRound({ training: other })]),
		});

		await useCase.execute(harness.context, training, [node]);

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: refs.round, entity: 'calibrationRound', reason: 'belongs to another training' },
		]);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
		expect(pushSyncAttemptUseCase.execute).not.toHaveBeenCalled();
	});

	it('refuses a whole push whose new round does not say what it dealt out', async () => {
		const harness = harnessWith();
		const { dealt: _dealt, ...bare } = node;

		const pushed = useCase.execute(harness.context, training, [bare]);

		await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a whole push whose new round deals the same exercise twice', async () => {
		const harness = harnessWith();
		const twice = { ...node, dealt: [CALIBRATION_PUZZLE, CALIBRATION_PUZZLE] };

		const pushed = useCase.execute(harness.context, training, [twice]);

		await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a whole push whose new round deals an exercise outside the catalogue', async () => {
		const harness = harnessWith();
		const outside = { ...node, dealt: [UNKNOWN_PUZZLE] };

		const pushed = useCase.execute(harness.context, training, [outside]);

		await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
	});

	it('refuses a new round in an index another device took first, and what hangs off it', async () => {
		const harness = pushContext({
			puzzles: [puzzle],
			slots: new SyncSlotIndex([SyncSlot.round(node.index)]),
		});

		const clash = await rejectedClash(async () => {
			await useCase.execute(harness.context, training, [node]);
		});

		expect(clash).toStrictEqual({ entity: 'calibrationRound', clientRef: refs.round });
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
		expect(pushSyncAttemptUseCase.execute).not.toHaveBeenCalled();
	});

	it('refuses a round decided otherwise up here, and what hangs off it', async () => {
		const round = storedRound({ outcome: CalibrationRoundOutcome.Raise });
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([round]) });

		const clash = await rejectedClash(async () => {
			await useCase.execute(harness.context, training, [node]);
		});

		expect(clash).toStrictEqual({ entity: 'calibrationRound', clientRef: refs.round });
		expect(round.outcome).toStrictEqual(CalibrationRoundOutcome.Raise);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
		expect(pushSyncAttemptUseCase.execute).not.toHaveBeenCalled();
	});

	it('refuses a round stored with other exercises dealt out, and what hangs off it', async () => {
		const round = storedRound({ dealt: [SET_PUZZLE] });
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([round]) });

		const clash = await rejectedClash(async () => {
			await useCase.execute(harness.context, training, [node]);
		});

		expect(clash).toStrictEqual({ entity: 'calibrationRound', clientRef: refs.round });
		expect(pushSyncAttemptUseCase.execute).not.toHaveBeenCalled();
	});

	it('refuses a whole push that decides a new round with an exercise never played', async () => {
		const harness = harnessWith();

		harness.entityManager.count.mockResolvedValue(0);

		const pushed = useCase.execute(harness.context, training, [node]);

		await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
	});

	it('refuses a whole push that decides a stored round with an exercise never played', async () => {
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([storedRound()]) });

		harness.entityManager.count.mockResolvedValue(0);

		const pushed = useCase.execute(harness.context, training, [node]);

		await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
	});

	it('counts nothing played on a round the push leaves undecided', async () => {
		const harness = harnessWith();
		const pending = { ...node, outcome: CalibrationRoundOutcome.Pending };

		await useCase.execute(harness.context, training, [pending]);

		expect(harness.entityManager.count).not.toHaveBeenCalled();
	});

	it('keeps a round already stored, and moves its outcome forward whatever its dates', async () => {
		const round = storedRound({ updatedAt: RECEIVED });
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([round]) });

		await useCase.execute(harness.context, training, [node]);

		expect(kept(harness, 'calibrationRound')).toStrictEqual({ [refs.round]: 'stored-round' });
		expect(round.outcome).toStrictEqual(CalibrationRoundOutcome.Accept);
		expect(round.updatedAt).toStrictEqual(CLOSED);
		expect(persisted(harness.entityManager, TrainingCalibrationRound)).toHaveLength(0);
	});

	it('leaves a decided round as it is when the node is still pending, however late', async () => {
		const round = storedRound({ outcome: CalibrationRoundOutcome.Accept, updatedAt: CLOSED });
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([round]) });
		const pending = { ...node, outcome: CalibrationRoundOutcome.Pending, updatedAt: RECEIVED };

		await useCase.execute(harness.context, training, [pending]);

		expect(kept(harness, 'calibrationRound')).toStrictEqual({ [refs.round]: 'stored-round' });
		expect(round.outcome).toStrictEqual(CalibrationRoundOutcome.Accept);
		expect(round.updatedAt).toStrictEqual(CLOSED);
	});

	it('keeps a round already stored when the node no longer says what it dealt out', async () => {
		const round = storedRound();
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([round]) });
		const { dealt: _dealt, ...bare } = node;

		await useCase.execute(harness.context, training, [bare]);

		expect(kept(harness, 'calibrationRound')).toStrictEqual({ [refs.round]: 'stored-round' });
		expect(round.dealt).toStrictEqual([CALIBRATION_PUZZLE]);
	});

	it('writes a new round as the device opened it', async () => {
		const harness = harnessWith();

		await useCase.execute(harness.context, training, [node]);

		const [round] = persisted(harness.entityManager, TrainingCalibrationRound);

		expect(round).toMatchObject({
			training,
			index: 1,
			kind: CalibrationRoundKind.Exploration,
			rating: 1500,
			outcome: CalibrationRoundOutcome.Accept,
			dealt: [CALIBRATION_PUZZLE],
			clientRef: refs.round,
			receivedAt: RECEIVED,
			createdAt: BORN,
			updatedAt: CLOSED,
		});
		expect(kept(harness, 'calibrationRound')).toStrictEqual({ [refs.round]: round?.uuid });
	});

	it('hands each attempt to the attempt push, in its position of the round', async () => {
		const harness = harnessWith();

		await useCase.execute(harness.context, training, [node]);

		const [round] = persisted(harness.entityManager, TrainingCalibrationRound);

		expect(pushSyncAttemptUseCase.execute).toHaveBeenCalledWith(
			harness.context,
			training,
			{ round, position: 0 },
			node.attempts[0],
		);
	});
});
