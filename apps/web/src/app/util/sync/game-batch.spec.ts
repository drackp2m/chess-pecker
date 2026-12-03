import { describe, expect, it } from 'vitest';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { gameRow } from '@app/testing/game.harness';
import { nextGameBatch } from '@app/util/sync/game-batch';

function games(count: number, over: Parameters<typeof gameRow>[0] = {}) {
	return Array.from({ length: count }, (_, index) =>
		gameRow({ uuid: `game-${index.toString()}`, clientRef: `game-${index.toString()}`, ...over }),
	);
}

describe('nextGameBatch', () => {
	it('is empty when nothing is waiting', () => {
		expect(nextGameBatch([])).toEqual({ rows: [], request: { games: [] } });
	});

	it('sends first what has waited longest', () => {
		const newer = gameRow({ uuid: 'newer', clientRef: 'newer', pendingSince: new Date(2) });
		const older = gameRow({ uuid: 'older', clientRef: 'older', pendingSince: new Date(1) });

		expect(nextGameBatch([newer, older]).rows).toEqual([older, newer]);
	});

	it('fits no more games than one request takes', () => {
		const batch = nextGameBatch(games(SyncPolicy.pushBatchSize + 1));

		expect(batch.rows).toHaveLength(SyncPolicy.pushBatchSize);
		expect(batch.request.games).toHaveLength(SyncPolicy.pushBatchSize);
	});

	it('stops before the bytes one request takes are past', () => {
		const long = Array.from({ length: 10_000 }, () => 'e2e4');
		const batch = nextGameBatch(games(10, { record: long, moves: long }));

		expect(batch.rows.length).toBeGreaterThan(0);
		expect(batch.rows.length).toBeLessThan(10);
		expect(JSON.stringify(batch.request).length).toBeLessThanOrEqual(
			SyncPolicy.pushBatchBytes + batch.rows.length + 20,
		);
	});

	it('sends a game bigger than the byte budget on its own, rather than never', () => {
		const huge = Array.from({ length: 80_000 }, () => 'e2e4');
		const batch = nextGameBatch(games(2, { record: huge }));

		expect(batch.rows).toHaveLength(1);
	});
});
