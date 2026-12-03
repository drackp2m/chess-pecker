import { describe, expect, it } from 'vitest';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { gameRow } from '@app/testing/game.harness';
import { GameMapper } from '@app/util/game-mapper';
import { ORPHANED, RowNode, WAITING, nextRowBatch } from '@app/util/sync/row-batch';

function games(count: number, over: Parameters<typeof gameRow>[0] = {}) {
	return Array.from({ length: count }, (_, index) =>
		gameRow({ uuid: `game-${index.toString()}`, clientRef: `game-${index.toString()}`, ...over }),
	);
}

type GameNode = ReturnType<typeof GameMapper.toNode>;

function batchOf(
	rows: readonly GameRow[],
	toNode: (row: GameRow) => RowNode<GameNode> = (row) => GameMapper.toNode(row),
) {
	return nextRowBatch(rows, toNode);
}

describe('nextRowBatch', () => {
	it('is empty when nothing is waiting', () => {
		expect(batchOf([])).toEqual({ rows: [], nodes: [], waiting: 0, orphans: [] });
	});

	it('sends first what has waited longest', () => {
		const newer = gameRow({ uuid: 'newer', clientRef: 'newer', pendingSince: new Date(2) });
		const older = gameRow({ uuid: 'older', clientRef: 'older', pendingSince: new Date(1) });

		expect(batchOf([newer, older]).rows).toEqual([older, newer]);
	});

	it('leaves out, and counts, a row still waiting for its parent', () => {
		const rows = games(2);
		const [first, second] = rows;
		const toNode = (row: GameRow): RowNode<GameNode> =>
			row === first ? WAITING : GameMapper.toNode(row);

		const batch = batchOf(rows, toNode);

		expect(batch.rows).toEqual([second]);
		expect(batch.waiting).toBe(1);
		expect(batch.orphans).toEqual([]);
	});

	it('sets aside a row whose parent the server refused', () => {
		const rows = games(2);
		const [first, second] = rows;
		const toNode = (row: GameRow): RowNode<GameNode> =>
			row === first ? ORPHANED : GameMapper.toNode(row);

		const batch = batchOf(rows, toNode);

		expect(batch.rows).toEqual([second]);
		expect(batch.waiting).toBe(0);
		expect(batch.orphans).toEqual([first]);
	});

	it('fits no more rows than one request takes', () => {
		const batch = batchOf(games(SyncPolicy.pushBatchSize + 1));

		expect(batch.rows).toHaveLength(SyncPolicy.pushBatchSize);
		expect(batch.nodes).toHaveLength(SyncPolicy.pushBatchSize);
	});

	it('stops before the bytes one request takes are past', () => {
		const long = Array.from({ length: 10_000 }, () => 'e2e4');
		const batch = batchOf(games(10, { record: long, moves: long }));

		expect(batch.rows.length).toBeGreaterThan(0);
		expect(batch.rows.length).toBeLessThan(10);
		expect(JSON.stringify(batch.nodes).length).toBeLessThanOrEqual(
			SyncPolicy.pushBatchBytes + batch.rows.length + 20,
		);
	});

	it('sends a row bigger than the byte budget on its own, rather than never', () => {
		const huge = Array.from({ length: 80_000 }, () => 'e2e4');
		const batch = batchOf(games(2, { record: huge }));

		expect(batch.rows).toHaveLength(1);
	});
});
