import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

@Injectable()
export class StagePanel {
	readonly isOpen = signal(false);

	private readonly document = inject(DOCUMENT);
	private opener: HTMLElement | null = null;

	toggle(): void {
		if (this.isOpen()) {
			this.close();

			return;
		}

		const { activeElement } = this.document;

		this.opener = activeElement instanceof HTMLElement ? activeElement : null;
		this.isOpen.set(true);
	}

	close(): void {
		if (!this.isOpen()) {
			return;
		}

		this.isOpen.set(false);
		this.opener?.focus();
		this.opener = null;
	}
}
