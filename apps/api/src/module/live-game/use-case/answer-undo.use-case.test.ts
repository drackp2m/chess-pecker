import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import {
	SeededLiveGame,
	disconnectEverybody,
	findLiveGame,
	secondsAgo,
	seedLiveGame,
} from '../test/live-game.fixture';

import { AnswerUndoUseCase } from './answer-undo.use-case';

describe('AnswerUndoUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: AnswerUndoUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(AnswerUndoUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	async function waitingSince(seconds: number): Promise<void> {
		seeded = await seedLiveGame(entityManager, {
			record: ['e2e4', -1],
			elapsedMs: [1_000, 2_000],
			pendingUndo: 'd2d4',
			createdAt: secondsAgo(seconds),
		});
	}

	beforeEach(async () => {
		disconnectEverybody(module);
		await waitingSince(5);
	});

	function answer(isAccepted: boolean) {
		return { uuid: seeded.uuid, known: 2, isAccepted };
	}

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute('stranger', answer(true))).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('refuses the answer of whoever asked', async () => {
		await expect(useCase.execute(seeded.white.uuid, answer(true))).resolves.toMatchObject({
			kind: 'refused',
			reason: 'no-undo',
		});
	});

	it('refuses an answer that arrives after the window, which had refused it already', async () => {
		await waitingSince(60);

		await expect(useCase.execute(seeded.black.uuid, answer(true))).resolves.toMatchObject({
			kind: 'refused',
			reason: 'stale',
			game: { record: ['e2e4', -1, 1], status: 'playing' },
		});
	});

	it('goes on where it was when it is refused', async () => {
		await expect(useCase.execute(seeded.black.uuid, answer(false))).resolves.toMatchObject({
			kind: 'done',
			game: { record: ['e2e4', -1, 1], pendingUndo: null },
		});
	});

	it('plays the new move when the undo is accepted', async () => {
		await expect(useCase.execute(seeded.black.uuid, answer(true))).resolves.toMatchObject({
			kind: 'done',
			game: { record: ['e2e4', -1, 'd2d4'], pendingUndo: null, status: 'playing' },
		});
		expect((await findLiveGame(entityManager, seeded.uuid)).pendingUndo).toBeNull();
	});
});
