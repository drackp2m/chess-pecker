import { Injectable, inject } from '@angular/core';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { ListPositionExceptionsUseCase } from '@app/use-case/list-position-exceptions.use-case';

export interface VisibilityExceptionCount {
	readonly game: number | null;
	readonly position: number | null;
}

@Injectable({
	providedIn: 'root',
})
export class CountVisibilityExceptionsUseCase {
	private readonly apiSdk = inject(ApiSdkService);
	private readonly listPositionExceptionsUseCase = inject(ListPositionExceptionsUseCase);

	async execute(): Promise<VisibilityExceptionCount> {
		const [game, position] = await Promise.all([
			this.countGames().catch(() => null),
			this.countPositions().catch(() => null),
		]);

		return { game, position };
	}

	private async countGames(): Promise<number> {
		const { total } = await this.apiSdk.GET.game('/exception', { query: { limit: 1 } });

		return total;
	}

	private async countPositions(): Promise<number> {
		return (await this.listPositionExceptionsUseCase.execute()).length;
	}
}
