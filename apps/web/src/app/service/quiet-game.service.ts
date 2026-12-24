import { Injectable, computed, effect, inject, signal } from '@angular/core';

import {
	DEFAULT_AVOID_DISTRACTIONS,
	MUTED_GAME_KEY,
	normalizeAvoidDistractions,
} from '@app/definition/quiet-game.constant';
import { Setting } from '@app/model/setting.model';
import { LiveGameStore } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { SettingStore } from '@app/store/setting.store';

@Injectable({
	providedIn: 'root',
})
export class QuietGameService {
	private readonly settingStore = inject(SettingStore);
	private readonly liveGameStore = inject(LiveGameStore);
	private readonly session = inject(SessionStore);

	private readonly preference = signal<boolean>(DEFAULT_AVOID_DISTRACTIONS);
	private readonly mutedGame = signal<string | null>(sessionStorage.getItem(MUTED_GAME_KEY));

	private readonly isWaitingForGames = computed(
		() => this.session.isAuthenticated() && !this.liveGameStore.isLoaded(),
	);

	readonly isEnabled = this.preference.asReadonly();
	readonly isMuted = computed(() => {
		const mutedGame = this.mutedGame();

		return null !== mutedGame && mutedGame === this.liveGameStore.clockGame()?.uuid;
	});

	readonly canMute = computed(() => !this.isEnabled() && this.liveGameStore.isPlayingClock());
	readonly isQuiet = computed(() =>
		this.isWaitingForGames()
			? this.isEnabled() || null !== this.mutedGame()
			: this.isMuted() || (this.isEnabled() && this.liveGameStore.isPlayingClock()),
	);

	constructor() {
		effect(() => {
			const settings = this.settingStore.arrived();

			if (null === settings) {
				return;
			}

			const stored = settings.find((setting) => 'AVOID_DISTRACTIONS' === setting.type)?.payload;

			this.preference.set(normalizeAvoidDistractions(stored));
		});
	}

	updatePreference(isEnabled: boolean): void {
		const stored = this.settingStore
			.settingEntities()
			.find((setting) => 'AVOID_DISTRACTIONS' === setting.type);

		this.preference.set(isEnabled);
		this.settingStore.save(
			stored?.with({ payload: isEnabled }) ??
				new Setting({ type: 'AVOID_DISTRACTIONS', payload: isEnabled }),
		);
	}

	muteGame(isMuted: boolean): void {
		const uuid = isMuted ? (this.liveGameStore.clockGame()?.uuid ?? null) : null;

		this.mutedGame.set(uuid);

		if (null === uuid) {
			sessionStorage.removeItem(MUTED_GAME_KEY);
		} else {
			sessionStorage.setItem(MUTED_GAME_KEY, uuid);
		}
	}
}
