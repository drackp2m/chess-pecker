import { Injectable } from '@angular/core';

import { ShareSchema } from '@app/repository/definition/share-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class PuzzleShareRepository extends GenericRepository<ShareSchema> {}
