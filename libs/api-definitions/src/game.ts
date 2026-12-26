import type { ChessEvent, ChessExploration } from '@chesspecker/chess';
import { z } from 'zod';

import type { PersonRef, PlayerRef } from './player';
import { syncBatchNodeSchema, syncDateSchema } from './sync';
import type { SYNC_CLASH_REASON, SyncNode } from './sync';
import { timeControlSchema } from './time-control';
import type { Visibility } from './visibility';

export const GAME_KINDS = ['engine', 'local', 'friend', 'imported'] as const;

export type GameKind = (typeof GAME_KINDS)[number];

export const REPLICA_GAME_KINDS = ['engine', 'local', 'imported'] as const;

export type ReplicaGameKind = (typeof REPLICA_GAME_KINDS)[number];

export const PLAYED_GAME_KINDS: readonly ReplicaGameKind[] = ['engine', 'local'];

export const MAX_IMPORTED_GAMES = 10_000;

export const GAME_COLORS = ['white', 'black'] as const;

export type GameColor = (typeof GAME_COLORS)[number];

export function oppositeColor(color: GameColor): GameColor {
	return 'white' === color ? 'black' : 'white';
}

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
	'abandonment',
] as const;

export type GameTermination = (typeof GAME_TERMINATIONS)[number];

export const ACTION_TERMINATIONS: readonly GameTermination[] = [
	'resignation',
	'agreement',
	'timeout',
	'abandonment',
];

export const GAME_OPPONENT_MODELS = ['legacy', 'stockfish'] as const;

export type GameOpponentModel = (typeof GAME_OPPONENT_MODELS)[number];

export interface GameFields {
	readonly kind: ReplicaGameKind;
	readonly playerColor: GameColor | null;
	readonly whiteLabel?: string;
	readonly blackLabel?: string;
	readonly startFen: string;
	readonly startPositionUuid?: string;
	readonly record: readonly ChessEvent[];
	readonly elapsedMs?: readonly number[];
	readonly explorations?: readonly ChessExploration[];
	readonly status: GameStatus;
	readonly result: GameResult | null;
	readonly termination: GameTermination | null;
	readonly timeControl?: string;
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

export const uciSchema = z.string().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/);

const MAX_GAME_EVENTS = 20_000;

const MAX_GAME_EXPLORATIONS = 2_000;

const gameEventSchema = z.union([
	uciSchema,
	z.number().int().negative(),
	z.number().int().positive(),
]);

export const gameExplorationSchema = z.object({
	at: z.number().int().nonnegative(),
	events: z.array(gameEventSchema).max(MAX_GAME_EVENTS),
});

const gameExplorationsSchema = z
	.array(gameExplorationSchema)
	.max(MAX_GAME_EXPLORATIONS)
	.refine((explorations) => exploredEvents(explorations) <= MAX_GAME_EVENTS, {
		message: `hold more than ${MAX_GAME_EVENTS.toString()} events`,
	});

const labelSchema = z.string().min(1).max(200);

export const pushGameNodeSchema = z.object({
	clientRef: z.uuid(),
	uuid: z.uuid().optional(),
	createdAt: syncDateSchema.optional(),
	updatedAt: syncDateSchema.optional(),
	kind: z.enum(REPLICA_GAME_KINDS),
	playerColor: z.enum(GAME_COLORS).nullable(),
	whiteLabel: labelSchema.optional(),
	blackLabel: labelSchema.optional(),
	startFen: z.string().min(1).max(100),
	startPositionUuid: z.uuid().optional(),
	record: z.array(gameEventSchema).max(MAX_GAME_EVENTS),
	elapsedMs: z.array(z.number().int().nonnegative()).max(MAX_GAME_EVENTS).optional(),
	explorations: gameExplorationsSchema.optional(),
	status: z.enum(GAME_STATUSES),
	result: z.enum(GAME_RESULTS).nullable(),
	termination: z.enum(GAME_TERMINATIONS).nullable(),
	timeControl: timeControlSchema.optional(),
	boardSeed: z.number().int().nonnegative().max(0x7fff_ffff).optional(),
	headers: z.record(z.string().min(1).max(100), z.string().max(1_000)).optional(),
	importKey: z.string().min(1).max(200).optional(),
	opponentModel: z.enum(GAME_OPPONENT_MODELS).optional(),
	stockfishElo: z.number().int().positive().optional(),
});

export type PushGameNodeParsed = z.output<typeof pushGameNodeSchema>;

export const pushGamesRequestSchema = z.object({
	games: z.array(syncBatchNodeSchema).min(1).max(200),
});

export type PushGamesRequestParsed = z.output<typeof pushGamesRequestSchema>;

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

export type GameContent = Pick<
	GameFields,
	| 'startFen'
	| 'record'
	| 'elapsedMs'
	| 'status'
	| 'result'
	| 'termination'
	| 'timeControl'
	| 'boardSeed'
	| 'headers'
	| 'opponentModel'
	| 'stockfishElo'
>;

export interface GameDetail extends GameContent {
	readonly uuid: string;
	readonly createdAt: string;
	readonly kind: GameKind;
	readonly white: PlayerRef;
	readonly black: PlayerRef;
	readonly importedBy?: PersonRef;
	readonly visibility?: Visibility | null;
}

export interface GameSyncVersion {
	readonly record: readonly ChessEvent[];
	readonly explorations?: readonly ChessExploration[] | undefined;
	readonly result: GameResult | null;
	readonly termination: GameTermination | null;
}

export type GameSyncTransition = 'forward' | 'still' | 'clash';

export type GameSyncOrder = 'same' | 'ahead' | 'behind' | 'apart';

export function gameSyncTransition(
	stored: GameSyncVersion,
	incoming: GameSyncVersion,
): GameSyncTransition {
	switch (versionOrder(stored, incoming)) {
		case 'apart':
			return 'clash';
		case 'ahead':
			return isEndedByAction(stored) ? 'clash' : 'forward';
		case 'behind':
			return isEndedByAction(incoming) ? 'clash' : 'still';
		case 'same':
			return endingTransition(stored, incoming);
	}
}

export function isSameGameVersion(left: GameSyncVersion, right: GameSyncVersion): boolean {
	return (
		'same' === versionOrder(left, right) &&
		left.result === right.result &&
		left.termination === right.termination
	);
}

export function isEndedByAction(version: GameSyncVersion): boolean {
	return null !== version.termination && ACTION_TERMINATIONS.includes(version.termination);
}

export function areTooManyExplorations(explorations: readonly ChessExploration[]): boolean {
	return (
		MAX_GAME_EXPLORATIONS < explorations.length || MAX_GAME_EVENTS < exploredEvents(explorations)
	);
}

function exploredEvents(explorations: readonly ChessExploration[]): number {
	return explorations.reduce((total, exploration) => total + exploration.events.length, 0);
}

function versionOrder(stored: GameSyncVersion, incoming: GameSyncVersion): GameSyncOrder {
	return joinOrders(
		logOrder(stored.record, incoming.record),
		explorationsOrder(stored.explorations ?? [], incoming.explorations ?? []),
	);
}

function joinOrders(left: GameSyncOrder, right: GameSyncOrder): GameSyncOrder {
	if ('same' === left || left === right) {
		return right;
	}

	return 'same' === right ? left : 'apart';
}

function logOrder(stored: readonly ChessEvent[], incoming: readonly ChessEvent[]): GameSyncOrder {
	if (isLogStart(stored, incoming)) {
		return isSameLog(stored, incoming) ? 'same' : 'ahead';
	}

	return isLogStart(incoming, stored) ? 'behind' : 'apart';
}

function isSameLog(left: readonly ChessEvent[], right: readonly ChessEvent[]): boolean {
	return left.length === right.length && left.every((event, index) => event === right[index]);
}

function isLogStart(log: readonly ChessEvent[], longer: readonly ChessEvent[]): boolean {
	return log.every(
		(event, index) =>
			event === longer[index] || (index === log.length - 1 && isStepStart(event, longer[index])),
	);
}

function isStepStart(part: ChessEvent, whole: ChessEvent | undefined): boolean {
	return (
		'number' === typeof part &&
		'number' === typeof whole &&
		0 < part * whole &&
		Math.abs(part) < Math.abs(whole)
	);
}

function explorationsOrder(
	stored: readonly ChessExploration[],
	incoming: readonly ChessExploration[],
): GameSyncOrder {
	const last = Math.min(stored.length, incoming.length) - 1;
	let order = countOrder(stored.length, incoming.length);

	for (let index = 0; index <= last && 'apart' !== order; index += 1) {
		const pair = explorationOrder(stored[index], incoming[index]);

		order = index < last && 'same' !== pair ? 'apart' : joinOrders(pair, order);
	}

	return order;
}

export function explorationOrder(
	stored: ChessExploration | undefined,
	incoming: ChessExploration | undefined,
): GameSyncOrder {
	if (undefined === incoming || stored?.at !== incoming.at) {
		return 'apart';
	}

	return logOrder(stored.events, incoming.events);
}

function countOrder(stored: number, incoming: number): GameSyncOrder {
	if (stored === incoming) {
		return 'same';
	}

	return stored < incoming ? 'ahead' : 'behind';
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
