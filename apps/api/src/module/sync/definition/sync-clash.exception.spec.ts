import { SYNC_CLASH_REASON } from '@chesspecker/api-definitions';
import { ArgumentsHost, HttpStatus } from '@nestjs/common';

import { HttpExceptionFilter } from '../../../shared/util/exception-filter';

import { SyncClashException } from './sync-clash.exception';

const CLIENT_REF = '0190f6a4-2b1c-7d3e-8f4a-5b6c7d8e9f01';

const IP = '203.0.113.7';

function answerTo(exception: SyncClashException) {
	const json = vi.fn((_body: unknown) => undefined);
	const status = vi.fn((_code: number) => ({ json }));
	const host = {
		switchToHttp: () => ({
			getResponse: () => ({ status }),
			getRequest: () => ({ ip: IP }),
		}),
	} as unknown as ArgumentsHost;

	new HttpExceptionFilter().catch(exception, host);

	return { status, json };
}

describe('SyncClashException', () => {
	it('answers with a 409', () => {
		const subject = new SyncClashException('cycle', { clientRef: CLIENT_REF });

		expect(subject.getStatus()).toStrictEqual(HttpStatus.CONFLICT);
	});

	it('names the entity and the retry key of the row that clashed', () => {
		const subject = new SyncClashException('attempt', { clientRef: CLIENT_REF });

		expect(subject.clash).toStrictEqual({ entity: 'attempt', clientRef: CLIENT_REF });
		expect(subject.getResponse()).toStrictEqual({
			message: SYNC_CLASH_REASON,
			statusCode: HttpStatus.CONFLICT,
			clash: { entity: 'attempt', clientRef: CLIENT_REF },
		});
	});

	it('names only the entity of a row that came without a retry key', () => {
		const subject = new SyncClashException('training', { uuid: CLIENT_REF });

		expect(subject.clash).toStrictEqual({ entity: 'training' });
	});

	it('reaches the device whole through the exception filter', () => {
		const { status, json } = answerTo(new SyncClashException('cycle', { clientRef: CLIENT_REF }));

		expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
		expect(json).toHaveBeenCalledWith({
			message: SYNC_CLASH_REASON,
			statusCode: HttpStatus.CONFLICT,
			clash: { entity: 'cycle', clientRef: CLIENT_REF },
			ip: IP,
		});
	});
});
