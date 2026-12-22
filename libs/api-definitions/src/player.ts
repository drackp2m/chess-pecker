import type { PublicUser } from './user';

export interface UserRef {
	readonly kind: 'user';
	readonly user: PublicUser;
}

export interface AnonymousRef {
	readonly kind: 'anonymous';
}

export interface LabelRef {
	readonly kind: 'label';
	readonly label: string | null;
}

export type PersonRef = UserRef | AnonymousRef;

export type PlayerRef = PersonRef | LabelRef;
