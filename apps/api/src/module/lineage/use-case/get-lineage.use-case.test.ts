import type { LineageEntity } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { relate } from '../../privacy/test/relation.fixture';
import { AFTER_E4_E5 } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { AFTER_E4_E5_NF3, SeededLineage, seedLineage } from '../test/lineage.fixture';

import { GetLineageUseCase } from './get-lineage.use-case';

const ANONYMOUS = { kind: 'anonymous' };

describe('GetLineageUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: GetLineageUseCase;
	let user: User;
	let owner: User;
	let lineage: SeededLineage;

	async function expectNotFound(entity: LineageEntity, uuid: string, via?: string): Promise<void> {
		const getting = useCase.execute(user, { entity, uuid }, via);

		await expect(getting).rejects.toThrow(NotFoundException);
		await expect(getting).rejects.toMatchObject({ response: { [entity]: 'not exists' } });
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(GetLineageUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		owner = await seedUser(entityManager, 'owner');
		lineage = await seedLineage(entityManager, owner);
	});

	it('answers not found for something that does not exist', async () => {
		await expectNotFound('game', 'missing');
		await expectNotFound('position', 'missing');
	});

	it('answers not found for a position asked for as a game', async () => {
		await expectNotFound('game', lineage.secondPosition);
	});

	it('answers not found for a link out of reach', async () => {
		await expectNotFound('game', lineage.secondGame);
	});

	it('answers not found through a link that does not lead there', async () => {
		await expectNotFound('game', lineage.secondGame, lineage.firstPosition);
	});

	it('gives the rest of the path from a link reached through another', async () => {
		const { links } = await useCase.execute(
			user,
			{ entity: 'game', uuid: lineage.secondGame },
			lineage.secondPosition,
		);

		expect(links).toMatchObject([
			{ entity: 'game', game: { uuid: lineage.secondGame, white: ANONYMOUS } },
			{ entity: 'position', position: { uuid: lineage.firstPosition, owner: ANONYMOUS } },
			{ entity: 'game', game: { uuid: lineage.firstGame, white: ANONYMOUS } },
		]);
	});

	it('shows a stranger every link whole, named only where they are included', async () => {
		const answer = await useCase.execute(user, {
			entity: 'position',
			uuid: lineage.secondPosition,
		});

		expect(answer).toMatchObject({
			links: [
				{
					entity: 'position',
					position: {
						uuid: lineage.secondPosition,
						fen: AFTER_E4_E5_NF3,
						owner: { kind: 'user', user: { uuid: owner.uuid } },
					},
					sourceAt: 0,
					sourceMoves: ['g1f3'],
				},
				{
					entity: 'game',
					game: { uuid: lineage.secondGame, startFen: AFTER_E4_E5, white: ANONYMOUS },
				},
				{
					entity: 'position',
					position: { uuid: lineage.firstPosition, fen: AFTER_E4_E5, owner: ANONYMOUS },
					sourceAt: 2,
				},
				{
					entity: 'game',
					game: { uuid: lineage.firstGame, record: ['e2e4', 'e7e5'], white: ANONYMOUS },
				},
			],
			hasMore: false,
		});
		expect(JSON.stringify(answer.links.slice(1))).not.toContain(owner.uuid);
	});

	it('names the owner in every link to a friend', async () => {
		await relate(entityManager, owner, user);

		const named = { kind: 'user', user: { uuid: owner.uuid } };
		const { links } = await useCase.execute(user, { entity: 'game', uuid: lineage.secondGame });

		expect(links).toMatchObject([
			{ game: { white: named } },
			{ position: { owner: named } },
			{ game: { white: named } },
		]);
	});
});
