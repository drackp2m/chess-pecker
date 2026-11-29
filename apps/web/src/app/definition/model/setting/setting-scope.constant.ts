import { ENTITY_POLICY, SETTING_ENTITY, keysOf } from '@app/definition/entity-policy.constant';
import { SettingType, SettingTypeKey } from '@app/definition/model/setting/setting-type.enum';

export type SettingScope = 'account' | 'device';

export const SETTING_SCOPE = Object.fromEntries(
	keysOf(SETTING_ENTITY).map((type): readonly [SettingTypeKey, SettingScope] => [
		type,
		'local-only' === ENTITY_POLICY[SETTING_ENTITY[type]].write ? 'device' : 'account',
	]),
) as Readonly<Record<SettingTypeKey, SettingScope>>;

export const ACCOUNT_SETTINGS: readonly SettingTypeKey[] = (
	Object.keys(SETTING_SCOPE) as SettingTypeKey[]
).filter((type) => 'account' === SETTING_SCOPE[type]);

export function isAccountSetting(type: SettingTypeKey): boolean {
	return 'account' === SETTING_SCOPE[type];
}

export function toRemoteKey(type: SettingTypeKey): string {
	return SettingType[type];
}
