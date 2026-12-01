import type { SyncClash } from '@chesspecker/api-definitions';

export interface SyncDiscard {
	readonly trainingUuid: string;
	readonly startedAt: Date;
	readonly clash?: SyncClash;
}

export interface SyncDiscardNotice extends SyncDiscard {
	readonly id: number;
	readonly isOnScreen: boolean;
}
