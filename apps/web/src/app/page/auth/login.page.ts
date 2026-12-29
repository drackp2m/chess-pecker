import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { ButtonDirective } from '@app/directive/button.directive';
import { InputDirective } from '@app/directive/input.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { SessionStore } from '@app/store/session.store';
import { LoginUseCase } from '@app/use-case/login.use-case';

@Component({
	templateUrl: './login.page.html',
	styleUrl: './auth.page.scss',
	imports: [
		PanelComponent,
		NoticeComponent,
		ReactiveFormsModule,
		InputDirective,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('auth')],
})
export class LoginPage {
	protected readonly I18n = I18n;

	readonly form = new FormGroup({
		username: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
		password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
	});

	private readonly sessionStore = inject(SessionStore);
	private readonly loginUseCase = inject(LoginUseCase);
	private readonly router = inject(Router);

	readonly error = this.sessionStore.error;
	readonly isSubmitting = this.sessionStore.isSubmitting;

	constructor() {
		this.sessionStore.clearError();
	}

	submit(): void {
		void this.login();
	}

	private async login(): Promise<void> {
		if (this.form.invalid) {
			this.form.markAllAsTouched();

			return;
		}

		const succeeded = await this.loginUseCase.execute(this.form.getRawValue());

		if (succeeded) {
			await this.router.navigate(['/']);
		}
	}
}
