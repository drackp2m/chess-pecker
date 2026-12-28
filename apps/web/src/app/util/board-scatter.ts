const TRIES = 24;

export function scatter<T>(
	count: number,
	draw: (index: number) => T,
	isClose: (one: T, other: T) => boolean,
): readonly T[] {
	const placed: T[] = [];

	while (placed.length < count) {
		const index = placed.length;
		let next = draw(index);

		for (let tries = 1; tries < TRIES && placed.some((other) => isClose(next, other)); tries++) {
			next = draw(index);
		}

		placed.push(next);
	}

	return placed;
}
