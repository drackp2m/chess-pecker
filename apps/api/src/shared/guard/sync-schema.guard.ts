import { SYNC_SCHEMA_HEADER, SYNC_SCHEMA_VERSION } from '@chesspecker/api-definitions';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';

import { UpgradeRequiredException } from '../exception/upgrade-required.exception';

@Injectable()
export class SyncSchemaGuard implements CanActivate {
	canActivate(context: ExecutionContext): boolean {
		const request = context.switchToHttp().getRequest<Request>();
		const version = Number(request.header(SYNC_SCHEMA_HEADER));

		if (!Number.isInteger(version) || version < SYNC_SCHEMA_VERSION) {
			throw new UpgradeRequiredException(
				`must be ${SYNC_SCHEMA_VERSION.toString()} or later`,
				SYNC_SCHEMA_HEADER,
			);
		}

		return true;
	}
}
