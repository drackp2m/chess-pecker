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
import { BoardHighlightService } from '@app/service/board-highlight.service';
import { BoardPainterService } from '@app/service/board-painter.service';
import { ThemeService } from '@app/service/theme.service';
import { BoardMarks, changedSquares } from '@app/util/board-mark';
import { randomBoardSeed } from '@app/util/board-seed';
import { BoardScene } from '@app/util/board-stage';
import { TextureWindow, finishOf, textureLayout } from '@app/util/board-texture';
import { elementHeight, elementWidth } from '@app/util/element-size';

type BoardLayout = Omit<BoardScene, 'colors' | 'marks'>;

const UNIT = 100;
const MAX_RATIO = 3;
const MAX_SAMPLES = 4;
const SHARP_SQUARE = 160;

const NO_MARKS: BoardMarks = new Map();

interface PaintedBoard {
	readonly canvas: HTMLCanvasElement;
	readonly layout: BoardLayout;
	readonly look: string;
	readonly marks: BoardMarks;
}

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
	readonly marks = input<BoardMarks>(NO_MARKS);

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

	readonly layout = computed<BoardLayout | undefined>(() => {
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

	private painted: PaintedBoard | undefined;

	constructor() {
		afterRenderEffect(() => {
			const canvas = this.canvas()?.nativeElement;
			const layout = this.layout();

			if (undefined !== canvas && undefined !== layout) {
				this.paint(canvas, layout);
			}
		});
	}

	private paint(canvas: HTMLCanvasElement, layout: BoardLayout): void {
		const colors = this.colorsOf(canvas);
		const marks = this.appearance.isHighlightShown() ? this.marks() : NO_MARKS;
		const board = { canvas, layout, look: colors.join('|'), marks };
		const stale = staleSquares(this.painted, board);

		this.painted = board;

		if (0 !== stale?.length) {
			this.painter.paint(canvas, { ...layout, colors, marks }, stale);
		}
	}

	private colorsOf(canvas: HTMLCanvasElement): BoardScene['colors'] {
		this.injector.get(ThemeService).activeTheme();
		this.appearance.boardColor();

		const marks = this.injector.get(BoardHighlightService).colors();

		return [getComputedStyle(canvas).color, ...marks];
	}
}

function staleSquares(
	before: PaintedBoard | undefined,
	after: PaintedBoard,
): readonly number[] | undefined {
	const isKept =
		before?.canvas === after.canvas && before.layout === after.layout && before.look === after.look;

	return isKept ? changedSquares(before.marks, after.marks) : undefined;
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
