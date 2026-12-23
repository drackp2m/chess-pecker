import type { EntityData } from '@mikro-orm/core';

import { Viewer } from '../../privacy/definition/viewer';
import { User } from '../../user/user.entity';
import { Game } from '../game.entity';

import { presentGame } from './game-detail.util';

describe('presentGame', () => {
	const ada = new User({ uuid: 'ada', username: 'ada', gameVisibility: 'everyone' });
	const bob = new User({ uuid: 'bob', username: 'bob', gameVisibility: 'nobody' });
	const adaRef = { kind: 'user', user: { uuid: 'ada', username: 'ada', avatar: null } };
	const bobRef = { kind: 'user', user: { uuid: 'bob', username: 'bob', avatar: null } };

	function viewer(uuid: string, blocked: string[] = []): Viewer {
		return new Viewer(uuid, { friends: new Set(), blocked: new Set(blocked) });
	}

	function game(overrides: EntityData<Game>): Game {
		return new Game({
			uuid: 'game',
			clientRef: 'device-ref',
			createdAt: new Date('2026-08-01T09:00:00.000Z'),
			kind: 'friend',
			owner: bob,
			white: ada,
			black: bob,
			startFen: 'fen',
			record: ['e2e4'],
			explorations: [{ at: 1, events: ['c7c5'] }],
			status: 'over',
			result: '1-0',
			termination: 'resignation',
			...overrides,
		});
	}

	it('names each player by what they decided, and leaves no trace of the anonymous one', () => {
		const detail = presentGame(viewer('carol'), game({ blackLabel: 'bob' }));

		expect(detail).toStrictEqual({
			uuid: 'game',
			createdAt: '2026-08-01T09:00:00.000Z',
			kind: 'friend',
			white: adaRef,
			black: { kind: 'anonymous' },
			startFen: 'fen',
			record: ['e2e4'],
			status: 'over',
			result: '1-0',
			termination: 'resignation',
		});
		expect(JSON.stringify(detail)).not.toContain('bob');
	});

	it('names a hidden player whose exception includes the viewer', () => {
		const detail = presentGame(viewer('carol'), game({ blackVisibility: 'everyone' }));

		expect(detail.black).toStrictEqual(bobRef);
	});

	it('names everybody to somebody who played it, blocked or not', () => {
		const detail = presentGame(viewer('ada', ['bob']), game({}));

		expect(detail.white).toStrictEqual(adaRef);
		expect(detail.black).toStrictEqual(bobRef);
	});

	it('tells only a player of their own exception, and never of the one of the other', () => {
		const exceptions = game({ whiteVisibility: 'nobody', blackVisibility: 'friends' });

		expect(presentGame(viewer('carol'), exceptions)).not.toHaveProperty('visibility');
		expect(presentGame(viewer('ada'), exceptions).visibility).toBe('nobody');
		expect(presentGame(viewer('bob'), exceptions).visibility).toBe('friends');
		expect(presentGame(viewer('ada'), game({})).visibility).toBeNull();
	});

	it('leaves anonymous a friend whose account is gone', () => {
		expect(presentGame(viewer('ada'), game({ black: null })).black).toStrictEqual({
			kind: 'anonymous',
		});
	});

	it('labels the side without an account, with null when it has no name', () => {
		const labelled = game({ kind: 'local', black: null, blackLabel: 'Guest' });
		const engine = game({ kind: 'engine', black: null });

		expect(presentGame(viewer('ada'), labelled).black).toStrictEqual({
			kind: 'label',
			label: 'Guest',
		});
		expect(presentGame(viewer('ada'), engine).black).toStrictEqual({ kind: 'label', label: null });
	});

	it('always shows the names of an imported game, but not who imported it', () => {
		const imported = game({
			kind: 'imported',
			white: null,
			black: null,
			whiteLabel: 'Kasparov',
			blackLabel: 'Topalov',
		});

		expect(presentGame(viewer('carol'), imported)).toMatchObject({
			white: { kind: 'label', label: 'Kasparov' },
			black: { kind: 'label', label: 'Topalov' },
			importedBy: { kind: 'anonymous' },
		});
		expect(presentGame(viewer('bob'), imported).importedBy).toStrictEqual(bobRef);
		expect(presentGame(viewer('bob'), imported)).not.toHaveProperty('visibility');
	});
});
