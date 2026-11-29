import { describe, expect, it } from 'vitest';

import {
	ENTITIES,
	ENTITY_POLICY,
	Entity,
	EntityPolicy,
	LOCAL_STORE_ENTITY,
	SETTING_ENTITY,
	SYNC_CURSOR_ENTITY,
	keysOf,
} from '@app/definition/entity-policy.constant';
import { SETTING_SCOPE } from '@app/definition/model/setting/setting-scope.constant';

const STORED_ENTITIES: ReadonlySet<Entity> = new Set([
	...Object.values(LOCAL_STORE_ENTITY),
	...Object.values(SETTING_ENTITY),
	...Object.values(SYNC_CURSOR_ENTITY),
]);

function policyOf(entity: Entity): EntityPolicy {
	return ENTITY_POLICY[entity];
}

function entitiesWhere(predicate: (entity: Entity) => boolean): readonly Entity[] {
	return ENTITIES.filter(predicate);
}

describe('ENTITY_POLICY, field by field', () => {
	it.each(entitiesWhere((entity) => 'local-first' === policyOf(entity).write))(
		'pushes %s before clearing it and adopts it on registering, being written here first',
		(entity) => {
			expect(policyOf(entity).onLogout).toBe('push-and-clear');
			expect(policyOf(entity).onRegister).toBe('adopt');
		},
	);

	it.each(entitiesWhere((entity) => 'push-and-clear' === policyOf(entity).onLogout))(
		'only pushes %s on logging out because it is written here first',
		(entity) => {
			expect(policyOf(entity).write).toBe('local-first');
		},
	);

	it.each(entitiesWhere((entity) => 'server' === policyOf(entity).write))(
		'has nothing of %s to adopt on registering, since it never exists without an account',
		(entity) => {
			expect(policyOf(entity).onRegister).toBe('none');
		},
	);

	it.each(entitiesWhere((entity) => 'local-only' === policyOf(entity).write))(
		'never sees %s collide, since it never leaves the device',
		(entity) => {
			expect(policyOf(entity).conflict).toBe('none');
			expect(policyOf(entity).onRegister).toBe('none');
		},
	);

	it.each(
		entitiesWhere((entity) => ['local-first', 'local-only'].includes(policyOf(entity).write)),
	)('keeps %s in IndexedDB, where it is the only copy until it is pushed', (entity) => {
		expect(policyOf(entity).localData).toBe('indexed-db');
	});
});

describe('ENTITY_POLICY, against where the data lives', () => {
	it.each(entitiesWhere((entity) => 'indexed-db' === policyOf(entity).localData))(
		'gives %s somewhere in IndexedDB',
		(entity) => {
			expect(STORED_ENTITIES.has(entity)).toBe(true);
		},
	);

	it.each(entitiesWhere((entity) => 'indexed-db' !== policyOf(entity).localData))(
		'stores nothing of %s in IndexedDB',
		(entity) => {
			expect(STORED_ENTITIES.has(entity)).toBe(false);
		},
	);

	it('keeps the three device settings on the device, and nothing else', () => {
		const device = keysOf(SETTING_ENTITY).filter((type) => 'device' === SETTING_SCOPE[type]);

		expect(new Set(device)).toEqual(new Set(['INTRO', 'LAST_SEEN_VERSION', 'OWNER']));
	});
});
