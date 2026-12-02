import { Injectable } from '@angular/core';

import { GameRow, GameSchema } from '@app/repository/definition/game-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class GameRepository extends GenericRepository<GameSchema> {
	async findLatest(): Promise<GameRow | undefined> {
		const games = await this.list('game');

		return games.reduce<GameRow | undefined>(
			(latest, game) =>
				undefined === latest || latest.updatedAt.getTime() < game.updatedAt.getTime()
					? game
					: latest,
			undefined,
		);
	}
}
