export function hasRepeats(lichessIds: readonly string[]): boolean {
	return new Set(lichessIds).size !== lichessIds.length;
}

export function sameMembers(first: readonly string[], second: readonly string[]): boolean {
	if (first.length !== second.length) {
		return false;
	}

	const left = new Map<string, number>();

	for (const lichessId of first) {
		left.set(lichessId, (left.get(lichessId) ?? 0) + 1);
	}

	for (const lichessId of second) {
		const count = left.get(lichessId) ?? 0;

		if (0 === count) {
			return false;
		}

		left.set(lichessId, count - 1);
	}

	return true;
}

export function sameOrder(first: readonly string[], second: readonly string[]): boolean {
	return (
		first.length === second.length &&
		first.every((lichessId, position) => lichessId === second[position])
	);
}
