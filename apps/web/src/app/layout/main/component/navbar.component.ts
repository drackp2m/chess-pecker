import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LiveGameAlertService } from '@app/service/live-game-alert.service';
import { SectionDeckService } from '@app/service/section-deck.service';

const PLAY_LABEL = {
	none: I18n.common.PLAY,
	clock: I18n.common.PLAY_CLOCK_WAITING,
	turn: I18n.common.PLAY_TURN_WAITING,
} as const;

@Component({
	selector: 'app-navbar',
	templateUrl: './navbar.component.html',
	styleUrl: './navbar.component.scss',
	imports: [RouterLinkDirective, I18nPipe],
})
export class NavbarComponent {
	protected readonly I18n = I18n;

	private readonly router = inject(Router);
	private readonly deck = inject(SectionDeckService);

	protected readonly links = this.deck.links;

	readonly alert = inject(LiveGameAlertService).alert;

	readonly playLabel = computed(() => PLAY_LABEL[this.alert() ?? 'none']);

	readonly heading = computed(() => {
		const navigation = this.router.currentNavigation();

		if (null === navigation) {
			return null;
		}

		const index = this.deck.columnOf(navigation.finalUrl ?? navigation.extractedUrl);

		return -1 === index ? null : 1 + index;
	});
}
