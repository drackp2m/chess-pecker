const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

export function hashOf(value: string): number {
	let hash = FNV_OFFSET;

	for (const character of value) {
		hash = Math.imul(hash ^ character.charCodeAt(0), FNV_PRIME);
	}

	return hash >>> 0;
}
