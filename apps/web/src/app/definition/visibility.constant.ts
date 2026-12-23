import type { Visibility } from '@chesspecker/api-definitions';

import { I18n } from '@app/i18n';

export const VISIBILITY_LABEL = {
	nobody: I18n.match.VISIBILITY_NOBODY,
	friends: I18n.match.VISIBILITY_FRIENDS,
	everyone: I18n.match.VISIBILITY_EVERYONE,
} as const satisfies Record<Visibility, string>;
