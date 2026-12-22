import type { AnonymousRef, PersonRef, UserRef } from '@chesspecker/api-definitions';

import { User } from '../../user/user.entity';
import { presentPublicUser } from '../../user/util/user-summary.util';
import type { Person } from '../definition/person.interface';
import { Viewer } from '../definition/viewer';

export const ANONYMOUS: AnonymousRef = { kind: 'anonymous' };

export function presentNamed(user: User): UserRef {
	return { kind: 'user', user: presentPublicUser(user) };
}

export function presentPerson(viewer: Viewer, person: Person): PersonRef {
	return viewer.isIncludedBy(person) ? presentNamed(person.user) : ANONYMOUS;
}
