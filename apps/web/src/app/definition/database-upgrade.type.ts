import { I18n } from '@app/i18n';
import { MigrationKind, MigrationReport } from '@app/repository/definition/migration.interface';

export type DatabaseUpgrade =
	| { readonly status: 'idle' }
	| { readonly status: 'running'; readonly kind: MigrationKind }
	| FinishedDatabaseUpgrade
	| { readonly status: 'failed'; readonly kind: MigrationKind };

export type FinishedDatabaseUpgrade = {
	readonly status: 'done';
	readonly kind: MigrationKind;
} & MigrationReport;

export const DATABASE_UPGRADING_LABEL = {
	schema: I18n.common.DATABASE_UPDATING,
	data: I18n.common.DATA_MIGRATING,
} as const satisfies Record<MigrationKind, string>;

export const DATABASE_UPGRADED_LABEL = {
	schema: I18n.common.DATABASE_UPDATED,
	data: I18n.common.DATA_MIGRATED,
} as const satisfies Record<MigrationKind, string>;
