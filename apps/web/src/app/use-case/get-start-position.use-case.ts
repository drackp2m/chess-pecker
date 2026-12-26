import { Injectable, inject } from '@angular/core';

import { OpenPositionUseCase } from '@app/use-case/open-position.use-case';

export interface StartPosition {
	readonly uuid: string;
	readonly fen: string;
	readonly title: string | undefined;
	readonly isOnServer: boolean;
}

@Injectable({
	providedIn: 'root',
})
export class GetStartPositionUseCase {
	private readonly openPositionUseCase = inject(OpenPositionUseCase);

	async execute(uuid: string): Promise<StartPosition | undefined> {
		const opened = await this.openPositionUseCase.execute(uuid);

		if (undefined === opened) {
			return undefined;
		}

		const { position } = opened;

		return {
			uuid: position.uuid,
			fen: position.fen,
			title: position.title,
			isOnServer: 'seen' === opened.kind || undefined !== opened.position.syncedAt,
		};
	}
}
