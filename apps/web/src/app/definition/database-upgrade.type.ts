import { MigrationKind, MigrationReport } from '@app/repository/definition/migration.interface';

export type DatabaseUpgrade =
	| { readonly status: 'idle' }
	| { readonly status: 'running'; readonly kind: MigrationKind }
	| ({ readonly status: 'done'; readonly kind: MigrationKind } & MigrationReport)
	| { readonly status: 'failed'; readonly kind: MigrationKind };
