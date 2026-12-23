export abstract class TextFile {
	static decode(bytes: ArrayBuffer): string {
		try {
			return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
		} catch {
			return new TextDecoder('windows-1252').decode(bytes);
		}
	}

	static download(name: string, type: string, text: string): void {
		const url = URL.createObjectURL(new Blob([text], { type }));
		const link = document.createElement('a');

		link.href = url;
		link.download = name;
		document.body.append(link);
		link.click();
		link.remove();
		setTimeout(() => {
			URL.revokeObjectURL(url);
		}, 0);
	}
}
