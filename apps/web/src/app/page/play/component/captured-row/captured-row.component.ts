import { Component, computed, inject, input } from '@angular/core';
import type { PieceColor } from '@chesspecker/chess';

import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';
import { I18n } from '@app/i18n';
import { capturedBy, materialOf } from '@app/page/play/component/match-analysis/captured-pieces';
import { MatchStore } from '@app/page/play/store/match.store';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { PIECE_LABEL_KEY } from '@app/util/chess/piece-label';

@Component({
	selector: 'app-captured-row',
	templateUrl: './captured-row.component.html',
	styleUrl: './captured-row.component.scss',
	imports: [ChessPieceComponent, I18nPipe],
})
export class CapturedRowComponent {
	protected readonly I18n = I18n;

	protected readonly PIECE_LABEL_KEY = PIECE_LABEL_KEY;

	readonly side = input.required<'top' | 'bottom'>();

	private readonly store = inject(MatchStore);

	private readonly color = computed(() => {
		const orientation = this.store.orientation();

		return 'bottom' === this.side() ? orientation : opposite(orientation);
	});

	readonly rival = computed(() => opposite(this.color()));

	readonly captured = computed(() => capturedBy(this.store.history(), this.color()));

	readonly advantage = computed(() => {
		const taken = materialOf(this.captured());
		const lost = materialOf(capturedBy(this.store.history(), this.rival()));

		return taken > lost ? taken - lost : undefined;
	});
}

function opposite(color: PieceColor): PieceColor {
	return 'white' === color ? 'black' : 'white';
}
