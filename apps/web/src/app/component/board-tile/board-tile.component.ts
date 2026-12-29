import { Component, input } from '@angular/core';

import { StaticChessBoardComponent } from '@app/component/static-chess-board/static-chess-board.component';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { hostNearViewport } from '@app/util/element-near-viewport';

@Component({
	selector: 'app-board-tile',
	templateUrl: './board-tile.component.html',
	styleUrl: './board-tile.component.scss',
	imports: [StaticChessBoardComponent, RouterLinkDirective],
})
export class BoardTileComponent {
	readonly link = input.required<string>();
	readonly heading = input.required<string>();
	readonly boardLabel = input.required<string>();
	readonly fen = input<string>();
	readonly firstMove = input<string>();
	readonly side = input<'turn' | 'rival'>('rival');

	protected readonly isNear = hostNearViewport();
}
