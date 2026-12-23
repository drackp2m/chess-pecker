import { Injectable, inject } from '@angular/core';
import type { GameDetail } from '@chesspecker/api-definitions';

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncStore } from '@app/store/sync.store';

export interface OwnGame {
	readonly kind: 'own';
	readonly game: GameRow;
}

export interface SeenGame {
	readonly kind: 'seen';
	readonly game: GameDetail;
	readonly via?: string;
}

export type OpenedGame = OwnGame | SeenGame;

@Injectable({
	providedIn: 'root',
})
export class OpenGameUseCase {
	private readonly repository = inject(GameRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly syncStore = inject(SyncStore);

	async execute(uuid: string, via?: string): Promise<OpenedGame | undefined> {
		const game = (await this.findOwn(uuid)) ?? (await this.findOnceSynced(uuid));

		return undefined === game ? this.fetch(uuid, via) : { kind: 'own', game };
	}

	private async findOwn(uuid: string): Promise<GameRow | undefined> {
		return this.repository.findByRef(uuid).catch(() => undefined);
	}

	private async findOnceSynced(uuid: string): Promise<GameRow | undefined> {
		if (this.syncStore.isReady()) {
			return undefined;
		}

		await this.syncStore.whenReady();

		return this.findOwn(uuid);
	}

	private async fetch(uuid: string, via: string | undefined): Promise<SeenGame | undefined> {
		const query = undefined === via ? {} : { via };

		try {
			const game = await this.apiSdk.GET.game('/:uuid', { path: { uuid }, query });

			return { kind: 'seen', game, ...query };
		} catch {
			return undefined;
		}
	}
}
