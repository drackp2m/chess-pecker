import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LanguageService } from '@app/service/language.service';
import { PrepareSplashUseCase, SPLASH_WAIT_MS } from '@app/use-case/prepare-splash.use-case';

function configure(whenSettled: Promise<void> = Promise.resolve()) {
	const load = vi.fn((_path: string) => of({}));

	TestBed.configureTestingModule({
		providers: [
			{ provide: TranslocoService, useValue: { load } },
			{ provide: LanguageService, useValue: { whenSettled, selectedLanguage: () => 'ca-ES' } },
		],
	});

	return { load, useCase: TestBed.inject(PrepareSplashUseCase) };
}

describe('PrepareSplashUseCase', () => {
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('stops waiting when the stored settings take too long', async () => {
		vi.useFakeTimers();

		const { load, useCase } = configure(new Promise(() => undefined));
		const prepared = useCase.execute();

		await vi.advanceTimersByTimeAsync(SPLASH_WAIT_MS);

		await expect(prepared).resolves.toBeUndefined();
		expect(load).not.toHaveBeenCalled();
	});

	it('goes on when the texts cannot be loaded', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { load, useCase } = configure();

		load.mockReturnValueOnce(throwError(() => new Error('offline')));

		await expect(useCase.execute()).resolves.toBeUndefined();
		expect(logged).toHaveBeenCalled();
	});

	it('loads the common texts in the language of the user', async () => {
		const { load, useCase } = configure();

		await useCase.execute();

		expect(load.mock.calls).toEqual([['ca-ES']]);
	});
});
