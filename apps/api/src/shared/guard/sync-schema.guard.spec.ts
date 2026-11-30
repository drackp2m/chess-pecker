import { SYNC_SCHEMA_HEADER, SYNC_SCHEMA_VERSION } from '@chesspecker/api-definitions';
import type { ExecutionContext } from '@nestjs/common';
import type { HttpArgumentsHost } from '@nestjs/common/internal';
import { mock } from 'vitest-mock-extended';

import { UpgradeRequiredException } from '../exception/upgrade-required.exception';

import { SyncSchemaGuard } from './sync-schema.guard';

describe('SyncSchemaGuard', () => {
	const guard = new SyncSchemaGuard();
	const executionContext = mock<ExecutionContext>();
	const httpArgumentsHost = mock<HttpArgumentsHost>();

	const sending = (value: string | undefined): void => {
		const header = vi.fn((name: string) => (SYNC_SCHEMA_HEADER === name ? value : undefined));

		httpArgumentsHost.getRequest.mockReturnValue({ header });
	};

	beforeAll(() => {
		executionContext.switchToHttp.mockReturnValue(httpArgumentsHost);
	});

	it('answers 426 to a write that does not say which model it was built on', () => {
		sending(undefined);

		const result = () => guard.canActivate(executionContext);

		expect(result).toThrow(UpgradeRequiredException);
		expect(result).toThrow(
			expect.objectContaining({
				response: { [SYNC_SCHEMA_HEADER]: `must be ${SYNC_SCHEMA_VERSION.toString()} or later` },
			}),
		);
	});

	it('answers 426 to a header that is not a version', () => {
		sending('latest');

		expect(() => guard.canActivate(executionContext)).toThrow(UpgradeRequiredException);
	});

	it('answers 426 to a write built on an older model', () => {
		sending((SYNC_SCHEMA_VERSION - 1).toString());

		expect(() => guard.canActivate(executionContext)).toThrow(UpgradeRequiredException);
	});

	it('lets through a write built on the model the server runs', () => {
		sending(SYNC_SCHEMA_VERSION.toString());

		expect(guard.canActivate(executionContext)).toBe(true);
	});

	it('lets through a write built on a newer model', () => {
		sending((SYNC_SCHEMA_VERSION + 1).toString());

		expect(guard.canActivate(executionContext)).toBe(true);
	});
});
