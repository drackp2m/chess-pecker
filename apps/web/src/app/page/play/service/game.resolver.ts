import { inject } from '@angular/core';
import { ActivatedRoute, RedirectCommand, ResolveFn, Router } from '@angular/router';

import { OpenGameUseCase, OpenedGame } from '@app/use-case/open-game.use-case';

export const GAME_DATA = 'game';

export const resolveGame: ResolveFn<OpenedGame | RedirectCommand> = async (route) => {
	const openGameUseCase = inject(OpenGameUseCase);
	const router = inject(Router);
	const uuid = route.paramMap.get('uuid') ?? '';
	const via = route.queryParamMap.get('via') ?? undefined;

	return (
		(await openGameUseCase.execute(uuid, via)) ?? new RedirectCommand(router.parseUrl('/play'))
	);
};

export function injectResolvedGame(): OpenedGame {
	return inject(ActivatedRoute).snapshot.data[GAME_DATA] as OpenedGame;
}
