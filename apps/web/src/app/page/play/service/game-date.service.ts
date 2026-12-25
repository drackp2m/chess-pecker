import { Injectable, computed, inject } from '@angular/core';
import type { PgnHeaders } from '@chesspecker/chess';

import { LanguageService } from '@app/service/language.service';
import { ClockText } from '@app/util/clock-text';
import { PgnHeader } from '@app/util/pgn-header';

@Injectable({
	providedIn: 'root',
})
export class GameDateService {
	private readonly language = inject(LanguageService);

	private readonly formatter = computed(
		() => new Intl.DateTimeFormat(this.language.selectedLanguage(), { dateStyle: 'medium' }),
	);

	private readonly momentFormatter = computed(
		() =>
			new Intl.DateTimeFormat(this.language.selectedLanguage(), {
				dateStyle: 'medium',
				timeStyle: 'short',
			}),
	);

	private readonly dayFormatter = computed(
		() =>
			new Intl.DateTimeFormat(this.language.selectedLanguage(), {
				dateStyle: 'medium',
				timeZone: 'UTC',
			}),
	);

	moment(date: Date): string {
		return this.momentFormatter().format(date);
	}

	lasting(ms: number): string {
		return ClockText.lasting(ms)
			.map(({ unit, value }) =>
				new Intl.NumberFormat(this.language.selectedLanguage(), {
					style: 'unit',
					unit,
					unitDisplay: 'narrow',
				}).format(value),
			)
			.join(' ');
	}

	describe(headers: PgnHeaders | undefined, fallback: Date): string {
		const day = PgnHeader.dayOf(headers ?? {});

		return undefined === day ? this.formatter().format(fallback) : this.dayFormatter().format(day);
	}
}
