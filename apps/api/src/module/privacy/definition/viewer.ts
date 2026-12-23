import { VISIBILITIES } from '@chesspecker/api-definitions';
import type { Visibility } from '@chesspecker/api-definitions';

import type { User } from '../../user/user.entity';

import type { Person } from './person.interface';

export interface ViewerRelations {
	readonly friends: ReadonlySet<string>;
	readonly blocked: ReadonlySet<string>;
}

export class Viewer {
	constructor(
		private readonly uuid: string,
		private readonly relations: ViewerRelations,
	) {}

	is(user: User | null | undefined): boolean {
		return this.uuid === user?.uuid;
	}

	isIncludedBy(person: Person): boolean {
		return this.levelsOf(person.user).includes(person.visibility);
	}

	levelsOf(user: User): readonly Visibility[] {
		if (this.is(user)) {
			return VISIBILITIES;
		}

		if (this.relations.blocked.has(user.uuid)) {
			return [];
		}

		return this.relations.friends.has(user.uuid) ? ['friends', 'everyone'] : ['everyone'];
	}
}
