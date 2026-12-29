import { Component, computed, input } from '@angular/core';

import { I18n } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';

export type SkeletonShape = 'text' | 'rows' | 'tiles' | 'board';

const BLOCK_COUNT = {
	text: 3,
	rows: 4,
	tiles: 8,
	board: 1,
} as const satisfies Record<SkeletonShape, number>;

@Component({
	selector: 'app-skeleton',
	templateUrl: './skeleton.component.html',
	styleUrl: './skeleton.component.scss',
	imports: [I18nPipe],
	host: {
		role: 'status',
		'[attr.data-shape]': 'shape()',
	},
})
export class SkeletonComponent {
	protected readonly I18n = I18n;

	readonly shape = input<SkeletonShape>('text');

	protected readonly blocks = computed(() =>
		Array.from({ length: BLOCK_COUNT[this.shape()] }, (_unused, index) => index),
	);
}
