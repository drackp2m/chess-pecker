import { BaseException } from './base.exception';

const UPGRADE_REQUIRED = 426;

export class UpgradeRequiredException extends BaseException {
	constructor(details?: string, origin?: string) {
		super('Upgrade required', UPGRADE_REQUIRED, details, origin);
	}
}
