import { SyncPolicy } from '@app/definition/sync-policy.constant';

const BYTES_PER_MEGABYTE = 1024 * 1024;

export const MAX_PGN_MEGABYTES = 50;

export const MAX_PGN_BYTES = MAX_PGN_MEGABYTES * BYTES_PER_MEGABYTE;

export const IMPORT_BATCH_SIZE = SyncPolicy.pushBatchSize;
