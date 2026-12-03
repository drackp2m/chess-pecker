import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { UnsavedEntity } from '@app/definition/entity-policy.constant';
import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import {
	CountUnsavedWorkUseCase,
	UnsavedWorkCount,
} from '@app/use-case/count-unsaved-work.use-case';

const ITEM: Readonly<Record<UnsavedEntity, (count: number) => TranslationRef>> = {
	training: (count) => i18nRef(I18n.common.UNSAVED_WORK_TRAINING, { count }),
	bookmark: (count) => i18nRef(I18n.common.UNSAVED_WORK_BOOKMARK, { count }),
	accountSetting: (count) => i18nRef(I18n.common.UNSAVED_WORK_SETTING, { count }),
	game: (count) => i18nRef(I18n.common.UNSAVED_WORK_GAME, { count }),
	position: (count) => i18nRef(I18n.common.UNSAVED_WORK_POSITION, { count }),
	library: (count) => i18nRef(I18n.common.UNSAVED_WORK_LIBRARY, { count }),
};

const ENTITIES = Object.keys(ITEM) as readonly UnsavedEntity[];

@Component({
	selector: 'app-unsaved-work-list',
	templateUrl: './unsaved-work-list.component.html',
	imports: [I18nPipe],
})
export class UnsavedWorkListComponent implements OnInit {
	private readonly countUnsavedWorkUseCase = inject(CountUnsavedWorkUseCase);

	private readonly counts = signal<UnsavedWorkCount | null>(null);

	readonly items = computed((): readonly TranslationRef[] => {
		const counts = this.counts();

		if (null === counts) {
			return [];
		}

		return ENTITIES.filter((entity) => 0 < counts[entity]).map((entity) =>
			ITEM[entity](counts[entity]),
		);
	});

	ngOnInit(): void {
		void this.count();
	}

	private async count(): Promise<void> {
		try {
			this.counts.set(await this.countUnsavedWorkUseCase.execute());
		} catch (error) {
			console.error('Could not count what this device would lose', error);
		}
	}
}
