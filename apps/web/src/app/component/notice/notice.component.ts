import { Component, input } from '@angular/core';

type NoticeTone = 'neutral' | 'accent' | 'danger';

@Component({
	selector: 'app-notice',
	templateUrl: './notice.component.html',
	styleUrl: './notice.component.scss',
	host: {
		'[attr.data-tone]': 'tone()',
	},
})
export class NoticeComponent {
	readonly tone = input<NoticeTone>('neutral');
}
