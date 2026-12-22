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
	name: 'position_source_needs_at_check',
	expression: `source_game_uuid is null or source_at is not null`,
})
@Check({
	name: 'position_source_at_not_negative_check',
	expression: `source_at is null or source_at >= 0`,
})
@Check({
	name: 'position_source_moves_needs_at_check',
	expression: `source_moves is null or source_at is not null`,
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
	sourceAt?: number | null;

	@Property({ type: 'json', nullable: true })
	sourceMoves?: string[] | null;

	@Enum({ items: [...VISIBILITIES], nullable: true })
	visibility?: Visibility | null;
}
