import type { GameColor, SyncGame } from '@chesspecker/api-definitions';

import { optionalField } from '../../../shared/util/optional-field';
import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Game } from '../game.entity';

import { presentGameContent } from './game-content.util';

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
		...optionalField('startPositionUuid', game.startPosition?.uuid),
		...presentGameContent(game),
		...optionalField('explorations', game.explorations),
		...optionalField('importKey', game.importKey),
	};
}

function ownerColor(game: Game): GameColor | null {
	if (game.owner.uuid === game.white?.uuid) {
		return 'white';
	}

	return game.owner.uuid === game.black?.uuid ? 'black' : null;
}
