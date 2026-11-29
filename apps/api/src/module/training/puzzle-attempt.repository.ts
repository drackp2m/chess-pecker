import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { PuzzleAttempt } from './puzzle-attempt.entity';

const PAGE_SELECT = `select pa.uuid
 from puzzle_attempt pa
 where pa.training_uuid = ?`;

const PAGE_AFTER = `and (pa.received_at, pa.uuid) > (
   select anchor.received_at, anchor.uuid from puzzle_attempt anchor where anchor.uuid = ?
 )`;

const PAGE_ORDER = 'order by pa.received_at asc, pa.uuid asc limit ?';

interface UuidRow {
	uuid: string;
}

export class PuzzleAttemptRepository extends CustomRepository<PuzzleAttempt> {
	async getManyByTraining(trainingUuid: string): Promise<PuzzleAttempt[]> {
		return this.getMany({ training: trainingUuid });
	}

	async getPageByTraining(
		trainingUuid: string,
		limit: number,
		after?: string,
	): Promise<PuzzleAttempt[]> {
		const anchor = undefined === after ? undefined : await this.anchorOf(trainingUuid, after);
		const uuids = await this.pageUuids(trainingUuid, limit, anchor);

		if (0 === uuids.length) {
			return [];
		}

		return this.getMany(
			{ uuid: { $in: uuids } },
			{
				populate: ['puzzle', 'calibrationRound', 'cycleItem'],
				orderBy: { receivedAt: 'asc', uuid: 'asc' },
			},
		);
	}

	private async anchorOf(trainingUuid: string, uuid: string): Promise<string | undefined> {
		const rows = (await this.entityManager
			.fork()
			.getConnection()
			.execute<UuidRow[]>(
				`select pa.uuid
				 from puzzle_attempt pa
				 where pa.uuid = ? and pa.training_uuid = ?`,
				[uuid, trainingUuid],
			)) as UuidRow[];

		return rows[0]?.uuid;
	}

	private async pageUuids(trainingUuid: string, limit: number, after?: string): Promise<string[]> {
		const rows = (await this.entityManager
			.fork()
			.getConnection()
			.execute<UuidRow[]>(
				`${PAGE_SELECT} ${undefined === after ? '' : PAGE_AFTER} ${PAGE_ORDER}`,
				undefined === after ? [trainingUuid, limit] : [trainingUuid, after, limit],
			)) as UuidRow[];

		return rows.map((row) => row.uuid);
	}
}
