import { Injectable } from '@angular/core';

import { BookmarkSchema } from '@app/repository/definition/bookmark-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class BookmarkLocalRepository extends GenericRepository<BookmarkSchema> {}
