import { Directive, inject } from '@angular/core';

import { StagePanel } from '@app/component/board-stage/stage-panel';

@Directive({
	selector: '[appStageDismiss]',
	host: {
		'(click)': 'panel.close()',
	},
})
export class StageDismissDirective {
	protected readonly panel = inject(StagePanel);
}
