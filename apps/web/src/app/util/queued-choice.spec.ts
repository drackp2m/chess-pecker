import { describe, expect, it, vi } from 'vitest';

import { QueuedChoice } from '@app/util/queued-choice';

describe('QueuedChoice', () => {
	it('goes back to the last one saved when saving fails', async () => {
		const save = vi.fn((_value: string) => Promise.resolve());
		const choice = new QueuedChoice<string>('friends', save);

		await choice.choose('everyone');
		save.mockImplementationOnce(() => Promise.reject(new Error('down')));

		await expect(choice.choose('nobody')).rejects.toThrow('down');
		expect(choice.value()).toBe('everyone');
	});

	it('keeps showing a newer choice when an older one fails', async () => {
		const save = vi
			.fn((_value: string) => Promise.resolve())
			.mockImplementationOnce(() => Promise.reject(new Error('down')));
		const choice = new QueuedChoice<string>('friends', save);
		const older = choice.choose('nobody');
		const newer = choice.choose('everyone');

		await expect(older).rejects.toThrow('down');
		await newer;

		expect(choice.value()).toBe('everyone');
	});

	it('shows the choice at once and saves one at a time, in order', async () => {
		const answers: (() => void)[] = [];
		const save = vi.fn(
			(_value: string) =>
				new Promise<void>((resolve) => {
					answers.push(resolve);
				}),
		);
		const choice = new QueuedChoice<string>('friends', save);
		const older = choice.choose('nobody');
		const newer = choice.choose('everyone');

		expect(choice.value()).toBe('everyone');

		await Promise.resolve();

		expect(save.mock.calls).toStrictEqual([['nobody']]);

		answers[0]?.();
		await older;
		await vi.waitFor(() => {
			expect(save).toHaveBeenCalledTimes(2);
		});
		answers[1]?.();
		await newer;

		expect(save).toHaveBeenLastCalledWith('everyone');
	});
});
