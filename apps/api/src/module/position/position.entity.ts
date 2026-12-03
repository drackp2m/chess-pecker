import { VISIBILITIES } from '@chesspecker/api-definitions';
import type { Visibility } from '@chesspecker/api-definitions';
import { Check, Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/decorators/legacy';

import { SyncableBaseEntity } from '../../shared/util/syncable-base.entity';
import { Game } from '../game/game.entity';
import { User } from '../user/user.entity';

import { PositionRepository } from './position.repository';

@Entity({ repository: () => PositionRepository })
@Index({ properties: ['owner', 'receivedAt', 'uuid'] })
@Check({
	name: 'position_source_needs_ply_check',
	expression: `source_game_uuid is null or source_ply is not null`,
})
@Check({
	name: 'position_source_ply_not_negative_check',
	expression: `source_ply is null or source_ply >= 0`,
})
export class Position extends SyncableBaseEntity<Position> {
	@ManyToOne(() => User, { deleteRule: 'cascade' })
	owner!: User;

	@Property({ type: 'string' })
	fen!: string;

	@Property({ type: 'string', nullable: true })
	title?: string | null;

	@ManyToOne(() => Game, { nullable: true })
	sourceGame?: Game | null;

	@Property({ type: 'number', nullable: true })
	sourcePly?: number | null;

	@Enum({ items: [...VISIBILITIES], nullable: true })
	visibility?: Visibility | null;
}
