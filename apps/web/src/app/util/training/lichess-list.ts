export function sameMembers(first: readonly string[], second: readonly string[]): boolean {
	if (first.length !== second.length) {
		return false;
	}

	const members = new Set(first);

	return members.size === new Set(second).size && second.every((entry) => members.has(entry));
}

export function sameOrder(first: readonly string[], second: readonly string[]): boolean {
	return (
		first.length === second.length && first.every((entry, position) => entry === second[position])
	);
}
