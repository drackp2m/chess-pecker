import { SYNC_CLASH_REASON } from '@chesspecker/api-definitions';
import type {
	SyncClash,
	SyncClashResponse,
	SyncEntity,
	SyncNodeParsed,
} from '@chesspecker/api-definitions';
import { HttpException, HttpStatus } from '@nestjs/common';

export class SyncClashException extends HttpException {
	readonly clash: SyncClash;

	constructor(entity: SyncEntity, node: SyncNodeParsed) {
		const clientRef = node.clientRef ?? undefined;
		const clash: SyncClash = { entity, ...(undefined === clientRef ? {} : { clientRef }) };
		const response: SyncClashResponse = {
			message: SYNC_CLASH_REASON,
			statusCode: HttpStatus.CONFLICT,
			clash,
		};

		super(response, HttpStatus.CONFLICT);

		this.clash = clash;
	}
}
