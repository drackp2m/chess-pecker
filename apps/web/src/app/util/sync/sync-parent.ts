import { SyncableRow, isRejected } from '@app/util/sync/local-record';
import { ORPHANED, RowNode, WAITING } from '@app/util/sync/row-batch';

export type ParentLinks = ReadonlyMap<string, RowNode<string>>;

export async function linkParents<R extends SyncableRow>(
	rows: readonly R[],
	refOf: (row: R) => string | undefined,
	find: (ref: string) => Promise<SyncableRow | undefined>,
): Promise<ParentLinks> {
	const links = new Map<string, RowNode<string>>();

	for (const row of rows) {
		const ref = refOf(row);

		if (undefined !== ref) {
			links.set(row.uuid, linkTo(ref, await find(ref)));
		}
	}

	return links;
}

export function linkedNode<R extends SyncableRow, N>(
	links: ParentLinks,
	row: R,
	toNode: (row: R, parentUuid: string | undefined) => N,
): RowNode<N> {
	const link = links.get(row.uuid);

	return WAITING === link || ORPHANED === link ? link : toNode(row, link);
}

function linkTo(ref: string, parent: SyncableRow | undefined): RowNode<string> {
	if (undefined === parent) {
		return ref;
	}

	if (undefined !== parent.syncedAt) {
		return parent.uuid;
	}

	return isRejected(parent) ? ORPHANED : WAITING;
}
