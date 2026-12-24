import { Component, computed, input } from '@angular/core';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import { I18n } from '@app/i18n';
import { LivePlayer } from '@app/page/play/service/live-match.service';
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

	readonly player = input.required<LivePlayer>();

	readonly user = computed(() => this.player().user);
	readonly isRunning = computed(() => this.player().isRunning);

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
			const { leftMs } = this.player();

			return undefined === leftMs ? undefined : ClockText.days(leftMs);
		},
		{ equal: (first, second) => first?.days === second?.days && first?.hours === second?.hours },
	);

	readonly time = computed(() => {
		const { leftMs } = this.player();

		return undefined === leftMs ? '–:––' : ClockText.time(leftMs);
	});

	readonly isLow = computed(() => {
		const { leftMs } = this.player();

		return undefined !== leftMs && LOW_TIME_MS > leftMs;
	});
}
