import { Injectable, effect, inject, signal } from '@angular/core';

import {
	BoardColorId,
	DEFAULT_BOARD_COLOR,
	normalizeBoardColor,
} from '@app/definition/board-color.constant';
import {
	DEFAULT_HIGHLIGHT_SHOWN,
	DEFAULT_MISTAKE_HIGHLIGHT,
	DEFAULT_MOVE_HIGHLIGHT,
	MistakeHighlightId,
	MoveHighlightId,
	normalizeHighlightShown,
	normalizeMistakeHighlight,
	normalizeMoveHighlight,
} from '@app/definition/board-highlight.constant';
import {
	BoardMaterialId,
	DEFAULT_BOARD_MATERIAL,
	DEFAULT_PATTERN_WHOLE,
	normalizeBoardMaterial,
	normalizePatternWhole,
} from '@app/definition/board-material.constant';
import {
	BoardSeedMode,
	DEFAULT_BOARD_SEED,
	DEFAULT_BOARD_SEED_MODE,
	normalizeBoardSeed,
	normalizeBoardSeedMode,
} from '@app/definition/board-seed.constant';
import { SettingTypeKey } from '@app/definition/model/setting/setting-type.enum';
import { SettingPayload } from '@app/definition/model/setting/setting-type.type';
import {
	DEFAULT_PIECE_MATERIAL,
	PieceMaterialId,
	normalizePieceMaterial,
} from '@app/definition/piece-material.constant';
import {
	DEFAULT_PIECE_SET,
	PieceSetId,
	normalizePieceSet,
} from '@app/definition/piece-set.constant';
import { Setting } from '@app/model/setting.model';
import { PieceShapeService } from '@app/service/piece-shape.service';
import { SettingStore } from '@app/store/setting.store';
import { randomBoardSeed } from '@app/util/board-seed';

@Injectable({
	providedIn: 'root',
})
export class BoardAppearanceService {
	private readonly settingStore = inject(SettingStore);
	private readonly pieceShape = inject(PieceShapeService);

	private readonly board = signal<BoardMaterialId>(DEFAULT_BOARD_MATERIAL);
	private readonly color = signal<BoardColorId>(DEFAULT_BOARD_COLOR);
	private readonly patternWhole = signal<boolean>(DEFAULT_PATTERN_WHOLE);
	private readonly seedMode = signal<BoardSeedMode>(DEFAULT_BOARD_SEED_MODE);
	private readonly seed = signal<number>(DEFAULT_BOARD_SEED);
	private readonly pieces = signal<PieceSetId>(DEFAULT_PIECE_SET);
	private readonly piece = signal<PieceMaterialId>(DEFAULT_PIECE_MATERIAL);
	private readonly highlightShown = signal<boolean>(DEFAULT_HIGHLIGHT_SHOWN);
	private readonly move = signal<MoveHighlightId>(DEFAULT_MOVE_HIGHLIGHT);
	private readonly mistake = signal<MistakeHighlightId>(DEFAULT_MISTAKE_HIGHLIGHT);

	readonly boardMaterial = this.board.asReadonly();
	readonly boardColor = this.color.asReadonly();
	readonly isPatternWhole = this.patternWhole.asReadonly();
	readonly boardSeedMode = this.seedMode.asReadonly();
	readonly boardSeed = this.seed.asReadonly();
	readonly pieceSet = this.pieces.asReadonly();
	readonly pieceMaterial = this.piece.asReadonly();
	readonly isHighlightShown = this.highlightShown.asReadonly();
	readonly moveHighlight = this.move.asReadonly();
	readonly mistakeHighlight = this.mistake.asReadonly();

	constructor() {
		effect(() => {
			const settings = this.settingStore.arrived();

			if (null === settings) {
				return;
			}

			this.board.set(normalizeBoardMaterial(this.read('BOARD_MATERIAL', settings)));
			this.color.set(normalizeBoardColor(this.read('BOARD_COLOR', settings)));
			this.patternWhole.set(normalizePatternWhole(this.read('BOARD_PATTERN_WHOLE', settings)));
			this.seedMode.set(normalizeBoardSeedMode(this.read('BOARD_SEED_MODE', settings)));
			this.seed.set(normalizeBoardSeed(this.read('BOARD_SEED', settings)));
			this.pieces.set(normalizePieceSet(this.read('PIECE_SET', settings)));
			this.piece.set(normalizePieceMaterial(this.read('PIECE_MATERIAL', settings)));
			this.highlightShown.set(normalizeHighlightShown(this.read('BOARD_HIGHLIGHT', settings)));
			this.move.set(normalizeMoveHighlight(this.read('MOVE_HIGHLIGHT', settings)));
			this.mistake.set(normalizeMistakeHighlight(this.read('MISTAKE_HIGHLIGHT', settings)));
		});

		effect(() => {
			const root = document.documentElement;

			root.setAttribute('data-board-material', this.board());
			root.setAttribute('data-board-color', this.color());
			root.setAttribute('data-piece-material', this.piece());
			root.setAttribute('data-board-highlight', this.highlightShown() ? 'on' : 'off');
		});

		effect(() => {
			void this.pieceShape.use(this.pieces());
		});
	}

	updateBoardMaterial(material: BoardMaterialId): void {
		this.board.set(material);
		this.store('BOARD_MATERIAL', material);
	}

	updateBoardColor(color: BoardColorId): void {
		this.color.set(color);
		this.store('BOARD_COLOR', color);
	}

	updatePatternWhole(isWhole: boolean): void {
		this.patternWhole.set(isWhole);
		this.store('BOARD_PATTERN_WHOLE', isWhole);
	}

	updateBoardSeedMode(mode: BoardSeedMode): void {
		this.seedMode.set(mode);
		this.store('BOARD_SEED_MODE', mode);
	}

	shuffleBoard(): void {
		const seed = randomBoardSeed();

		this.seed.set(seed);
		this.store('BOARD_SEED', seed);
	}

	updatePieceSet(set: PieceSetId): void {
		this.pieces.set(set);
		this.store('PIECE_SET', set);
	}

	updatePieceMaterial(material: PieceMaterialId): void {
		this.piece.set(material);
		this.store('PIECE_MATERIAL', material);
	}

	updateHighlightShown(isShown: boolean): void {
		this.highlightShown.set(isShown);
		this.store('BOARD_HIGHLIGHT', isShown);
	}

	updateMoveHighlight(highlight: MoveHighlightId): void {
		this.move.set(highlight);
		this.store('MOVE_HIGHLIGHT', highlight);
	}

	updateMistakeHighlight(highlight: MistakeHighlightId): void {
		this.mistake.set(highlight);
		this.store('MISTAKE_HIGHLIGHT', highlight);
	}

	private store<K extends SettingTypeKey>(type: K, payload: SettingPayload[K]): void {
		const stored = this.settingStore.settingEntities().find((setting) => type === setting.type);

		this.settingStore.save(stored?.with({ payload }) ?? new Setting({ type, payload }));
	}

	private read(type: SettingTypeKey, settings: readonly Setting[]): unknown {
		return settings.find((setting) => type === setting.type)?.payload;
	}
}
