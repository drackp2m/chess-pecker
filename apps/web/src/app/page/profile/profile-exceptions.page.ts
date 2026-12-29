import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import type { GameDetail, Visibility } from '@chesspecker/api-definitions';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { VISIBILITY_LABEL } from '@app/definition/visibility.constant';
import { ButtonDirective } from '@app/directive/button.directive';
import { I18n, i18nRef, provideI18nScope } from '@app/i18n';
import { PositionGridComponent } from '@app/page/play/component/position-grid/position-grid.component';
import { SeenGameListComponent } from '@app/page/play/component/seen-game-list/seen-game-list.component';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PageLoadStore } from '@app/store/page-load.store';
import { ListGameExceptionsUseCase } from '@app/use-case/list-game-exceptions.use-case';
import { ListPositionExceptionsUseCase } from '@app/use-case/list-position-exceptions.use-case';
import { UpdateGameVisibilityUseCase } from '@app/use-case/update-game-visibility.use-case';
import { UpdatePositionVisibilityUseCase } from '@app/use-case/update-position-visibility.use-case';
import { ApiCancelledError } from '@app/util/api-cancelled-error';
import { HttpError } from '@app/util/http-error';
import { PageFeed } from '@app/util/page-feed';

@Component({
	templateUrl: './profile-exceptions.page.html',
	imports: [
		NoticeComponent,
		PanelComponent,
		NgTemplateOutlet,
		SeenGameListComponent,
		PositionGridComponent,
		ButtonDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('profile', 'match')],
})
export class ProfileExceptionsPage implements OnInit {
	protected readonly I18n = I18n;

	private readonly listGameExceptionsUseCase = inject(ListGameExceptionsUseCase);
	private readonly listPositionExceptionsUseCase = inject(ListPositionExceptionsUseCase);
	private readonly updateGameVisibilityUseCase = inject(UpdateGameVisibilityUseCase);
	private readonly updatePositionVisibilityUseCase = inject(UpdatePositionVisibilityUseCase);
	private readonly pageLoad = inject(PageLoadStore);

	readonly games = new PageFeed<GameDetail>((last) => this.listGameExceptionsUseCase.execute(last));

	readonly positions = signal<readonly PositionRow[]>([]);

	readonly leaving = signal<ReadonlySet<string>>(new Set());

	readonly isLoaded = signal(false);

	readonly error = signal<TranslationRef | null>(null);

	readonly gamesError = signal<TranslationRef | null>(null);

	readonly inheritGame = (uuid: string): void => {
		void this.leave(uuid, async () => {
			await this.updateGameVisibilityUseCase.execute(uuid, null);
			this.games.remove(uuid);

			if (0 === this.games.items().length && this.games.hasMore()) {
				await this.loadGames();
			}
		});
	};

	readonly inheritPosition = (uuid: string): void => {
		void this.leave(uuid, async () => {
			await this.updatePositionVisibilityUseCase.execute(uuid, null);
			this.positions.update((positions) => positions.filter((row) => uuid !== row.uuid));
		});
	};

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	showMoreGames(): void {
		void this.loadGames();
	}

	labelOf(visibility: Visibility): string {
		return VISIBILITY_LABEL[visibility];
	}

	private async load(): Promise<void> {
		const [positions] = await Promise.all([
			this.listPositionExceptionsUseCase.execute().catch(() => []),
			this.loadGames(),
		]);

		this.positions.set(positions);
		this.isLoaded.set(true);
	}

	private async loadGames(): Promise<void> {
		this.gamesError.set(null);

		try {
			await this.games.loadMore();
		} catch (error: unknown) {
			if (!ApiCancelledError.is(error)) {
				this.gamesError.set(HttpError.toRef(error, i18nRef(I18n.profile.EXCEPTION_GAMES_ERROR)));
			}
		}
	}

	private async leave(uuid: string, inherit: () => Promise<void>): Promise<void> {
		this.error.set(null);
		this.leaving.update((leaving) => new Set([...leaving, uuid]));

		try {
			await inherit();
		} catch (error: unknown) {
			this.error.set(HttpError.toRef(error, i18nRef(I18n.profile.EXCEPTION_INHERIT_ERROR)));
		} finally {
			this.leaving.update((leaving) => new Set([...leaving].filter((other) => uuid !== other)));
		}
	}
}
