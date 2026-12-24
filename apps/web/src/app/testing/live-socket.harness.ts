import { signal } from '@angular/core';
import type { LiveGame, LiveGameReply } from '@chesspecker/api-definitions';
import { vi } from 'vitest';

export function fakeLiveSocket() {
	const listeners = new Map<string, (game: LiveGame) => void>();
	const request = vi.fn((_event: string, _request: unknown): Promise<LiveGameReply> =>
		Promise.resolve({ kind: 'refused', reason: 'failed' }),
	);

	return {
		isConnected: signal(true),
		request,
		tell: vi.fn((_event: string, _request: unknown) => undefined),
		on: vi.fn((event: string, listener: (game: LiveGame) => void) => {
			listeners.set(event, listener);

			return () => {
				listeners.delete(event);
			};
		}),
		push: (event: string, game: LiveGame) => {
			listeners.get(event)?.(game);
		},
	};
}
