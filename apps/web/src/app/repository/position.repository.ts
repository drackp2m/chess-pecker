import { Injectable } from '@angular/core';

import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { GenericRepository, RepositoryTable } from '@app/repository/generic.repository';

export type PositionTable<M extends 'readonly' | 'readwrite'> = RepositoryTable<
	AppSchema,
	'position',
	M
>;

@Injectable({
	providedIn: 'root',
})
export class PositionRepository extends GenericRepository<AppSchema> {
	async findByRef(ref: string): Promise<PositionRow | undefined> {
		return this.transaction(['position'], 'readonly', (transaction) =>
			findPositionByRef(transaction.table('position'), ref),
		);
	}
}

export async function findPositionByRef<M extends 'readonly' | 'readwrite'>(
	table: PositionTable<M>,
	ref: string,
): Promise<PositionRow | undefined> {
	return (await table.find(ref)) ?? table.findBy('clientRef', ref);
}
