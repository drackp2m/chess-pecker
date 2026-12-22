import type { LineageEntity } from '@chesspecker/api-definitions';

export interface LineageRef {
	readonly entity: LineageEntity;
	readonly uuid: string;
}
