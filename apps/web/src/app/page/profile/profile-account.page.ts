import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { ButtonDirective } from '@app/directive/button.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { ProfilePrivacyComponent } from '@app/page/profile/component/profile-privacy/profile-privacy.component';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { SessionStore } from '@app/store/session.store';
import { LogoutUseCase } from '@app/use-case/logout.use-case';

@Component({
	templateUrl: './profile-account.page.html',
	imports: [NoticeComponent, PanelComponent, ProfilePrivacyComponent, ButtonDirective, I18nPipe],
	providers: [provideI18nScope('profile', 'match')],
})
export class ProfileAccountPage {
	protected readonly I18n = I18n;

	readonly session = inject(SessionStore);

	private readonly logoutUseCase = inject(LogoutUseCase);
	private readonly router = inject(Router);

	logout(): void {
		void this.logoutAndLeave();
	}

	private async logoutAndLeave(): Promise<void> {
		if (await this.logoutUseCase.execute()) {
			await this.router.navigateByUrl('/profile');
		}
	}
}
