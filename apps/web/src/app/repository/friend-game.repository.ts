import { Injectable } from '@angular/core';

import { FriendGameSchema } from '@app/repository/definition/friend-game-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class FriendGameRepository extends GenericRepository<FriendGameSchema> {}
