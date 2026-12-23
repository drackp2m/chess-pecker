import type { PgnFailure, PgnOutline } from '@chesspecker/chess';

export const KEY_HEADERS = ['Date', 'White', 'Black'] as const;

export type KeyHeader = (typeof KEY_HEADERS)[number];

export type HeaderFallbacks = Readonly<Partial<Record<KeyHeader, string>>>;

export interface HeaderCandidate {
	readonly name: string;
	readonly games: number;
}

export interface HeaderGap {
	readonly header: KeyHeader;
	readonly games: number;
	readonly candidates: readonly HeaderCandidate[];
}

export const IMPORT_SCOPES = ['all', 'first', 'last'] as const;

export type ImportScope = (typeof IMPORT_SCOPES)[number];

export interface ImportSelection {
	readonly scope: ImportScope;
	readonly count: number;
	readonly room: number;
}

export interface PgnAnalysis {
	readonly fresh: readonly PgnOutline[];
	readonly skipped: number;
	readonly room: number;
}

export interface PgnAnalysisProgress {
	readonly found: number;
	readonly ratio: number;
}

export interface ImportFailure {
	readonly white: string;
	readonly black: string;
	readonly reason: PgnFailure['reason'];
	readonly token: string;
}

export interface GameImport {
	readonly pgn: string;
	readonly games: readonly PgnOutline[];
	readonly fallbacks: HeaderFallbacks;
}

export interface GameImportProgress {
	readonly read: number;
	readonly imported: number;
	readonly failures: readonly ImportFailure[];
}
