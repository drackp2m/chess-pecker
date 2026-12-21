import { describe, expect, it } from 'vitest';

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { SERVER_GAME, gameRow, syncGame } from '@app/testing/game.harness';
import { GameMerge, mergeRemoteGame } from '@app/util/sync/game-merge';

const REFUSED_AT = new Date('2026-12-02T18:30:00.000Z');

function settled(over: Partial<GameRow> = {}): GameRow {
	const { pendingSince: _pending, ...row } = gameRow(over);

	return row;
}

function refused(over: Partial<GameRow> = {}): GameRow {
	return settled({ rejectedAt: REFUSED_AT, rejectedReason: 'illegal-move at 2', ...over });
}

function writtenRow(merge: GameMerge): GameRow {
	if ('keep' === merge.kind) {
		throw new Error('expected a row to write');
	}

	return merge.row;
}

describe('mergeRemoteGame', () => {
	it('writes a game it did not have', () => {
		const merge = mergeRemoteGame(undefined, syncGame());

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge)).toMatchObject({ uuid: SERVER_GAME, moves: ['e2e4', 'e7e5'] });
	});

	it('writes over a game with nothing of its own waiting to go up', () => {
		const merge = mergeRemoteGame(
			settled(),
			syncGame({ record: ['e2e4', 'e7e5', 'g1f3'], moves: ['e2e4', 'e7e5', 'g1f3'] }),
		);

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge).moves).toStrictEqual(['e2e4', 'e7e5', 'g1f3']);
	});

	it('writes over a refused game without a word when the server one already holds it', () => {
		const merge = mergeRemoteGame(
			refused(),
			syncGame({ record: ['e2e4', 'e7e5', 'g1f3'], moves: ['e2e4', 'e7e5', 'g1f3'] }),
		);

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge)).not.toHaveProperty('rejectedAt');
		expect(writtenRow(merge)).not.toHaveProperty('rejectedReason');
	});

	it('adopts the server game over a refused one that went further, and says so', () => {
		const local = refused({ record: ['e2e4', 'e7e5', 'g1f3'], moves: ['e2e4', 'e7e5', 'g1f3'] });

		const merge = mergeRemoteGame(local, syncGame());

		expect(merge).toStrictEqual({ kind: 'adopt', row: writtenRow(merge), discarded: local });
		expect(writtenRow(merge)).not.toHaveProperty('rejectedAt');
	});

	it('writes the server game over a refused one that only stepped further, without a word', () => {
		const merge = mergeRemoteGame(refused({ record: ['e2e4', 'e7e5', -1] }), syncGame());

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge).record).toStrictEqual(['e2e4', 'e7e5']);
	});

	it('adopts the server game over a refused one that went another way, and says so', () => {
		const local = refused({ record: ['d2d4'], moves: ['d2d4'] });

		const merge = mergeRemoteGame(local, syncGame());

		expect(merge).toStrictEqual({ kind: 'adopt', row: writtenRow(merge), discarded: local });
	});

	it('keeps a game that is ahead here, still waiting to go up', () => {
		const merge = mergeRemoteGame(
			gameRow({ record: ['e2e4', 'e7e5', 'g1f3'], moves: ['e2e4', 'e7e5', 'g1f3'] }),
			syncGame(),
		);

		expect(merge).toStrictEqual({ kind: 'keep' });
	});

	it('keeps a game that explored further here, still waiting to go up', () => {
		const merge = mergeRemoteGame(
			gameRow({ explorations: [{ at: 2, events: ['g1f3', -1] }] }),
			syncGame({ explorations: [{ at: 2, events: ['g1f3'] }] }),
		);

		expect(merge).toStrictEqual({ kind: 'keep' });
	});

	it('writes the server game over a pending one whose step back it took further', () => {
		const merge = mergeRemoteGame(
			gameRow({ record: ['e2e4', 'e7e5', -1] }),
			syncGame({ record: ['e2e4', 'e7e5', -2] }),
		);

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge).record).toStrictEqual(['e2e4', 'e7e5', -2]);
	});

	it('adopts the server game when a pending one explored another way', () => {
		const local = gameRow({ explorations: [{ at: 2, events: ['d2d4'] }] });

		const merge = mergeRemoteGame(local, syncGame({ explorations: [{ at: 2, events: ['g1f3'] }] }));

		expect(merge).toStrictEqual({ kind: 'adopt', row: writtenRow(merge), discarded: local });
		expect(writtenRow(merge).explorations).toStrictEqual([{ at: 2, events: ['g1f3'] }]);
	});

	it('quietly writes the server game over a pending one that only stepped back further', () => {
		const merge = mergeRemoteGame(
			gameRow({ record: ['e2e4', 'e7e5', -2] }),
			syncGame({ record: ['e2e4', 'e7e5', -1, 'e7e6'], moves: ['e2e4', 'e7e6'] }),
		);

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge).record).toStrictEqual(['e2e4', 'e7e5', -1, 'e7e6']);
	});

	it('quietly writes the server game over a pending one that only stepped while exploring', () => {
		const merge = mergeRemoteGame(
			gameRow({ explorations: [{ at: 2, events: ['g1f3', -1] }] }),
			syncGame({ explorations: [{ at: 2, events: ['g1f3', 'b8c6'] }] }),
		);

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge).explorations).toStrictEqual([{ at: 2, events: ['g1f3', 'b8c6'] }]);
	});

	it('quietly writes the server game over a pending one that only looked around elsewhere', () => {
		const merge = mergeRemoteGame(
			gameRow({ explorations: [{ at: 2, events: [-1] }] }),
			syncGame({ explorations: [{ at: 1, events: ['e7e6'] }] }),
		);

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge).explorations).toStrictEqual([{ at: 1, events: ['e7e6'] }]);
	});

	it('adopts the server game over a pending one that resigned, and says so', () => {
		const local = gameRow({ status: 'over', result: '0-1', termination: 'resignation' });

		const merge = mergeRemoteGame(
			local,
			syncGame({ record: ['e2e4', 'e7e5', 'g1f3'], moves: ['e2e4', 'e7e5', 'g1f3'] }),
		);

		expect(merge).toStrictEqual({ kind: 'adopt', row: writtenRow(merge), discarded: local });
	});

	it('adopts the server game when a pending one went another way, and says so', () => {
		const local = gameRow({ record: ['d2d4'], moves: ['d2d4'] });

		const merge = mergeRemoteGame(local, syncGame());

		expect(merge).toStrictEqual({ kind: 'adopt', row: writtenRow(merge), discarded: local });
	});

	it('writes the server game over a pending one it already holds, sealed', () => {
		const merge = mergeRemoteGame(gameRow(), syncGame());

		expect(merge.kind).toBe('write');
		expect(writtenRow(merge)).not.toHaveProperty('pendingSince');
	});
});
