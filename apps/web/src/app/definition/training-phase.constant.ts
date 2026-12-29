import type { TrainingStatus } from '@chesspecker/api-definitions';

import { I18n } from '@app/i18n';

export const TRAINING_PHASE_LABEL = {
	calibrating: I18n.training.PHASE_CALIBRATING,
	planning: I18n.training.PHASE_PLANNING,
	running: I18n.training.PHASE_RUNNING,
	finished: I18n.training.PHASE_FINISHED,
	cancelled: I18n.training.PHASE_CANCELLED,
} as const satisfies Record<TrainingStatus, string>;
