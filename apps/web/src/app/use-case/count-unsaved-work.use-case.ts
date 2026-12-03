import { Injectable, inject } from '@angular/core';

import { UnsavedEntity } from '@app/definition/entity-policy.constant';
import { isAccountSetting } from '@app/definition/model/setting/setting-scope.constant';
import { GameRepository } from '@app/repository/game.repository';
import { LocalDataRepository, sumUnsaved } from '@app/repository/local-data.repository';
import { PositionRepository } from '@app/repository/position.repository';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { SettingRepository } from '@app/repository/setting.repository';
import { isPending as isBookmarkPending } from '@app/util/bookmark-merge';
import { isPending as isSettingPending } from '@app/util/setting-merge';

export type UnsavedWorkCount = Readonly<Record<UnsavedEntity, number>>;

@Injectable({
	providedIn: 'root',
})
export class CountUnsavedWorkUseCase {
	private readonly localDataRepository = inject(LocalDataRepository);
	private readonly bookmarkRepository = inject(PuzzleBookmarkRepository);
	private readonly settingRepository = inject(SettingRepository);
	private readonly gameRepository = inject(GameRepository);
	private readonly positionRepository = inject(PositionRepository);

	private readonly counters: Readonly<Record<UnsavedEntity, () => Promise<number>>> = {
		training: () => this.countTraining(),
		bookmark: () => this.countBookmarks(),
		accountSetting: () => this.countAccountSettings(),
		game: () => this.countGames(),
		position: () => this.countPositions(),
		library: () => this.localDataRepository.count('puzzleSet'),
	};

	async execute(): Promise<UnsavedWorkCount> {
		const counts = await Promise.all(
			Object.entries(this.counters).map(
				async ([entity, count]): Promise<readonly [string, number]> => [entity, await count()],
			),
		);

		return Object.fromEntries(counts) as UnsavedWorkCount;
	}

	private async countTraining(): Promise<number> {
		const { pending, rejected } = sumUnsaved(await this.localDataRepository.countUnsavedByEntity());

		return pending + rejected;
	}

	private async countGames(): Promise<number> {
		const [pending, rejected] = await Promise.all([
			this.gameRepository.countBy('game', 'pendingSince'),
			this.gameRepository.countBy('game', 'rejectedAt'),
		]);

		return pending + rejected;
	}

	private async countPositions(): Promise<number> {
		const [pending, rejected] = await Promise.all([
			this.positionRepository.countBy('position', 'pendingSince'),
			this.positionRepository.countBy('position', 'rejectedAt'),
		]);

		return pending + rejected;
	}

	private async countBookmarks(): Promise<number> {
		return (await this.bookmarkRepository.list('puzzleBookmark')).filter(isBookmarkPending).length;
	}

	private async countAccountSettings(): Promise<number> {
		const settings = await this.settingRepository.list('setting');
		const pending = settings.filter(
			(setting) => isAccountSetting(setting.type) && isSettingPending(setting),
		);

		return pending.length;
	}
}
