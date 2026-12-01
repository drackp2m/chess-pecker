import type { PushTrainingNodeParsed, PushTrainingResult } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { TrainingFinishedReason } from '../../training/definition/training-finished-reason.enum';
import { TrainingStatus } from '../../training/definition/training-status.enum';
import { Training } from '../../training/training.entity';
import { User } from '../../user/user.entity';
import { SyncTrainingTree } from '../definition/sync-training-tree.interface';
import { SyncModule } from '../sync.module';
import {
	BORN,
	CALIBRATION_PUZZLE,
	CLOSED,
	PlainNode,
	SET_PUZZLE,
	SPARE_PUZZLE,
	TreeRefs,
	buildRefs,
	cycleNode,
	resetTrainingFixtures,
	roundNode,
	trainingNode,
	uuid,
} from '../test/training-tree.fixture';

import { GetTrainingTreeUseCase } from './get-training-tree.use-case';
import { PushTrainingTreeUseCase } from './push-training-tree.use-case';

type TrainingNode = PlainNode<PushTrainingNodeParsed>;

describe('GetTrainingTreeUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: GetTrainingTreeUseCase;
	let pushTrainingTreeUseCase: PushTrainingTreeUseCase;
	let user: User;
	let refs: TreeRefs;

	const push = async (over: Partial<TrainingNode> = {}): Promise<PushTrainingResult> =>
		pushTrainingTreeUseCase.execute(user, { training: { ...trainingNode(refs), ...over } });

	const pull = async (since?: Date): Promise<SyncTrainingTree> => {
		const training = await entityManager
			.fork()
			.findOneOrFail(Training, { clientRef: refs.training });

		return useCase.execute(training, since);
	};

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(GetTrainingTreeUseCase);
		pushTrainingTreeUseCase = module.get(PushTrainingTreeUseCase);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		refs = buildRefs();
	});

	it('answers a training that went up alone with every branch empty', async () => {
		await push({ goals: [], rounds: [], set: undefined, cycles: [] });

		const tree = await pull();

		expect(tree).toMatchObject({ goals: [], rounds: [], cycles: [], puzzles: [] });
		expect(tree.training).not.toHaveProperty('set');
	});

	it('brings the training back as it went up, without how it finished while it runs', async () => {
		await push();

		const { training } = await pull();

		expect(training).toMatchObject({
			clientRef: refs.training,
			createdAt: BORN.toISOString(),
			updatedAt: CLOSED.toISOString(),
			receivedAt: expect.any(String),
			status: TrainingStatus.Running,
		});
		expect(training).not.toHaveProperty('finishedReason');
		expect(training).not.toHaveProperty('finishedAt');
	});

	it('says how and when a training that is over finished', async () => {
		await push({
			status: TrainingStatus.Finished,
			finishedReason: TrainingFinishedReason.Completed,
			finishedAt: CLOSED,
		});

		expect((await pull()).training).toMatchObject({
			status: TrainingStatus.Finished,
			finishedReason: TrainingFinishedReason.Completed,
			finishedAt: CLOSED.toISOString(),
		});
	});

	it('brings each goal back with only the target it has, an end date as a day', async () => {
		const endDate = new Date('2026-09-01T00:00:00.000Z');
		const byDate = { clientRef: uuid(), createdAt: CLOSED, updatedAt: CLOSED, endDate };

		await push({ goals: [...trainingNode(refs).goals, byDate] });

		const { goals } = await pull();
		const byDay = goals.find((goal) => goal.clientRef === refs.goal);
		const untilDate = goals.find((goal) => goal.clientRef === byDate.clientRef);

		expect(byDay).toMatchObject({ puzzlesPerDay: 10 });
		expect(byDay).not.toHaveProperty('endDate');
		expect(untilDate).toMatchObject({ endDate: '2026-09-01' });
		expect(untilDate).not.toHaveProperty('puzzlesPerDay');
	});

	it('brings each round back with what it dealt out', async () => {
		const first = roundNode(refs);
		const second = {
			...first,
			clientRef: uuid(),
			index: 2,
			outcome: CalibrationRoundOutcome.Pending,
			dealt: [SPARE_PUZZLE],
			attempts: [],
		};

		await push({ rounds: [first, second] });

		const { rounds } = await pull();
		const dealtOf = (clientRef: string): readonly string[] | undefined =>
			rounds.find((round) => round.clientRef === clientRef)?.dealt;

		expect(dealtOf(first.clientRef ?? '')).toStrictEqual([CALIBRATION_PUZZLE]);
		expect(dealtOf(second.clientRef)).toStrictEqual([SPARE_PUZZLE]);
		expect(rounds[0]).not.toHaveProperty('puzzles');
	});

	it('brings the set back as a list on the training', async () => {
		await push({ set: [SET_PUZZLE, SPARE_PUZZLE], cycles: [] });

		expect((await pull()).training.set).toStrictEqual([SET_PUZZLE, SPARE_PUZZLE]);
	});

	it('brings each cycle back with its order', async () => {
		await push();

		const [cycle] = (await pull()).cycles;

		expect(cycle).toMatchObject({ clientRef: refs.cycle, index: 1, order: [SET_PUZZLE] });
		expect(cycle).not.toHaveProperty('itemCount');
	});

	it('lists each exercise of the set and the rounds once', async () => {
		const round = { ...roundNode(refs), outcome: CalibrationRoundOutcome.Pending };

		await push({ rounds: [{ ...round, dealt: [CALIBRATION_PUZZLE, SET_PUZZLE] }] });

		const lichessIds = (await pull()).puzzles.map((puzzle) => puzzle.lichessId);

		const byId = (first: string, second: string): number => first.localeCompare(second);

		expect([...lichessIds].sort(byId)).toStrictEqual([CALIBRATION_PUZZLE, SET_PUZZLE].sort(byId));
	});

	it('leaves out the set, the dealt and the orders of rows received before the stamp', async () => {
		await push();

		const tree = await pull(new Date());

		expect(tree.training).not.toHaveProperty('set');
		expect(tree.puzzles).toStrictEqual([]);
		expect(tree.rounds).toHaveLength(1);
		expect(tree.rounds[0]).not.toHaveProperty('dealt');
		expect(tree.cycles).toHaveLength(1);
		expect(tree.cycles[0]).not.toHaveProperty('order');
		expect(tree.goals).toHaveLength(1);
	});

	it('brings the set and its exercises back when it landed after the stamp', async () => {
		const first = await push({ set: undefined, cycles: [] });

		await push({ cycles: [] });

		const tree = await pull(new Date(first.receivedAt));

		expect(tree.training.set).toStrictEqual([SET_PUZZLE]);
		expect(tree.puzzles.map((puzzle) => puzzle.lichessId)).toStrictEqual([SET_PUZZLE]);
	});

	it('brings what a round dealt back when the round moved after the stamp', async () => {
		const pending = { ...roundNode(refs), outcome: CalibrationRoundOutcome.Pending, attempts: [] };
		const first = await push({ rounds: [pending], cycles: [] });

		await push({ rounds: [roundNode(refs)], cycles: [] });

		const tree = await pull(new Date(first.receivedAt));

		expect(tree.rounds[0]).toMatchObject({
			outcome: CalibrationRoundOutcome.Accept,
			dealt: [CALIBRATION_PUZZLE],
		});
		expect(tree.puzzles.map((puzzle) => puzzle.lichessId)).toContain(CALIBRATION_PUZZLE);
	});

	it('brings the order of a cycle back when the cycle moved after the stamp', async () => {
		const running = cycleNode(refs);
		const first = await push({ cycles: [{ ...running, attempts: [] }] });

		await push({
			cycles: [{ ...running, status: TrainingCycleStatus.Finished, updatedAt: CLOSED }],
		});

		const [cycle] = (await pull(new Date(first.receivedAt))).cycles;

		expect(cycle).toMatchObject({
			status: TrainingCycleStatus.Finished,
			order: [SET_PUZZLE],
		});
	});
});
