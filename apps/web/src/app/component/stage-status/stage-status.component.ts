import { Component, input } from '@angular/core';

import type { StageTone } from '@app/definition/stage-tone.type';

@Component({
	selector: 'app-stage-status',
	templateUrl: './stage-status.component.html',
	styleUrl: './stage-status.component.scss',
})
export class StageStatusComponent {
	readonly context = input('');
	readonly headline = input.required<string>();
	readonly tone = input<StageTone>('neutral');
}
