import { TrainingCycle } from '../../training/training-cycle.entity';

export interface SyncCycleSlot {
	readonly cycle: TrainingCycle;
	readonly position: number;
}
