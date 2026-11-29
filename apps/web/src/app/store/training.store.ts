import { Injectable, computed, inject } from '@angular/core';
import type { SetTrainingGoalRequest, TrainingProgress } from '@chesspecker/api-definitions';
import { patchState, signalStore, withState } from '@ngrx/signals';

import type { TranslationRef } from '@app/definition/i18n.type';
import { Syncable } from '@app/definition/syncable.interface';
import { I18n, i18nRef } from '@app/i18n';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { TrainingRepository } from '@app/repository/training.repository';
import { NO_SYNC_STATE, withSyncState } from '@app/store/feature/with-sync-state';
import { CancelTrainingUseCase } from '@app/use-case/cancel-training.use-case';
import { FinishTrainingUseCase } from '@app/use-case/finish-training.use-case';
import { GetTrainingProgressUseCase } from '@app/use-case/get-training-progress.use-case';
import { ListPartialCyclesUseCase, PartialCycle } from '@app/use-case/list-partial-cycles.use-case';
import { RepairCycleUseCase } from '@app/use-case/repair-cycle.use-case';
import { SelectTrainingSetUseCase } from '@app/use-case/select-training-set.use-case';
import { SetTrainingGoalUseCase } from '@app/use-case/set-training-goal.use-case';
import { StartCycleUseCase } from '@app/use-case/start-cycle.use-case';
import { StartTrainingUseCase } from '@app/use-case/start-training.use-case';
import { ApiCancelledError } from '@app/util/api-cancelled-error';
import { API_FAILURE, HttpError } from '@app/util/http-error';
import { isActiveTraining } from '@app/util/training/training-status';

interface TrainingStoreProps {
	trainings: readonly TrainingRow[];
	active: TrainingRow | null;
	progress: TrainingProgress | null;
	partialCycles: readonly PartialCycle[];
}

const initialState: TrainingStoreProps = {
	trainings: [],
	active: null,
	progress: null,
	partialCycles: [],
};

@Injectable({
	providedIn: 'root',
})
export class TrainingStore
	extends signalStore({ protectedState: false }, withState(initialState), withSyncState())
	implements Syncable
{
	readonly cycles = computed(() => this.progress()?.cycles ?? []);

	readonly runningCycle = computed(() => this.cycles().find((cycle) => 'running' === cycle.status));

	/** A cycle missing slots on this device blocks until it is repaired: it cannot be solved. */
	readonly canSolve = computed(() => {
		const running = this.runningCycle();

		return (
			'calibrating' === this.active()?.status ||
			(undefined !== running && undefined === this.partialCycle(running.uuid))
		);
	});

	/** A cycle can only be opened when the previous one is closed and the set is fixed. */
	readonly canStartCycle = computed(() => {
		const progress = this.progress();
		const status = this.active()?.status;

		if (null === progress || undefined === status) {
			return false;
		}

		const isReady = 'planning' === status || 'running' === status;

		return isReady && undefined === this.runningCycle() && 0 < progress.setSize;
	});

	private readonly repository = inject(TrainingRepository);
	private readonly startTrainingUseCase = inject(StartTrainingUseCase);
	private readonly selectTrainingSetUseCase = inject(SelectTrainingSetUseCase);
	private readonly setTrainingGoalUseCase = inject(SetTrainingGoalUseCase);
	private readonly startCycleUseCase = inject(StartCycleUseCase);
	private readonly getTrainingProgressUseCase = inject(GetTrainingProgressUseCase);
	private readonly listPartialCyclesUseCase = inject(ListPartialCyclesUseCase);
	private readonly repairCycleUseCase = inject(RepairCycleUseCase);
	private readonly finishTrainingUseCase = inject(FinishTrainingUseCase);
	private readonly cancelTrainingUseCase = inject(CancelTrainingUseCase);

	/**
	 * Reads only what is already here: the sync cycle pulls the history before the app serves
	 * data, so the solved exercises are in place by the time this runs.
	 */
	async load(): Promise<void> {
		patchState(this, { isLoading: true, error: null });
		await this.whenReady();

		try {
			const trainings = await this.repository.listTrainings();
			const active = trainings.find((training) => isActiveTraining(training)) ?? null;
			const progress =
				null === active ? null : await this.getTrainingProgressUseCase.execute(active.uuid);
			const partialCycles =
				null === active ? [] : await this.listPartialCyclesUseCase.execute(active.uuid);

			patchState(this, { trainings, active, progress, partialCycles, isLoading: false });
		} catch (error) {
			patchState(this, {
				isLoading: false,
				...(ApiCancelledError.is(error)
					? {}
					: { error: HttpError.toRef(error, i18nRef(I18n.training.LOAD_ERROR)) }),
			});
		}
	}

	async start(): Promise<boolean> {
		return this.mutate(async () => {
			await this.startTrainingUseCase.execute();
		}, i18nRef(I18n.training.START_ERROR));
	}

	async selectSet(size: number): Promise<boolean> {
		return this.withActive(
			(uuid) => this.selectTrainingSetUseCase.execute(uuid, size),
			i18nRef(I18n.training.SELECT_SET_ERROR),
		);
	}

	async setGoal(goal: SetTrainingGoalRequest): Promise<boolean> {
		return this.withActive(
			(uuid) => this.setTrainingGoalUseCase.execute(uuid, goal),
			i18nRef(I18n.training.SAVE_PACE_ERROR),
		);
	}

	async startCycle(): Promise<boolean> {
		return this.withActive(
			(uuid) => this.startCycleUseCase.execute(uuid),
			i18nRef(I18n.training.START_CYCLE_ERROR),
		);
	}

	partialCycle(cycleUuid: string): PartialCycle | undefined {
		return this.partialCycles().find((partial) => partial.uuid === cycleUuid);
	}

	/** Fills back the slots a truncated upload left behind, so the cycle can go on. */
	async repairCycle(cycleUuid: string): Promise<boolean> {
		return this.mutate(async () => {
			await this.repairCycleUseCase.execute(cycleUuid);
		}, i18nRef(I18n.training.REPAIR_CYCLE_ERROR));
	}

	async finish(): Promise<boolean> {
		return this.withActive(
			(uuid) => this.finishTrainingUseCase.execute(uuid),
			i18nRef(I18n.training.FINISH_ERROR),
		);
	}

	async cancel(): Promise<boolean> {
		return this.withActive(
			(uuid) => this.cancelTrainingUseCase.execute(uuid),
			i18nRef(I18n.training.CANCEL_ERROR),
		);
	}

	reset(): void {
		patchState(this, initialState, NO_SYNC_STATE);
	}

	private async withActive(
		action: (uuid: string) => Promise<unknown>,
		fallback: TranslationRef,
	): Promise<boolean> {
		const active = this.active();

		if (null === active) {
			patchState(this, { error: i18nRef(I18n.training.NONE_IN_PROGRESS) });

			return false;
		}

		return this.mutate(async () => {
			await action(active.uuid);
		}, fallback);
	}

	/** Every write reloads: status, set size and cycles all move together. */
	private async mutate(action: () => Promise<void>, fallback: TranslationRef): Promise<boolean> {
		patchState(this, { isSubmitting: true, error: null });

		try {
			await action();
		} catch (error) {
			if (API_FAILURE.staleTrainingList === HttpError.toFailure(error)) {
				await this.load();
			}

			patchState(this, { isSubmitting: false, error: HttpError.toRef(error, fallback) });

			return false;
		}

		await this.load();
		patchState(this, { isSubmitting: false });

		return true;
	}
}
