const TABLE_SIZE = 256;
const TABLE_MASK = TABLE_SIZE - 1;

function seededRandom(seed) {
	let state = seed;

	return () => {
		state = (state + 0x6d2b79f5) | 0;

		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);

		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

		return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
	};
}

function shuffledTable(random) {
	const table = Array.from({ length: TABLE_SIZE }, (_unused, index) => index);

	for (let index = TABLE_MASK; 0 < index; index--) {
		const other = Math.floor(random() * (index + 1));

		[table[index], table[other]] = [table[other], table[index]];
	}

	return table;
}

function ease(share) {
	return share * share * share * (share * (share * 6 - 15) + 10);
}

function createLattice(seed) {
	const random = seededRandom(seed);
	const table = shuffledTable(random);
	const values = Array.from({ length: TABLE_SIZE }, () => random() * 2 - 1);
	const valueAt = (x, y) => values[table[(table[x & TABLE_MASK] + y) & TABLE_MASK]];

	return (x, y) => {
		const left = Math.floor(x);
		const top = Math.floor(y);
		const across = ease(x - left);
		const down = ease(y - top);
		const a = valueAt(left, top);
		const b = valueAt(left + 1, top);
		const c = valueAt(left, top + 1);
		const d = valueAt(left + 1, top + 1);

		return a + (b - a) * across + (c - a + (a - b - c + d) * across) * down;
	};
}

export function createNoise(seed) {
	const lattice = createLattice(seed);

	return (x, y, octaves) => {
		let sum = 0;
		let amplitude = 0.5;
		let frequency = 1;

		for (let octave = 0; octave < octaves; octave++) {
			sum += amplitude * lattice(x * frequency + octave * 17.3, y * frequency + octave * 9.1);
			amplitude /= 2;
			frequency *= 2;
		}

		return sum;
	};
}

export function clamp(value) {
	return Math.max(0, Math.min(1, value));
}

export function smoothstep(from, to, value) {
	const share = clamp((value - from) / (to - from));

	return share * share * (3 - 2 * share);
}

export function mix(from, to, share) {
	return from.map((channel, index) => channel + (to[index] - channel) * share);
}
