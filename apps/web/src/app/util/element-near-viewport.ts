import { DestroyRef, ElementRef, Signal, afterNextRender, inject, signal } from '@angular/core';

import { SECTION_SCROLLER } from '@app/definition/section.constant';

const LOOKAHEAD = '100% 0px';

export function hostNearViewport(): Signal<boolean> {
	const host = inject<ElementRef<HTMLElement>>(ElementRef);
	const destroyRef = inject(DestroyRef);
	const isNear = signal(false);

	afterNextRender(() => {
		if ('undefined' === typeof IntersectionObserver) {
			isNear.set(true);

			return;
		}

		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					isNear.set(true);
					observer.disconnect();
				}
			},
			{ root: host.nativeElement.closest(SECTION_SCROLLER), rootMargin: LOOKAHEAD },
		);

		observer.observe(host.nativeElement);
		destroyRef.onDestroy(() => {
			observer.disconnect();
		});
	});

	return isNear.asReadonly();
}
