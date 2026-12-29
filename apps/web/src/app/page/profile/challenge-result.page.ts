import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { PuzzleShareResult } from '@chesspecker/api-definitions';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import { BadgeComponent, BadgeTone } from '@app/component/badge/badge.component';
import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { ProgressBarComponent } from '@app/component/progress-bar/progress-bar.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import { StaticChessBoardComponent } from '@app/component/static-chess-board/static-chess-board.component';
import {
	CHALLENGE_VERDICT_LABEL,
	ChallengeVerdict,
	toChallengeDirection,
} from '@app/definition/challenge.type';
import { Puzzle } from '@app/definition/puzzle.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { DurationPipe } from '@app/pipe/duration.pipe';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { ShareRow } from '@app/repository/definition/share-schema.interface';
import { LanguageService } from '@app/service/language.service';
import { PageLoadStore } from '@app/store/page-load.store';
import { ReceivedShareStore } from '@app/store/received-share.store';
import { SessionStore } from '@app/store/session.store';
import { ShareStore } from '@app/store/share.store';
import { GetPuzzleShareUseCase } from '@app/use-case/get-puzzle-share.use-case';
import { GetPuzzleUseCase } from '@app/use-case/get-puzzle.use-case';
import {
	ChallengeStanding,
	answeredCount,
	hasAnswered,
	rankStandings,
	verdictOf,
} from '@app/util/challenge-standing';
import { PuzzleShareMapper } from '@app/util/puzzle-share-mapper';

const VERDICT_TONE = {
	solved: 'success',
	recovered: 'neutral',
	revealed: 'danger',
} as const satisfies Record<ChallengeVerdict, BadgeTone>;

@Component({
	templateUrl: './challenge-result.page.html',
	styleUrl: './challenge-result.page.scss',
	imports: [
		SkeletonComponent,
		ProgressBarComponent,
		PanelComponent,
		NoticeComponent,
		BadgeComponent,
		AvatarComponent,
		StaticChessBoardComponent,
		ButtonDirective,
		RouterLinkDirective,
		DurationPipe,
		I18nPipe,
	],
	providers: [provideI18nScope('puzzle')],
})
export class ChallengeResultPage implements OnInit {
	protected readonly I18n = I18n;

	private readonly route = inject(ActivatedRoute);
	private readonly shareStore = inject(ShareStore);
	private readonly receivedStore = inject(ReceivedShareStore);
	private readonly session = inject(SessionStore);
	private readonly getPuzzleShareUseCase = inject(GetPuzzleShareUseCase);
	private readonly getPuzzleUseCase = inject(GetPuzzleUseCase);
	private readonly language = inject(LanguageService);
	private readonly pageLoad = inject(PageLoadStore);
	private readonly uuid = this.route.snapshot.paramMap.get('uuid') ?? '';

	readonly direction = toChallengeDirection(this.route.snapshot.paramMap.get('direction'));
	readonly share = signal<ShareRow | undefined>(undefined);
	readonly puzzle = signal<Puzzle | undefined>(undefined);
	readonly isLoading = signal(true);
	readonly loadError = signal(false);

	private readonly userUuid = computed(() => this.session.user()?.uuid ?? null);
	private readonly formatter = computed(
		() => new Intl.DateTimeFormat(this.language.selectedLanguage(), { dateStyle: 'medium' }),
	);

	readonly standings = computed(() => {
		const share = this.share();

		return undefined === share ? [] : rankStandings(share);
	});

	readonly answered = computed(() => {
		const share = this.share();

		return undefined === share ? 0 : answeredCount(share);
	});

	readonly canSolve = computed(() => {
		const share = this.share();

		return (
			'received' === this.direction && undefined !== share && !hasAnswered(share, this.userUuid())
		);
	});

	readonly recipientNames = computed(
		() =>
			this.share()
				?.recipients.map((participant) => participant.user.username)
				.join(', ') ?? '',
	);

	readonly solveLink = `/profile/challenges/received/solve/${this.uuid}`;

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	isMine(standing: ChallengeStanding): boolean {
		return standing.participant.user.uuid === this.userUuid();
	}

	verdictTone(result: PuzzleShareResult): BadgeTone {
		return VERDICT_TONE[verdictOf(result)];
	}

	verdictLabel(result: PuzzleShareResult): string {
		return CHALLENGE_VERDICT_LABEL[verdictOf(result)];
	}

	formatDate(date: Date | string): string {
		return this.formatter().format(new Date(date));
	}

	private async load(): Promise<void> {
		const local = await this.readLocal();

		if (undefined !== local) {
			this.share.set(local);
		}

		try {
			await this.refresh();
		} catch (error: unknown) {
			console.error('Could not refresh the challenge', error);
			this.loadError.set(undefined === local);
		}

		await this.loadPuzzle();
		this.isLoading.set(false);
	}

	private async readLocal(): Promise<ShareRow | undefined> {
		if ('sent' === this.direction) {
			await this.shareStore.ready();

			return this.shareStore.find(this.uuid);
		}

		return this.receivedStore.find(this.uuid);
	}

	private async refresh(): Promise<void> {
		const fresh = await this.getPuzzleShareUseCase.execute(this.uuid);
		const row = PuzzleShareMapper.toRow(fresh);

		if ('sent' === this.direction) {
			await this.shareStore.record(fresh);
		} else {
			this.receivedStore.upsert(row);
		}

		this.share.set(row);
	}

	private async loadPuzzle(): Promise<void> {
		const share = this.share();

		if (undefined === share) {
			return;
		}

		try {
			this.puzzle.set(await this.getPuzzleUseCase.execute(share.lichessId));
		} catch (error: unknown) {
			console.error('Could not load the challenge exercise', error);
		}
	}
}
