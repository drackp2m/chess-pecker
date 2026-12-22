export const VISIBILITIES = ['nobody', 'friends', 'everyone'] as const;

export type Visibility = (typeof VISIBILITIES)[number];

export const DEFAULT_VISIBILITY: Visibility = 'friends';
