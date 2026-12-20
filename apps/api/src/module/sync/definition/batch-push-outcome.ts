import type {
	PushBatchResult,
	SyncBatchNodeParsed,
	SyncBatchRejection,
	SyncTimestamps,
} from '@chesspecker/api-definitions';
import type { z } from 'zod';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { CustomBaseEntity } from '../../../shared/util/custom-base.entity';
import { ApplySyncTimestampsUseCase } from '../../training/use-case/apply-sync-timestamps.use-case';

export class BatchPushOutcome {
	private readonly uuids: Record<string, string> = {};

	private readonly rejected: SyncBatchRejection[] = [];

	constructor(
		readonly receivedAt: Date,
		private readonly applySyncTimestampsUseCase: ApplySyncTimestampsUseCase,
	) {}

	keep(clientRef: string, uuid: string): void {
		this.uuids[clientRef] = uuid;
	}

	reject(clientRef: string, reason: string): void {
		this.rejected.push({ clientRef, reason });
	}

	parse<T>(nodes: readonly SyncBatchNodeParsed[], schema: z.ZodType<T>): T[] {
		return nodes.flatMap((node) => {
			const parsed = schema.safeParse(node);

			if (parsed.success) {
				return [parsed.data];
			}

			this.reject(node.clientRef, describeIssues(parsed.error));

			return [];
		});
	}

	stamp<T extends CustomBaseEntity<T>>(
		entity: T,
		timestamps: SyncTimestamps<Date>,
		clientRef: string,
	): boolean {
		try {
			this.applySyncTimestampsUseCase.execute(entity, timestamps);

			return true;
		} catch (error) {
			if (!(error instanceof BadRequestException)) {
				throw error;
			}

			this.reject(clientRef, describeRefusal(error));

			return false;
		}
	}

	toResult(): PushBatchResult {
		return {
			receivedAt: this.receivedAt.toISOString(),
			uuids: this.uuids,
			rejected: this.rejected,
		};
	}
}

export function assertDistinct(
	nodes: readonly { readonly clientRef: string }[],
	field: string,
): void {
	const clientRefs = new Set(nodes.map((node) => node.clientRef));

	if (clientRefs.size !== nodes.length) {
		throw new BadRequestException(`lists a ${field} twice`, `${field}s`);
	}
}

function describeRefusal(error: BadRequestException): string {
	const response = error.getResponse();

	if ('string' === typeof response) {
		return response;
	}

	return Object.entries(response)
		.map(([field, detail]) => `${field} ${String(detail)}`)
		.join(', ');
}

function describeIssues(error: z.ZodError): string {
	return error.issues
		.map((issue) =>
			0 === issue.path.length
				? issue.message
				: `${issue.path.map(String).join('.')} ${issue.message}`,
		)
		.join(', ');
}
