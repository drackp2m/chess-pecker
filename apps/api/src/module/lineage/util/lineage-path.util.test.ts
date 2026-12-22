import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { resetTrainingFixtures } from '../../sync/test/training-tree.fixture';
import { SeededLineage, seedLineage } from '../test/lineage.fixture';

import { loadLineagePath } from './lineage-path.util';

describe('loadLineagePath', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let lineage: SeededLineage;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		lineage = await seedLineage(entityManager, await resetTrainingFixtures(entityManager));
	});

	it('is empty for a uuid that names nothing', async () => {
		expect(await loadLineagePath(entityManager.fork(), 'missing')).toStrictEqual({
			refs: [],
			hasMore: false,
		});
	});

	it('stops at the limit and tells there is more', async () => {
		expect(await loadLineagePath(entityManager.fork(), lineage.secondPosition, 2)).toStrictEqual({
			refs: [
				{ entity: 'position', uuid: lineage.secondPosition },
				{ entity: 'game', uuid: lineage.secondGame },
			],
			hasMore: true,
		});
	});

	it('tells there is no more when the root is right at the limit', async () => {
		const path = await loadLineagePath(entityManager.fork(), lineage.secondPosition, 4);

		expect(path.refs).toHaveLength(4);
		expect(path.hasMore).toBe(false);
	});

	it('goes from a position back to its root', async () => {
		expect(await loadLineagePath(entityManager.fork(), lineage.secondPosition)).toStrictEqual({
			refs: [
				{ entity: 'position', uuid: lineage.secondPosition },
				{ entity: 'game', uuid: lineage.secondGame },
				{ entity: 'position', uuid: lineage.firstPosition },
				{ entity: 'game', uuid: lineage.firstGame },
			],
			hasMore: false,
		});
	});

	it('goes from a game back to its root, without what came after it', async () => {
		expect(await loadLineagePath(entityManager.fork(), lineage.secondGame)).toStrictEqual({
			refs: [
				{ entity: 'game', uuid: lineage.secondGame },
				{ entity: 'position', uuid: lineage.firstPosition },
				{ entity: 'game', uuid: lineage.firstGame },
			],
			hasMore: false,
		});
	});
});
