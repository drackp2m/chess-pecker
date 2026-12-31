export function redrawCaret(element: Element | null | undefined): void {
	if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement)) {
		return;
	}

	const { selectionStart, selectionEnd, value } = element;

	if (element !== document.activeElement || null === selectionStart || null === selectionEnd) {
		return;
	}

	if ('' === value) {
		element.value = ' ';
		element.value = '';

		return;
	}

	const elsewhere = 0 === selectionStart ? value.length : 0;

	element.setSelectionRange(elsewhere, elsewhere);
	element.setSelectionRange(selectionStart, selectionEnd);
}
