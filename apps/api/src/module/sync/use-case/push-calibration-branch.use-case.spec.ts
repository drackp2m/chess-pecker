import { SYNC_CLASH_REASON } from '@chesspecker/api-definitions';
import type { PushCalibrationRoundNodeParsed } from '@chesspecker/api-definitions';
import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { Puzzle } from '../../puzzle/puzzle.entity';
import { CalibrationRoundKind } from '../../training/definition/calibration-round-kind.enum';
import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { TrainingCalibrationPuzzle } from '../../training/training-calibration-puzzle.entity';
import { TrainingCalibrationRound } from '../../training/training-calibration-round.entity';
import { Training } from '../../training/training.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';
import { RECEIVED, kept, persisted, pushContext, rejected } from '../test/push-context.fixture';
import {
	BORN,
	CALIBRATION_PUZZLE,
	CLOSED,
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
				createdAt: BORN,
				updatedAt: BORN,
			}),
			over,
		);

	const harnessWith = (rows: Partial<SyncTreeRows> = {}): ReturnType<typeof pushContext> =>
		pushContext({ rows, puzzles: [puzzle] });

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

	it('refuses a round stored under another training, and everything that hangs off it', () => {
		const other = new Training({ uuid: 'other-training' });
		const harness = harnessWith({
			calibrationRound: new SyncRowIndex([storedRound({ training: other })]),
		});

		useCase.execute(harness.context, training, [node]);

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: refs.round, entity: 'calibrationRound', reason: 'belongs to another training' },
		]);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
		expect(pushSyncAttemptUseCase.execute).not.toHaveBeenCalled();
	});

	it('refuses a new round in an index another device took first, and what hangs off it', () => {
		const harness = pushContext({
			puzzles: [puzzle],
			slots: new SyncSlotIndex([SyncSlot.round(node.index)]),
		});

		useCase.execute(harness.context, training, [node]);

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: refs.round, entity: 'calibrationRound', reason: SYNC_CLASH_REASON },
		]);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
		expect(pushSyncAttemptUseCase.execute).not.toHaveBeenCalled();
	});

	it('refuses a round decided otherwise up here, and what hangs off it', () => {
		const round = storedRound({ outcome: CalibrationRoundOutcome.Raise });
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([round]) });

		useCase.execute(harness.context, training, [node]);

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: refs.round, entity: 'calibrationRound', reason: SYNC_CLASH_REASON },
		]);
		expect(kept(harness, 'calibrationRound')).toStrictEqual({});
		expect(round.outcome).toStrictEqual(CalibrationRoundOutcome.Raise);
		expect(harness.entityManager.persist).not.toHaveBeenCalled();
		expect(pushSyncAttemptUseCase.execute).not.toHaveBeenCalled();
	});

	it('refuses a dealt exercise stored on another round', () => {
		const other = new TrainingCalibrationRound({ uuid: 'other-round' });
		const dealt = new TrainingCalibrationPuzzle({
			uuid: 'stored-dealt',
			clientRef: refs.dealt,
			calibrationRound: other,
		});
		const harness = harnessWith({ calibrationPuzzle: new SyncRowIndex([dealt]) });

		useCase.execute(harness.context, training, [node]);

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: refs.dealt, entity: 'calibrationPuzzle', reason: 'belongs to another round' },
		]);
	});

	it('refuses a dealt exercise outside the catalogue, but not its round nor what was played', () => {
		const harness = harnessWith();
		const outside = {
			...node,
			puzzles: node.puzzles.map((dealt) => ({ ...dealt, lichessId: UNKNOWN_PUZZLE })),
		};

		useCase.execute(harness.context, training, [outside]);

		expect(rejected(harness)).toStrictEqual([
			{
				clientRef: refs.dealt,
				entity: 'calibrationPuzzle',
				reason: `unknown puzzle \`${UNKNOWN_PUZZLE}\``,
			},
		]);
		expect(persisted(harness.entityManager, TrainingCalibrationRound)).toHaveLength(1);
		expect(persisted(harness.entityManager, TrainingCalibrationPuzzle)).toHaveLength(0);
		expect(pushSyncAttemptUseCase.execute).toHaveBeenCalledTimes(1);
	});

	it('refuses a dealt exercise in a position another device filled first', () => {
		const round = storedRound();
		const harness = pushContext({
			rows: { calibrationRound: new SyncRowIndex([round]) },
			puzzles: [puzzle],
			slots: new SyncSlotIndex([SyncSlot.dealtPosition(round.uuid, 0)]),
		});

		useCase.execute(harness.context, training, [node]);

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: refs.dealt, entity: 'calibrationPuzzle', reason: SYNC_CLASH_REASON },
		]);
		expect(persisted(harness.entityManager, TrainingCalibrationPuzzle)).toHaveLength(0);
	});

	it('refuses a dealt exercise the round already dealt out in another position', () => {
		const round = storedRound();
		const harness = pushContext({
			rows: { calibrationRound: new SyncRowIndex([round]) },
			puzzles: [puzzle],
			slots: new SyncSlotIndex([SyncSlot.dealtPuzzle(round.uuid, puzzle.uuid)]),
		});

		useCase.execute(harness.context, training, [node]);

		expect(rejected(harness)).toStrictEqual([
			{ clientRef: refs.dealt, entity: 'calibrationPuzzle', reason: SYNC_CLASH_REASON },
		]);
	});

	it('keeps a round already stored, and moves its outcome forward whatever its dates', () => {
		const round = storedRound({ updatedAt: RECEIVED });
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([round]) });

		useCase.execute(harness.context, training, [node]);

		expect(kept(harness, 'calibrationRound')).toStrictEqual({ [refs.round]: 'stored-round' });
		expect(round.outcome).toStrictEqual(CalibrationRoundOutcome.Accept);
		expect(round.updatedAt).toStrictEqual(CLOSED);
		expect(persisted(harness.entityManager, TrainingCalibrationRound)).toHaveLength(0);
	});

	it('leaves a decided round as it is when the node is still pending, however late', () => {
		const round = storedRound({ outcome: CalibrationRoundOutcome.Accept, updatedAt: CLOSED });
		const harness = harnessWith({ calibrationRound: new SyncRowIndex([round]) });
		const pending = { ...node, outcome: CalibrationRoundOutcome.Pending, updatedAt: RECEIVED };

		useCase.execute(harness.context, training, [pending]);

		expect(kept(harness, 'calibrationRound')).toStrictEqual({ [refs.round]: 'stored-round' });
		expect(round.outcome).toStrictEqual(CalibrationRoundOutcome.Accept);
		expect(round.updatedAt).toStrictEqual(CLOSED);
	});

	it('writes a new round as the device opened it', () => {
		const harness = harnessWith();

		useCase.execute(harness.context, training, [node]);

		const [round] = persisted(harness.entityManager, TrainingCalibrationRound);

		expect(round).toMatchObject({
			training,
			index: 1,
			kind: CalibrationRoundKind.Exploration,
			rating: 1500,
			outcome: CalibrationRoundOutcome.Accept,
			clientRef: refs.round,
			receivedAt: RECEIVED,
			createdAt: BORN,
			updatedAt: CLOSED,
		});
		expect(kept(harness, 'calibrationRound')).toStrictEqual({ [refs.round]: round?.uuid });
	});

	it('keeps a dealt exercise already stored on this round', () => {
		const round = storedRound();
		const dealt = new TrainingCalibrationPuzzle({
			uuid: 'stored-dealt',
			clientRef: refs.dealt,
			calibrationRound: round,
		});
		const harness = harnessWith({
			calibrationRound: new SyncRowIndex([round]),
			calibrationPuzzle: new SyncRowIndex([dealt]),
		});

		useCase.execute(harness.context, training, [node]);

		expect(kept(harness, 'calibrationPuzzle')).toStrictEqual({ [refs.dealt]: 'stored-dealt' });
		expect(persisted(harness.entityManager, TrainingCalibrationPuzzle)).toHaveLength(0);
	});

	it('writes what the round dealt out, in its position', () => {
		const harness = harnessWith();

		useCase.execute(harness.context, training, [node]);

		const [round] = persisted(harness.entityManager, TrainingCalibrationRound);
		const [dealt] = persisted(harness.entityManager, TrainingCalibrationPuzzle);

		expect(dealt).toMatchObject({
			calibrationRound: round,
			puzzle,
			position: 0,
			clientRef: refs.dealt,
			createdAt: BORN,
			updatedAt: BORN,
		});
	});

	it('hands each attempt to the attempt push, on the round it was played in', () => {
		const harness = harnessWith();

		useCase.execute(harness.context, training, [node]);

		const [round] = persisted(harness.entityManager, TrainingCalibrationRound);

		expect(pushSyncAttemptUseCase.execute).toHaveBeenCalledWith(
			harness.context,
			training,
			round,
			node.attempts[0],
		);
	});
});
