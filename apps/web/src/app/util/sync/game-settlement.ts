import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameTable } from '@app/repository/game.repository';
import { confirmed, rejected } from '@app/util/sync/local-record';
import { NOTHING_SETTLED, SyncConfirmCount } from '@app/util/sync/push-settlement';

const ONE_CONFIRMED: SyncConfirmCount = { confirmed: 1, rejected: 0 };

const ONE_REJECTED: SyncConfirmCount = { confirmed: 0, rejected: 1 };

export async function sealGame(
	table: GameTable<'readwrite'>,
	sent: GameRow,
	uuid: string,
	syncedAt: Date,
): Promise<SyncConfirmCount> {
	const current = await table.find(sent.uuid);

	if (undefined === current) {
		return NOTHING_SETTLED;
	}

	const sealed = isAsSent(current, sent) ? confirmed(current, syncedAt) : { ...current, syncedAt };

	await replaceGame(table, current, { ...sealed, uuid });

	return ONE_CONFIRMED;
}

export async function refuseGame(
	table: GameTable<'readwrite'>,
	sent: GameRow,
	rejectedAt: Date,
	reason: string,
): Promise<SyncConfirmCount> {
	const current = await table.find(sent.uuid);

	if (undefined === current || !isAsSent(current, sent)) {
		return NOTHING_SETTLED;
	}

	await table.upsert(rejected(current, rejectedAt, reason));

	return ONE_REJECTED;
}

export async function replaceGame(
	table: GameTable<'readwrite'>,
	current: GameRow | undefined,
	row: GameRow,
): Promise<void> {
	if (undefined !== current && current.uuid !== row.uuid) {
		await table.delete(current.uuid);
	}

	await table.upsert(row);
}

function isAsSent(current: GameRow, sent: GameRow): boolean {
	return current.updatedAt.getTime() === sent.updatedAt.getTime();
}
