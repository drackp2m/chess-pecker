import {
	ComponentRef,
	Directive,
	EmbeddedViewRef,
	EnvironmentInjector,
	ViewContainerRef,
	effect,
	inject,
	untracked,
} from '@angular/core';
import { ActivatedRoute, Router, RouterOutlet } from '@angular/router';

import type { StackedPage } from '@app/definition/page-turn.interface';
import type { ReturningPage } from '@app/definition/returning-page.interface';
import { PageStackService } from '@app/service/page-stack.service';
import { SectionDeckService } from '@app/service/section-deck.service';
import { pageUrl } from '@app/util/page-stop';
import { captureScroll } from '@app/util/scroll-snapshot';

interface StackView {
	readonly kept: readonly StackedPage[];
	readonly index: number;
	readonly left: StackedPage | undefined;
	readonly isIdle: boolean;
}

@Directive({
	selector: '[appSectionOutlet]',
})
export class SectionOutletDirective extends RouterOutlet {
	private readonly deck = inject(SectionDeckService);
	private readonly stack = inject(PageStackService);
	private readonly container = inject(ViewContainerRef);

	private readonly restoreScroll = new WeakMap<ComponentRef<unknown>, () => void>();

	constructor() {
		super();

		const router = inject(Router);

		effect(() => {
			const isIdle = null === router.currentNavigation();

			if (isIdle && !this.deck.isSliding()) {
				this.stack.keepColumn(this.deck.index());
			}

			const left = this.stack.turn()?.left;
			const kept = this.stack.kept();
			const index = this.deck.index();

			untracked(() => {
				this.arrange({ kept, index, left, isIdle });
			});
		});
	}

	element(): HTMLElement | undefined {
		if (!this.isActivated) {
			return undefined;
		}

		const view = this.container.get(this.container.length - 1) as EmbeddedViewRef<unknown> | null;
		const node: unknown = view?.rootNodes[0];

		return node instanceof HTMLElement ? node : undefined;
	}

	override ngOnDestroy(): void {
		this.stack.clear();
		super.ngOnDestroy();
	}

	override activateWith(route: ActivatedRoute, injector: EnvironmentInjector): void {
		super.activateWith(route, injector);
		this.stack.open(route);
	}

	override detach(): ComponentRef<unknown> {
		const { snapshot } = this.activatedRoute;
		const element = this.element();
		const restore = undefined === element ? undefined : captureScroll(element);
		const ref = super.detach() as ComponentRef<unknown>;
		const column = this.deck.index();

		this.stack.leave({ column, ref, url: pageUrl(snapshot), routeConfig: snapshot.routeConfig });

		if (undefined !== element && undefined !== restore) {
			this.restoreScroll.set(ref, restore);
			element.style.setProperty('--column', column.toString());
			element.inert = true;
		}

		this.container.insert(ref.hostView, 0);
		restore?.();

		return ref;
	}

	override attach(ref: ComponentRef<unknown>, route: ActivatedRoute): void {
		super.attach(ref, route);
		this.stack.open(route);

		const element = this.element();

		if (undefined !== element) {
			element.style.removeProperty('--column');
			element.inert = false;
		}

		this.restoreScroll.get(ref)?.();

		if (isReturningPage(ref.instance)) {
			ref.instance.onReturn();
		}
	}

	private arrange({ kept, index, left, isIdle }: StackView): void {
		for (const page of this.stack.livePages()) {
			if (page === left || isTopOfAnotherColumn(page, kept, index)) {
				continue;
			}

			if (!isIdle || kept.includes(page)) {
				this.withdraw(page.ref);
			} else {
				this.stack.destroy(page);
			}
		}
	}

	private withdraw({ hostView }: ComponentRef<unknown>): void {
		const position = this.container.indexOf(hostView);

		if (-1 !== position) {
			this.container.detach(position);
		}
	}
}

function isTopOfAnotherColumn(
	page: StackedPage,
	kept: readonly StackedPage[],
	index: number,
): boolean {
	return index !== page.column && page === kept.findLast(({ column }) => page.column === column);
}

function isReturningPage(instance: unknown): instance is ReturningPage {
	return (
		'object' === typeof instance &&
		null !== instance &&
		'onReturn' in instance &&
		'function' === typeof instance.onReturn
	);
}
