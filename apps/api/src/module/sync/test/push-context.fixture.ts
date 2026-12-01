import type { SyncClash, SyncEntity, SyncRejection } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { MockProxy, mock } from 'vitest-mock-extended';

import { Puzzle } from '../../puzzle/puzzle.entity';
import { SyncClashException } from '../definition/sync-clash.exception';
import { SyncPushContext } from '../definition/sync-push-context.interface';
import { SyncPushOutcome } from '../definition/sync-push-outcome';
import { SyncRowIndex } from '../util/sync-row-index';
import { SyncSlotIndex } from '../util/sync-slot-index';
import { SyncTreeRows } from '../util/sync-tree-rows.util';

export const RECEIVED = new Date('2026-08-18T10:00:00.000Z');

interface ContextOptions {
	readonly rows?: Partial<SyncTreeRows>;
	readonly puzzles?: readonly Puzzle[];
	readonly slots?: SyncSlotIndex;
}

export interface PushHarness {
	readonly context: SyncPushContext;
	readonly entityManager: MockProxy<EntityManager>;
}

export function pushContext(options: ContextOptions = {}): PushHarness {
	const entityManager = mock<EntityManager>();
	const rows: SyncTreeRows = {
		training: new SyncRowIndex([]),
		trainingGoal: new SyncRowIndex([]),
		calibrationRound: new SyncRowIndex([]),
		cycle: new SyncRowIndex([]),
		attempt: new SyncRowIndex([]),
		...options.rows,
	};

	return {
		entityManager,
		context: {
			entityManager,
			receivedAt: RECEIVED,
			puzzles: new Map((options.puzzles ?? []).map((puzzle) => [puzzle.lichessId, puzzle])),
			rows,
			slots: options.slots ?? new SyncSlotIndex(),
			outcome: new SyncPushOutcome(RECEIVED),
		},
	};
}

export function persisted<T>(
	entityManager: MockProxy<EntityManager>,
	type: abstract new (...args: never[]) => T,
): T[] {
	return entityManager.persist.mock.calls
		.map(([entity]): unknown => entity)
		.filter((entity): entity is T => entity instanceof type);
}

export function kept(harness: PushHarness, entity: SyncEntity): Record<string, string> {
	return harness.context.outcome.toResult().uuids[entity];
}

export function rejected(harness: PushHarness): readonly SyncRejection[] {
	return harness.context.outcome.toResult().rejected;
}

export function thrownClash(run: () => unknown): SyncClash | undefined {
	try {
		run();
	} catch (error) {
		if (error instanceof SyncClashException) {
			return error.clash;
		}

		throw error;
	}

	return undefined;
}

export async function rejectedClash(run: () => Promise<unknown>): Promise<SyncClash | undefined> {
	try {
		await run();
	} catch (error) {
		if (error instanceof SyncClashException) {
			return error.clash;
		}

		throw error;
	}

	return undefined;
}
