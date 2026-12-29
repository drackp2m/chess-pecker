import { Component, inject } from '@angular/core';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { ButtonDirective } from '@app/directive/button.directive';
import { I18n } from '@app/i18n';
import { LiveUndoService } from '@app/page/play/service/live-undo.service';
import { I18nPipe } from '@app/pipe/i18n.pipe';

@Component({
	selector: 'app-undo-notice',
	templateUrl: './undo-notice.component.html',
	styleUrl: './undo-notice.component.scss',
	imports: [NoticeComponent, ButtonDirective, I18nPipe],
})
export class UndoNoticeComponent {
	protected readonly I18n = I18n;

	readonly undo = inject(LiveUndoService);
}
