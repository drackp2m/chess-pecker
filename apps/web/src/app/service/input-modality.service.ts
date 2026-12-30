import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class InputModalityService {
	private readonly keyboardSignal = signal(false);

	readonly isKeyboard = this.keyboardSignal.asReadonly();

	constructor() {
		const document = inject(DOCUMENT);

		document.addEventListener(
			'keydown',
			(event) => {
				if (!event.metaKey && !event.ctrlKey && !event.altKey) {
					this.keyboardSignal.set(true);
				}
			},
			{ capture: true },
		);

		document.addEventListener(
			'pointerdown',
			() => {
				this.keyboardSignal.set(false);
			},
			{ capture: true },
		);
	}
}
