import { Component, computed, input } from '@angular/core';
import { timeControlLabel } from '@chesspecker/api-definitions';

import { I18nPipe } from '@app/pipe/i18n.pipe';
import { TimeControlText } from '@app/util/time-control-text';

@Component({
	selector: 'app-time-control',
	templateUrl: './time-control.component.html',
	imports: [I18nPipe],
})
export class TimeControlComponent {
	readonly value = input.required<string>();

	readonly label = computed(() => timeControlLabel(this.value()));
	readonly time = computed(() => TimeControlText.time(this.value()));
	readonly bonus = computed(() => TimeControlText.bonus(this.value()));
}
