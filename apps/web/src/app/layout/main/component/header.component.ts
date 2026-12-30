import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

import { SvgComponent } from '@app/component/svg/svg.component';
import { SyncIndicatorComponent } from '@app/component/sync-indicator/sync-indicator.component';
import { I18n } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { HeaderService } from '@app/service/header.service';

@Component({
	selector: 'app-header',
	templateUrl: './header.component.html',
	styleUrl: './header.component.scss',
	imports: [SvgComponent, SyncIndicatorComponent, I18nPipe],
})
export class HeaderComponent {
	protected readonly I18n = I18n;

	private readonly router = inject(Router);
	private readonly headerService = inject(HeaderService);

	readonly titleKey = this.headerService.titleKey;

	readonly backLink = this.headerService.backLink;

	goBack(link: string) {
		void this.router.navigateByUrl(link);
	}
}
