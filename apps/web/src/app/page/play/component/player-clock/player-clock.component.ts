import { Component, computed, inject, input } from '@angular/core';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import { I18n } from '@app/i18n';
import { GameDateService } from '@app/page/play/service/game-date.service';
import { SeatedPlayer } from '@app/page/play/store/seated-player';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { ClockText, LOW_TIME_MS } from '@app/util/clock-text';

@Component({
	selector: 'app-player-clock',
	templateUrl: './player-clock.component.html',
	styleUrl: './player-clock.component.scss',
	imports: [AvatarComponent, I18nPipe],
})
export class PlayerClockComponent {
	protected readonly I18n = I18n;

	private readonly dates = inject(GameDateService);

	readonly player = input.required<SeatedPlayer>();

	readonly user = computed(() => this.player().user);
	readonly isRunning = computed(() => this.player().isRunning);
	readonly reading = computed(() => this.player().time.reading);
	readonly ms = computed(() => this.player().time.ms);

	readonly absence = computed(() => {
		switch (this.player().presence) {
			case 'away':
				return I18n.match.RIVAL_AWAY;
			case 'offline':
				return I18n.match.RIVAL_OFFLINE;
			default:
				return undefined;
		}
	});

	readonly days = computed(
		() => {
			const leftMs = this.ms();

			return undefined === leftMs ? undefined : ClockText.days(leftMs);
		},
		{ equal: (first, second) => first?.days === second?.days && first?.hours === second?.hours },
	);

	readonly time = computed(() => {
		const leftMs = this.ms();

		return undefined === leftMs ? '–:––' : ClockText.time(leftMs);
	});

	readonly took = computed(() => {
		const tookMs = this.ms();

		return undefined === tookMs ? undefined : this.dates.lasting(tookMs);
	});

	readonly isLow = computed(() => {
		const leftMs = this.ms();

		return undefined !== leftMs && LOW_TIME_MS > leftMs;
	});
}
