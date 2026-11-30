import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ModalStore } from '@app/store/modal.store';
import {
	ConfirmLocalDataDiscardUseCase,
	DiscardContext,
} from '@app/use-case/confirm-local-data-discard.use-case';
import { HasUnsavedWorkUseCase } from '@app/use-case/has-unsaved-work.use-case';

interface Options {
	readonly hasUnsaved?: boolean;
	readonly answer?: boolean;
}

const LOGGING_IN: DiscardContext = { action: 'login', owner: undefined };

function configure(options: Options = {}) {
	const hasUnsavedWork = {
		execute: vi.fn(() => Promise.resolve(options.hasUnsaved ?? false)),
	};
	const modalStore = {
		open: vi.fn(() =>
			Promise.resolve({
				instance: { onClose$: of(options.answer ?? false) },
				setInput: vi.fn((_name: string, _value: unknown) => undefined),
			}),
		),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: HasUnsavedWorkUseCase, useValue: hasUnsavedWork },
			{ provide: ModalStore, useValue: modalStore },
		],
	});

	return { modalStore, confirm: TestBed.inject(ConfirmLocalDataDiscardUseCase) };
}

describe('ConfirmLocalDataDiscardUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('reports the refusal back so the caller can stop', async () => {
		const { confirm } = configure({ hasUnsaved: true, answer: false });

		expect(await confirm.execute(LOGGING_IN)).toBe(false);
	});

	it('goes ahead without asking when there is nothing to lose', async () => {
		const { confirm, modalStore } = configure();

		expect(await confirm.execute(LOGGING_IN)).toBe(true);
		expect(modalStore.open).not.toHaveBeenCalled();
	});

	it('asks before dropping work that exists only here', async () => {
		const { confirm, modalStore } = configure({ hasUnsaved: true, answer: true });

		expect(await confirm.execute(LOGGING_IN)).toBe(true);
		expect(modalStore.open).toHaveBeenCalledTimes(1);
	});

	it('tells the warning what is being done and whose the device is', async () => {
		const { confirm, modalStore } = configure({ hasUnsaved: true, answer: true });

		await confirm.execute({ action: 'register', owner: { uuid: 'uuid-ada', username: 'ada' } });

		const modal = await modalStore.open.mock.results[0]?.value;

		expect(modal?.setInput).toHaveBeenCalledWith('action', 'register');
		expect(modal?.setInput).toHaveBeenCalledWith('owner', 'ada');
	});
});
