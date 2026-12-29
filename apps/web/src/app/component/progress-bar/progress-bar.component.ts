import { Component, computed, input } from '@angular/core';

const FULL = 100;

@Component({
	selector: 'app-progress-bar',
	templateUrl: './progress-bar.component.html',
	styleUrl: './progress-bar.component.scss',
	host: {
		role: 'progressbar',
		'aria-valuemin': '0',
		'aria-valuemax': '100',
		'[attr.aria-label]': 'label()',
		'[attr.aria-valuenow]': 'percentage()',
	},
})
export class ProgressBarComponent {
	readonly value = input.required<number>();
	readonly total = input.required<number>();
	readonly label = input.required<string>();

	readonly percentage = computed(() => {
		const total = this.total();

		return 0 >= total ? 0 : Math.min(FULL, Math.max(0, Math.round((this.value() / total) * FULL)));
	});
}
