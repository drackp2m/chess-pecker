import { EntityManager } from '@mikro-orm/core';

import { Game } from '../../game/game.entity';
import { Position } from '../../position/position.entity';
import { AFTER_E4_E5, START_FEN } from '../../sync/test/game.fixture';
import { User } from '../../user/user.entity';

export const AFTER_E4_E5_NF3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

export interface SeededLineage {
	readonly firstGame: string;
	readonly firstPosition: string;
	readonly secondGame: string;
	readonly secondPosition: string;
}

async function seedFirstLinks(em: EntityManager, owner: User): Promise<[Game, Position]> {
	const game = new Game({
		owner,
		kind: 'engine',
		white: owner,
		status: 'playing',
		startFen: START_FEN,
		record: ['e2e4', 'e7e5'],
	});

	await em.persist(game).flush();

	const position = new Position({ owner, fen: AFTER_E4_E5, sourceGame: game, sourceAt: 2 });

	await em.persist(position).flush();

	return [game, position];
}

async function seedSecondLinks(
	em: EntityManager,
	owner: User,
	startPosition: Position,
): Promise<[Game, Position]> {
	const game = new Game({
		owner,
		kind: 'engine',
		white: owner,
		status: 'playing',
		startFen: AFTER_E4_E5,
		startPosition,
		record: [],
	});

	await em.persist(game).flush();

	const position = new Position({
		owner,
		fen: AFTER_E4_E5_NF3,
		sourceGame: game,
		sourceAt: 0,
		sourceMoves: ['g1f3'],
		visibility: 'everyone',
	});

	await em.persist(position).flush();

	return [game, position];
}

export async function seedLineage(
	entityManager: EntityManager,
	owner: User,
): Promise<SeededLineage> {
	const em = entityManager.fork();
	const [firstGame, firstPosition] = await seedFirstLinks(em, owner);
	const [secondGame, secondPosition] = await seedSecondLinks(em, owner, firstPosition);

	return {
		firstGame: firstGame.uuid,
		firstPosition: firstPosition.uuid,
		secondGame: secondGame.uuid,
		secondPosition: secondPosition.uuid,
	};
}
