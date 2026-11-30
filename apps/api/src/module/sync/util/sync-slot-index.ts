export const SyncSlot = {
	activeTraining: 'training/active',
	setEntry: (puzzle: string): string => `set/${puzzle}`,
	round: (index: number): string => `round/${index.toString()}`,
	dealtPosition: (round: string, position: number): string =>
		`dealt/${round}/position/${position.toString()}`,
	dealtPuzzle: (round: string, puzzle: string): string => `dealt/${round}/puzzle/${puzzle}`,
	cycle: (index: number): string => `cycle/${index.toString()}`,
	itemPosition: (cycle: string, position: number): string =>
		`item/${cycle}/position/${position.toString()}`,
	itemExercise: (cycle: string, trainingPuzzle: string): string =>
		`item/${cycle}/exercise/${trainingPuzzle}`,
	cycleAttempt: (item: string): string => `attempt/${item}`,
	roundAttempt: (round: string, puzzle: string): string => `attempt/${round}/${puzzle}`,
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
