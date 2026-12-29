import { Injectable, signal } from '@angular/core';

import { PIECE_SHAPE, PieceShape } from '@app/definition/chess-piece.constant';
import { DEFAULT_PIECE_SET, PIECE_SET_SHAPE, PieceSetId } from '@app/definition/piece-set.constant';

@Injectable({
	providedIn: 'root',
})
export class PieceShapeService {
	private readonly loaded = signal<PieceShape>(PIECE_SHAPE);

	private wanted: PieceSetId = DEFAULT_PIECE_SET;

	readonly shape = this.loaded.asReadonly();

	async use(set: PieceSetId): Promise<void> {
		this.wanted = set;

		const shape = await this.load(set);

		if (undefined !== shape && set === this.wanted) {
			this.loaded.set(shape);
		}
	}

	private async load(set: PieceSetId): Promise<PieceShape | undefined> {
		try {
			return await PIECE_SET_SHAPE[set]();
		} catch {
			return undefined;
		}
	}
}
