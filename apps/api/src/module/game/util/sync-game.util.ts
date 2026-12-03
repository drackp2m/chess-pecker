import type { GameColor, GameTimeControl, SyncGame } from '@chesspecker/api-definitions';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Game } from '../game.entity';

export function toSyncGame(game: Game): SyncGame {
	return {
		uuid: game.uuid,
		...optional('clientRef', game.clientRef),
		createdAt: toIsoDate(game.createdAt),
		updatedAt: toIsoDate(game.updatedAt),
		receivedAt: toIsoDate(game.receivedAt),
		kind: game.kind as SyncGame['kind'],
		playerColor: ownerColor(game),
		...optional('whiteLabel', game.whiteLabel),
		...optional('blackLabel', game.blackLabel),
		startFen: game.startFen,
		...optional('record', game.record),
		moves: game.moves,
		...optional('clocks', game.clocks),
		status: game.status,
		result: game.result ?? null,
		termination: game.termination ?? null,
		...optional('timeControl', timeControlOf(game)),
		...optional('boardSeed', game.boardSeed),
		...optional('headers', game.headers),
		...optional('importKey', game.importKey),
		...optional('opponentModel', game.opponentModel),
		...optional('stockfishElo', game.stockfishElo),
	};
}

function ownerColor(game: Game): GameColor | null {
	if (game.owner.uuid === game.white?.uuid) {
		return 'white';
	}

	return game.owner.uuid === game.black?.uuid ? 'black' : null;
}

function timeControlOf(game: Game): GameTimeControl | undefined {
	const initialMs = game.timeControlInitialMs ?? undefined;
	const incrementMs = game.timeControlIncrementMs ?? undefined;

	return undefined === initialMs || undefined === incrementMs
		? undefined
		: { initialMs, incrementMs };
}

function optional<K extends string, V>(key: K, value: V | null | undefined): Partial<Record<K, V>> {
	return null === value || undefined === value ? {} : ({ [key]: value } as Record<K, V>);
}
