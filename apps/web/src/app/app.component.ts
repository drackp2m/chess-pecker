import {
	AnimationCallbackEvent,
	Component,
	ElementRef,
	computed,
	effect,
	inject,
	signal,
	untracked,
	viewChild,
} from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { RouterOutlet } from '@angular/router';

import { ModalOutletComponent } from '@app/component/modal-outlet/modal-outlet.component';
import { revealApp } from '@app/component/splash-screen/splash-reveal';
import { SplashScreenComponent } from '@app/component/splash-screen/splash-screen.component';
import { IndexedDbConnection } from '@app/repository/indexed-db.connection';
import { PageLoadStore } from '@app/store/page-load.store';
import { SyncStore } from '@app/store/sync.store';
import { PrepareOfflineUseCase } from '@app/use-case/prepare-offline.use-case';

@Component({
	selector: 'app-root',
	templateUrl: './app.component.html',
	imports: [RouterOutlet, ReactiveFormsModule, ModalOutletComponent, SplashScreenComponent],
	providers: [],
})
export class AppComponent {
	title = 'chesspecker';

	protected readonly pageLoad = inject(PageLoadStore);

	private readonly sync = inject(SyncStore);

	private readonly database = inject(IndexedDbConnection);

	private readonly prepareOfflineUseCase = inject(PrepareOfflineUseCase);

	private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');

	private readonly isRevealed = signal(false);

	readonly loading = computed(() => !this.isRevealed());

	constructor() {
		this.openPagesOnSync();

		effect(() => {
			if (this.pageLoad.isReady() && !untracked(this.isRevealed)) {
				this.isRevealed.set(true);
				void this.prepareOfflineUseCase.execute();
			}
		});
	}

	protected reveal(event: AnimationCallbackEvent): void {
		void revealApp(event.target, this.stage().nativeElement).finally(() => {
			event.animationComplete();
		});
	}

	/**
	 * The boot gate, closed by a download and by a database upgrade: anything painted over a
	 * half-replica, or over rows still being migrated, would be wrong. What is left to upload is
	 * already here, so it waits for nobody.
	 */
	private openPagesOnSync(): void {
		effect(() => {
			const upgrade = this.database.upgrade().status;

			if (this.sync.isReady() && 'running' !== upgrade && 'failed' !== upgrade) {
				this.pageLoad.open();
			}
		});
	}
}
