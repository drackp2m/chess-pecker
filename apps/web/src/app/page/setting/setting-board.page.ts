import { Component, computed, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

import { BoardDemoComponent } from '@app/component/board-demo/board-demo.component';
import { FieldComponent } from '@app/component/field/field.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { SegmentedControlComponent } from '@app/component/segmented-control/segmented-control.component';
import { ANALYSIS_DEPTHS, normalizeAnalysisDepth } from '@app/definition/analysis-preference.type';
import {
	MOVE_ANIMATIONS,
	MOVE_ANIMATION_LABEL,
	MoveAnimation,
} from '@app/definition/board-animation.type';
import {
	BOARD_COLORS,
	BOARD_COLOR_LABEL,
	BoardColorId,
} from '@app/definition/board-color.constant';
import {
	HIGHLIGHT_LABEL,
	HighlightId,
	MISTAKE_HIGHLIGHTS,
	MOVE_HIGHLIGHTS,
	MistakeHighlightId,
	MoveHighlightId,
} from '@app/definition/board-highlight.constant';
import { MOVE_INPUT_LABEL, buildMoveInputMethods } from '@app/definition/board-input.type';
import {
	BOARD_MATERIALS,
	BOARD_MATERIAL_LABEL,
	BoardMaterialId,
} from '@app/definition/board-material.constant';
import {
	BOARD_SEED_MODES,
	BOARD_SEED_MODE_LABEL,
	BoardSeedMode,
} from '@app/definition/board-seed.constant';
import {
	MOVE_SPEEDS,
	MOVE_SPEED_LABEL,
	MoveSpeed,
	SLIDE_DURATION,
	scaleForSpeed,
} from '@app/definition/move-speed.type';
import {
	PIECE_MATERIALS,
	PIECE_MATERIAL_LABEL,
	PieceMaterialId,
} from '@app/definition/piece-material.constant';
import { PIECE_SETS, PIECE_SET_LABEL, PieceSetId } from '@app/definition/piece-set.constant';
import { RadioCheckboxDirective } from '@app/directive/radio-checkbox/radio-checkbox.directive';
import { SegmentDirective } from '@app/directive/segment/segment.directive';
import { SelectDirective } from '@app/directive/select/select.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { AnalysisPreferenceService } from '@app/service/analysis-preference.service';
import { BoardAppearanceService } from '@app/service/board-appearance.service';
import { BoardHighlightService } from '@app/service/board-highlight.service';
import { BoardPreferenceService } from '@app/service/board-preference.service';
import { SoundService } from '@app/service/sound.service';
import { bindSetting } from '@app/util/setting-binding';

@Component({
	templateUrl: './setting-board.page.html',
	imports: [
		SegmentedControlComponent,
		FieldComponent,
		PanelComponent,
		ReactiveFormsModule,
		RadioCheckboxDirective,
		SelectDirective,
		BoardDemoComponent,
		SegmentDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('setting')],
})
export class SettingBoardPage {
	protected readonly I18n = I18n;

	readonly boardMaterials = BOARD_MATERIALS;
	readonly boardMaterialLabel = BOARD_MATERIAL_LABEL;
	readonly boardColors = BOARD_COLORS;
	readonly boardColorLabel = BOARD_COLOR_LABEL;
	readonly boardSeedModes = BOARD_SEED_MODES;
	readonly boardSeedModeLabel = BOARD_SEED_MODE_LABEL;
	readonly moveHighlights = MOVE_HIGHLIGHTS;
	readonly mistakeHighlights = MISTAKE_HIGHLIGHTS;
	readonly highlightLabel = HIGHLIGHT_LABEL;
	readonly pieceSets = PIECE_SETS;
	readonly pieceSetLabel = PIECE_SET_LABEL;
	readonly pieceMaterials = PIECE_MATERIALS;
	readonly pieceMaterialLabel = PIECE_MATERIAL_LABEL;
	readonly moveSpeeds = MOVE_SPEEDS;
	readonly speedLabel = MOVE_SPEED_LABEL;
	readonly moveAnimations = MOVE_ANIMATIONS;
	readonly animationLabel = MOVE_ANIMATION_LABEL;
	readonly inputLabel = MOVE_INPUT_LABEL;
	readonly analysisDepths = ANALYSIS_DEPTHS;

	protected readonly boardAppearance = inject(BoardAppearanceService);
	private readonly boardHighlight = inject(BoardHighlightService);
	private readonly boardPreference = inject(BoardPreferenceService);
	private readonly analysisPreference = inject(AnalysisPreferenceService);
	private readonly sound = inject(SoundService);

	private readonly analysisDepth = computed(() => String(this.analysisPreference.depth()));

	readonly replacements = this.boardHighlight.replacements;
	readonly hasReplacements = computed(() => 0 < Object.keys(this.replacements()).length);

	readonly form = new FormGroup({
		boardMaterial: new FormControl<BoardMaterialId>(this.boardAppearance.boardMaterial(), {
			nonNullable: true,
		}),
		boardColor: new FormControl<BoardColorId>(this.boardAppearance.boardColor(), {
			nonNullable: true,
			validators: [Validators.required],
		}),
		patternWhole: new FormControl<boolean>(this.boardAppearance.isPatternWhole(), {
			nonNullable: true,
		}),
		seedMode: new FormControl<BoardSeedMode>(this.boardAppearance.boardSeedMode(), {
			nonNullable: true,
		}),
		highlightShown: new FormControl<boolean>(this.boardAppearance.isHighlightShown(), {
			nonNullable: true,
		}),
		moveHighlight: new FormControl<MoveHighlightId>(this.boardAppearance.moveHighlight(), {
			nonNullable: true,
			validators: [Validators.required],
		}),
		mistakeHighlight: new FormControl<MistakeHighlightId>(this.boardAppearance.mistakeHighlight(), {
			nonNullable: true,
			validators: [Validators.required],
		}),
		pieceSet: new FormControl<PieceSetId>(this.boardAppearance.pieceSet(), {
			nonNullable: true,
		}),
		pieceMaterial: new FormControl<PieceMaterialId>(this.boardAppearance.pieceMaterial(), {
			nonNullable: true,
		}),
		moveSpeed: new FormControl<MoveSpeed>(this.boardPreference.moveSpeed(), {
			nonNullable: true,
			validators: [Validators.required],
		}),
		moveAnimation: new FormControl<MoveAnimation>(this.boardPreference.moveAnimation(), {
			nonNullable: true,
			validators: [Validators.required],
		}),
		moveInput: new FormGroup({
			click: new FormControl<boolean>(this.isMethodEnabled('click'), { nonNullable: true }),
			drag: new FormControl<boolean>(this.isMethodEnabled('drag'), { nonNullable: true }),
		}),
		moveLift: new FormControl<boolean>(this.boardPreference.moveLift(), { nonNullable: true }),
		sound: new FormControl<boolean>(this.sound.isEnabled(), { nonNullable: true }),
		analysisBar: new FormControl<boolean>(this.analysisPreference.isBarShown(), {
			nonNullable: true,
		}),
		analysisDepth: new FormControl<string>(this.analysisDepth(), {
			nonNullable: true,
			validators: [Validators.required],
		}),
	});

	// Mirrors both the stored value and the correction made when a selection would
	// otherwise leave the board with no way to move a piece.
	private readonly moveInput = computed(() => ({
		click: this.isMethodEnabled('click'),
		drag: this.isMethodEnabled('drag'),
	}));

	constructor() {
		this.bindAppearance();
		this.bindHighlights();
		this.bindBoard();
		this.bindAnalysis();
	}

	replacementOf(highlight: string): HighlightId | undefined {
		return this.replacements()[highlight as HighlightId];
	}

	labelOf(highlight: string): string {
		return HIGHLIGHT_LABEL[highlight as HighlightId];
	}

	slideDurationOf(speed: MoveSpeed): number {
		return scaleForSpeed(SLIDE_DURATION, speed);
	}

	private bindAppearance(): void {
		const { boardMaterial, boardColor, patternWhole, seedMode, pieceSet, pieceMaterial } =
			this.form.controls;

		bindSetting(boardMaterial, this.boardAppearance.boardMaterial, (material) => {
			this.boardAppearance.updateBoardMaterial(material);
		});

		bindSetting(boardColor, this.boardAppearance.boardColor, (color) => {
			this.boardAppearance.updateBoardColor(color);
		});

		bindSetting(patternWhole, this.boardAppearance.isPatternWhole, (isWhole) => {
			this.boardAppearance.updatePatternWhole(isWhole);
		});

		bindSetting(seedMode, this.boardAppearance.boardSeedMode, (mode) => {
			this.boardAppearance.updateBoardSeedMode(mode);
		});

		bindSetting(pieceSet, this.boardAppearance.pieceSet, (set) => {
			this.boardAppearance.updatePieceSet(set);
		});

		bindSetting(pieceMaterial, this.boardAppearance.pieceMaterial, (material) => {
			this.boardAppearance.updatePieceMaterial(material);
		});
	}

	private bindHighlights(): void {
		const { highlightShown, moveHighlight, mistakeHighlight } = this.form.controls;

		bindSetting(highlightShown, this.boardAppearance.isHighlightShown, (isShown) => {
			this.boardAppearance.updateHighlightShown(isShown);
		});

		bindSetting(moveHighlight, this.boardAppearance.moveHighlight, (highlight) => {
			this.boardAppearance.updateMoveHighlight(highlight);
		});

		bindSetting(mistakeHighlight, this.boardAppearance.mistakeHighlight, (highlight) => {
			this.boardAppearance.updateMistakeHighlight(highlight);
		});
	}

	private bindBoard(): void {
		bindSetting(this.form.controls.moveSpeed, this.boardPreference.moveSpeed, (speed) => {
			this.boardPreference.updateMoveSpeed(speed);
		});

		bindSetting(
			this.form.controls.moveAnimation,
			this.boardPreference.moveAnimation,
			(animation) => {
				this.boardPreference.updateMoveAnimation(animation);
			},
		);

		bindSetting(this.form.controls.moveInput, this.moveInput, ({ click, drag }) => {
			this.boardPreference.updateMoveInputMethods(buildMoveInputMethods(click, drag));
		});

		bindSetting(this.form.controls.moveLift, this.boardPreference.moveLift, (isEnabled) => {
			this.boardPreference.updateMoveLift(isEnabled);
		});

		bindSetting(this.form.controls.sound, this.sound.isEnabled, (isEnabled) => {
			this.sound.update(isEnabled);
		});
	}

	private bindAnalysis(): void {
		bindSetting(this.form.controls.analysisBar, this.analysisPreference.isBarShown, (isShown) => {
			this.analysisPreference.updateBar(isShown);
		});

		bindSetting(this.form.controls.analysisDepth, this.analysisDepth, (depth) => {
			this.analysisPreference.updateDepth(normalizeAnalysisDepth(Number(depth)));
		});
	}

	private isMethodEnabled(method: 'click' | 'drag'): boolean {
		return this.boardPreference.moveInputMethods().includes(method);
	}
}
