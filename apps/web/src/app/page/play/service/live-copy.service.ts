import { DestroyRef, Injectable, Injector, effect, inject, untracked } from '@angular/core';

import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { LiveExplorationService } from '@app/page/play/service/live-exploration.service';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { SaveFriendGamesUseCase } from '@app/use-case/save-friend-games.use-case';

@Injectable()
export class LiveCopyService {
	private readonly opponent = inject(FriendOpponent);
	private readonly liveExploration = inject(LiveExplorationService);
	private readonly unansweredPlay = inject(UnansweredPlayStore);
	private readonly saveFriendGamesUseCase = inject(SaveFriendGamesUseCase);
	private readonly injector = inject(Injector);
	private readonly destroyRef = inject(DestroyRef);

	watch(uuid: string): void {
		effect(
			() => {
				const game = this.opponent.game();

				if (undefined !== game) {
					void untracked(() => this.saveFriendGamesUseCase.execute([game])).catch(() => undefined);
				}
			},
			{ injector: this.injector },
		);
		this.watchUnanswered(uuid);

		this.destroyRef.onDestroy(() => {
			void this.unansweredPlay.send();
		});
	}

	private watchUnanswered(uuid: string): void {
		const { injector } = this;

		effect(
			() => {
				const move = this.opponent.unansweredMove();

				void untracked(() => this.unansweredPlay.keep(uuid, { move }));
			},
			{ injector },
		);
		effect(
			() => {
				const explorations = this.liveExploration.unanswered();

				void untracked(() => this.unansweredPlay.keep(uuid, { explorations }));
			},
			{ injector },
		);
	}
}
