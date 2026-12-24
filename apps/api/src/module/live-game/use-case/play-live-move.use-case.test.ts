import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';
import type { MockInstance } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { AppBroadcast } from '../../socket/definition/socket-server.type';
import { SocketGateway } from '../../socket/socket.gateway';
import {
	SeededLiveGame,
	disconnectEverybody,
	findLiveGame,
	secondsAgo,
	seedLiveGame,
} from '../test/live-game.fixture';

import { PlayLiveMoveUseCase } from './play-live-move.use-case';

describe('PlayLiveMoveUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: PlayLiveMoveUseCase;
	let seeded: SeededLiveGame;
	let toUser: MockInstance<SocketGateway['toUser']>;

	const broadcast = mock<AppBroadcast>();

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(PlayLiveMoveUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		disconnectEverybody(module);
		toUser = vi
			.spyOn(module.get(SocketGateway, { strict: false }), 'toUser')
			.mockReturnValue(broadcast);
		toUser.mockClear();
		seeded = await seedLiveGame(entityManager);
	});

	it('answers not found to anybody else', async () => {
		const move = { uuid: seeded.uuid, known: 0, move: 'e2e4' };

		await expect(useCase.execute('stranger', move)).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('refuses a move that arrives after the time is over, and ends the game', async () => {
		seeded = await seedLiveGame(entityManager, { createdAt: secondsAgo(601) });

		const reply = await useCase.execute(seeded.white.uuid, {
			uuid: seeded.uuid,
			known: 0,
			move: 'e2e4',
		});

		expect(reply).toMatchObject({
			kind: 'refused',
			reason: 'over',
			game: { result: '0-1', termination: 'timeout', nowMs: 600_000 },
		});
		expect(await findLiveGame(entityManager, seeded.uuid)).toMatchObject({
			record: [],
			status: 'over',
		});
	});

	it('refuses a move in a game that is over', async () => {
		seeded = await seedLiveGame(entityManager, {
			status: 'over',
			result: '1-0',
			termination: 'resignation',
		});

		const reply = await useCase.execute(seeded.white.uuid, {
			uuid: seeded.uuid,
			known: 0,
			move: 'e2e4',
		});

		expect(reply).toMatchObject({ kind: 'refused', reason: 'over' });
	});

	it('plays a single move when it is sent twice at once', async () => {
		const move = { uuid: seeded.uuid, known: 0, move: 'e2e4' };
		const replies = await Promise.all([
			useCase.execute(seeded.white.uuid, move),
			useCase.execute(seeded.white.uuid, move),
		]);
		const kinds = replies
			.map(({ kind }) => kind)
			.toSorted((first, second) => first.localeCompare(second));

		expect(kinds).toEqual(['done', 'refused']);
		expect((await findLiveGame(entityManager, seeded.uuid)).record).toEqual(['e2e4']);
	});

	it('keeps the move and shows it to both', async () => {
		const reply = await useCase.execute(seeded.white.uuid, {
			uuid: seeded.uuid,
			known: 0,
			move: 'e2e4',
		});
		const game = await findLiveGame(entityManager, seeded.uuid);

		expect(reply).toMatchObject({ kind: 'done', game: { record: ['e2e4'], status: 'playing' } });
		expect(game.record).toEqual(['e2e4']);
		expect(game.elapsedMs).toHaveLength(1);
		expect(toUser.mock.calls).toEqual([[seeded.white.uuid], [seeded.black.uuid]]);
		expect(broadcast.emit).toHaveBeenCalledWith(
			'live-game:changed',
			expect.objectContaining({ uuid: seeded.uuid, record: ['e2e4'] }),
		);
	});
});
