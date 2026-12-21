import type { GameColor, GameTimeControl, SyncGame } from '@chesspecker/api-definitions';

import { optionalField } from '../../../shared/util/optional-field';
import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Game } from '../game.entity';

export function toSyncGame(game: Game): SyncGame {
	return {
		uuid: game.uuid,
		...optionalField('clientRef', game.clientRef),
		createdAt: toIsoDate(game.createdAt),
		updatedAt: toIsoDate(game.updatedAt),
		receivedAt: toIsoDate(game.receivedAt),
		kind: game.kind as SyncGame['kind'],
		playerColor: ownerColor(game),
		...optionalField('whiteLabel', game.whiteLabel),
		...optionalField('blackLabel', game.blackLabel),
		startFen: game.startFen,
		...optionalField('startPositionUuid', game.startPosition?.uuid),
		...optionalField('record', game.record),
		...optionalField('explorations', game.explorations),
		moves: game.moves,
		...optionalField('clocks', game.clocks),
		status: game.status,
		result: game.result ?? null,
		termination: game.termination ?? null,
		...optionalField('timeControl', timeControlOf(game)),
		...optionalField('boardSeed', game.boardSeed),
		...optionalField('headers', game.headers),
		...optionalField('importKey', game.importKey),
		...optionalField('opponentModel', game.opponentModel),
		...optionalField('stockfishElo', game.stockfishElo),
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
