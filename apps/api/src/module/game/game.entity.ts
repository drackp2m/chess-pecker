import {
	GAME_KINDS,
	GAME_OPPONENT_MODELS,
	GAME_RESULTS,
	GAME_STATUSES,
	GAME_TERMINATIONS,
	VISIBILITIES,
} from '@chesspecker/api-definitions';
import type {
	GameEvent,
	GameExploration,
	GameKind,
	GameOpponentModel,
	GameResult,
	GameStatus,
	GameTermination,
	Visibility,
} from '@chesspecker/api-definitions';
import {
	Check,
	Entity,
	Enum,
	Index,
	ManyToOne,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';

import { SyncableBaseEntity } from '../../shared/util/syncable-base.entity';
import { Position } from '../position/position.entity';
import { User } from '../user/user.entity';

import { GameRepository } from './game.repository';

@Entity({ repository: () => GameRepository })
@Index({ properties: ['owner', 'receivedAt', 'uuid'] })
@Unique({ properties: ['owner', 'importKey'] })
@Check({
	name: 'game_import_key_only_imported_check',
	expression: `import_key is null or kind = 'imported'`,
})
@Check({
	name: 'game_record_only_played_here_check',
	expression: `record is null or kind in ('engine', 'local')`,
})
@Check({
	name: 'game_explorations_only_played_here_check',
	expression: `explorations is null or kind in ('engine', 'local')`,
})
@Check({
	name: 'game_result_matches_status_check',
	expression: `(status = 'playing') = (result is null)`,
})
@Check({
	name: 'game_termination_matches_status_check',
	expression: `(status = 'playing' and termination is null) or (status = 'over' and (termination is not null or kind = 'imported'))`,
})
@Check({
	name: 'game_white_visibility_needs_user_check',
	expression: `white_visibility is null or white_uuid is not null`,
})
@Check({
	name: 'game_black_visibility_needs_user_check',
	expression: `black_visibility is null or black_uuid is not null`,
})
@Check({
	name: 'game_clocks_match_moves_check',
	expression: `clocks is null or jsonb_array_length(clocks) = cardinality(moves)`,
})
@Check({
	name: 'game_time_control_complete_check',
	expression: `(time_control_initial_ms is null) = (time_control_increment_ms is null)`,
})
export class Game extends SyncableBaseEntity<Game> {
	@ManyToOne(() => User, { deleteRule: 'cascade' })
	owner!: User;

	@Enum({ items: [...GAME_KINDS] })
	kind!: GameKind;

	@ManyToOne(() => User, { deleteRule: 'set null', nullable: true })
	white?: User | null;

	@ManyToOne(() => User, { deleteRule: 'set null', nullable: true })
	black?: User | null;

	@Enum({ items: [...VISIBILITIES], nullable: true })
	whiteVisibility?: Visibility | null;

	@Enum({ items: [...VISIBILITIES], nullable: true })
	blackVisibility?: Visibility | null;

	@Property({ type: 'string', nullable: true })
	whiteLabel?: string | null;

	@Property({ type: 'string', nullable: true })
	blackLabel?: string | null;

	@Property({ type: 'string' })
	startFen!: string;

	@ManyToOne(() => Position, { nullable: true })
	startPosition?: Position | null;

	@Property({ type: 'json', nullable: true })
	record?: GameEvent[] | null;

	@Property({ type: 'json', nullable: true })
	explorations?: GameExploration[] | null;

	@Property({ type: 'string[]' })
	moves!: string[];

	@Property({ type: 'json', nullable: true })
	clocks?: number[] | null;

	@Enum({ items: [...GAME_STATUSES] })
	status!: GameStatus;

	@Enum({ items: [...GAME_RESULTS], nullable: true })
	result?: GameResult | null;

	@Enum({ items: [...GAME_TERMINATIONS], nullable: true })
	termination?: GameTermination | null;

	@Property({ type: 'number', nullable: true })
	timeControlInitialMs?: number | null;

	@Property({ type: 'number', nullable: true })
	timeControlIncrementMs?: number | null;

	@Property({ type: 'number', nullable: true })
	boardSeed?: number | null;

	@Property({ type: 'json', nullable: true })
	headers?: Record<string, string> | null;

	@Property({ type: 'string', nullable: true })
	importKey?: string | null;

	@Enum({ items: [...GAME_OPPONENT_MODELS], nullable: true })
	opponentModel?: GameOpponentModel | null;

	@Property({ type: 'number', nullable: true })
	stockfishElo?: number | null;
}
