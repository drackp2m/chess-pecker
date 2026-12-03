import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { LocalRecord } from '@app/repository/definition/local-record.interface';

export const WAITING = 'waiting';

export const ORPHANED = 'orphaned';

export type RowNode<N> = N | typeof WAITING | typeof ORPHANED;

export interface RowBatch<R extends LocalRecord, N> {
	readonly rows: readonly R[];
	readonly nodes: readonly N[];
	readonly waiting: number;
	readonly orphans: readonly R[];
}

export function nextRowBatch<R extends LocalRecord, N>(
	pending: readonly R[],
	toNode: (row: R) => RowNode<N>,
): RowBatch<R, N> {
	const batch = { rows: [] as R[], nodes: [] as N[], waiting: 0, orphans: [] as R[] };
	let bytes = 0;

	for (const row of [...pending].sort(byWaiting)) {
		const node = toNode(row);

		if (WAITING === node) {
			batch.waiting += 1;

			continue;
		}

		if (ORPHANED === node) {
			batch.orphans.push(row);

			continue;
		}

		const weight = JSON.stringify(node).length;

		if (isFull(batch.rows.length, bytes + weight)) {
			break;
		}

		batch.rows.push(row);
		batch.nodes.push(node);
		bytes += weight;
	}

	return batch;
}

function isFull(count: number, bytes: number): boolean {
	return SyncPolicy.pushBatchSize <= count || (0 < count && SyncPolicy.pushBatchBytes < bytes);
}

function byWaiting(left: LocalRecord, right: LocalRecord): number {
	return waitingSince(left) - waitingSince(right);
}

function waitingSince(row: LocalRecord): number {
	return (row.pendingSince ?? row.updatedAt).getTime();
}
