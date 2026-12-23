import { Injectable, inject } from '@angular/core';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository } from '@app/repository/position.repository';

@Injectable({
	providedIn: 'root',
})
export class ListPositionExceptionsUseCase {
	private readonly repository = inject(PositionRepository);

	async execute(): Promise<readonly PositionRow[]> {
		const positions = await this.repository.list('position');

		return positions
			.filter((position) => null !== position.visibility)
			.toSorted((first, second) => second.createdAt.getTime() - first.createdAt.getTime());
	}
}
