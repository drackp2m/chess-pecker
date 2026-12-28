import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SelectNativeAdapter } from '@app/directive/select/select-native-adapter';
import { SelectStore } from '@app/directive/select/select.store';

function selectWith(options: readonly HTMLOptionElement[]): HTMLSelectElement {
	const select = document.createElement('select');

	select.append(...options);

	return select;
}

function offeredBy(select: HTMLSelectElement): readonly string[] {
	const store = TestBed.inject(SelectStore);

	new SelectNativeAdapter(select).ensurePlaceholder('Selecciona');
	store.setOptionsFromSelect(select);

	return store.visibleOptions().map((option) => option.value);
}

describe('the placeholder of a select', () => {
	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [SelectStore] });
	});

	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('stays in the native select without being offered in the list', () => {
		const select = selectWith([new Option('Amarillo', 'yellow'), new Option('Verde', 'green')]);

		expect(offeredBy(select)).toEqual(['yellow', 'green']);
		expect([...select.options].map((option) => option.value)).toEqual(['', 'yellow', 'green']);
	});

	it('leaves an empty option of the page in the list', () => {
		const select = selectWith([new Option('Ninguno', ''), new Option('Verde', 'green')]);

		expect(offeredBy(select)).toEqual(['', 'green']);
	});
});
