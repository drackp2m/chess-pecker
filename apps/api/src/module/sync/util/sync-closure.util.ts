import { FilterQuery } from '@mikro-orm/core';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { PuzzleAttempt } from '../../training/puzzle-attempt.entity';
import { SyncPushContext } from '../definition/sync-push-context.interface';

export async function assertPlayedWhole(
	context: SyncPushContext,
	parent: FilterQuery<PuzzleAttempt>,
	size: number,
	field: string,
): Promise<void> {
	await context.entityManager.flush();

	const played = await context.entityManager.count(PuzzleAttempt, parent);

	if (played < size) {
		throw new BadRequestException(
			`closes with ${played.toString()} of ${size.toString()} exercises played`,
			field,
		);
	}
}
