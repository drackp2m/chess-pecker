import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18N_SCOPES } from '@app/i18n';
import { LanguageService } from '@app/service/language.service';
import { PreloadTranslationsUseCase } from '@app/use-case/preload-translations.use-case';

function configure(whenSettled: Promise<void> = Promise.resolve()) {
	const load = vi.fn((_path: string) => of({}));

	TestBed.configureTestingModule({
		providers: [
			{ provide: TranslocoService, useValue: { load } },
			{ provide: LanguageService, useValue: { whenSettled, selectedLanguage: () => 'ca-ES' } },
		],
	});

	return { load, useCase: TestBed.inject(PreloadTranslationsUseCase) };
}

describe('PreloadTranslationsUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('waits until the language of the user is known', () => {
		const { load, useCase } = configure(new Promise(() => undefined));

		void useCase.execute();

		expect(load).not.toHaveBeenCalled();
	});

	it('goes on when a scope cannot be fetched', async () => {
		const { load, useCase } = configure();

		load.mockReturnValueOnce(throwError(() => new Error('offline')));

		await expect(useCase.execute()).resolves.toBeUndefined();
		expect(load).toHaveBeenCalledTimes(I18N_SCOPES.length);
	});

	it('fetches every scope in the language of the user', async () => {
		const { load, useCase } = configure();

		await useCase.execute();

		expect(load.mock.calls.map(([path]) => path)).toEqual(
			I18N_SCOPES.map((scope) => `${scope}/ca-ES`),
		);
	});
});
