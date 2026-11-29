import { Injectable } from '@angular/core';

import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class PuzzleAttemptRepository extends GenericRepository<AppSchema> {
	async findNearestBefore(lichessId: string, at: Date): Promise<AttemptRow | undefined> {
		const attempts = await this.list('attempt');

		return attempts
			.filter((attempt) => attempt.lichessId === lichessId && attempt.updatedAt <= at)
			.sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime())[0];
	}

	listByUpdatedAt(from: Date, to: Date): Promise<AttemptRow[]> {
		return this.listBy('attempt', 'updatedAt', IDBKeyRange.bound(from, to));
	}

	countByUpdatedAt(from: Date, to: Date): Promise<number> {
		return this.countBy('attempt', 'updatedAt', IDBKeyRange.bound(from, to));
	}
}
