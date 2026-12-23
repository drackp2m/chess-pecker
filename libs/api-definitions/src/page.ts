import { z } from 'zod';

export const DEFAULT_PAGE_SIZE = 20;

export const MAX_PAGE_SIZE = 50;

export interface NewestPageRequest<TDate = string> {
	before?: TDate;
	beforeUuid?: string;
	limit?: number;
}

export interface ListOfUserRequest<TDate = string> extends NewestPageRequest<TDate> {
	username: string;
}

export const listOfUserRequestSchema = z.object({
	username: z.string().min(1),
	before: z.coerce.date().optional(),
	beforeUuid: z.uuid().optional(),
	limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
});

export type ListOfUserRequestParsed = z.output<typeof listOfUserRequestSchema>;

export interface ListPage<T> {
	readonly items: readonly T[];
	readonly hasMore: boolean;
}
