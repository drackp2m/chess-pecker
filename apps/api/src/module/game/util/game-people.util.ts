import { GAME_COLORS } from '@chesspecker/api-definitions';
import type { GameColor } from '@chesspecker/api-definitions';

import type { Person } from '../../privacy/definition/person.interface';
import { Viewer } from '../../privacy/definition/viewer';
import { effectiveVisibility } from '../../privacy/util/effective-visibility.util';
import { Game } from '../game.entity';

export function gamePeople(game: Game): Person[] {
	const importer = importerOf(game);
	const people = [...GAME_COLORS.map((color) => playerOf(game, color)), importer];

	return people.filter((person) => undefined !== person);
}

export function playerOf(game: Game, color: GameColor): Person | undefined {
	const user = game[color] ?? undefined;
	const exception = 'white' === color ? game.whiteVisibility : game.blackVisibility;

	return undefined === user
		? undefined
		: { user, visibility: effectiveVisibility(exception, user.gameVisibility) };
}

export function importerOf(game: Game): Person | undefined {
	return 'imported' === game.kind
		? { user: game.owner, visibility: game.owner.gameVisibility }
		: undefined;
}

export function canSeeGame(viewer: Viewer, game: Game): boolean {
	return gamePeople(game).some((person) => viewer.isIncludedBy(person));
}
