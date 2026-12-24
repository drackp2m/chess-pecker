import { Component, inject } from '@angular/core';

import { ButtonDirective } from '@app/directive/button.directive';
import { I18n } from '@app/i18n';
import { LiveMatchService } from '@app/page/play/service/live-match.service';
import { I18nPipe } from '@app/pipe/i18n.pipe';

@Component({
	selector: 'app-live-notice',
	templateUrl: './live-notice.component.html',
	styleUrl: './live-notice.component.scss',
	imports: [ButtonDirective, I18nPipe],
})
export class LiveNoticeComponent {
	protected readonly I18n = I18n;

	readonly match = inject(LiveMatchService);
}
