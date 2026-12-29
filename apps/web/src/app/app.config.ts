import { LocationStrategy } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import {
	RouteReuseStrategy,
	TitleStrategy,
	provideRouter,
	withPreloading,
	withRouterConfig,
} from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';

import { APP_ROUTES } from '@app/app.routes';
import { settledSessionStatus } from '@app/guard/settled-session-status';
import { provideI18n } from '@app/i18n';
import { authInterceptor } from '@app/interceptor/auth.interceptor';
import { IndexedDbConnection } from '@app/repository/indexed-db.connection';
import { BoardAppearanceService } from '@app/service/board-appearance.service';
import { BoardHighlightService } from '@app/service/board-highlight.service';
import { DocumentScrollService } from '@app/service/document-scroll.service';
import { LanguageService } from '@app/service/language.service';
import { LiveGameNewsService } from '@app/service/live-game-news.service';
import { LiveInvitationService } from '@app/service/live-invitation.service';
import { ThemeService } from '@app/service/theme.service';
import { UpdateService } from '@app/service/update.service';
import { LiveGameStore } from '@app/store/live-game.store';
import { NotificationStore } from '@app/store/notification.store';
import { SessionStore } from '@app/store/session.store';
import { SyncStore } from '@app/store/sync.store';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { IdlePreloadingStrategy } from '@app/strategy/idle-preloading.strategy';
import { RemountRouteReuseStrategy } from '@app/strategy/remount-route-reuse.strategy';
import { SingleEntryLocationStrategy } from '@app/strategy/single-entry-location.strategy';
import { TemplatePageTitleStrategy } from '@app/strategy/template-file-title.strategy';
import { NotifyDatabaseUpgradeUseCase } from '@app/use-case/notify-database-upgrade.use-case';
import { NotifyLostConnectionUseCase } from '@app/use-case/notify-lost-connection.use-case';
import { NotifyLostSessionUseCase } from '@app/use-case/notify-lost-session.use-case';
import { NotifySyncClashUseCase } from '@app/use-case/notify-sync-clash.use-case';
import { PreloadTranslationsUseCase } from '@app/use-case/preload-translations.use-case';
import { PrepareSplashUseCase } from '@app/use-case/prepare-splash.use-case';

export const appConfig: ApplicationConfig = {
	providers: [
		provideHttpClient(withInterceptors([authInterceptor])),
		provideAppInitializer(() => {
			const database = inject(IndexedDbConnection);

			void database.open().catch((error: unknown) => {
				console.error('Could not open the local database', error);
			});

			const _themeService = inject(ThemeService);
			const _boardAppearanceService = inject(BoardAppearanceService);
			const _boardHighlightService = inject(BoardHighlightService);
			const _languageService = inject(LanguageService);
			const _updateService = inject(UpdateService);
			const _documentScrollService = inject(DocumentScrollService);
			// Polls the account for as long as a session is open, and nothing while there is
			// none: it starts itself off the session, so injecting it is all it needs.
			const _notificationStore = inject(NotificationStore);
			const _liveInvitationService = inject(LiveInvitationService);
			const _liveGameStore = inject(LiveGameStore);
			const _unansweredPlayStore = inject(UnansweredPlayStore);
			const _liveGameNewsService = inject(LiveGameNewsService);
			const _notifyLostConnectionUseCase = inject(NotifyLostConnectionUseCase);
			const _notifySyncClashUseCase = inject(NotifySyncClashUseCase);
			const _notifyDatabaseUpgradeUseCase = inject(NotifyDatabaseUpgradeUseCase);

			void inject(PreloadTranslationsUseCase).execute();

			// The session restore is a background refresh and not a boot gate, so it is fired
			// without awaiting; the sync cycle behind it is the gate.
			const sessionStore = inject(SessionStore);
			const syncStore = inject(SyncStore);

			sessionStore.watch();
			syncStore.watch();

			const notifyLostSessionUseCase = inject(NotifyLostSessionUseCase);

			void syncStore.whenReady();
			void sessionStore.restore().then(() => notifyLostSessionUseCase.execute());
			void settledSessionStatus().then(() => syncStore.start());
		}),
		provideAppInitializer(() => inject(PrepareSplashUseCase).execute()),
		provideRouter(
			APP_ROUTES,
			withRouterConfig({
				paramsInheritanceStrategy: 'always',
				onSameUrlNavigation: 'reload',
			}),
			withPreloading(IdlePreloadingStrategy),
		),
		provideI18n(),
		{ provide: LocationStrategy, useClass: SingleEntryLocationStrategy },
		{ provide: RouteReuseStrategy, useClass: RemountRouteReuseStrategy },
		{ provide: TitleStrategy, useClass: TemplatePageTitleStrategy },
		provideServiceWorker('ngsw-worker.js', {
			enabled: !APP_DEBUG,
			registrationStrategy: 'registerWhenStable:2000',
		}),
	],
};
