export function settleTransitions(element: HTMLElement): void {
	if (element.classList.contains('settled')) {
		return;
	}

	element.getBoundingClientRect();
	element.classList.add('settled');
}
