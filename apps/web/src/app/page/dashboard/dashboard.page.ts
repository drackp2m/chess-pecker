import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import type { TrainingActivityDay } from '@chesspecker/api-definitions';

import { ActivityChartComponent } from '@app/component/activity-chart/activity-chart.component';
import type { ChartConfig } from '@app/component/activity-chart/chart-config';
import type { ChartData, ChartPoint, ChartSeries } from '@app/component/activity-chart/chart-data';
import { ActivityHeatmapComponent } from '@app/component/activity-heatmap/activity-heatmap.component';
import { NavRowComponent } from '@app/component/nav-row/nav-row.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { ProgressBarComponent } from '@app/component/progress-bar/progress-bar.component';
import { SegmentedControlComponent } from '@app/component/segmented-control/segmented-control.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import { Stat, StatListComponent } from '@app/component/stat-list/stat-list.component';
import { TRAINING_PHASE_LABEL } from '@app/definition/training-phase.constant';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { SegmentDirective } from '@app/directive/segment/segment.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { DurationPipe } from '@app/pipe/duration.pipe';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { I18nService } from '@app/service/i18n.service';
import { SectionDeckService } from '@app/service/section-deck.service';
import { TimezoneService } from '@app/service/timezone.service';
import { ActivityStore } from '@app/store/activity.store';
import { PageLoadStore } from '@app/store/page-load.store';
import { SessionStore } from '@app/store/session.store';
import { TrainingStore } from '@app/store/training.store';
import {
	ActivityCell,
	activityDaySeries,
	activityRangeDays,
	filterActivityDays,
} from '@app/util/activity-grid';
import { activityStats } from '@app/util/activity-stats';
import { onSectionVisit } from '@app/util/section-visit';

const ACTIVITY_RANGES = [1, 2, 3, 6, 9, 12] as const;
const DEFAULT_ACTIVITY_MONTHS = 6;
const MAX_ACTIVITY_MONTHS = Math.max(...ACTIVITY_RANGES);
const DAILY_RANGE_DAYS = 14;
const MS_PER_MINUTE = 60_000;
const FULL_SHARE = 100;

@Component({
	templateUrl: './dashboard.page.html',
	styleUrl: './dashboard.page.scss',
	imports: [
		SkeletonComponent,
		ActivityChartComponent,
		NavRowComponent,
		PanelComponent,
		ProgressBarComponent,
		StatListComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
		ActivityHeatmapComponent,
		SegmentedControlComponent,
		SegmentDirective,
	],
	providers: [provideI18nScope('dashboard', 'training')],
})
export class DashboardPage {
	protected readonly I18n = I18n;

	readonly session = inject(SessionStore);
	readonly training = inject(TrainingStore);
	readonly activity = inject(ActivityStore);
	protected readonly timezoneService = inject(TimezoneService);

	readonly hoveredDay = signal<ActivityCell | null>(null);
	readonly hoveredDailyDay = signal<ChartPoint | null>(null);

	readonly phaseLabel = TRAINING_PHASE_LABEL;

	readonly activityRanges = ACTIVITY_RANGES;
	readonly activityMonths = signal<number>(DEFAULT_ACTIVITY_MONTHS);

	readonly activityDays = computed(() =>
		activityRangeDays(this.activityMonths(), this.timezoneService.selectedTimezone()),
	);

	readonly visibleActivity = computed(() =>
		filterActivityDays(
			this.activity.days(),
			this.activityDays(),
			this.timezoneService.selectedTimezone(),
		),
	);

	readonly totalActivity = computed(() =>
		this.visibleActivity().reduce((total, day) => total + day.done, 0),
	);

	private readonly i18n = inject(I18nService);
	private readonly pageLoad = inject(PageLoadStore);
	private readonly deck = inject(SectionDeckService);
	private readonly duration = new DurationPipe();

	readonly stats = computed<readonly Stat[]>(() => {
		const { today, streak, firstTryShare, durationMs } = activityStats(
			this.activity.days(),
			DAILY_RANGE_DAYS,
			this.timezoneService.selectedTimezone(),
		);
		const range = this.i18n.translate(I18n.dashboard.STAT_RANGE, { days: DAILY_RANGE_DAYS });
		const minutes = Math.round(durationMs / MS_PER_MINUTE);

		return [
			{
				label: this.i18n.translate(I18n.dashboard.STAT_TODAY),
				value: today.toString(),
				detail: this.i18n.translate(I18n.common.EXERCISES),
			},
			{
				label: this.i18n.translate(I18n.dashboard.STAT_STREAK),
				value: this.i18n.translate(I18n.common.DAYS_COUNT, { count: streak }),
			},
			{
				label: this.i18n.translate(I18n.common.FIRST_TRY),
				value: null === firstTryShare ? '—' : `${firstTryShare.toString()}%`,
				detail: range,
			},
			{
				label: this.i18n.translate(I18n.dashboard.STAT_TIME),
				value: this.duration.transform(minutes * MS_PER_MINUTE),
				detail: range,
			},
		];
	});

	private readonly dailyBreakdown = computed(() =>
		activityDaySeries(
			this.activity.days(),
			DAILY_RANGE_DAYS,
			this.timezoneService.selectedTimezone(),
		),
	);

	readonly dailyChart = computed<ChartData>(() => {
		const days = [...this.dailyBreakdown()].reverse();

		return {
			points: days.map((day) => this.toDayPoint(day)),
			series: [...this.dailyBars(days), ...this.dailyLines(days)],
		};
	});

	readonly dailyConfig: ChartConfig = {
		layout: { direction: 'rtl' },
		bars: { count: 14, pad: true, grow: 'bar' },
		overflow: { mode: 'drop' },
	};

	readonly dailyFirstTry = computed(() =>
		this.dailyBreakdown().reduce((total, day) => total + day.firstTry, 0),
	);

	private readonly pass = computed(() => {
		const status = this.session.status();
		const syncedAt = this.training.lastSyncedAt()?.getTime() ?? 0;

		return 'unknown' === status
			? ''
			: `${status}:${syncedAt.toString()}:${this.timezoneService.selectedTimezone()}`;
	});

	private loadedFor = '';

	constructor() {
		onSectionVisit('home', () => this.load());

		// The training is local, so it is asked for whoever is here; the session only decides
		// whether the activity is worth asking the API for. A finished sync pass is the other
		// moment worth reading again: it is what brings down an account's history on log in.
		effect(() => {
			if (this.pass() === this.loadedFor) {
				return;
			}

			untracked(() => {
				const work = this.load();

				if ('home' === this.deck.active()) {
					void this.pageLoad.track(work);
				}
			});
		});
	}

	percent(share: number): number {
		return Math.round(share * FULL_SHARE);
	}

	onDayFocus(day: ActivityCell | null): void {
		this.hoveredDay.set(day);
	}

	selectActivityRange(months: number): void {
		this.hoveredDay.set(null);
		this.activityMonths.set(months);
	}

	onDailyFocus(point: ChartPoint | null): void {
		this.hoveredDailyDay.set(point);
	}

	private async load(): Promise<void> {
		this.loadedFor = this.pass();

		if ('' === this.loadedFor) {
			return;
		}

		const range = activityRangeDays(MAX_ACTIVITY_MONTHS, this.timezoneService.selectedTimezone());

		await Promise.all([this.training.load(), this.activity.load(range)]);
	}

	private dailyBars(days: readonly TrainingActivityDay[]): readonly ChartSeries[] {
		return [
			{
				id: 'firstTry',
				label: this.i18n.translate(I18n.training.DAILY_SERIES_FIRST_TRY),
				values: days.map((day) => day.firstTry),
			},
			{
				id: 'afterMiss',
				label: this.i18n.translate(I18n.training.DAILY_SERIES_AFTER_MISS),
				values: days.map((day) => day.afterMiss),
			},
			{
				id: 'shown',
				label: this.i18n.translate(I18n.training.DAILY_SERIES_SHOWN),
				values: days.map((day) => day.shown),
			},
		];
	}

	private dailyLines(days: readonly TrainingActivityDay[]): readonly ChartSeries[] {
		return [
			{
				id: 'mistakes',
				type: 'line',
				label: this.i18n.translate(I18n.training.DAILY_SERIES_MISTAKES),
				values: days.map((day) => day.mistakes),
				line: { curve: 'smooth' },
			},
			{
				id: 'hints',
				type: 'line',
				label: this.i18n.translate(I18n.training.DAILY_SERIES_HINTS),
				values: days.map((day) => day.hints),
				line: { curve: 'smooth', dash: '6 4' },
			},
		];
	}

	private toDayPoint(day: TrainingActivityDay): ChartPoint {
		return {
			key: day.date,
			label: Number(day.date.slice(8)).toString(),
			description: this.i18n.translate(I18n.training.DAILY_DAY_DETAIL, {
				date: day.date,
				firstTry: day.firstTry,
				afterMiss: day.afterMiss,
				shown: day.shown,
				mistakes: day.mistakes,
				hints: day.hints,
				minutes: Math.round(day.durationMs / MS_PER_MINUTE),
			}),
		};
	}
}
