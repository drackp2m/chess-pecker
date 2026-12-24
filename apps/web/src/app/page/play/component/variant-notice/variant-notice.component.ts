import { Component, inject } from '@angular/core';

import { ButtonDirective } from '@app/directive/button.directive';
import { I18n } from '@app/i18n';
import { LiveVariantService } from '@app/page/play/service/live-variant.service';
import { I18nPipe } from '@app/pipe/i18n.pipe';

@Component({
	selector: 'app-variant-notice',
	templateUrl: './variant-notice.component.html',
	styleUrl: './variant-notice.component.scss',
	imports: [ButtonDirective, I18nPipe],
})
export class VariantNoticeComponent {
	protected readonly I18n = I18n;

	readonly variant = inject(LiveVariantService);
}
