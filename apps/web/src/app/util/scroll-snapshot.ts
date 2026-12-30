export function captureScroll(root: HTMLElement): () => void {
	const offsets = [root, ...root.querySelectorAll('*')]
		.map((element) => ({ element, top: element.scrollTop, left: element.scrollLeft }))
		.filter(({ top, left }) => 0 !== top || 0 !== left);

	return () => {
		for (const { element, top, left } of offsets) {
			element.scrollTop = top;
			element.scrollLeft = left;
		}
	};
}
