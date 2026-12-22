import type { GameColor, GameDetail, PlayerRef } from '@chesspecker/api-definitions';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Viewer } from '../../privacy/definition/viewer';
import { ANONYMOUS, presentNamed, presentPerson } from '../../privacy/util/person-ref.util';
import { Game } from '../game.entity';

import { presentGameContent } from './game-content.util';
import { importerOf, playerOf } from './game-people.util';

export function presentGame(viewer: Viewer, game: Game): GameDetail {
	const importer = importerOf(game);

	return {
		uuid: game.uuid,
		createdAt: toIsoDate(game.createdAt),
		kind: game.kind,
		white: presentPlayer(viewer, game, 'white'),
		black: presentPlayer(viewer, game, 'black'),
		...(undefined === importer ? {} : { importedBy: presentPerson(viewer, importer) }),
		...presentGameContent(game),
	};
}

function presentPlayer(viewer: Viewer, game: Game, color: GameColor): PlayerRef {
	const player = playerOf(game, color);

	if (undefined !== player) {
		return hasPlayed(viewer, game) ? presentNamed(player.user) : presentPerson(viewer, player);
	}

	return 'friend' === game.kind ? ANONYMOUS : { kind: 'label', label: labelOf(game, color) };
}

function hasPlayed(viewer: Viewer, game: Game): boolean {
	return viewer.is(game.white) || viewer.is(game.black);
}

function labelOf(game: Game, color: GameColor): string | null {
	return ('white' === color ? game.whiteLabel : game.blackLabel) ?? null;
}
