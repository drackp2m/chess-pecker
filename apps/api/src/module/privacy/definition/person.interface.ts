import type { Visibility } from '@chesspecker/api-definitions';

import type { User } from '../../user/user.entity';

export interface Person {
	readonly user: User;
	readonly visibility: Visibility;
}
