import { z } from 'zod';

export const VISIBILITIES = ['nobody', 'friends', 'everyone'] as const;

export type Visibility = (typeof VISIBILITIES)[number];

export const DEFAULT_VISIBILITY: Visibility = 'friends';

export interface ProfileVisibility {
	readonly gameVisibility: Visibility;
	readonly positionVisibility: Visibility;
}

export const updateProfileVisibilityRequestSchema = z
	.object({
		gameVisibility: z.enum(VISIBILITIES).optional(),
		positionVisibility: z.enum(VISIBILITIES).optional(),
	})
	.refine(
		({ gameVisibility, positionVisibility }) =>
			undefined !== gameVisibility || undefined !== positionVisibility,
		{ message: 'must change something' },
	);

export type UpdateProfileVisibilityRequest = z.input<typeof updateProfileVisibilityRequestSchema>;

export interface GameVisibility {
	readonly visibility: Visibility | null;
}

export const updateGameVisibilityRequestSchema = z.object({
	visibility: z.enum(VISIBILITIES).nullable(),
});

export type UpdateGameVisibilityRequest = z.input<typeof updateGameVisibilityRequestSchema>;
