import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	CountUnsavedWorkUseCase,
	UnsavedWorkCount,
} from '@app/use-case/count-unsaved-work.use-case';
import { HasUnsavedWorkUseCase } from '@app/use-case/has-unsaved-work.use-case';

const NOTHING: UnsavedWorkCount = {
	training: 0,
	bookmark: 0,
	accountSetting: 0,
	game: 0,
	position: 0,
	library: 0,
};

function configure(count: () => Promise<UnsavedWorkCount>): HasUnsavedWorkUseCase {
	TestBed.configureTestingModule({
		providers: [{ provide: CountUnsavedWorkUseCase, useValue: { execute: count } }],
	});

	return TestBed.inject(HasUnsavedWorkUseCase);
}

describe('HasUnsavedWorkUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('says there is something to lose when it cannot count', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const hasUnsavedWork = configure(() => Promise.reject(new Error('database closed')));

		expect(await hasUnsavedWork.execute()).toBe(true);
		expect(logged).toHaveBeenCalled();
	});

	it('finds nothing to lose when every count is zero', async () => {
		expect(await configure(() => Promise.resolve(NOTHING)).execute()).toBe(false);
	});

	it('finds something to lose when a single count is not zero', async () => {
		expect(await configure(() => Promise.resolve({ ...NOTHING, library: 1 })).execute()).toBe(true);
	});
});
