import type { SyncEntity } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import { SyncPhase } from '@app/definition/sync-phase.type';
import { PendingCount } from '@app/repository/local-data.repository';

/** What the pass reports about itself while it runs. */
export interface SyncProgress {
	readonly phase: SyncPhase;
	/** Rows still to upload, broken down by table. */
	readonly pending: number;
	readonly pendingByEntity: PendingCount;
	readonly uploaded: number;
	readonly rejected: number;
	readonly downloaded: number;
	/** The tables the summary left behind the server. */
	readonly behind: readonly SyncEntity[];
	/** The server runs a newer model: pull, but never push. */
	readonly canPush: boolean;
	/**
	 * Nothing left to pull, catalogue included. The only thing boot waits on, because it is
	 * the only thing that changes what will be painted.
	 */
	readonly isReplicaComplete: boolean;
	readonly catalogDone: number;
	readonly catalogTotal: number;
	readonly error: TranslationRef | null;
}

export type SyncReport = (progress: Partial<SyncProgress>) => void;
