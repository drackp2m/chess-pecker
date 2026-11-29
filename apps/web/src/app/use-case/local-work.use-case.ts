import { Injectable, inject } from '@angular/core';

import { UnsavedEntity } from '@app/definition/entity-policy.constant';
import { isAccountSetting } from '@app/definition/model/setting/setting-scope.constant';
import { LocalDataRepository, sumUnsaved } from '@app/repository/local-data.repository';
import { MatchRepository } from '@app/repository/match.repository';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { SettingRepository } from '@app/repository/setting.repository';
import { isPending as isBookmarkPending } from '@app/util/bookmark-merge';
import { isPending as isSettingPending } from '@app/util/setting-merge';

export type LocalWorkCount = Readonly<Record<UnsavedEntity, number>>;

@Injectable({
	providedIn: 'root',
})
export class LocalWorkUseCase {
	private readonly localDataRepository = inject(LocalDataRepository);
	private readonly bookmarkRepository = inject(PuzzleBookmarkRepository);
	private readonly settingRepository = inject(SettingRepository);
	private readonly matchRepository = inject(MatchRepository);

	private readonly counters: Readonly<Record<UnsavedEntity, () => Promise<number>>> = {
		training: () => this.countTraining(),
		bookmark: () => this.countBookmarks(),
		accountSetting: () => this.countAccountSettings(),
		match: () => this.countMatches(),
		library: () => this.localDataRepository.count('puzzleSet'),
	};

	async countUnsaved(): Promise<LocalWorkCount> {
		const counts = await Promise.all(
			Object.entries(this.counters).map(
				async ([entity, count]): Promise<readonly [string, number]> => [entity, await count()],
			),
		);

		return Object.fromEntries(counts) as LocalWorkCount;
	}

	async hasUnsaved(): Promise<boolean> {
		try {
			return Object.values(await this.countUnsaved()).some((count) => 0 < count);
		} catch (error) {
			console.error('Could not count what this device would lose', error);

			return true;
		}
	}

	private async countTraining(): Promise<number> {
		const { pending, rejected } = sumUnsaved(await this.localDataRepository.countUnsavedByEntity());

		return pending + rejected;
	}

	private async countBookmarks(): Promise<number> {
		return (await this.bookmarkRepository.list('bookmark')).filter(isBookmarkPending).length;
	}

	private async countAccountSettings(): Promise<number> {
		const settings = await this.settingRepository.list('setting');
		const pending = settings.filter(
			(setting) => isAccountSetting(setting.type) && isSettingPending(setting),
		);

		return pending.length;
	}

	private async countMatches(): Promise<number> {
		return 'playing' === (await this.matchRepository.findCurrent())?.status ? 1 : 0;
	}
}
