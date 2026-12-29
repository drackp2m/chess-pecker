import { Component, inject } from '@angular/core';

import { StagePanel } from '@app/component/board-stage/stage-panel';
import { ButtonDirective } from '@app/directive/button.directive';
import { I18n } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';

@Component({
	selector: 'app-stage-toggle',
	templateUrl: './stage-toggle.component.html',
	styleUrl: './stage-toggle.component.scss',
	imports: [ButtonDirective, I18nPipe],
})
export class StageToggleComponent {
	protected readonly I18n = I18n;

	readonly panel = inject(StagePanel);
}
