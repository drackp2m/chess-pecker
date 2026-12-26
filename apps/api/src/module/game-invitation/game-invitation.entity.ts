import { GAME_COLORS, TIME_CONTROL_PATTERN } from '@chesspecker/api-definitions';
import type { GameColor } from '@chesspecker/api-definitions';
import { Check, Entity, Enum, Index, ManyToOne, Property } from '@mikro-orm/decorators/legacy';

import { CustomBaseEntity } from '../../shared/util/custom-base.entity';
import { Game } from '../game/game.entity';
import { Position } from '../position/position.entity';
import { User } from '../user/user.entity';

import { GameInvitationStatus } from './definition/game-invitation-status.enum';
import { GameInvitationRepository } from './game-invitation.repository';

@Entity({ repository: () => GameInvitationRepository })
@Check({
	name: 'game_invitation_two_people_check',
	expression: 'inviter_uuid <> invitee_uuid',
})
@Check({
	name: 'game_invitation_time_control_format_check',
	expression: `time_control ~ '${TIME_CONTROL_PATTERN}'`,
})
@Check({
	name: 'game_invitation_game_only_accepted_check',
	expression: `game_uuid is null or status = 'accepted'`,
})
@Index({
	name: 'game_invitation_pending_pair_unique',
	expression: `create unique index "game_invitation_pending_pair_unique" on "game_invitation" ("inviter_uuid", "invitee_uuid") where "status" = 'pending'`,
})
export class GameInvitation extends CustomBaseEntity<GameInvitation> {
	@Index()
	@ManyToOne(() => User, { deleteRule: 'cascade' })
	inviter!: User;

	@Index()
	@ManyToOne(() => User, { deleteRule: 'cascade' })
	invitee!: User;

	@Enum({ items: [...GAME_COLORS], nullable: true })
	inviterColor?: GameColor | null;

	@Property({ type: 'string' })
	timeControl!: string;

	@Property({ type: 'string' })
	startFen!: string;

	@ManyToOne(() => Position, { deleteRule: 'set null', nullable: true })
	startPosition?: Position | null;

	@ManyToOne(() => Game, { deleteRule: 'set null', nullable: true })
	rematchOf?: Game | null;

	@Enum({ items: () => GameInvitationStatus, default: GameInvitationStatus.Pending })
	status!: GameInvitationStatus;

	@Property({ type: 'datetime', nullable: true })
	readyAt?: Date | null;

	@ManyToOne(() => Game, { deleteRule: 'cascade', nullable: true })
	game?: Game | null;
}
