import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { I18N_SCOPES } from '@app/i18n';
import { LanguageService } from '@app/service/language.service';

@Injectable({
	providedIn: 'root',
})
export class PreloadTranslationsUseCase {
	private readonly languageService = inject(LanguageService);
	private readonly transloco = inject(TranslocoService);

	async execute(): Promise<void> {
		await this.languageService.whenSettled;

		const language = this.languageService.selectedLanguage();

		await Promise.allSettled(
			I18N_SCOPES.map((scope) => firstValueFrom(this.transloco.load(`${scope}/${language}`))),
		);
	}
}
