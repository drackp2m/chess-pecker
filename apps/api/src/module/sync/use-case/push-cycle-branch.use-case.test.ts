import { SYNC_CLASH_REASON } from '@chesspecker/api-definitions';
import type { PushCycleNodeParsed, PushTrainingResult } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { TrainingStatus } from '../../training/definition/training-status.enum';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { TrainingCycleItem } from '../../training/training-cycle-item.entity';
import { TrainingCycle } from '../../training/training-cycle.entity';
import { TrainingPuzzle } from '../../training/training-puzzle.entity';
import { Training } from '../../training/training.entity';
import { User } from '../../user/user.entity';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { SyncPushOutcome } from '../definition/sync-push-outcome';
import { SyncModule } from '../sync.module';
import {
	BORN,
	CLOSED,
	LATER,
	PlainNode,
	TreeRefs,
	buildRefs,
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

type CycleNode = PlainNode<PushCycleNodeParsed>;

function finished(node: CycleNode): CycleNode {
	return { ...node, status: TrainingCycleStatus.Finished, updatedAt: CLOSED };
}

function unplayed(node: CycleNode): CycleNode {
	return { ...node, items: node.items.map((item) => ({ ...item, attempts: [] })) };
}

function next(node: CycleNode): CycleNode {
	return { ...node, clientRef: uuid(), index: node.index + 1, items: [] };
}

function indexSet(entries: readonly TrainingPuzzle[]): Map<string, TrainingPuzzle> {
	const set = new Map<string, TrainingPuzzle>();

	for (const entry of entries) {
		set.set(entry.uuid, entry);

		if (undefined !== entry.clientRef) {
			set.set(entry.clientRef, entry);
		}
	}

	return set;
}

describe('PushCycleBranchUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: PushCycleBranchUseCase;
	let pushTrainingTreeUseCase: PushTrainingTreeUseCase;
	let user: User;
	let refs: TreeRefs;

	const seedTraining = async (of: TreeRefs, status = TrainingStatus.Running): Promise<void> => {
		await pushTrainingTreeUseCase.execute(user, {
			training: { ...trainingNode(of), status, rounds: [], cycles: [] },
		});
	};

	const pushCycles = async (of: TreeRefs, cycles: CycleNode[]): Promise<PushTrainingResult> => {
		const receivedAt = new Date();
		const outcome = new SyncPushOutcome(receivedAt);
		const node = { ...trainingNode(of), rounds: [], cycles };

		await entityManager.fork().transactional(async (em) => {
			const training = await em.findOneOrFail(Training, { clientRef: of.training });
			const set = indexSet(await em.find(TrainingPuzzle, { training }));
			const rows = await loadTreeRows(em, node);
			const context: SyncPushContext = {
				entityManager: em,
				receivedAt,
				puzzles: await loadTreePuzzles(em, node),
				rows,
				slots: await loadTreeSlots(em, user, node, rows),
				outcome,
			};

			await useCase.execute(context, training, cycles, set);
		});

		return outcome.toResult();
	};

	const storedCycle = async (clientRef: string): Promise<TrainingCycle> =>
		entityManager.fork().findOneOrFail(TrainingCycle, { clientRef });

	const countItems = async (of: TreeRefs): Promise<number> =>
		entityManager
			.fork()
			.count(TrainingCycleItem, { cycle: { training: { clientRef: of.training } } });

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

		await seedTraining(refs);
	});

	it('refuses a cycle stored under another training, and the slots that hang off it', async () => {
		const other = buildRefs();

		await seedTraining(other, TrainingStatus.Finished);
		await pushCycles(other, [cycleNode(other)]);

		const result = await pushCycles(refs, [{ ...cycleNode(refs), clientRef: other.cycle }]);

		expect(result.rejected).toStrictEqual([
			{ clientRef: other.cycle, entity: 'cycle', reason: 'belongs to another training' },
		]);
		await expect(countItems(refs)).resolves.toStrictEqual(0);
	});

	it('refuses a new cycle in an index already taken, and the slots that hang off it', async () => {
		await pushCycles(refs, [finished(cycleNode(refs))]);

		const node = cycleNode(refs);
		const late = {
			...node,
			clientRef: uuid(),
			items: node.items.map((item) => ({ ...item, clientRef: uuid(), attempts: [] })),
		};
		const result = await pushCycles(refs, [late]);

		expect(result.rejected).toStrictEqual([
			{ clientRef: late.clientRef, entity: 'cycle', reason: SYNC_CLASH_REASON },
		]);
		await expect(countItems(refs)).resolves.toStrictEqual(1);
	});

	it('refuses a new cycle while another one is still running up here', async () => {
		await pushCycles(refs, [cycleNode(refs)]);

		const late = next(cycleNode(refs));
		const result = await pushCycles(refs, [late]);

		expect(result.rejected).toStrictEqual([
			{ clientRef: late.clientRef, entity: 'cycle', reason: SYNC_CLASH_REASON },
		]);
		await expect(
			entityManager.fork().count(TrainingCycle, { training: { clientRef: refs.training } }),
		).resolves.toStrictEqual(1);
	});

	it('refuses a stored cycle that ended otherwise up here, and what was played in it', async () => {
		await pushCycles(refs, [
			{ ...unplayed(cycleNode(refs)), status: TrainingCycleStatus.Cancelled },
		]);

		const result = await pushCycles(refs, [finished(cycleNode(refs))]);

		expect(result.rejected).toStrictEqual([
			{ clientRef: refs.cycle, entity: 'cycle', reason: SYNC_CLASH_REASON },
		]);
		expect(result.uuids.cycle).toStrictEqual({});
		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Cancelled);
		await expect(entityManager.fork().count(PuzzleAttempt, {})).resolves.toStrictEqual(0);
	});

	it('refuses a slot stored under another cycle', async () => {
		await pushCycles(refs, [finished(cycleNode(refs))]);

		const second = { ...cycleNode(refs), clientRef: uuid(), index: 2 };
		const result = await pushCycles(refs, [second]);

		expect(result.rejected).toStrictEqual([
			{ clientRef: refs.item, entity: 'cycleItem', reason: 'belongs to another cycle' },
		]);
		await expect(countItems(refs)).resolves.toStrictEqual(1);
	});

	it('refuses a slot whose set entry never arrived, and what was played in it', async () => {
		const node = cycleNode(refs);
		const orphan = {
			...node,
			items: node.items.map((item) => ({ ...item, trainingPuzzleRef: 'missing' })),
		};

		const result = await pushCycles(refs, [orphan]);

		expect(result.rejected).toStrictEqual([
			{ clientRef: refs.item, entity: 'cycleItem', reason: 'unknown set entry `missing`' },
		]);
		await expect(countItems(refs)).resolves.toStrictEqual(0);
		await expect(entityManager.fork().count(PuzzleAttempt, {})).resolves.toStrictEqual(0);
	});

	it('refuses a new slot in a position already filled, and what was played in it', async () => {
		await pushCycles(refs, [unplayed(cycleNode(refs))]);

		const slotRef = uuid();
		const node = cycleNode(refs);
		const late = { ...node, items: node.items.map((item) => ({ ...item, clientRef: slotRef })) };
		const result = await pushCycles(refs, [late]);

		expect(result.rejected).toStrictEqual([
			{ clientRef: slotRef, entity: 'cycleItem', reason: SYNC_CLASH_REASON },
		]);
		await expect(countItems(refs)).resolves.toStrictEqual(1);
		await expect(entityManager.fork().count(PuzzleAttempt, {})).resolves.toStrictEqual(0);
	});

	it('leaves open a cycle closed with a slot never played', async () => {
		await pushCycles(refs, [finished(unplayed(cycleNode(refs)))]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Running);
	});

	it('leaves open a cycle closed with fewer slots than it declared', async () => {
		await pushCycles(refs, [{ ...finished(cycleNode(refs)), itemCount: 2 }]);

		const cycle = await storedCycle(refs.cycle);

		expect(cycle.itemCount).toStrictEqual(2);
		expect(cycle.status).toStrictEqual(TrainingCycleStatus.Running);
	});

	it('reopens a stored cycle a node closes with a slot never played', async () => {
		await pushCycles(refs, [unplayed(cycleNode(refs))]);
		await pushCycles(refs, [finished(unplayed(cycleNode(refs)))]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Running);
	});

	it('lets the next cycle in when this push closes the running one, even before it adds up', async () => {
		await pushCycles(refs, [unplayed(cycleNode(refs))]);

		const following = next(cycleNode(refs));
		const result = await pushCycles(refs, [finished(unplayed(cycleNode(refs))), following]);

		expect(result.rejected).toStrictEqual([]);
		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Running);
		expect((await storedCycle(following.clientRef ?? '')).index).toStrictEqual(2);
	});

	it('writes a new cycle with its slots and what was played in them', async () => {
		const result = await pushCycles(refs, [cycleNode(refs)]);
		const cycle = await storedCycle(refs.cycle);
		const em = entityManager.fork();
		const item = await em.findOneOrFail(TrainingCycleItem, { clientRef: refs.item });
		const attempt = await em.findOneOrFail(PuzzleAttempt, { clientRef: refs.cycleAttempt });

		expect(result.rejected).toStrictEqual([]);
		expect(result.uuids.cycle).toStrictEqual({ [refs.cycle]: cycle.uuid });
		expect(result.uuids.cycleItem).toStrictEqual({ [refs.item]: item.uuid });
		expect(result.uuids.attempt).toStrictEqual({ [refs.cycleAttempt]: attempt.uuid });
		expect(cycle).toMatchObject({
			index: 1,
			status: TrainingCycleStatus.Running,
			itemCount: 1,
			createdAt: BORN,
			updatedAt: BORN,
		});
		expect(item.position).toStrictEqual(0);
		expect(attempt.cycleItem?.uuid).toStrictEqual(item.uuid);
	});

	it('widens a new cycle that declares fewer slots than the set it walks', async () => {
		await pushCycles(refs, [{ ...cycleNode(refs), itemCount: 0 }]);

		expect((await storedCycle(refs.cycle)).itemCount).toStrictEqual(1);
	});

	it('keeps a cycle closed when every slot it declared was played', async () => {
		await pushCycles(refs, [finished(cycleNode(refs))]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Finished);
	});

	it('closes a stored cycle once every slot was played', async () => {
		await pushCycles(refs, [cycleNode(refs)]);
		await pushCycles(refs, [finished(cycleNode(refs))]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Finished);
	});

	it('closes a cycle it reopened once a node brings the slot it lacked', async () => {
		await pushCycles(refs, [finished(unplayed(cycleNode(refs)))]);
		await pushCycles(refs, [finished(cycleNode(refs))]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Finished);
	});

	it('walks the cycles by index, so the one closing lets the next one in', async () => {
		await pushCycles(refs, [cycleNode(refs)]);

		const following = next(cycleNode(refs));
		const result = await pushCycles(refs, [following, finished(cycleNode(refs))]);

		expect(result.rejected).toStrictEqual([]);
		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Finished);
		expect((await storedCycle(following.clientRef ?? '')).index).toStrictEqual(2);
	});

	it('cancels a stored cycle with a node older than the row', async () => {
		await pushCycles(refs, [{ ...cycleNode(refs), updatedAt: CLOSED }]);
		await pushCycles(refs, [{ ...cycleNode(refs), status: TrainingCycleStatus.Cancelled }]);

		expect((await storedCycle(refs.cycle)).status).toStrictEqual(TrainingCycleStatus.Cancelled);
	});

	it('does not move a stored cycle back, however late the node, but still widens it', async () => {
		await pushCycles(refs, [finished(cycleNode(refs))]);
		await pushCycles(refs, [{ ...cycleNode(refs), itemCount: 3, updatedAt: LATER }]);

		const cycle = await storedCycle(refs.cycle);

		expect(cycle.status).toStrictEqual(TrainingCycleStatus.Finished);
		expect(cycle.itemCount).toStrictEqual(3);
	});

	it('keeps the cycle and the slots already stored when the same branch goes up again', async () => {
		const first = await pushCycles(refs, [cycleNode(refs)]);
		const second = await pushCycles(refs, [cycleNode(refs)]);

		expect(second.uuids).toStrictEqual(first.uuids);
		await expect(countItems(refs)).resolves.toStrictEqual(1);
		await expect(entityManager.fork().count(PuzzleAttempt, {})).resolves.toStrictEqual(1);
	});
});
