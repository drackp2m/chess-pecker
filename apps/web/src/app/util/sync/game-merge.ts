import { gameSyncTransition } from '@chesspecker/api-definitions';
import type { GameSyncVersion, SyncGame } from '@chesspecker/api-definitions';
import { ChessEvent, ChessExploration } from '@chesspecker/chess';

import { GameDiscard } from '@app/definition/sync-discard.type';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameTable, findGameByRef, versionOf } from '@app/repository/game.repository';
import { GameMapper } from '@app/util/game-mapper';
import { isRejected } from '@app/util/sync/local-record';
import { replaceRow } from '@app/util/sync/row-settlement';

export type GameMerge =
	| { readonly kind: 'keep' }
	| { readonly kind: 'write'; readonly row: GameRow }
	| { readonly kind: 'adopt'; readonly row: GameRow; readonly discarded: GameRow };

const KEEP: GameMerge = { kind: 'keep' };

export function mergeRemoteGame(local: GameRow | undefined, remote: SyncGame): GameMerge {
	const row = GameMapper.toRow(remote, local);

	if (undefined === local || (undefined === local.pendingSince && !isRejected(local))) {
		return { kind: 'write', row };
	}

	const transition = gameSyncTransition(versionOf(row), versionOf(local));

	if (isRejected(local)) {
		return 'still' === transition ? { kind: 'write', row } : adoption(row, local);
	}

	if ('forward' === transition) {
		return KEEP;
	}

	return 'clash' === transition ? adoption(row, local) : { kind: 'write', row };
}

export function losesPlay(local: GameRow, kept: GameRow): boolean {
	const own = versionOf(local);
	const theirs = versionOf(kept);

	return (
		hasMove(lostEvents(own.record, theirs.record)) ||
		losesExploredMove(own.explorations ?? [], theirs.explorations ?? []) ||
		losesEnding(own, theirs)
	);
}

function adoption(row: GameRow, local: GameRow): GameMerge {
	return losesPlay(local, row) ? { kind: 'adopt', row, discarded: local } : { kind: 'write', row };
}

function lostEvents(
	own: readonly ChessEvent[],
	kept: readonly ChessEvent[],
): readonly ChessEvent[] {
	const split = own.findIndex((event, index) => event !== kept[index]);

	return -1 === split ? [] : own.slice(split);
}

function hasMove(events: readonly ChessEvent[]): boolean {
	return events.some((event) => 'string' === typeof event);
}

function losesExploredMove(
	own: readonly ChessExploration[],
	kept: readonly ChessExploration[],
): boolean {
	return own.some((exploration, index) => {
		const other = kept[index];
		const shared = other?.at === exploration.at ? other.events : [];

		return hasMove(lostEvents(exploration.events, shared));
	});
}

function losesEnding(own: GameSyncVersion, kept: GameSyncVersion): boolean {
	return (
		null !== own.result && (own.result !== kept.result || own.termination !== kept.termination)
	);
}

export async function findLocalGame(
	table: GameTable<'readwrite'>,
	remote: SyncGame,
): Promise<GameRow | undefined> {
	const byUuid = await findGameByRef(table, remote.uuid);

	if (undefined !== byUuid || undefined === remote.clientRef) {
		return byUuid;
	}

	return findGameByRef(table, remote.clientRef);
}

export async function applyRemoteGame(
	table: GameTable<'readwrite'>,
	remote: SyncGame,
): Promise<GameDiscard | undefined> {
	const local = await findLocalGame(table, remote);
	const merge = mergeRemoteGame(local, remote);

	if ('keep' === merge.kind) {
		return undefined;
	}

	await replaceRow(table, local, merge.row);

	return 'adopt' === merge.kind
		? { gameUuid: merge.row.uuid, startedAt: merge.discarded.createdAt }
		: undefined;
}

export async function applyRemoteGames(
	table: GameTable<'readwrite'>,
	games: readonly SyncGame[],
): Promise<GameDiscard[]> {
	const discarded: GameDiscard[] = [];

	for (const game of games) {
		const discard = await applyRemoteGame(table, game);

		if (undefined !== discard) {
			discarded.push(discard);
		}
	}

	return discarded;
}
