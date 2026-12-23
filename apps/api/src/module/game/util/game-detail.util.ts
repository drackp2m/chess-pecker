import type { GameColor, GameDetail, PlayerRef, Visibility } from '@chesspecker/api-definitions';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { Viewer } from '../../privacy/definition/viewer';
import { ANONYMOUS, presentNamed, presentPerson } from '../../privacy/util/person-ref.util';
import { Game } from '../game.entity';

import { presentGameContent } from './game-content.util';
import { importerOf, playerOf } from './game-people.util';

export function presentGame(viewer: Viewer, game: Game): GameDetail {
	const importer = importerOf(game);
	const visibility = ownException(viewer, game);

	return {
		uuid: game.uuid,
		createdAt: toIsoDate(game.createdAt),
		kind: game.kind,
		white: presentPlayer(viewer, game, 'white'),
		black: presentPlayer(viewer, game, 'black'),
		...(undefined === importer ? {} : { importedBy: presentPerson(viewer, importer) }),
		...(undefined === visibility ? {} : { visibility }),
		...presentGameContent(game),
	};
}

function ownException(viewer: Viewer, game: Game): Visibility | null | undefined {
	if (viewer.is(game.white)) {
		return game.whiteVisibility ?? null;
	}

	return viewer.is(game.black) ? (game.blackVisibility ?? null) : undefined;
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
