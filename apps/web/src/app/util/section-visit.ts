import { effect, inject, untracked } from '@angular/core';

import type { SectionId } from '@app/definition/section.constant';
import { SectionDeckService } from '@app/service/section-deck.service';
import { PageLoadStore } from '@app/store/page-load.store';

export function onSectionVisit(section: SectionId, load: () => Promise<unknown>): void {
	const deck = inject(SectionDeckService);
	const pageLoad = inject(PageLoadStore);
	let isLoaded = false;

	effect(() => {
		const isActive = section === deck.active();

		if (!isActive && isLoaded) {
			return;
		}

		isLoaded = true;

		untracked(() => {
			const work = load();

			if (isActive) {
				void pageLoad.track(work);
			}
		});
	});
}
