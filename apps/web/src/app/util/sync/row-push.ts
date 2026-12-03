import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { LocalRecord } from '@app/repository/definition/local-record.interface';
import { NOTHING_SETTLED, SyncConfirmCount, addSettled } from '@app/util/sync/push-settlement';
import { RowBatch } from '@app/util/sync/row-batch';

export interface RowPushReport extends SyncConfirmCount {
	readonly interrupted: boolean;
	readonly waiting: number;
}

export interface RowPushPass {
	readonly settled: SyncConfirmCount;
	readonly interrupted: boolean;
	readonly isOver: boolean;
}

export interface RowPusher<R extends LocalRecord, N> {
	next(): Promise<RowBatch<R, N>>;
	orphan(rows: readonly R[]): Promise<SyncConfirmCount>;
	push(batch: RowBatch<R, N>): Promise<RowPushPass>;
}

export const NOTHING_PUSHED: RowPushReport = { ...NOTHING_SETTLED, interrupted: false, waiting: 0 };

export const STOPPED: RowPushPass = { settled: NOTHING_SETTLED, interrupted: false, isOver: true };

export const INTERRUPTED: RowPushPass = { ...STOPPED, interrupted: true };

export const CARRY_ON: RowPushPass = { ...STOPPED, isOver: false };

export function progressed(settled: SyncConfirmCount): RowPushPass {
	return { settled, interrupted: false, isOver: 0 === settled.confirmed + settled.rejected };
}

export async function pushRowBatches<R extends LocalRecord, N>(
	pusher: RowPusher<R, N>,
): Promise<RowPushReport> {
	let report = NOTHING_PUSHED;

	for (let request = 0; request < SyncPolicy.maxRequestsPerRun; request += 1) {
		const batch = await pusher.next();
		const orphaned =
			0 === batch.orphans.length ? NOTHING_SETTLED : await pusher.orphan(batch.orphans);

		report = { ...report, ...addSettled(report, orphaned), waiting: batch.waiting };

		if (0 === batch.rows.length) {
			break;
		}

		const pass = await pusher.push(batch);

		report = { ...report, ...addSettled(report, pass.settled), interrupted: pass.interrupted };

		if (pass.interrupted || pass.isOver) {
			return report;
		}
	}

	return report;
}
