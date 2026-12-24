import { Inject, Injectable, Logger } from '@nestjs/common';

import { Game } from '../../game/game.entity';
import { UserNotificationType } from '../../notification/definition/user-notification-type.enum';
import {
	CreateNotificationsUseCase,
	NotificationDraft,
} from '../../notification/use-case/create-notifications.use-case';
import { User } from '../../user/user.entity';
import { playersOf } from '../util/live-game-rules.util';

@Injectable()
export class NotifyGameOverUseCase {
	constructor(
		@Inject(CreateNotificationsUseCase)
		private readonly createNotificationsUseCase: CreateNotificationsUseCase,
	) {}

	async execute(game: Game, witnesses: readonly string[]): Promise<void> {
		const now = new Date();

		try {
			await this.createNotificationsUseCase.execute(
				playersOf(game).map((user) =>
					witnesses.includes(user.uuid)
						? { ...draftOf(game, user), readAt: now }
						: draftOf(game, user),
				),
			);
		} catch (error) {
			Logger.error(
				`Could not tell that game ${game.uuid} is over: ${String(error)}`,
				NotifyGameOverUseCase.name,
			);
		}
	}
}

function draftOf(game: Game, user: User): NotificationDraft {
	const rival = (user.uuid === game.white?.uuid ? game.black : game.white) ?? undefined;
	const draft = { user, type: UserNotificationType.GameOver, game };

	return undefined === rival ? draft : { ...draft, actor: rival };
}
