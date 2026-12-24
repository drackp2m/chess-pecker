import { mock } from 'vitest-mock-extended';

import { UserNotificationRepository } from '../user-notification.repository';

import { SilenceFriendshipNotificationsUseCase } from './silence-friendship-notifications.use-case';

describe('SilenceFriendshipNotificationsUseCase', () => {
	it('marks as read what was still unread about a friendship', async () => {
		const userNotificationRepository = mock<UserNotificationRepository>();

		await new SilenceFriendshipNotificationsUseCase(userNotificationRepository).execute(
			'friendship-uuid',
		);

		expect(userNotificationRepository.markReadOfFriendship).toHaveBeenCalledExactlyOnceWith(
			'friendship-uuid',
			expect.any(Date),
		);
	});
});
