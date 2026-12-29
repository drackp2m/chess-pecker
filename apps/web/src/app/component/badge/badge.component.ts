import { Component, input } from '@angular/core';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'danger';

@Component({
	selector: 'app-badge',
	templateUrl: './badge.component.html',
	styleUrl: './badge.component.scss',
	host: {
		'[attr.data-tone]': 'tone()',
	},
})
export class BadgeComponent {
	readonly tone = input<BadgeTone>('neutral');
}
