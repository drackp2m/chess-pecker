import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { LanguageService } from '@app/service/language.service';
import { Async } from '@app/util/async';

export const SPLASH_WAIT_MS = 800;

@Injectable({
	providedIn: 'root',
})
export class PrepareSplashUseCase {
	private readonly languageService = inject(LanguageService);
	private readonly transloco = inject(TranslocoService);

	async execute(): Promise<void> {
		await Async.within(this.loadTexts(), SPLASH_WAIT_MS);
	}

	private async loadTexts(): Promise<void> {
		await this.languageService.whenSettled;

		try {
			await firstValueFrom(this.transloco.load(this.languageService.selectedLanguage()));
		} catch (error: unknown) {
			console.error('Could not load the texts of the splash screen', error);
		}
	}
}
