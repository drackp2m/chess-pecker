import {
	ActivityCursorSchemaV16,
	ActivitySchema,
} from '@app/repository/definition/activity-schema.interface';
import { AttemptCursorSchema } from '@app/repository/definition/attempt-cursor-schema.interface';
import {
	AttemptDraftSchema,
	AttemptDraftSchemaV26,
	AttemptDraftSchemaV33,
} from '@app/repository/definition/attempt-draft-schema.interface';
import {
	AttemptSchema,
	AttemptSchemaV14,
	AttemptSchemaV26,
	AttemptSchemaV27,
	AttemptSchemaV3,
	AttemptSchemaV33,
	AttemptSchemaV4,
	AttemptSchemaV5,
} from '@app/repository/definition/attempt-schema.interface';
import {
	BookmarkSchema,
	BookmarkSchemaV29,
} from '@app/repository/definition/bookmark-schema.interface';
import { CatalogCursorSchemaV16 } from '@app/repository/definition/catalog-cursor-schema.interface';
import { CycleSchema } from '@app/repository/definition/cycle-schema.interface';
import { FriendGameSchema } from '@app/repository/definition/friend-game-schema.interface';
import { GameSchema, GameSchemaV30 } from '@app/repository/definition/game-schema.interface';
import { MatchSchema } from '@app/repository/definition/match-schema.interface';
import { PositionSchema } from '@app/repository/definition/position-schema.interface';
import { PuzzleSchema, PuzzleSchemaV10 } from '@app/repository/definition/puzzle-schema.interface';
import { PuzzleSetSchema } from '@app/repository/definition/puzzle-set-schema.interface';
import { SettingSchema } from '@app/repository/definition/setting-schema.interface';
import { ShareSchema } from '@app/repository/definition/share-schema.interface';
import {
	SyncCursorSchema,
	SyncCursorSchemaV17,
} from '@app/repository/definition/sync-cursor-schema.interface';
import {
	TrainingSchema,
	TrainingSchemaV26,
	TrainingSchemaV27,
} from '@app/repository/definition/training-schema.interface';

export interface AppSchema
	extends
		AttemptCursorSchema,
		AttemptDraftSchema,
		AttemptSchema,
		BookmarkSchema,
		FriendGameSchema,
		GameSchema,
		PositionSchema,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchema {}

export interface AppSchemaV34
	extends
		AttemptCursorSchema,
		AttemptDraftSchema,
		AttemptSchema,
		BookmarkSchema,
		GameSchema,
		PositionSchema,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchema {}

export interface AppSchemaV33
	extends
		AttemptCursorSchema,
		AttemptDraftSchemaV33,
		AttemptSchemaV33,
		BookmarkSchema,
		GameSchema,
		PositionSchema,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchema {}

export interface AppSchemaV31
	extends
		AttemptCursorSchema,
		AttemptDraftSchemaV33,
		AttemptSchemaV33,
		BookmarkSchema,
		GameSchema,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchema {}

export interface AppSchemaV30
	extends
		AttemptCursorSchema,
		AttemptDraftSchemaV33,
		AttemptSchemaV33,
		BookmarkSchema,
		GameSchemaV30,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchema {}

export interface AppSchemaV29
	extends
		AttemptCursorSchema,
		AttemptDraftSchemaV33,
		AttemptSchemaV33,
		BookmarkSchemaV29,
		GameSchemaV30,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchema {}

export interface AppSchemaV28
	extends
		AttemptCursorSchema,
		AttemptDraftSchemaV33,
		AttemptSchemaV33,
		BookmarkSchemaV29,
		MatchSchema,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchema {}

export interface AppSchemaV27
	extends
		AttemptCursorSchema,
		AttemptDraftSchemaV33,
		AttemptSchemaV27,
		BookmarkSchemaV29,
		MatchSchema,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchemaV27 {}

export interface AppSchemaV26
	extends
		AttemptCursorSchema,
		AttemptDraftSchemaV26,
		AttemptSchemaV26,
		BookmarkSchemaV29,
		MatchSchema,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		ShareSchema,
		SyncCursorSchema,
		TrainingSchemaV26 {}

export interface AppSchemaV17 extends ActivitySchema, SyncCursorSchemaV17 {}

export interface AppSchemaV16
	extends
		ActivityCursorSchemaV16,
		ActivitySchema,
		AttemptCursorSchema,
		AttemptDraftSchemaV26,
		AttemptSchemaV26,
		CatalogCursorSchemaV16,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		TrainingSchemaV26 {}

export interface AppSchemaV14
	extends
		ActivityCursorSchemaV16,
		ActivitySchema,
		AttemptCursorSchema,
		AttemptSchemaV14,
		CatalogCursorSchemaV16,
		PuzzleSchema,
		PuzzleSetSchema,
		SettingSchema,
		TrainingSchemaV26 {}

export interface AppSchemaV10
	extends
		ActivityCursorSchemaV16,
		ActivitySchema,
		AttemptSchemaV14,
		CatalogCursorSchemaV16,
		CycleSchema,
		PuzzleSchemaV10,
		PuzzleSetSchema,
		SettingSchema {}

export interface AppSchemaV5
	extends AttemptSchemaV5, CycleSchema, PuzzleSchemaV10, PuzzleSetSchema, SettingSchema {}

export interface AppSchemaV4
	extends AttemptSchemaV4, CycleSchema, PuzzleSchemaV10, PuzzleSetSchema, SettingSchema {}

export interface AppSchemaV3
	extends AttemptSchemaV3, CycleSchema, PuzzleSchemaV10, PuzzleSetSchema, SettingSchema {}
