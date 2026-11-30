import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { Training } from '../training.entity';

import { ApplySyncTimestampsUseCase } from './apply-sync-timestamps.use-case';

const NOW = new Date('2026-08-18T10:00:00.000Z');
const BORN = new Date('2026-08-18T09:00:00.000Z');
const CHANGED = new Date('2026-08-18T09:30:00.000Z');
const SLIGHTLY_AHEAD = new Date('2026-08-18T10:04:59.000Z');
const TOO_FAR_AHEAD = new Date('2026-08-18T10:05:01.000Z');

describe('ApplySyncTimestampsUseCase', () => {
	const useCase = new ApplySyncTimestampsUseCase();

	const training = (): Training => new Training({ createdAt: NOW, updatedAt: NOW });

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('refuses a birth date further in the future than a fast clock explains', () => {
		const applying = (): Training => useCase.execute(training(), { createdAt: TOO_FAR_AHEAD });

		expect(applying).toThrow(BadRequestException);
		expect(applying).toThrow(
			expect.objectContaining({ response: { createdAt: 'cannot be in the future' } }),
		);
	});

	it('refuses a change date further in the future than a fast clock explains', () => {
		const applying = (): Training =>
			useCase.execute(training(), { createdAt: BORN, updatedAt: TOO_FAR_AHEAD });

		expect(applying).toThrow(
			expect.objectContaining({ response: { updatedAt: 'cannot be in the future' } }),
		);
	});

	it('refuses a change dated before the row was born', () => {
		const applying = (): Training =>
			useCase.execute(training(), { createdAt: CHANGED, updatedAt: BORN });

		expect(applying).toThrow(
			expect.objectContaining({ response: { updatedAt: 'cannot be before createdAt' } }),
		);
	});

	it('takes dates from a clock running a little fast', () => {
		const entity = useCase.execute(training(), {
			createdAt: SLIGHTLY_AHEAD,
			updatedAt: SLIGHTLY_AHEAD,
		});

		expect(entity.createdAt).toStrictEqual(SLIGHTLY_AHEAD);
		expect(entity.updatedAt).toStrictEqual(SLIGHTLY_AHEAD);
	});

	it('keeps the dates the entity already had when the device sends none', () => {
		const entity = useCase.execute(training(), {});

		expect(entity.createdAt).toStrictEqual(NOW);
		expect(entity.updatedAt).toStrictEqual(NOW);
	});

	it('stamps the entity with the dates the device sent, and hands the same one back', () => {
		const original = training();
		const entity = useCase.execute(original, { createdAt: BORN, updatedAt: CHANGED });

		expect(entity).toBe(original);
		expect(entity.createdAt).toStrictEqual(BORN);
		expect(entity.updatedAt).toStrictEqual(CHANGED);
	});
});
