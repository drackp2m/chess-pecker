export function optionalField<K extends string, V>(
	key: K,
	value: V | null | undefined,
): Partial<Record<K, V>> {
	return null === value || undefined === value ? {} : ({ [key]: value } as Record<K, V>);
}
