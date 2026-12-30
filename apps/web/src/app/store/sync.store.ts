import { Injectable, Injector, computed, effect, inject } from '@angular/core';
import type { SyncEntity } from '@chesspecker/api-definitions';
import { patchState, signalStore, withState } from '@ngrx/signals';

import type { TranslationRef } from '@app/definition/i18n.type';
import { Resettable } from '@app/definition/resettable.interface';
import { TREE_SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { SYNC_PHASE_LABEL, SyncPhase, isSettledPhase } from '@app/definition/sync-phase.type';
import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { I18n, i18nRef } from '@app/i18n';
import { NO_PENDING, PendingCount } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';
import { PushAllUseCase } from '@app/use-case/sync/push-all.use-case';
import { RunSyncUseCase } from '@app/use-case/sync/run-sync.use-case';
import { SYNC_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';

interface SyncStoreProps {
	phase: SyncPhase;
	/** The boot gate. It opens once and never closes again. */
	isReady: boolean;
	pending: number;
	pendingByEntity: PendingCount;
	uploaded: number;
	rejected: number;
	downloaded: number;
	behind: readonly SyncEntity[];
	canPush: boolean;
	/** Nothing left to pull: what is here is everything that is up there. */
	isReplicaComplete: boolean;
	catalogDone: number;
	catalogTotal: number;
	lastSyncedAt: Date | null;
	error: TranslationRef | null;
}

const initialState: SyncStoreProps = {
	phase: 'idle',
	isReady: false,
	pending: 0,
	pendingByEntity: NO_PENDING,
	uploaded: 0,
	rejected: 0,
	downloaded: 0,
	behind: [],
	canPush: true,
	isReplicaComplete: false,
	catalogDone: 0,
	catalogTotal: 0,
	lastSyncedAt: null,
	error: null,
};

/**
 * The gate boot passes through, and the only thing to read to know the replica is current.
 * `RunSyncUseCase` runs the pass; only its state lives here.
 */
@Injectable({
	providedIn: 'root',
})
export class SyncStore
	extends signalStore({ protectedState: false }, withState(initialState))
	implements Resettable
{
	readonly isSyncing = computed(() => 'idle' !== this.phase() && !isSettledPhase(this.phase()));

	readonly isDownloadingCatalog = computed(
		() => this.isSyncing() && this.catalogDone() < this.catalogTotal(),
	);

	readonly phaseLabel = computed(() =>
		this.isDownloadingCatalog() ? I18n.common.SYNC_CATALOG_PULLING : SYNC_PHASE_LABEL[this.phase()],
	);

	readonly hasPending = computed(() => 0 < this.pending());

	readonly isTreeBehind = computed(() =>
		TREE_SYNC_ENTITIES.some((entity) => this.behind().includes(entity)),
	);

	readonly isOutdated = computed(() => !this.canPush() || this.apiSdk.isOutdated());

	private readonly runSyncUseCase = inject(RunSyncUseCase);
	private readonly pushAllUseCase = inject(PushAllUseCase);
	private readonly session = inject(SessionStore);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly injector = inject(Injector);

	private running: Promise<void> | null = null;
	private pushing: Promise<void> | null = null;
	private gate: Promise<void> | null = null;
	private resolveGate: (() => void) | undefined;
	private lastRunAt = 0;
	private cutPasses = 0;
	private retryTimer: ReturnType<typeof setTimeout> | undefined;

	/** Boot: one pass, and the gate open when it ends or when the deadline runs out. */
	start(): Promise<void> {
		void this.sync();

		return this.whenReady();
	}

	/**
	 * The only thing worth waiting for is something left to pull; pushing changes nothing that
	 * is about to be painted. `failed`, `offline` and the `SyncPolicy` cap all open it too.
	 */
	async whenReady(): Promise<void> {
		if (this.isReady()) {
			return;
		}

		this.gate ??= this.armGate();

		return this.gate;
	}

	/** One pass. A pass already running stands in for any asked for meanwhile. */
	async sync(): Promise<void> {
		this.running ??= this.runCycle().finally(() => {
			this.running = null;
		});

		return this.running;
	}

	/** Push only, for just before wiping. A server on a newer model receives nothing. */
	async flush(): Promise<void> {
		if (this.isOutdated()) {
			return;
		}

		try {
			await withExclusiveLock(SYNC_LOCK, async () => {
				await this.pushAllUseCase.execute((progress) => {
					patchState(this, progress);
				});
				patchState(this, { phase: 'ready' });
			});
		} catch (error) {
			console.error('Could not upload what was pending', error);
		}
	}

	/**
	 * What just closed, uploaded now: a sealed attempt never changes again, so making it wait
	 * for the next pass only risks losing it if the device goes down first.
	 */
	async push(): Promise<void> {
		if (!this.session.isAuthenticated() || null !== this.running) {
			return;
		}

		this.pushing ??= this.flush().finally(() => {
			this.pushing = null;
		});

		return this.pushing;
	}

	/**
	 * A session opening runs a pass: what this device has pending goes up and what it lacks
	 * comes down. Coming back to the app or regaining the network is the moment to look for more.
	 */
	watch(): void {
		let wasUnreachable = false;

		effect(
			() => {
				const status = this.session.status();
				const isBackWithoutSession = wasUnreachable && 'anonymous' === status;

				wasUnreachable = 'unreachable' === status || (wasUnreachable && 'unknown' === status);

				if ('authenticated' === status || isBackWithoutSession) {
					void this.sync();
				}
			},
			{ injector: this.injector },
		);

		document.addEventListener('visibilitychange', () => {
			if ('visible' === document.visibilityState) {
				this.revisit();
			}
		});

		window.addEventListener('online', () => {
			this.revisit();
		});
	}

	/** The counts belong to whoever is leaving. The gate does not: it stays open. */
	reset(): void {
		this.cancelRetry();
		this.cutPasses = 0;
		patchState(this, { ...initialState, isReady: this.isReady() });
	}

	private revisit(): void {
		if (Date.now() - this.lastRunAt < this.waitBeforeNextPass()) {
			return;
		}

		void this.sync();
	}

	private scheduleRetry(phase: SyncPhase): void {
		this.cancelRetry();

		if ('offline' !== phase || 0 === this.pending()) {
			this.cutPasses = 0;

			return;
		}

		const delay = this.waitBeforeNextPass();

		this.cutPasses += 1;
		this.retryTimer = setTimeout(() => {
			void this.sync();
		}, delay);
	}

	private waitBeforeNextPass(): number {
		if (0 === this.cutPasses) {
			return SyncPolicy.revisitAfterMs;
		}

		const index = Math.min(this.cutPasses - 1, SyncPolicy.cutBackoffMs.length - 1);

		return SyncPolicy.cutBackoffMs[index] ?? SyncPolicy.revisitAfterMs;
	}

	private cancelRetry(): void {
		if (undefined !== this.retryTimer) {
			clearTimeout(this.retryTimer);
			this.retryTimer = undefined;
		}
	}

	private async runCycle(): Promise<void> {
		this.lastRunAt = Date.now();
		this.cancelRetry();
		patchState(this, {
			uploaded: 0,
			rejected: 0,
			downloaded: 0,
			catalogDone: 0,
			catalogTotal: 0,
			error: null,
		});

		try {
			const phase = await this.runSyncUseCase.execute((progress) => {
				patchState(this, progress);

				if (this.isReplicaComplete()) {
					this.open();
				}
			});

			patchState(this, {
				phase,
				...('ready' === phase ? { lastSyncedAt: new Date() } : {}),
			});
			this.scheduleRetry(phase);
		} catch (error) {
			console.error('The sync pass broke instead of ending in a phase', error);
			patchState(this, { phase: 'failed', error: i18nRef(I18n.common.SYNC_FAILED) });
		} finally {
			this.open();
		}
	}

	private armGate(): Promise<void> {
		return new Promise<void>((resolve) => {
			this.resolveGate = resolve;

			setTimeout(() => {
				this.open();
			}, SyncPolicy.startupTimeoutMs);
		});
	}

	private open(): void {
		if (this.isReady()) {
			return;
		}

		patchState(this, { isReady: true });
		this.resolveGate?.();
	}
}
