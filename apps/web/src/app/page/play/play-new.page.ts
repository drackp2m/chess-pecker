import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import type { CreateGameInvitationRequest } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { SegmentedControlComponent } from '@app/component/segmented-control/segmented-control.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import { GameKind, MatchOpponentModel } from '@app/definition/match.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { InputDirective } from '@app/directive/input.directive';
import { RadioCheckboxDirective } from '@app/directive/radio-checkbox/radio-checkbox.directive';
import { SegmentDirective } from '@app/directive/segment/segment.directive';
import { SelectDirective } from '@app/directive/select/select.directive';
import { I18n, i18nRef, provideI18nScope } from '@app/i18n';
import { FriendGameFormComponent } from '@app/page/play/component/friend-game-form/friend-game-form.component';
import { STOCKFISH_ELO_LEVELS } from '@app/page/play/service/stockfish-opponent.service';
import { INITIAL_FRIEND_CHOICE, invitationOf } from '@app/page/play/store/friend-choice';
import {
	GameSetup,
	gameOfSetup,
	isOverFen,
	isReadableFen,
	setupAfter,
	startLinkOf,
} from '@app/page/play/store/game-setup';
import { normalizeElo } from '@app/page/play/store/match-state';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { GameRepository } from '@app/repository/game.repository';
import { AnalysisPreferenceService } from '@app/service/analysis-preference.service';
import { NotificationService } from '@app/service/notification.service';
import { FriendStore } from '@app/store/friend.store';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { PageLoadStore } from '@app/store/page-load.store';
import { SessionStore } from '@app/store/session.store';
import { GetStartPositionUseCase, StartPosition } from '@app/use-case/get-start-position.use-case';
import { HttpError } from '@app/util/http-error';

type RivalKind = GameKind | 'friend';

@Component({
	templateUrl: './play-new.page.html',
	imports: [
		SkeletonComponent,
		FriendGameFormComponent,
		NoticeComponent,
		PanelComponent,
		SegmentedControlComponent,
		SegmentDirective,
		SelectDirective,
		InputDirective,
		RadioCheckboxDirective,
		ButtonDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('match')],
})
export class PlayNewPage implements OnInit {
	protected readonly I18n = I18n;

	readonly stockfishEloLevels = STOCKFISH_ELO_LEVELS;
	readonly kindLabel = {
		engine: I18n.match.ENGINE_OPPONENT,
		local: I18n.match.LOCAL_OPPONENT,
		friend: I18n.match.FRIEND_OPPONENT,
	} as const satisfies Record<RivalKind, string>;

	readonly sides: readonly PieceColor[] = ['white', 'black'];
	readonly sideLabel = {
		white: I18n.match.WHITE,
		black: I18n.match.BLACK,
	} as const satisfies Record<PieceColor, string>;

	private readonly repository = inject(GameRepository);
	private readonly router = inject(Router);
	private readonly analysisPreference = inject(AnalysisPreferenceService);
	private readonly pageLoad = inject(PageLoadStore);
	private readonly session = inject(SessionStore);
	private readonly invitations = inject(GameInvitationStore);
	private readonly friendStore = inject(FriendStore);
	private readonly notificationService = inject(NotificationService);
	private readonly getStartPositionUseCase = inject(GetStartPositionUseCase);

	readonly setup = signal<GameSetup>(setupAfter(undefined));
	readonly isLoaded = signal(false);
	readonly fenError = signal<string | undefined>(undefined);
	readonly isStarting = signal(false);
	readonly friendChoice = signal(INITIAL_FRIEND_CHOICE);

	private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
	private readonly invited = this.query.get('friend');
	private readonly startUuid = this.query.get('position');
	private readonly start = signal<StartPosition | undefined>(undefined);
	private readonly isFriendChosen = signal(null !== this.invited);

	readonly kinds = computed<readonly RivalKind[]>(() =>
		this.session.isAuthenticated() ? ['engine', 'local', 'friend'] : ['engine', 'local'],
	);

	readonly rival = computed<RivalKind>(() =>
		this.isFriendChosen() && this.session.isAuthenticated() ? 'friend' : this.setup().kind,
	);

	readonly linkedStart = computed(() => startLinkOf(this.start(), this.setup().fen));

	readonly isAnalysisShown = computed(
		() => this.setup().showAnalysis ?? this.analysisPreference.isBarShown(),
	);

	ngOnInit(): void {
		void this.pageLoad.track(this.load());

		if (null !== this.invited) {
			void this.chooseFriend(this.invited);
		}
	}

	selectKind(kind: RivalKind): void {
		this.isFriendChosen.set('friend' === kind);

		if ('friend' !== kind) {
			this.patch({ kind });
		}
	}

	selectSide(playerColor: PieceColor): void {
		this.patch({ playerColor });
	}

	selectModel(event: Event): void {
		this.patch({ opponentModel: (event.target as HTMLSelectElement).value as MatchOpponentModel });
	}

	selectElo(event: Event): void {
		this.patch({ stockfishElo: normalizeElo(Number((event.target as HTMLSelectElement).value)) });
	}

	toggleAnalysis(event: Event): void {
		this.patch({ showAnalysis: (event.target as HTMLInputElement).checked });
	}

	updateFen(event: Event): void {
		this.fenError.set(undefined);
		this.patch({ fen: (event.target as HTMLInputElement).value });
	}

	async play(): Promise<void> {
		const setup: GameSetup = { ...this.setup(), showAnalysis: this.isAnalysisShown() };
		const start = this.linkedStart();
		const game = gameOfSetup(setup, {
			uuid: crypto.randomUUID(),
			at: new Date(),
			...(undefined === start ? {} : { startPositionUuid: start.uuid }),
		});

		if (undefined === game) {
			this.fenError.set(I18n.match.FEN_UNREADABLE);

			return;
		}

		this.isStarting.set(true);

		try {
			await this.repository.save(game);
		} catch {
			this.isStarting.set(false);

			return;
		}

		await this.router.navigateByUrl(`/play/game/${game.uuid}`);
	}

	async invite(): Promise<void> {
		const { friend } = this.friendChoice();
		const { fen } = this.setup();

		if (undefined === friend) {
			return;
		}

		if (!isReadableFen(fen) || isOverFen(fen)) {
			this.fenError.set(isReadableFen(fen) ? I18n.match.FEN_OVER : I18n.match.FEN_UNREADABLE);

			return;
		}

		this.isStarting.set(true);

		const request = invitationOf(this.friendChoice(), fen, await this.settledStart());

		if (undefined !== request) {
			await this.send(request, friend.username);
		}
	}

	private async send(request: CreateGameInvitationRequest, username: string): Promise<void> {
		try {
			await this.invitations.invite(request);
		} catch (error: unknown) {
			this.isStarting.set(false);
			this.notificationService.notify(HttpError.toRef(error, i18nRef(I18n.match.INVITATION_ERROR)));

			return;
		}

		this.notificationService.notify(i18nRef(I18n.match.INVITATION_SENT, { username }));
		await this.router.navigateByUrl('/play');
	}

	private patch(change: Partial<GameSetup>): void {
		this.setup.update((setup) => ({ ...setup, ...change }));
	}

	private async chooseFriend(uuid: string): Promise<void> {
		await this.friendStore.ensureLoaded();

		const friend = this.friendStore.friends().find((candidate) => uuid === candidate.uuid);

		this.friendChoice.update((choice) => ({ ...choice, friend: choice.friend ?? friend }));
	}

	private async load(): Promise<void> {
		const [latest, start] = await Promise.all([
			this.repository.findLatestPlayed().catch(() => undefined),
			this.loadStart(),
		]);

		this.start.set(start);
		this.setup.set({ ...setupAfter(latest), fen: start?.fen ?? '' });
		this.isLoaded.set(true);
	}

	private async loadStart(): Promise<StartPosition | undefined> {
		if (null === this.startUuid) {
			return undefined;
		}

		const start = await this.getStartPositionUseCase.execute(this.startUuid);

		if (undefined === start) {
			this.notificationService.notify(i18nRef(I18n.match.START_POSITION_ERROR));
		}

		return start;
	}

	private async settledStart(): Promise<StartPosition | undefined> {
		const start = this.linkedStart();

		return undefined === start || start.isOnServer
			? start
			: this.getStartPositionUseCase.execute(start.uuid);
	}
}
