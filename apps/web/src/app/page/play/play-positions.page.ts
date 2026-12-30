import { Component, OnInit, inject, signal } from '@angular/core';

import { PanelComponent } from '@app/component/panel/panel.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import type { ReturningPage } from '@app/definition/returning-page.interface';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { PositionGridComponent } from '@app/page/play/component/position-grid/position-grid.component';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository } from '@app/repository/position.repository';
import { PageLoadStore } from '@app/store/page-load.store';

@Component({
	templateUrl: './play-positions.page.html',
	imports: [
		SkeletonComponent,
		PanelComponent,
		PositionGridComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('match')],
})
export class PlayPositionsPage implements OnInit, ReturningPage {
	protected readonly I18n = I18n;

	private readonly repository = inject(PositionRepository);
	private readonly pageLoad = inject(PageLoadStore);

	readonly positions = signal<readonly PositionRow[]>([]);

	readonly isLoaded = signal(false);

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	onReturn(): void {
		void this.pageLoad.track(this.load());
	}

	private async load(): Promise<void> {
		const positions = await this.repository.list('position').catch(() => []);

		this.positions.set(
			[...positions].sort(
				(first, second) => second.createdAt.getTime() - first.createdAt.getTime(),
			),
		);
		this.isLoaded.set(true);
	}
}
