import type { PuzzleEvent, PuzzleExploration } from '@chesspecker/api-definitions';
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
import { Puzzle } from '../puzzle/puzzle.entity';

import { PuzzleAttemptClosure } from './definition/puzzle-attempt-closure.enum';
import { PuzzleAttemptKind } from './definition/puzzle-attempt-kind.enum';
import { PuzzleAttemptRepository } from './puzzle-attempt.repository';
import { TrainingCalibrationRound } from './training-calibration-round.entity';
import { TrainingCycle } from './training-cycle.entity';
import { Training } from './training.entity';

/**
 * A finished exercise, in calibration as in a cycle. Append-only: nothing is sent until the
 * solution is out, so the server never sees a half-attempt and the row is written once.
 */
@Entity({ repository: () => PuzzleAttemptRepository })
@Index({ properties: ['training', 'kind'] })
@Index({ properties: ['puzzle', 'training'] })
@Index({ properties: ['training', 'receivedAt', 'uuid'] })
@Unique({ properties: ['cycle', 'ordinal'] })
@Unique({ properties: ['calibrationRound', 'ordinal'] })
@Check({
	name: 'puzzle_attempt_kind_parent_check',
	expression: `(kind = 'calibration' and calibration_round_uuid is not null and cycle_uuid is null) or (kind = 'cycle' and cycle_uuid is not null and calibration_round_uuid is null)`,
})
export class PuzzleAttempt extends SyncableBaseEntity<PuzzleAttempt> {
	/** Denormalized on purpose: it saves a join on every progress query. */
	@ManyToOne(() => Training, { deleteRule: 'cascade' })
	training!: Training;

	@Enum({ items: () => PuzzleAttemptKind })
	kind!: PuzzleAttemptKind;

	@ManyToOne(() => TrainingCalibrationRound, { deleteRule: 'cascade', nullable: true })
	calibrationRound?: TrainingCalibrationRound;

	@ManyToOne(() => TrainingCycle, { deleteRule: 'cascade', nullable: true })
	cycle?: TrainingCycle;

	@Property({ type: 'number' })
	ordinal!: number;

	@ManyToOne(() => Puzzle)
	puzzle!: Puzzle;

	/** Time accumulated with the exercise on screen, not the gap between two dates. */
	@Property({ type: 'number' })
	durationMs!: number;

	/** Judged on the first try, so `false` is final however long the search goes on. */
	@Property({ type: 'boolean' })
	solved!: boolean;

	/** What that search came to: found, or given up on. */
	@Enum({ items: () => PuzzleAttemptClosure })
	closure!: PuzzleAttemptClosure;

	@Property({ type: 'boolean', default: false })
	hintUsed!: boolean;

	@Property({ type: 'number', default: 0 })
	mistakeCount!: number;

	/**
	 * Deliberately uninitialized: a default is written after `super()` and would overwrite
	 * what the base constructor just assigned. The column supplies it instead.
	 */
	@Property({ type: 'json', defaultRaw: `'[]'::jsonb` })
	record!: PuzzleEvent[];

	@Property({ type: 'json', defaultRaw: `'[]'::jsonb` })
	explorations!: PuzzleExploration[];
}
