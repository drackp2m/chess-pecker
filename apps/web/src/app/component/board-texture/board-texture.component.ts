import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { BOARD_SIZE, ChessSquare, PieceColor } from '@chesspecker/chess';

import { BOARD_MATERIAL, BoardMaterial } from '@app/definition/board-material.constant';
import { BoardAppearanceService } from '@app/service/board-appearance.service';
import { randomBoardSeed } from '@app/util/board-seed';
import { TextureWindow, finishOf, textureLayout } from '@app/util/board-texture';

const UNIT = 100;

interface TextureCell {
	readonly index: number;
	readonly x: number;
	readonly y: number;
	readonly src: string;
	readonly size: number;
	readonly strength: number;
	readonly transform: string;
}

@Component({
	selector: 'app-board-texture',
	templateUrl: './board-texture.component.html',
	styleUrl: './board-texture.component.scss',
	host: {
		'[class.flipped]': "'black' === orientation()",
		'[style.mix-blend-mode]': 'material()?.blend',
	},
})
export class BoardTextureComponent {
	protected readonly UNIT = UNIT;

	readonly orientation = input<PieceColor>('white');
	readonly firstRow = input(0);
	readonly gameSeed = input<number>();

	private readonly appearance = inject(BoardAppearanceService);

	private readonly loadSeed = linkedSignal({
		source: this.gameSeed,
		computation: () => randomBoardSeed(),
	});

	readonly material = computed(() => BOARD_MATERIAL[this.appearance.boardMaterial()]);

	readonly seed = computed(() => {
		switch (this.appearance.boardSeedMode()) {
			case 'fixed':
				return this.appearance.boardSeed();
			case 'game':
				return this.gameSeed() ?? this.appearance.boardSeed();
			case 'load':
				return this.loadSeed();
		}
	});

	readonly viewBox = computed(() => {
		const top = this.firstRow() * UNIT;
		const side = BOARD_SIZE * UNIT;

		return [0, top, side, side - top].join(' ');
	});

	readonly cells = computed<readonly TextureCell[]>(() => {
		const material = this.material();

		if (undefined === material) {
			return [];
		}

		return textureLayout(material, this.seed(), this.appearance.isPatternWhole())
			.map((view, index) => describeCell(material, view, index))
			.slice(this.firstRow() * BOARD_SIZE);
	});
}

function describeCell(material: BoardMaterial, view: TextureWindow, index: number): TextureCell {
	const { texture, strength } = finishOf(material, index);
	const centre = (UNIT / 2).toString();
	const left = (-view.x * UNIT).toString();
	const top = (-view.y * UNIT).toString();

	return {
		index,
		x: ChessSquare.fileOf(index) * UNIT,
		y: ChessSquare.rowOf(index) * UNIT,
		src: texture.src,
		size: texture.size * UNIT,
		strength,
		transform: `translate(${centre} ${centre}) rotate(${view.angle.toString()}) translate(${left} ${top})`,
	};
}
