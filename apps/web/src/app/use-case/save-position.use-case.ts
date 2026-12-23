import { Injectable, inject } from '@angular/core';
import type { Visibility } from '@chesspecker/api-definitions';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository } from '@app/repository/position.repository';

export interface PositionSource {
	readonly gameUuid: string;
	readonly at: number;
	readonly moves: readonly string[];
	readonly via?: string;
}

export interface PositionDraft {
	readonly fen: string;
	readonly title: string;
	readonly visibility: Visibility | null;
	readonly source?: PositionSource;
}

@Injectable({
	providedIn: 'root',
})
export class SavePositionUseCase {
	private readonly repository = inject(PositionRepository);

	async execute(draft: PositionDraft): Promise<PositionRow> {
		const uuid = crypto.randomUUID();
		const now = new Date();
		const title = draft.title.trim();

		return this.repository.upsert('position', {
			uuid,
			clientRef: uuid,
			fen: draft.fen,
			...('' === title ? {} : { title }),
			...(undefined === draft.source ? {} : linkTo(draft.source)),
			visibility: draft.visibility,
			createdAt: now,
			updatedAt: now,
			pendingSince: now,
		});
	}
}

function linkTo(source: PositionSource): Partial<PositionRow> {
	return {
		sourceGameUuid: source.gameUuid,
		sourceAt: source.at,
		...(0 === source.moves.length ? {} : { sourceMoves: source.moves }),
		...(undefined === source.via ? {} : { sourceVia: source.via }),
	};
}
