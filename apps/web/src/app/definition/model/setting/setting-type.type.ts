import { AnalysisDepth } from '@app/definition/analysis-preference.type';
import { MoveAnimation } from '@app/definition/board-animation.type';
import { BoardColorId } from '@app/definition/board-color.constant';
import { MoveInputMethod } from '@app/definition/board-input.type';
import { BoardMaterialId } from '@app/definition/board-material.constant';
import { BoardSeedMode } from '@app/definition/board-seed.constant';
import { Language } from '@app/definition/language.type';
import { Gender } from '@app/definition/model/setting/gender.type';
import { IntroProgress } from '@app/definition/model/setting/intro-progress.type';
import { LocalOwner } from '@app/definition/model/setting/local-owner.type';
import { MoveSpeed } from '@app/definition/move-speed.type';
import { PieceMaterialId } from '@app/definition/piece-material.constant';
import { Theme } from '@app/definition/service/theme.type';

export interface SettingType {
	THEME: 'THEME';
	PAUSE_AFTER_NEXT_TURN: 'PAUSE_AFTER_NEXT_TURN';
	LANGUAGE: 'LANGUAGE';
	TIMEZONE: 'TIMEZONE';
	GENDER: 'GENDER';
	LAST_SEEN_VERSION: 'LAST_SEEN_VERSION';
	MOVE_ANIMATION: 'MOVE_ANIMATION';
	MOVE_INPUT: 'MOVE_INPUT';
	MOVE_LIFT: 'MOVE_LIFT';
	MOVE_SPEED: 'MOVE_SPEED';
	SOUND: 'SOUND';
	INTRO: 'INTRO';
	BOOKMARK_PROMPT: 'BOOKMARK_PROMPT';
	OWNER: 'OWNER';
	ANALYSIS_BAR: 'ANALYSIS_BAR';
	ANALYSIS_DEPTH: 'ANALYSIS_DEPTH';
	AVOID_DISTRACTIONS: 'AVOID_DISTRACTIONS';
	BOARD_MATERIAL: 'BOARD_MATERIAL';
	BOARD_COLOR: 'BOARD_COLOR';
	BOARD_PATTERN_WHOLE: 'BOARD_PATTERN_WHOLE';
	BOARD_SEED_MODE: 'BOARD_SEED_MODE';
	BOARD_SEED: 'BOARD_SEED';
	PIECE_MATERIAL: 'PIECE_MATERIAL';
}

export interface SettingPayload {
	THEME: Theme | 'system';
	PAUSE_AFTER_NEXT_TURN: boolean;
	LANGUAGE: Language;
	TIMEZONE: string;
	GENDER: Gender;
	LAST_SEEN_VERSION: string;
	MOVE_ANIMATION: MoveAnimation;
	MOVE_INPUT: readonly MoveInputMethod[];
	MOVE_LIFT: boolean;
	MOVE_SPEED: MoveSpeed;
	SOUND: boolean;
	INTRO: IntroProgress;
	BOOKMARK_PROMPT: boolean;
	OWNER: LocalOwner;
	ANALYSIS_BAR: boolean;
	ANALYSIS_DEPTH: AnalysisDepth;
	AVOID_DISTRACTIONS: boolean;
	BOARD_MATERIAL: BoardMaterialId;
	BOARD_COLOR: BoardColorId;
	BOARD_PATTERN_WHOLE: boolean;
	BOARD_SEED_MODE: BoardSeedMode;
	BOARD_SEED: number;
	PIECE_MATERIAL: PieceMaterialId;
}
