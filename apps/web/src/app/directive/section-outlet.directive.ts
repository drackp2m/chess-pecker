import {
	ComponentRef,
	Directive,
	ViewContainerRef,
	effect,
	inject,
	untracked,
} from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { SectionDeckService } from '@app/service/section-deck.service';

interface LeavingPane {
	readonly column: number;
	readonly ref: ComponentRef<unknown>;
}

@Directive({
	selector: '[appSectionOutlet]',
})
export class SectionOutletDirective extends RouterOutlet {
	private readonly deck = inject(SectionDeckService);
	private readonly container = inject(ViewContainerRef);

	private leaving: readonly LeavingPane[] = [];

	constructor() {
		super();

		effect(() => {
			const isSliding = this.deck.isSliding();
			const index = this.deck.index();

			untracked(() => {
				this.release((pane) => !isSliding || index === pane.column);
			});
		});
	}

	override ngOnDestroy(): void {
		this.release(() => true);
		super.ngOnDestroy();
	}

	override deactivate(): void {
		if (!this.isActivated || !this.deck.isLeavingColumn()) {
			super.deactivate();

			return;
		}

		this.keepLeaving(this.detach() as ComponentRef<unknown>);
	}

	private keepLeaving(ref: ComponentRef<unknown>): void {
		const column = this.deck.index();
		const element: unknown = ref.location.nativeElement;

		if (element instanceof HTMLElement) {
			element.style.setProperty('--column', column.toString());
			element.inert = true;
			element.classList.add('leaving');
		}

		this.container.insert(ref.hostView, 0);
		this.setLeaving([...this.leaving, { column, ref }]);
	}

	private release(isDone: (pane: LeavingPane) => boolean): void {
		const done = this.leaving.filter(isDone);

		if (0 === done.length) {
			return;
		}

		this.setLeaving(this.leaving.filter((pane) => !done.includes(pane)));

		for (const { ref } of done) {
			ref.destroy();
		}
	}

	private setLeaving(leaving: readonly LeavingPane[]): void {
		this.leaving = leaving;
		this.deck.leavingColumns.set(leaving.map(({ column }) => column));
	}
}
