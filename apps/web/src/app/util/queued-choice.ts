import { Signal, WritableSignal, signal } from '@angular/core';

export class QueuedChoice<T> {
	readonly value: Signal<T>;

	private readonly shown: WritableSignal<T>;

	private last: Promise<unknown> = Promise.resolve();
	private turn = 0;

	constructor(
		private saved: T,
		private readonly save: (value: T) => Promise<unknown>,
	) {
		this.shown = signal(saved);
		this.value = this.shown.asReadonly();
	}

	async choose(value: T): Promise<void> {
		this.turn += 1;
		this.shown.set(value);

		const saving = this.saveAfter(this.last, value, this.turn);

		this.last = saving.catch(() => undefined);

		return saving;
	}

	private async saveAfter(previous: Promise<unknown>, value: T, turn: number): Promise<void> {
		await previous;

		try {
			await this.save(value);
			this.saved = value;
		} catch (error: unknown) {
			if (turn === this.turn) {
				this.shown.set(this.saved);
			}

			throw error;
		}
	}
}
