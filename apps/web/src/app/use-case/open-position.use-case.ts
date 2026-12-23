import { Injectable, inject } from '@angular/core';
import type { PositionDetail } from '@chesspecker/api-definitions';

import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository } from '@app/repository/position.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncStore } from '@app/store/sync.store';

export interface OwnPosition {
	readonly kind: 'own';
	readonly position: PositionRow;
}

export interface SeenPosition {
	readonly kind: 'seen';
	readonly position: PositionDetail;
	readonly via?: string;
}

export type OpenedPosition = OwnPosition | SeenPosition;

@Injectable({
	providedIn: 'root',
})
export class OpenPositionUseCase {
	private readonly repository = inject(PositionRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly syncStore = inject(SyncStore);

	async execute(uuid: string, via?: string): Promise<OpenedPosition | undefined> {
		const position = (await this.findOwn(uuid)) ?? (await this.findOnceSynced(uuid));

		return undefined === position ? this.fetch(uuid, via) : { kind: 'own', position };
	}

	private async findOwn(uuid: string): Promise<PositionRow | undefined> {
		return this.repository.findByRef(uuid).catch(() => undefined);
	}

	private async findOnceSynced(uuid: string): Promise<PositionRow | undefined> {
		if (this.syncStore.isReady()) {
			return undefined;
		}

		await this.syncStore.whenReady();

		return this.findOwn(uuid);
	}

	private async fetch(uuid: string, via: string | undefined): Promise<SeenPosition | undefined> {
		const query = undefined === via ? {} : { via };

		try {
			const position = await this.apiSdk.GET.position('/:uuid', { path: { uuid }, query });

			return { kind: 'seen', position, ...query };
		} catch {
			return undefined;
		}
	}
}
