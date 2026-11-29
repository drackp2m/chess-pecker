import { Injectable } from '@angular/core';

import { MatchSnapshot } from '@app/definition/match.type';
import {
	CURRENT_MATCH,
	MatchRow,
	MatchSchema,
} from '@app/repository/definition/match-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class MatchRepository extends GenericRepository<MatchSchema> {
	async findCurrent(): Promise<MatchRow | undefined> {
		return this.find('match', CURRENT_MATCH);
	}

	async upsertCurrent(snapshot: MatchSnapshot): Promise<MatchRow> {
		return this.upsert('match', { ...snapshot, id: CURRENT_MATCH, updatedAt: new Date() });
	}
}
