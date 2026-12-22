export const SyncSlot = {
	activeTraining: 'training/active',
	round: (index: number): string => `round/${index.toString()}`,
	cycle: (index: number): string => `cycle/${index.toString()}`,
	cycleAttempt: (cycle: string, ordinal: number): string =>
		`attempt/${cycle}/ordinal/${ordinal.toString()}`,
	roundAttempt: (round: string, ordinal: number): string =>
		`attempt/${round}/ordinal/${ordinal.toString()}`,
} as const;

export class SyncSlotIndex {
	private readonly taken: Set<string>;
	private readonly running: Set<string>;

	constructor(taken: Iterable<string> = [], running: Iterable<string> = []) {
		this.taken = new Set(taken);
		this.running = new Set(running);
	}

	claim(...keys: readonly string[]): boolean {
		if (keys.some((key) => this.taken.has(key))) {
			return false;
		}

		for (const key of keys) {
			this.taken.add(key);
		}

		return true;
	}

	hasRunningCycle(): boolean {
		return 0 < this.running.size;
	}

	startCycle(uuid: string): void {
		this.running.add(uuid);
	}

	stopCycle(uuid: string): void {
		this.running.delete(uuid);
	}
}
