import { afterEach, describe, expect, it, vi } from 'vitest';

import { redrawCaret } from '@app/util/redraw-caret';

function focusedInput(value: string): HTMLInputElement {
	const input = document.createElement('input');

	input.type = 'text';
	input.value = value;
	document.body.append(input);
	input.focus();

	return input;
}

describe('redrawCaret', () => {
	afterEach(() => {
		document.body.replaceChildren();
	});

	it('leaves alone a field without the focus', () => {
		const input = focusedInput('Madrid');
		const move = vi.spyOn(input, 'setSelectionRange');

		input.blur();
		redrawCaret(input);

		expect(move).not.toHaveBeenCalled();
	});

	it('keeps an empty field empty and tells nobody', () => {
		const input = focusedInput('');
		const onInput = vi.fn();

		input.addEventListener('input', onInput);
		redrawCaret(input);

		expect(input.value).toBe('');
		expect(onInput).not.toHaveBeenCalled();
	});

	it('moves the caret away and back to where it was', () => {
		const input = focusedInput('Madrid');

		input.setSelectionRange(2, 4);

		const move = vi.spyOn(input, 'setSelectionRange');

		redrawCaret(input);

		expect(move).toHaveBeenCalledTimes(2);
		expect([input.selectionStart, input.selectionEnd]).toEqual([2, 4]);
	});
});
