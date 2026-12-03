import { z } from 'zod';

import type { SYNC_CLASH_REASON, SyncNode } from './sync';

export const GAME_KINDS = ['engine', 'local', 'friend', 'imported'] as const;

export type GameKind = (typeof GAME_KINDS)[number];

export const REPLICA_GAME_KINDS = ['engine', 'local', 'imported'] as const;

export type ReplicaGameKind = (typeof REPLICA_GAME_KINDS)[number];

export const RECORDED_GAME_KINDS: readonly ReplicaGameKind[] = ['engine', 'local'];

export const GAME_COLORS = ['white', 'black'] as const;

export type GameColor = (typeof GAME_COLORS)[number];

export const GAME_STATUSES = ['playing', 'over'] as const;

export type GameStatus = (typeof GAME_STATUSES)[number];

export const GAME_RESULTS = ['1-0', '0-1', '1/2-1/2'] as const;

export type GameResult = (typeof GAME_RESULTS)[number];

export const GAME_TERMINATIONS = [
	'checkmate',
	'stalemate',
	'insufficient-material',
	'fifty-move',
	'threefold-repetition',
	'resignation',
	'agreement',
	'timeout',
] as const;

export type GameTermination = (typeof GAME_TERMINATIONS)[number];

export const ACTION_TERMINATIONS: readonly GameTermination[] = [
	'resignation',
	'agreement',
	'timeout',
];

export const GAME_VISIBILITIES = ['nobody', 'friends', 'everyone'] as const;

export type GameVisibility = (typeof GAME_VISIBILITIES)[number];

export const GAME_OPPONENT_MODELS = ['legacy', 'stockfish'] as const;

export type GameOpponentModel = (typeof GAME_OPPONENT_MODELS)[number];

export type GameEvent = string | number;

export interface GameTimeControl {
	readonly initialMs: number;
	readonly incrementMs: number;
}

export interface GameFields {
	readonly kind: ReplicaGameKind;
	readonly playerColor: GameColor | null;
	readonly whiteLabel?: string;
	readonly blackLabel?: string;
	readonly startFen: string;
	readonly record?: readonly GameEvent[];
	readonly moves: readonly string[];
	readonly clocks?: readonly number[];
	readonly status: GameStatus;
	readonly result: GameResult | null;
	readonly termination: GameTermination | null;
	readonly timeControl?: GameTimeControl;
	readonly boardSeed?: number;
	readonly headers?: Readonly<Record<string, string>>;
	readonly importKey?: string;
	readonly opponentModel?: GameOpponentModel;
	readonly stockfishElo?: number;
}

export interface PushGameNode<TDate = string> extends SyncNode<TDate>, GameFields {
	readonly clientRef: string;
}

export interface PushGamesRequest<TDate = string> {
	games: PushGameNode<TDate>[];
}

const isoDateSchema = z.iso.datetime().transform((value) => new Date(value));

const uciSchema = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/);

const gameEventSchema = z.union([uciSchema, z.number().int().negative()]);

const labelSchema = z.string().min(1).max(200);

export const pushGameNodeSchema = z.object({
	clientRef: z.uuid(),
	uuid: z.uuid().optional(),
	createdAt: isoDateSchema.optional(),
	updatedAt: isoDateSchema.optional(),
	kind: z.enum(REPLICA_GAME_KINDS),
	playerColor: z.enum(GAME_COLORS).nullable(),
	whiteLabel: labelSchema.optional(),
	blackLabel: labelSchema.optional(),
	startFen: z.string().min(1).max(100),
	record: z.array(gameEventSchema).max(20_000).optional(),
	moves: z.array(uciSchema).max(6_000),
	clocks: z.array(z.number().int().nonnegative()).max(6_000).optional(),
	status: z.enum(GAME_STATUSES),
	result: z.enum(GAME_RESULTS).nullable(),
	termination: z.enum(GAME_TERMINATIONS).nullable(),
	timeControl: z
		.object({
			initialMs: z.number().int().positive(),
			incrementMs: z.number().int().nonnegative(),
		})
		.optional(),
	boardSeed: z.number().int().nonnegative().max(0x7fff_ffff).optional(),
	headers: z.record(z.string().min(1).max(100), z.string().max(1_000)).optional(),
	importKey: z.string().min(1).max(200).optional(),
	opponentModel: z.enum(GAME_OPPONENT_MODELS).optional(),
	stockfishElo: z.number().int().positive().optional(),
});

export type PushGameNodeParsed = z.output<typeof pushGameNodeSchema>;

export const pushGamesRequestSchema = z.object({
	games: z.array(pushGameNodeSchema).min(1).max(200),
});

export type PushGamesRequestParsed = z.output<typeof pushGamesRequestSchema>;

export interface GameRejection {
	readonly clientRef: string;
	readonly reason: string;
}

export interface PushGamesResult {
	readonly receivedAt: string;
	readonly uuids: Readonly<Record<string, string>>;
	readonly rejected: readonly GameRejection[];
}

export interface GameSyncClash {
	readonly entity: 'game';
	readonly clientRef: string;
	readonly uuid: string;
}

export interface GameSyncClashResponse {
	readonly message: typeof SYNC_CLASH_REASON;
	readonly statusCode: 409;
	readonly clash: GameSyncClash;
}

export interface SyncGame extends GameFields {
	readonly uuid: string;
	readonly clientRef?: string;
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly receivedAt: string;
}

export interface GetSyncGamesRequest<TDate = string> {
	since?: TDate;
	after?: string;
	limit?: number;
}

export const getSyncGamesRequestSchema = z.object({
	since: z.coerce.date().optional(),
	after: z.uuid().optional(),
	limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type GetSyncGamesRequestParsed = z.output<typeof getSyncGamesRequestSchema>;

export interface GameSyncVersion {
	readonly record?: readonly GameEvent[] | undefined;
	readonly moves: readonly string[];
	readonly result: GameResult | null;
	readonly termination: GameTermination | null;
}

export type GameSyncTransition = 'forward' | 'still' | 'clash';

export function gameSyncTransition(
	stored: GameSyncVersion,
	incoming: GameSyncVersion,
): GameSyncTransition {
	const storedLog = stored.record ?? stored.moves;
	const incomingLog = incoming.record ?? incoming.moves;
	const shared = sharedLength(storedLog, incomingLog);

	if (shared < storedLog.length && shared < incomingLog.length) {
		return 'clash';
	}

	if (storedLog.length !== incomingLog.length) {
		const isLonger = storedLog.length < incomingLog.length;

		if (isEndedByAction(isLonger ? stored : incoming)) {
			return 'clash';
		}

		return isLonger ? 'forward' : 'still';
	}

	return endingTransition(stored, incoming);
}

export function isEndedByAction(version: GameSyncVersion): boolean {
	return null !== version.termination && ACTION_TERMINATIONS.includes(version.termination);
}

function endingTransition(stored: GameSyncVersion, incoming: GameSyncVersion): GameSyncTransition {
	if (stored.termination === incoming.termination && stored.result === incoming.result) {
		return 'still';
	}

	if (!isEndedByAction(stored) && isEndedByAction(incoming)) {
		return 'forward';
	}

	if (isEndedByAction(stored) && !isEndedByAction(incoming)) {
		return 'still';
	}

	return 'clash';
}

function sharedLength(left: readonly GameEvent[], right: readonly GameEvent[]): number {
	const limit = Math.min(left.length, right.length);
	let index = 0;

	while (index < limit && left[index] === right[index]) {
		index += 1;
	}

	return index;
}
