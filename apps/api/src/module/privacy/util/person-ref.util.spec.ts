import { Avatar, User } from '../../user/user.entity';
import { Viewer } from '../definition/viewer';

import { presentNamed, presentPerson } from './person-ref.util';

describe('person refs', () => {
	const avatar = { piece: 'king', color: 'blue', background: 'ivory' } as const;
	const bob = new User({
		uuid: 'bob',
		username: 'bob',
		email: 'bob@example.com',
		avatar: new Avatar(avatar),
	});
	const viewer = new Viewer('ada', { friends: new Set(), blocked: new Set() });
	const named = { kind: 'user', user: { uuid: 'bob', username: 'bob', avatar } };

	describe('presentNamed', () => {
		it('names a user by what is public of them, and nothing else', () => {
			expect(presentNamed(bob)).toStrictEqual(named);
		});
	});

	describe('presentPerson', () => {
		it('says nothing of somebody who does not include the viewer', () => {
			expect(presentPerson(viewer, { user: bob, visibility: 'friends' })).toStrictEqual({
				kind: 'anonymous',
			});
		});

		it('names somebody who includes the viewer', () => {
			expect(presentPerson(viewer, { user: bob, visibility: 'everyone' })).toStrictEqual(named);
		});
	});
});
