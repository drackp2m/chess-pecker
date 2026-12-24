import type { UserNotification as UserNotificationResponse } from '@chesspecker/api-definitions';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { presentUserSummary } from '../../user/util/user-summary.util';
import { UserNotification } from '../user-notification.entity';

import { endingFor } from './game-ending.util';

/**
 * The challenge leaves as a uuid rather than as the whole thing: the list is a list of
 * notices, and whoever opens one asks for the challenge itself.
 */
export function presentNotification(notification: UserNotification): UserNotificationResponse {
	const actor = notification.actor ?? undefined;
	const game = notification.game ?? undefined;
	const readAt = notification.readAt ?? undefined;

	return {
		uuid: notification.uuid,
		type: notification.type,
		actor: undefined === actor ? null : presentUserSummary(actor),
		shareUuid: notification.share?.uuid ?? null,
		gameUuid: game?.uuid ?? notification.invitation?.game?.uuid ?? null,
		ending: undefined === game ? null : endingFor(game, notification.user.uuid),
		readAt: undefined === readAt ? null : toIsoDate(readAt),
		createdAt: toIsoDate(notification.createdAt),
	};
}
