import type { PositionDetail } from '@chesspecker/api-definitions';

import { optionalField } from '../../../shared/util/optional-field';
import { toIsoDate } from '../../../shared/util/to-iso-date';
import type { Person } from '../../privacy/definition/person.interface';
import { Viewer } from '../../privacy/definition/viewer';
import { effectiveVisibility } from '../../privacy/util/effective-visibility.util';
import { presentPerson } from '../../privacy/util/person-ref.util';
import { Position } from '../position.entity';

export function positionOwner(position: Position): Person {
	const user = position.owner;

	return {
		user,
		visibility: effectiveVisibility(position.visibility, user.positionVisibility),
	};
}

export function canSeePosition(viewer: Viewer, position: Position): boolean {
	return viewer.isIncludedBy(positionOwner(position));
}

export function presentPosition(viewer: Viewer, position: Position): PositionDetail {
	return {
		uuid: position.uuid,
		createdAt: toIsoDate(position.createdAt),
		fen: position.fen,
		...optionalField('title', position.title),
		owner: presentPerson(viewer, positionOwner(position)),
	};
}
