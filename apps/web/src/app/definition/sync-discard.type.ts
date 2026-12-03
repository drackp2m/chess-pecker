import type { SyncClash } from '@chesspecker/api-definitions';

export interface TrainingDiscard {
	readonly trainingUuid: string;
	readonly startedAt: Date;
	readonly clash?: SyncClash;
}

export interface GameDiscard {
	readonly gameUuid: string;
	readonly startedAt: Date;
}

export type SyncDiscard = TrainingDiscard | GameDiscard;

export type SyncDiscardNotice = SyncDiscard & {
	readonly id: number;
	readonly isOnScreen: boolean;
};
