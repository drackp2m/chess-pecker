import { Component, computed, inject, input } from '@angular/core';
import { parseTimeControl, timeControlLabel } from '@chesspecker/api-definitions';

import { I18nService } from '@app/service/i18n.service';
import { TimeControlText } from '@app/util/time-control-text';

@Component({
	selector: 'app-time-control',
	templateUrl: './time-control.component.html',
})
export class TimeControlComponent {
	readonly value = input.required<string>();

	private readonly i18n = inject(I18nService);

	readonly words = computed(() =>
		[TimeControlText.time(this.value()), TimeControlText.bonus(this.value())]
			.filter((text) => undefined !== text)
			.map((text) => this.i18n.resolve(text))
			.join(', '),
	);

	readonly text = computed(() => {
		const isPerMove = 'move' === parseTimeControl(this.value())?.kind;

		return isPerMove && '' !== this.words() ? this.words() : timeControlLabel(this.value());
	});
}
