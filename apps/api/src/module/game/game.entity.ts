import {
	GAME_KINDS,
	GAME_OPPONENT_MODELS,
	GAME_RESULTS,
	GAME_STATUSES,
	GAME_TERMINATIONS,
	TIME_CONTROL_PATTERN,
	VISIBILITIES,
} from '@chesspecker/api-definitions';
import type {
	DrawOffer,
	GameColor,
	GameKind,
	GameOpponentModel,
	GameResult,
	GameStatus,
	GameTermination,
	Visibility,
} from '@chesspecker/api-definitions';
import type { ChessEvent, ChessExploration } from '@chesspecker/chess';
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

export interface GameExploration extends ChessExploration {
	readonly color?: GameColor;
}

@Entity({ repository: () => GameRepository })
@Index({ properties: ['owner', 'receivedAt', 'uuid'] })
@Unique({ properties: ['owner', 'importKey'] })
@Check({
	name: 'game_import_key_only_imported_check',
	expression: `import_key is null or kind = 'imported'`,
})
@Check({
	name: 'game_explorations_only_played_here_check',
	expression: `explorations is null or kind in ('engine', 'local', 'friend')`,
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
	name: 'game_time_control_format_check',
	expression: `time_control is null or time_control ~ '${TIME_CONTROL_PATTERN}'`,
})
export class Game extends SyncableBaseEntity<Game> {
	@ManyToOne(() => User, { deleteRule: 'cascade' })
	owner!: User;

	@Enum({ items: [...GAME_KINDS] })
	kind!: GameKind;

	@Index()
	@ManyToOne(() => User, { deleteRule: 'set null', nullable: true })
	white?: User | null;

	@Index()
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

	@Property({ type: 'json' })
	record!: ChessEvent[];

	@Property({ type: 'json', nullable: true })
	elapsedMs?: number[] | null;

	@Property({ type: 'json', nullable: true })
	explorations?: GameExploration[] | null;

	@Enum({ items: [...GAME_STATUSES] })
	status!: GameStatus;

	@Enum({ items: [...GAME_RESULTS], nullable: true })
	result?: GameResult | null;

	@Enum({ items: [...GAME_TERMINATIONS], nullable: true })
	termination?: GameTermination | null;

	@Property({ type: 'string', nullable: true })
	timeControl?: string | null;

	@Property({ type: 'json', nullable: true })
	drawOffer?: DrawOffer | null;

	@Property({ type: 'string', nullable: true })
	pendingUndo?: string | null;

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
