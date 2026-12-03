import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UnsavedWorkListComponent } from '@app/component/unsaved-work-list/unsaved-work-list.component';
import { I18n } from '@app/i18n';
import { provideTestingI18n } from '@app/testing/i18n.harness';
import {
	CountUnsavedWorkUseCase,
	UnsavedWorkCount,
} from '@app/use-case/count-unsaved-work.use-case';

const NOTHING: UnsavedWorkCount = {
	training: 0,
	bookmark: 0,
	accountSetting: 0,
	game: 0,
	position: 0,
	library: 0,
};

function nextTask(): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(() => {
			resolve();
		}, 0);
	});
}

async function render(count: () => Promise<UnsavedWorkCount>) {
	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			{ provide: CountUnsavedWorkUseCase, useValue: { execute: vi.fn(count) } },
		],
	});

	const fixture = TestBed.createComponent(UnsavedWorkListComponent);

	fixture.detectChanges();
	await nextTask();
	fixture.detectChanges();

	const element = fixture.nativeElement as HTMLElement;

	return [...element.querySelectorAll('li')].map((item) => item.textContent);
}

describe('UnsavedWorkListComponent', () => {
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('shows nothing when the device cannot be counted', async () => {
		expect(await render(() => Promise.reject(new Error('database closed')))).toEqual([]);
	});

	it('shows nothing when the device would lose nothing', async () => {
		expect(await render(() => Promise.resolve(NOTHING))).toEqual([]);
	});

	it('names only what the device would lose', async () => {
		const items = await render(() => Promise.resolve({ ...NOTHING, accountSetting: 2 }));

		expect(items).toEqual([I18n.common.UNSAVED_WORK_SETTING]);
	});

	it('names everything the device would lose, one line each', async () => {
		const items = await render(() =>
			Promise.resolve({
				training: 3,
				bookmark: 1,
				accountSetting: 2,
				game: 1,
				position: 2,
				library: 1,
			}),
		);

		expect(items).toEqual([
			I18n.common.UNSAVED_WORK_TRAINING,
			I18n.common.UNSAVED_WORK_BOOKMARK,
			I18n.common.UNSAVED_WORK_SETTING,
			I18n.common.UNSAVED_WORK_GAME,
			I18n.common.UNSAVED_WORK_POSITION,
			I18n.common.UNSAVED_WORK_LIBRARY,
		]);
	});
});
