import type { TranslationRef } from '@app/definition/i18n.type';

export interface NotificationAction {
	label: TranslationRef;
	callback: () => void;
	keepsOpen?: boolean;
}

export interface AppNotification {
	uuid: string;
	message: TranslationRef;
	duration: number | null;
	leaving: boolean;
	isMutable: boolean;
	action?: NotificationAction;
}
