const TURNING_CLASS = 'turning';
const UNDER_SHIFT = 0.2;

export interface Turn {
	readonly over: HTMLElement;
	readonly under: HTMLElement;
	readonly isForward: boolean;
	readonly timing: KeyframeAnimationOptions;
}

export class TurnMotion {
	private readonly running = new Map<HTMLElement, Animation>();

	play({ over, under, isForward, timing }: Turn, onFinish: () => void): void {
		const width = over.offsetWidth;
		const away = -width;
		const aside = width * UNDER_SHIFT;
		const overStart = this.offsetOf(over) ?? (isForward ? away : 0);
		const underStart = this.offsetOf(under) ?? (isForward ? 0 : aside);

		this.stop();
		over.classList.add(TURNING_CLASS);

		const motion = over.animate(slide(overStart, isForward ? 0 : away), {
			...timing,
			fill: 'forwards',
		});

		motion.addEventListener('finish', onFinish);
		this.running.set(over, motion);
		this.running.set(
			under,
			under.animate(slide(underStart, isForward ? aside : 0), { ...timing, fill: 'forwards' }),
		);
	}

	stop(): void {
		for (const [element, motion] of this.running) {
			motion.cancel();
			element.classList.remove(TURNING_CLASS);
		}

		this.running.clear();
	}

	private offsetOf(element: HTMLElement): number | undefined {
		return this.running.has(element)
			? new DOMMatrixReadOnly(getComputedStyle(element).transform).m41
			: undefined;
	}
}

function slide(from: number, to: number): Keyframe[] {
	return [from, to].map((offset) => ({ transform: `translateX(${offset.toString()}px)` }));
}
