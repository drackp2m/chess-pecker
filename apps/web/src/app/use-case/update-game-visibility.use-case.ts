import { Injectable, inject } from '@angular/core';
import type { GameVisibility, Visibility } from '@chesspecker/api-definitions';

import { GameRepository } from '@app/repository/game.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';

@Injectable({
	providedIn: 'root',
})
export class UpdateGameVisibilityUseCase {
	private readonly repository = inject(GameRepository);
	private readonly apiSdk = inject(ApiSdkService);

	async execute(uuid: string, visibility: Visibility | null): Promise<GameVisibility> {
		const row = await this.repository.findByRef(uuid).catch(() => undefined);

		return this.apiSdk.PATCH.game('/:uuid/visibility', {
			path: { uuid: row?.uuid ?? uuid },
			params: { visibility },
		});
	}
}
