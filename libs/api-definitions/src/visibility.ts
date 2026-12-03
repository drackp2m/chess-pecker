export const VISIBILITIES = ['nobody', 'friends', 'everyone'] as const;

export type Visibility = (typeof VISIBILITIES)[number];
