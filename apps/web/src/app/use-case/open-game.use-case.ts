import { Injectable, inject } from '@angular/core';
import type { GameDetail } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';

import { UnansweredPlay } from '@app/repository/definition/friend-game-schema.interface';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { GameRepository } from '@app/repository/game.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncStore } from '@app/store/sync.store';
import { FriendGameMapper } from '@app/util/friend-game-mapper';

export interface OwnGame {
	readonly kind: 'own';
	readonly game: GameRow;
}

export interface GameTiming {
	readonly elapsedMs: readonly number[];
	readonly nowMs: number;
}

export interface SeenGame {
	readonly kind: 'seen';
	readonly game: GameDetail;
	readonly via?: string;
	readonly playerColor?: PieceColor;
	readonly savedAt?: Date;
	readonly timing?: GameTiming;
	readonly unanswered?: UnansweredPlay;
}

export type OpenedGame = OwnGame | SeenGame;

@Injectable({
	providedIn: 'root',
})
export class OpenGameUseCase {
	private readonly repository = inject(GameRepository);
	private readonly friendGameRepository = inject(FriendGameRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly syncStore = inject(SyncStore);

	async execute(uuid: string, via?: string): Promise<OpenedGame | undefined> {
		return (
			(await this.findHere(uuid)) ??
			(await this.findOnceSynced(uuid)) ??
			(await this.fetch(uuid, via))
		);
	}

	private async findHere(uuid: string): Promise<OpenedGame | undefined> {
		const game = await this.repository.findByRef(uuid).catch(() => undefined);

		return undefined === game ? this.findWithFriend(uuid) : { kind: 'own', game };
	}

	private async findWithFriend(uuid: string): Promise<SeenGame | undefined> {
		const row = await this.friendGameRepository.find('friendGame', uuid).catch(() => undefined);

		if (undefined === row) {
			return undefined;
		}

		return {
			kind: 'seen',
			game: FriendGameMapper.toDetail(row),
			playerColor: row.playerColor,
			timing: { elapsedMs: row.elapsedMs, nowMs: row.nowMs },
			...('playing' === row.status ? { savedAt: row.savedAt } : {}),
			...('playing' === row.status && undefined !== row.unanswered
				? { unanswered: row.unanswered }
				: {}),
		};
	}

	private async findOnceSynced(uuid: string): Promise<OpenedGame | undefined> {
		if (this.syncStore.isReady()) {
			return undefined;
		}

		await this.syncStore.whenReady();

		return this.findHere(uuid);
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
