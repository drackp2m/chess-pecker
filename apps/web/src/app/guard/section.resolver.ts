import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';

import type { SectionId } from '@app/definition/section.constant';
import { SectionDeckService } from '@app/service/section-deck.service';

export function resolveSection(section: SectionId): ResolveFn<boolean> {
	return async () => {
		await inject(SectionDeckService).load(section);

		return true;
	};
}
