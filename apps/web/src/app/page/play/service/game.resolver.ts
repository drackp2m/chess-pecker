import { inject } from '@angular/core';
import { ActivatedRoute, RedirectCommand, ResolveFn, Router } from '@angular/router';

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';

export const GAME_DATA = 'game';

export const resolveGame: ResolveFn<GameRow | RedirectCommand> = async (route) => {
	const repository = inject(GameRepository);
	const router = inject(Router);
	const uuid = route.paramMap.get('uuid') ?? '';
	const game = await repository.find('game', uuid).catch(() => undefined);

	return game ?? new RedirectCommand(router.parseUrl('/play'));
};

export function injectResolvedGame(): GameRow {
	return inject(ActivatedRoute).snapshot.data[GAME_DATA] as GameRow;
}
