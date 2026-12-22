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
		if (this.is(person.user)) {
			return true;
		}

		if (this.relations.blocked.has(person.user.uuid)) {
			return false;
		}

		switch (person.visibility) {
			case 'everyone':
				return true;
			case 'friends':
				return this.relations.friends.has(person.user.uuid);
			case 'nobody':
				return false;
		}
	}
}
