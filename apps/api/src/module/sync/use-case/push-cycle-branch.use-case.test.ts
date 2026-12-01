import type {
	PushCycleNodeParsed,
	PushTrainingNodeParsed,
	PushTrainingResult,
	SyncClash,
} from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { TrainingStatus } from '../../training/definition/training-status.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { Training } from '../../training/training.entity';
import { User } from '../../user/user.entity';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { SyncPushOutcome } from '../definition/sync-push-outcome';
import { SyncModule } from '../sync.module';
import {
	BORN,
	CLOSED,
	EXTRA_PUZZLE,
	LATER,
	PlainNode,
	SET_PUZZLE,
	SPARE_PUZZLE,
	TreeRefs,
	buildRefs,
	cycleAttemptNode,
	cycleNode,
	resetTrainingFixtures,
	trainingNode,
	uuid,
} from '../test/training-tree.fixture';
import { loadTreePuzzles } from '../util/sync-node.util';
import { loadTreeRows } from '../util/sync-tree-rows.util';
import { loadTreeSlots } from '../util/sync-tree-slots.util';

import { PushCycleBranchUseCase } from './push-cycle-branch.use-case';
import { PushTrainingTreeUseCase } from './push-training-tree.use-case';

type TrainingNode = PlainNode<PushTrainingNodeParsed>;

type CycleNode = PlainNode<PushCycleNodeParsed>;

const SET = [SET_PUZZLE, SPARE_PUZZLE];

function walk(of: TreeRefs, over: Partial<CycleNode> = {}): CycleNode {
	return { ...cycleNode(of), order: SET, attempts: [], ...over };
}

function finished(node: CycleNode): CycleNode {
	return { ...node, status: TrainingCycleStatus.Finished, updatedAt: CLOSED };
}

function next(node: CycleNode): CycleNode {
	return { ...node, clientRef: uuid(), index: node.index + 1, attempts: [] };
}

function clashOn(clientRef: string): SyncClash {
	return { entity: 'cycle', clientRef };
}

async function expectRefusal(
	pushed: Promise<PushTrainingResult>,
	response: Record<string, string>,
): Promise<void> {
	await expect(pushed).rejects.toBeInstanceOf(BadRequestException);
	await expect(pushed).rejects.toMatchObject({ response });
}

describe('PushCycleBranchUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: PushCycleBranchUseCase;
	let pushTrainingTreeUseCase: PushTrainingTreeUseCase;
	let user: User;
	let refs: TreeRefs;
	let attemptRefs: string[];

	const seedTraining = async (of: TreeRefs, over: Partial<TrainingNode> = {}): Promise<void> => {
		await pushTrainingTreeUseCase.execute(user, {
			training: { ...trainingNode(of), set: SET, rounds: [], cycles: [], ...over },
		});
	};

	const pushCycles = async (of: TreeRefs, cycles: CycleNode[]): Promise<PushTrainingResult> => {
		const receivedAt = new Date();
		const outcome = new SyncPushOutcome(receivedAt);
		const node = { ...trainingNode(of), rounds: [], cycles };

		await entityManager.fork().transactional(async (em) => {
			const training = await em.findOneOrFail(Training, { clientRef: of.training });
			const rows = await loadTreeRows(em, node);
			const context: SyncPushContext = {
				entityManager: em,
				receivedAt,
				puzzles: await loadTreePuzzles(em, node),
				rows,
				slots: await loadTreeSlots(em, user, node, rows),
				outcome,
			};

			await useCase.execute(context, training, cycles);
		});

		return outcome.toResult();
	};

	const play = (node: CycleNode, ...positions: number[]): CycleNode => ({
		...node,
		attempts: positions.map((position) =>
			cycleAttemptNode(
				attemptRefs[position] ?? uuid(),
				(node.order ?? SET)[position] ?? SET_PUZZLE,
				position,
			),
		),
	});

	const storedCycle = async (clientRef: string): Promise<TrainingCycle> =>
		entityManager.fork().findOneOrFail(TrainingCycle, { clientRef });

	const countCycles = async (): Promise<number> =>
		entityManager.fork().count(TrainingCycle, { training: { clientRef: refs.training } });

	const countAttempts = async (): Promise<number> =>
		entityManager.fork().count(PuzzleAttempt, { training: { clientRef: refs.training } });

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(PushCycleBranchUseCase);
		pushTrainingTreeUseCase = module.get(PushTrainingTreeUseCase);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		refs = buildRefs();
		attemptRefs = [refs.cycleAttempt, uuid()];

		await seedTraining(refs);
	});

	it('refuses a cycle stored under another training, and what was played in it', async () => {
		const other = buildRefs();

		await seedTraining(other, { status: TrainingStatus.Finished });
		await pushCycles(other, [walk(other)]);

		const result = await pushCycles(refs, [play(walk(refs, { clientRef: other.cycle }), 0)]);

		expect(result.rejected).toStrictEqual([
			{ clientRef: other.cycle, entity: 'cycle', reason: 'belongs to another training' },
		]);
		await expect(countAttempts()).resolves.toStrictEqual(0);
	});

	it('refuses a stored cycle that ended otherwise up here, and what was played in it', async () => {
		await pushCycles(refs, [{ ...walk(refs), status: TrainingCycleStatus.Cancelled }]);

		await expect(pushCycles(refs, [finished(play(walk(refs), 0, 1))])).rejects.toHaveProperty(
			'clash',
			clashOn(refs.cycle),
		);
		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Cancelled);
		await expect(countAttempts()).resolves.toStrictEqual(0);
	});

	it('refuses a stored cycle that comes back in another order', async () => {
		await pushCycles(refs, [walk(refs)]);

		await expect(
			pushCycles(refs, [walk(refs, { order: [...SET].reverse() })]),
		).rejects.toHaveProperty('clash', clashOn(refs.cycle));
		expect((await storedCycle(refs.cycle)).order).toStrictEqual(SET);
	});

	it('refuses a new cycle on a training that has no set yet', async () => {
		const bare = buildRefs();

		await seedTraining(bare, { status: TrainingStatus.Finished, set: undefined });

		await expectRefusal(pushCycles(bare, [walk(bare)]), { cycle: 'the training has no set yet' });
	});

	it('refuses a new cycle that comes without its order', async () => {
		await expectRefusal(pushCycles(refs, [walk(refs, { order: undefined })]), {
			order: 'is required on a new cycle',
		});
		await expect(countCycles()).resolves.toStrictEqual(0);
	});

	it.each([
		{ what: 'leaves an exercise of the set out', order: [SET_PUZZLE] },
		{ what: 'repeats an exercise', order: [SET_PUZZLE, SET_PUZZLE] },
		{ what: 'brings an exercise from outside the set', order: [SET_PUZZLE, EXTRA_PUZZLE] },
	])('refuses a new cycle whose order $what', async ({ order }) => {
		await expectRefusal(pushCycles(refs, [walk(refs, { order })]), {
			order: 'is not an order of the set',
		});
		await expect(countCycles()).resolves.toStrictEqual(0);
	});

	it('refuses a new cycle while another one is still running up here', async () => {
		await pushCycles(refs, [walk(refs)]);

		const late = next(walk(refs));

		await expect(pushCycles(refs, [late])).rejects.toHaveProperty(
			'clash',
			clashOn(late.clientRef ?? ''),
		);
		await expect(countCycles()).resolves.toStrictEqual(1);
	});

	it('refuses a new cycle in an index already taken, and what was played in it', async () => {
		await pushCycles(refs, [finished(play(walk(refs), 0, 1))]);

		const late = walk(refs, {
			clientRef: uuid(),
			attempts: [cycleAttemptNode(uuid(), SET_PUZZLE, 0)],
		});

		await expect(pushCycles(refs, [late])).rejects.toHaveProperty(
			'clash',
			clashOn(late.clientRef ?? ''),
		);
		await expect(countAttempts()).resolves.toStrictEqual(2);
	});

	it('refuses an attempt on another exercise than the one in its position', async () => {
		const swapped = walk(refs, { attempts: [cycleAttemptNode(uuid(), SPARE_PUZZLE, 0)] });

		await expectRefusal(pushCycles(refs, [swapped]), {
			attempt: 'is not the exercise in position 0',
		});
		await expect(countCycles()).resolves.toStrictEqual(0);
	});

	it('refuses an attempt in a position past the end of the order', async () => {
		const beyond = walk(refs, { attempts: [cycleAttemptNode(uuid(), SET_PUZZLE, 2)] });

		await expectRefusal(pushCycles(refs, [beyond]), {
			attempt: 'is not the exercise in position 2',
		});
	});

	it('refuses to close a new cycle with a position never played, and keeps nothing', async () => {
		await expectRefusal(pushCycles(refs, [finished(play(walk(refs), 0))]), {
			cycle: 'closes with 1 of 2 exercises played',
		});
		await expect(countCycles()).resolves.toStrictEqual(0);
		await expect(countAttempts()).resolves.toStrictEqual(0);
	});

	it('refuses to close a stored cycle with a position never played', async () => {
		await pushCycles(refs, [walk(refs)]);

		await expectRefusal(pushCycles(refs, [finished(play(walk(refs), 1))]), {
			cycle: 'closes with 1 of 2 exercises played',
		});
		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Running);
		await expect(countAttempts()).resolves.toStrictEqual(0);
	});

	it('writes a new cycle with its order and what was played in it', async () => {
		const result = await pushCycles(refs, [play(walk(refs), 0)]);
		const cycle = await storedCycle(refs.cycle);
		const attempt = await entityManager
			.fork()
			.findOneOrFail(PuzzleAttempt, { clientRef: refs.cycleAttempt });

		expect(result.rejected).toStrictEqual([]);
		expect(result.uuids.cycle).toStrictEqual({ [refs.cycle]: cycle.uuid });
		expect(result.uuids.attempt).toStrictEqual({ [refs.cycleAttempt]: attempt.uuid });
		expect(cycle).toMatchObject({
			index: 1,
			status: TrainingCycleStatus.Running,
			order: SET,
			createdAt: BORN,
			updatedAt: BORN,
		});
		expect(attempt.cycle?.uuid).toStrictEqual(cycle.uuid);
		expect(attempt.position).toStrictEqual(0);
	});

	it('closes a new cycle that comes up whole', async () => {
		await pushCycles(refs, [finished(play(walk(refs), 0, 1))]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Finished);
	});

	it('closes a stored cycle when the push carrying its last exercise closes it', async () => {
		await pushCycles(refs, [play(walk(refs), 0)]);
		await pushCycles(refs, [finished(play(walk(refs, { order: undefined }), 1))]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Finished);
		await expect(countAttempts()).resolves.toStrictEqual(2);
	});

	it('takes a stored cycle back without its order', async () => {
		await pushCycles(refs, [walk(refs)]);

		const result = await pushCycles(refs, [play(walk(refs, { order: undefined }), 0)]);

		expect(result.rejected).toStrictEqual([]);
		await expect(countAttempts()).resolves.toStrictEqual(1);
	});

	it('walks the cycles by index, so the one closing lets the next one in', async () => {
		await pushCycles(refs, [walk(refs)]);

		const following = next(walk(refs));
		const result = await pushCycles(refs, [following, finished(play(walk(refs), 0, 1))]);

		expect(result.rejected).toStrictEqual([]);
		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Finished);
		expect((await storedCycle(following.clientRef ?? '')).index).toStrictEqual(2);
	});

	it('cancels a stored cycle with a node older than the row', async () => {
		await pushCycles(refs, [walk(refs, { updatedAt: CLOSED })]);
		await pushCycles(refs, [walk(refs, { status: TrainingCycleStatus.Cancelled })]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Cancelled);
	});

	it('does not move a stored cycle back, however late the node', async () => {
		await pushCycles(refs, [finished(play(walk(refs), 0, 1))]);
		await pushCycles(refs, [walk(refs, { updatedAt: LATER })]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Finished);
	});

	it('keeps the cycle and what was played in it when the same branch goes up again', async () => {
		const first = await pushCycles(refs, [play(walk(refs), 0)]);
		const second = await pushCycles(refs, [play(walk(refs), 0)]);

		expect(second.uuids).toStrictEqual(first.uuids);
		await expect(countCycles()).resolves.toStrictEqual(1);
		await expect(countAttempts()).resolves.toStrictEqual(1);
	});
});
