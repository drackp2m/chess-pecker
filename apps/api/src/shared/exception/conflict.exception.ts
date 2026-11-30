import { HttpStatus } from '@nestjs/common';

import { BaseException } from './base.exception';

export class ConflictException extends BaseException {
	constructor(details?: string, origin?: string) {
		super('Conflict', HttpStatus.CONFLICT, details, origin);
	}
}
