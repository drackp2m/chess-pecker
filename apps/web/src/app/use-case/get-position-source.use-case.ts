import { Injectable, inject } from '@angular/core';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { OpenGameUseCase, OpenedGame } from '@app/use-case/open-game.use-case';
import { OpenedPosition, SeenPosition } from '@app/use-case/open-position.use-case';

export interface PositionOrigin {
	readonly game: OpenedGame;
	readonly at: number;
	readonly moves: readonly string[];
}

@Injectable({
	providedIn: 'root',
})
export class GetPositionSourceUseCase {
	private readonly openGameUseCase = inject(OpenGameUseCase);
	private readonly apiSdk = inject(ApiSdkService);

	async execute(opened: OpenedPosition): Promise<PositionOrigin | undefined> {
		return 'own' === opened.kind ? this.ofOwn(opened.position) : this.ofSeen(opened);
	}

	private async ofOwn(position: PositionRow): Promise<PositionOrigin | undefined> {
		if (undefined === position.sourceGameUuid) {
			return undefined;
		}

		const via = undefined === position.syncedAt ? position.sourceVia : position.uuid;
		const game = await this.openGameUseCase.execute(position.sourceGameUuid, via);

		return undefined === game
			? undefined
			: { game, at: position.sourceAt ?? 0, moves: position.sourceMoves ?? [] };
	}

	private async ofSeen({ position, via }: SeenPosition): Promise<PositionOrigin | undefined> {
		const { links } = await this.apiSdk.GET.position('/:uuid/lineage', {
			path: { uuid: position.uuid },
			query: undefined === via ? {} : { via },
		});
		const [link, source] = links;

		if ('position' !== link?.entity || 'game' !== source?.entity) {
			return undefined;
		}

		return {
			game: { kind: 'seen', game: source.game, via: via ?? position.uuid },
			at: link.sourceAt ?? 0,
			moves: link.sourceMoves ?? [],
		};
	}
}
