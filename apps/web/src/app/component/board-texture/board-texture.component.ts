import {
	Component,
	ElementRef,
	Injector,
	afterRenderEffect,
	computed,
	inject,
	input,
	linkedSignal,
	viewChild,
} from '@angular/core';
import { BOARD_SIZE, ChessSquare, PieceColor } from '@chesspecker/chess';

import { BOARD_MATERIAL, BoardMaterial } from '@app/definition/board-material.constant';
import { BoardAppearanceService } from '@app/service/board-appearance.service';
import { BoardPainterService } from '@app/service/board-painter.service';
import { ThemeService } from '@app/service/theme.service';
import { randomBoardSeed } from '@app/util/board-seed';
import { BoardScene } from '@app/util/board-stage';
import { TextureWindow, finishOf, textureLayout } from '@app/util/board-texture';
import { elementHeight, elementWidth } from '@app/util/element-size';

const UNIT = 100;
const MAX_RATIO = 3;
const MAX_SAMPLES = 4;
const SHARP_SQUARE = 160;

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

	protected readonly painter = inject(BoardPainterService);
	private readonly appearance = inject(BoardAppearanceService);
	private readonly injector = inject(Injector);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

	private readonly width = elementWidth(() => this.host);
	private readonly height = elementHeight(() => this.host);
	private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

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

	private readonly windows = computed<readonly TextureWindow[]>(() => {
		const material = this.material();

		return undefined === material
			? []
			: textureLayout(material, this.seed(), this.appearance.isPatternWhole());
	});

	readonly scene = computed<Omit<BoardScene, 'squareColor'> | undefined>(() => {
		const material = this.material();

		if (undefined === material || 0 === this.width() || 0 === this.height()) {
			return undefined;
		}

		const ratio = Math.min(window.devicePixelRatio, MAX_RATIO);
		const width = Math.round(this.width() * ratio);

		return {
			material,
			windows: this.windows(),
			seed: this.seed(),
			firstRow: this.firstRow(),
			width,
			height: Math.round(this.height() * ratio),
			samples: samplesOf(width / BOARD_SIZE),
		};
	});

	readonly cells = computed<readonly TextureCell[]>(() => {
		const material = this.material();

		if (undefined === material) {
			return [];
		}

		return this.windows()
			.map((view, index) => describeCell(material, view, index))
			.slice(this.firstRow() * BOARD_SIZE);
	});

	constructor() {
		afterRenderEffect(() => {
			const canvas = this.canvas()?.nativeElement;
			const scene = this.scene();

			if (undefined !== canvas && undefined !== scene) {
				this.painter.paint(canvas, { ...scene, squareColor: this.squareColorOf(canvas) });
			}
		});
	}

	private squareColorOf(canvas: HTMLCanvasElement): string {
		this.injector.get(ThemeService).activeTheme();
		this.appearance.boardColor();

		return getComputedStyle(canvas).color;
	}
}

function samplesOf(squarePixels: number): number {
	return Math.min(MAX_SAMPLES, Math.max(1, Math.ceil(SHARP_SQUARE / squarePixels)));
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
