import { Component, input } from '@angular/core';

import { Check } from '@app/util/check';

type NoticeTone = 'neutral' | 'danger';

@Component({
	selector: 'app-notice',
	templateUrl: './notice.component.html',
	styleUrl: './notice.component.scss',
	host: {
		'[attr.data-tone]': 'tone()',
		'[class.flat]': 'flat()',
	},
})
export class NoticeComponent {
	readonly tone = input<NoticeTone>('neutral');
	readonly flat = input(false, { transform: Check.isFalseAsStringOrTrue });
}
