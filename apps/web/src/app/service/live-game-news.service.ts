import { Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import type { GameColor, LiveGame } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { LiveGameStore, hasClock } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { GameUrl } from '@app/util/game-url';
import { LiveGameNews, hasGoneOn, newsOf } from '@app/util/live-game-news';

@Injectable({
	providedIn: 'root',
})
export class LiveGameNewsService {
	private readonly store = inject(LiveGameStore);
	private readonly session = inject(SessionStore);
	private readonly notificationService = inject(NotificationService);
	private readonly quietGame = inject(QuietGameService);
	private readonly router = inject(Router);

	private readonly shown = new Map<string, string>();
	private readonly held = new Map<string, () => void>();

	private known: ReadonlyMap<string, LiveGame> = new Map();

	constructor() {
		effect(() => {
			const games = this.store.games();
			const isQuiet = this.quietGame.isQuiet();

			untracked(() => {
				this.follow(games);

				if (!isQuiet) {
					this.release();
				}
			});
		});
	}

	private follow(games: readonly LiveGame[]): void {
		const before = this.known;

		this.known = new Map(games.map((game) => [game.uuid, game]));

		for (const uuid of [...this.shown.keys(), ...this.held.keys()]) {
			if (!this.known.has(uuid)) {
				this.withdraw(uuid);
			}
		}

		for (const game of games) {
			const previous = before.get(game.uuid);

			if (undefined !== previous) {
				this.compare(previous, game);
			}
		}
	}

	private compare(before: LiveGame, after: LiveGame): void {
		const color = this.colorIn(after);

		if (this.isInFront(after, color)) {
			this.withdraw(after.uuid);

			return;
		}

		if (!hasGoneOn(before, after)) {
			return;
		}

		const news = newsOf(before, after, color);

		this.withdraw(after.uuid);

		if (undefined !== news) {
			this.tell(after, news, after['white' === color ? 'black' : 'white']?.username ?? '');
		}
	}

	private tell(game: LiveGame, news: LiveGameNews, username: string): void {
		if (!hasClock(game.timeControl) && this.quietGame.isQuiet()) {
			this.held.set(game.uuid, () => {
				this.show(game, news, username);
			});

			return;
		}

		this.show(game, news, username);
	}

	private release(): void {
		const held = [...this.held.values()];

		this.held.clear();

		for (const show of held) {
			show();
		}
	}

	private colorIn({ white }: LiveGame): GameColor {
		return this.session.user()?.uuid === white?.uuid ? 'white' : 'black';
	}

	private isInFront({ uuid, presence }: LiveGame, color: GameColor): boolean {
		return 'here' === presence[color].state || GameUrl.isOpen(this.router.url, uuid);
	}

	private withdraw(gameUuid: string): void {
		const shown = this.shown.get(gameUuid);

		this.held.delete(gameUuid);

		if (undefined !== shown) {
			this.shown.delete(gameUuid);
			this.notificationService.dismiss(shown);
		}
	}

	private show({ uuid, timeControl }: LiveGame, news: LiveGameNews, username: string): void {
		const label = 'moved' === news.kind ? I18n.common.GAME_NEWS_PLAY : I18n.common.GAME_NEWS_VIEW;
		const shown = this.notificationService.notify(textOf(news, username), {
			isMutable: !hasClock(timeControl),
			action: {
				label: i18nRef(label),
				callback: () => {
					void this.router.navigateByUrl(GameUrl.of(uuid));
				},
			},
		});

		this.shown.set(uuid, shown);
	}
}

function textOf(news: LiveGameNews, username: string): TranslationRef {
	switch (news.kind) {
		case 'moved':
			return i18nRef(I18n.common.GAME_NEWS_MOVED, { username, san: news.san });
		case 'draw-offered':
			return i18nRef(I18n.common.GAME_NEWS_DRAW_OFFERED, { username });
		case 'draw-declined':
			return i18nRef(I18n.common.GAME_NEWS_DRAW_DECLINED, { username });
		case 'undo-asked':
			return i18nRef(I18n.common.GAME_NEWS_UNDO_ASKED, { username, san: news.san });
		case 'undo-accepted':
			return i18nRef(I18n.common.GAME_NEWS_UNDO_ACCEPTED, { username });
		case 'undo-declined':
			return i18nRef(I18n.common.GAME_NEWS_UNDO_DECLINED, { username });
	}
}
