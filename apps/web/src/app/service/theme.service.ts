import { Injectable, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';

import { THEME_STORAGE_KEY, Theme } from '@app/definition/service/theme.type';
import { Setting } from '@app/model/setting.model';
import { SettingStore } from '@app/store/setting.store';

@Injectable({
	providedIn: 'root',
})
export class ThemeService implements OnDestroy {
	private readonly settingStore = inject(SettingStore);

	private readonly mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
	private updateTheme?: (e: MediaQueryListEvent | MediaQueryList) => void;
	private readonly theme = signal<Theme | 'system'>(readStoredTheme());
	private readonly prefersColorScheme = signal<Theme>(
		window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
	);

	readonly selectedTheme = computed(() => this.theme());
	readonly activeTheme = computed(() => {
		const theme = this.theme();
		const prefersColorScheme = this.prefersColorScheme();

		const selectedTheme = 'system' === theme ? prefersColorScheme : theme;

		return selectedTheme;
	});

	constructor() {
		this.addMediaQueryEventListener();
		this.applyActiveTheme();

		effect(() => {
			const settings = this.settingStore.arrived();

			if (null === settings) {
				return;
			}

			untracked(() => {
				this.setThemeFromSettings(settings);
			});
		});
	}

	ngOnDestroy(): void {
		if (this.updateTheme !== undefined) {
			this.mediaQuery.removeEventListener('change', this.updateTheme);
		}
	}

	updateSelectedTheme(theme: Theme | 'system', saveSetting = true): void {
		this.theme.set(theme);
		localStorage.setItem(THEME_STORAGE_KEY, theme);

		this.applyActiveTheme();

		if (saveSetting) {
			const stored = this.settingStore
				.settingEntities()
				.find((setting) => 'THEME' === setting.type);

			this.settingStore.save(
				stored?.with({ payload: theme }) ?? new Setting({ type: 'THEME', payload: theme }),
			);
		}
	}

	private applyActiveTheme(): void {
		document.documentElement.setAttribute('data-theme', this.activeTheme());
	}

	private addMediaQueryEventListener(): void {
		this.updateTheme = ({ matches }: MediaQueryListEvent | MediaQueryList) => {
			this.prefersColorScheme.set(matches ? 'dark' : 'light');

			this.applyActiveTheme();
		};

		this.mediaQuery.addEventListener('change', this.updateTheme);
	}

	private setThemeFromSettings(settings: readonly Setting[]) {
		const setting = settings.find((setting) => 'THEME' === setting.type);

		this.updateSelectedTheme((setting?.payload as Theme | 'system' | undefined) ?? 'system', false);
	}
}

function readStoredTheme(): Theme | 'system' {
	const stored = localStorage.getItem(THEME_STORAGE_KEY);

	return 'dark' === stored || 'light' === stored ? stored : 'system';
}
