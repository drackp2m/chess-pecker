import type { PuzzleShare } from '@chesspecker/api-definitions';

import { ShareRow } from '@app/repository/definition/share-schema.interface';

export abstract class PuzzleShareMapper {
	static toRow(share: PuzzleShare): ShareRow {
		return {
			uuid: share.uuid,
			lichessId: share.lichessId,
			message: share.message,
			sender: share.sender,
			recipients: share.recipients,
			createdAt: new Date(share.createdAt),
			updatedAt: new Date(share.updatedAt),
		};
	}
}
