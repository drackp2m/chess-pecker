import { HttpStatusCode } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { GameDetail, PositionDetail, PublicUser } from '@chesspecker/api-definitions';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, i18nRef, provideI18nScope } from '@app/i18n';
import { PositionGridComponent } from '@app/page/play/component/position-grid/position-grid.component';
import { SeenGameListComponent } from '@app/page/play/component/seen-game-list/seen-game-list.component';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { FriendStore } from '@app/store/friend.store';
import { PageLoadStore } from '@app/store/page-load.store';
import { GetUserProfileUseCase } from '@app/use-case/get-user-profile.use-case';
import { ListGamesOfUserUseCase } from '@app/use-case/list-games-of-user.use-case';
import { ListPositionsOfUserUseCase } from '@app/use-case/list-positions-of-user.use-case';
import { ApiCancelledError } from '@app/util/api-cancelled-error';
import { HttpError } from '@app/util/http-error';
import { LineageMapper } from '@app/util/lineage-mapper';
import { PageFeed } from '@app/util/page-feed';

@Component({
	templateUrl: './profile-user.page.html',
	styleUrl: './profile-user.page.scss',
	imports: [
		SkeletonComponent,
		NoticeComponent,
		PanelComponent,
		AvatarComponent,
		SeenGameListComponent,
		PositionGridComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('profile', 'match')],
})
export class ProfileUserPage implements OnInit {
	protected readonly I18n = I18n;

	private readonly getUserProfileUseCase = inject(GetUserProfileUseCase);
	private readonly listGamesOfUserUseCase = inject(ListGamesOfUserUseCase);
	private readonly listPositionsOfUserUseCase = inject(ListPositionsOfUserUseCase);
	private readonly friendStore = inject(FriendStore);
	private readonly pageLoad = inject(PageLoadStore);

	private readonly username = inject(ActivatedRoute).snapshot.paramMap.get('username') ?? '';

	readonly user = signal<PublicUser | null>(null);

	readonly isFriend = computed(() =>
		this.friendStore.friends().some(({ uuid }) => uuid === this.user()?.uuid),
	);

	readonly error = signal<TranslationRef | null>(null);

	readonly games = new PageFeed<GameDetail>((last) =>
		this.listGamesOfUserUseCase.execute(this.username, last),
	);

	readonly positions = new PageFeed<PositionDetail>((last) =>
		this.listPositionsOfUserUseCase.execute(this.username, last),
	);

	readonly positionCards = computed(() =>
		this.positions.items().map((position) => LineageMapper.ofPositionDetail(position)),
	);

	ngOnInit(): void {
		void this.pageLoad.track(this.attempt(() => this.load()));
		void this.friendStore.ensureLoaded();
	}

	showMoreGames(): void {
		void this.attempt(() => this.games.loadMore());
	}

	showMorePositions(): void {
		void this.attempt(() => this.positions.loadMore());
	}

	private async load(): Promise<void> {
		const [user] = await Promise.all([
			this.getUserProfileUseCase.execute(this.username),
			this.games.loadMore(),
			this.positions.loadMore(),
		]);

		this.user.set(user);
	}

	private async attempt(work: () => Promise<void>): Promise<void> {
		this.error.set(null);

		try {
			await work();
		} catch (error: unknown) {
			if (!ApiCancelledError.is(error)) {
				this.error.set(this.describe(error));
			}
		}
	}

	private describe(error: unknown): TranslationRef {
		return HttpError.hasStatus(error, HttpStatusCode.NotFound)
			? i18nRef(I18n.common.NO_SUCH_ACCOUNT)
			: HttpError.toRef(error, i18nRef(I18n.profile.USER_LOAD_ERROR));
	}
}
